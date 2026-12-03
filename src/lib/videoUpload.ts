/**
 * Reliable video upload: browser → Cloudflare Stream (resumable tus, in chunks) or R2 (one request).
 *
 *  - Large files: sent in 16 MiB chunks, so a dropped connection only re-sends the current chunk.
 *  - Network loss: waits for the connection to come back, then continues from what the server has.
 *  - Errors: retries with growing pauses (1 s … 30 s) before giving up; validation errors fail at once.
 *  - Page reload / browser crash: the upload address is kept in localStorage; choosing the same file again
 *    for the same session continues where it stopped (until Cloudflare's one-time URL expires).
 *  - Cancel: stops at once and asks the server to delete the unfinished video.
 *
 * `target` is the API base of the thing receiving the video, e.g. `/sessions/<id>` or `/tutorials/<id>`;
 * it must offer `video/upload/init`, `video/upload/complete` and (optionally) `video/upload/abort`.
 */
import { api } from './api';

export const ACCEPTED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska'] as const;
export const ACCEPTED_VIDEO_EXTENSIONS = '.mp4,.m4v,.mov,.mkv,.webm';
/** Same limit as the server's backend-buffered fallback. */
const SERVER_FALLBACK_LIMIT = 200 * 1024 * 1024;
/** Cloudflare: chunks must be a multiple of 256 KiB and at least 5 MiB. 16 MiB = 64 × 256 KiB. */
const CHUNK_SIZE = 16 * 1024 * 1024;
const RETRY_DELAYS_S = [1, 2, 4, 8, 15, 30, 30, 30, 30, 30];
const STORAGE_PREFIX = 'ecamp:video-upload:';
/** Pass to AbortController.abort() to stop an upload but keep it resumable. */
export const PAUSE = 'pause';

export type UploadPhase = 'starting' | 'uploading' | 'offline' | 'retrying' | 'finishing' | 'done';

export interface UploadProgress {
  phase: UploadPhase;
  loaded: number;
  total: number;
  percent: number;
  /** Bytes per second (smoothed); 0 while unknown. */
  speed: number;
  /** Seconds left; null while unknown. */
  eta: number | null;
  /** Seconds until the next retry, during phase 'retrying'. */
  retryIn?: number;
  /** True when this upload continued an earlier, interrupted one. */
  resumed?: boolean;
}

export type UploadErrorCode = 'bad_type' | 'empty' | 'rejected' | 'network' | 'server' | 'processing' | 'expired';

export class VideoUploadError extends Error {
  constructor(public code: UploadErrorCode, message: string) {
    super(message);
    this.name = 'VideoUploadError';
  }
}

export class VideoUploadCancelled extends Error {
  constructor() {
    super('Upload cancelled');
    this.name = 'VideoUploadCancelled';
  }
}

interface PendingUpload {
  uploadUrl: string;
  objectKey: string;
  assetUrl: string;
  fileName: string;
  fileSize: number;
  lastModified: number;
  createdAt: number;
  expiresAt: number | null;
  /** Last confirmed offset, only for showing "stopped at 40%". */
  offset?: number;
}

/** Windows often reports an empty type for .mkv (and sometimes .mov): fall back to the extension. */
export function videoMimeType(file: File): string | null {
  if ((ACCEPTED_VIDEO_TYPES as readonly string[]).includes(file.type)) return file.type;
  const ext = file.name.toLowerCase().split('.').pop() || '';
  const byExt: Record<string, string> = {
    mp4: 'video/mp4',
    m4v: 'video/mp4',
    mov: 'video/quicktime',
    mkv: 'video/x-matroska',
    webm: 'video/webm',
  };
  if ((!file.type || file.type === 'application/octet-stream' || file.type.startsWith('video/')) && byExt[ext]) {
    return byExt[ext];
  }
  return null;
}

// ---------- interrupted uploads (localStorage) ----------

function storageKey(target: string) {
  return STORAGE_PREFIX + target;
}

export function getPendingUpload(target: string): PendingUpload | null {
  try {
    const raw = localStorage.getItem(storageKey(target));
    if (!raw) return null;
    const rec = JSON.parse(raw) as PendingUpload;
    // Give up on records older than Cloudflare's longest upload window.
    if ((rec.expiresAt && Date.now() > rec.expiresAt) || Date.now() - rec.createdAt > 6 * 3600 * 1000) {
      localStorage.removeItem(storageKey(target));
      return null;
    }
    return rec;
  } catch {
    return null;
  }
}

function savePending(target: string, rec: PendingUpload) {
  try {
    localStorage.setItem(storageKey(target), JSON.stringify(rec));
  } catch {
    /* storage full or blocked: resume after reload just won't be available */
  }
}

/** Forget an interrupted upload for good and ask the server to delete its unfinished video. */
export async function discardPendingUpload(target: string) {
  const rec = getPendingUpload(target);
  clearPendingUpload(target);
  if (rec) await api.post(`${target}/video/upload/abort`, { objectKey: rec.objectKey }).catch(() => {});
}

export function clearPendingUpload(target: string) {
  try {
    localStorage.removeItem(storageKey(target));
  } catch {
    /* ignore */
  }
}

const sameFile = (rec: PendingUpload, file: File) =>
  rec.fileName === file.name && rec.fileSize === file.size && rec.lastModified === file.lastModified;

// ---------- helpers ----------

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new VideoUploadCancelled());
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new VideoUploadCancelled());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function waitForOnline(signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (typeof navigator === 'undefined' || navigator.onLine !== false) return resolve();
    const done = () => {
      window.removeEventListener('online', done);
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };
    const onAbort = () => {
      window.removeEventListener('online', done);
      reject(new VideoUploadCancelled());
    };
    window.addEventListener('online', done);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

interface XhrResult {
  status: number;
  header: (name: string) => string | null;
}

/** XMLHttpRequest (fetch can't report upload progress). Status 0 = network/CORS failure. */
function xhrSend(
  method: string,
  url: string,
  body: Blob | FormData | null,
  headers: Record<string, string>,
  signal: AbortSignal | undefined,
  onUploadProgress?: (loaded: number) => void,
  timeoutMs = 0,
): Promise<XhrResult> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new VideoUploadCancelled());
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    if (timeoutMs) xhr.timeout = timeoutMs;
    if (onUploadProgress) xhr.upload.onprogress = (e) => onUploadProgress(e.loaded);
    const onAbort = () => xhr.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const finish = (status: number) => {
      signal?.removeEventListener('abort', onAbort);
      resolve({ status, header: (n) => xhr.getResponseHeader(n) });
    };
    xhr.onload = () => finish(xhr.status);
    xhr.onerror = () => finish(0);
    xhr.ontimeout = () => finish(0);
    xhr.onabort = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new VideoUploadCancelled());
    };
    xhr.send(body);
  });
}

/** Upload-Offset as a number, or NaN when missing/unreadable (Number(null) would wrongly give 0). */
function readOffset(r: XhrResult): number {
  const raw = r.header('Upload-Offset');
  return raw === null || raw.trim() === '' ? NaN : Number(raw);
}

const isRetryableStatus = (s: number) => s === 0 || s === 408 || s === 423 || s === 429 || s >= 500;

function serverMessage(err: any): string {
  const m = err?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : typeof m === 'string' ? m : err?.message || 'Request failed';
}

/** Calls our API, retrying network errors, 5xx and the given extra statuses with backoff. */
async function apiWithRetry<T>(
  fn: () => Promise<T>,
  signal: AbortSignal | undefined,
  onRetry: (retryIn: number) => void,
  extraRetryStatuses: number[] = [],
  maxAttempts = 6,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) throw new VideoUploadCancelled();
    try {
      return await fn();
    } catch (err: any) {
      if (signal?.aborted) throw new VideoUploadCancelled();
      const status: number = err?.response?.status ?? 0;
      const retryable = isRetryableStatus(status) || extraRetryStatuses.includes(status);
      if (!retryable || attempt + 1 >= maxAttempts) {
        const code = err?.response?.data?.code;
        if (code === 'VIDEO_PROCESSING_FAILED') throw new VideoUploadError('processing', serverMessage(err));
        if (status === 0) throw new VideoUploadError('network', serverMessage(err));
        if (status >= 500) throw new VideoUploadError('server', serverMessage(err));
        throw new VideoUploadError('rejected', serverMessage(err));
      }
      await waitForOnline(signal);
      const delay = RETRY_DELAYS_S[Math.min(attempt, RETRY_DELAYS_S.length - 1)];
      onRetry(delay);
      await sleep(delay * 1000, signal);
    }
  }
}

/** Smoothed speed + ETA. */
function makeMeter(total: number, startAt: number) {
  let lastT = performance.now();
  let lastLoaded = startAt;
  let speed = 0;
  return (loaded: number) => {
    const now = performance.now();
    const dt = (now - lastT) / 1000;
    if (dt >= 0.5) {
      const inst = Math.max(0, (loaded - lastLoaded) / dt);
      speed = speed === 0 ? inst : speed * 0.7 + inst * 0.3;
      lastT = now;
      lastLoaded = loaded;
    } else if (loaded < lastLoaded) {
      lastLoaded = loaded; // a retried chunk restarted
    }
    const eta = speed > 0 ? Math.max(0, (total - loaded) / speed) : null;
    return { speed, eta };
  };
}

// ---------- main entry ----------

export async function uploadVideo(opts: {
  target: string;
  file: File;
  onProgress?: (p: UploadProgress) => void;
  signal?: AbortSignal;
}): Promise<{ assetUrl: string }> {
  const { target, file, signal } = opts;
  const total = file.size;
  const emit = (p: Partial<UploadProgress> & { phase: UploadPhase; loaded: number }) =>
    opts.onProgress?.({
      speed: 0,
      eta: null,
      ...p,
      total,
      percent: total > 0 ? Math.min(100, Math.floor((p.loaded / total) * 100)) : 0,
    });

  const mimetype = videoMimeType(file);
  if (!mimetype) throw new VideoUploadError('bad_type', 'Only MP4, MOV, MKV and WebM videos are accepted.');
  if (total <= 0) throw new VideoUploadError('empty', 'This file is empty.');

  emit({ phase: 'starting', loaded: 0 });

  let objectKey = '';
  let assetUrl = '';
  try {
    // 1. Resume an interrupted tus upload of the same file, if Cloudflare still has it.
    let uploadUrl = '';
    let offset = 0;
    let resumed = false;
    let protocol: string | undefined;
    let provider: string | undefined;

    const pending = getPendingUpload(target);
    if (pending && sameFile(pending, file)) {
      const head = await xhrSend('HEAD', pending.uploadUrl, null, { 'Tus-Resumable': '1.0.0' }, signal, undefined, 30_000).catch(
        (e) => {
          if (e instanceof VideoUploadCancelled) throw e;
          return { status: 0, header: () => null } as XhrResult;
        },
      );
      const serverOffset = readOffset(head);
      if (head.status >= 200 && head.status < 300 && Number.isFinite(serverOffset)) {
        ({ uploadUrl, objectKey, assetUrl } = pending);
        offset = serverOffset;
        resumed = true;
        protocol = 'tus';
        provider = 'CLOUDFLARE_STREAM';
      } else if (head.status === 0) {
        // Can't reach Cloudflare right now: keep the saved progress and let the user try again.
        throw new VideoUploadError('network', 'Could not reach the upload server. Check the connection and try again.');
      } else {
        clearPendingUpload(target); // expired or gone: start a fresh upload below
      }
    } else if (pending) {
      clearPendingUpload(target); // a different file now: the old unfinished upload is abandoned
      api.post(`${target}/video/upload/abort`, { objectKey: pending.objectKey }).catch(() => {});
    }

    // 2. Otherwise ask our server for a fresh upload address.
    if (!uploadUrl) {
      const { data } = await apiWithRetry(
        () => api.post(`${target}/video/upload/init`, { filename: file.name, mimetype, fileSize: total, protocol: 'tus' }),
        signal,
        (retryIn) => emit({ phase: 'retrying', loaded: 0, retryIn }),
      );
      uploadUrl = data.uploadUrl;
      objectKey = data.objectKey;
      assetUrl = data.assetUrl;
      protocol = data.protocol;
      provider = data.provider;
      if (protocol === 'tus') {
        savePending(target, {
          uploadUrl,
          objectKey,
          assetUrl,
          fileName: file.name,
          fileSize: total,
          lastModified: file.lastModified,
          createdAt: Date.now(),
          expiresAt: data.expiresAt ? Date.parse(data.expiresAt) : Date.now() + 25 * 60 * 1000,
        });
      }
    }

    // 3. Send the bytes.
    let attachedByServer = false;
    if (protocol === 'tus') {
      await sendTus({ target, file, uploadUrl, startOffset: offset, resumed, signal, emit });
    } else {
      attachedByServer = (await sendSingle({ target, file, mimetype, uploadUrl, provider, signal, emit })) === 'server';
    }
    if (attachedByServer) {
      emit({ phase: 'done', loaded: total });
      return { assetUrl: '' };
    }

    // 4. Tell our server; it checks the file really arrived, then attaches it.
    emit({ phase: 'finishing', loaded: total });
    await apiWithRetry(
      () => api.post(`${target}/video/upload/complete`, { objectKey, assetUrl }),
      signal,
      (retryIn) => emit({ phase: 'retrying', loaded: total, retryIn }),
      [409],
      10,
    );
    clearPendingUpload(target);
    emit({ phase: 'done', loaded: total });
    return { assetUrl };
  } catch (err) {
    if (err instanceof VideoUploadCancelled) {
      // abort('pause') (e.g. the page section closed) keeps the progress for later; a real cancel discards it.
      if (signal?.reason !== PAUSE) {
        clearPendingUpload(target);
        if (objectKey) await api.post(`${target}/video/upload/abort`, { objectKey }).catch(() => {});
      }
      throw err;
    }
    if (err instanceof VideoUploadError && (err.code === 'rejected' || err.code === 'processing' || err.code === 'expired')) {
      clearPendingUpload(target);
    }
    throw err;
  }
}

async function sendTus(o: {
  target: string;
  file: File;
  uploadUrl: string;
  startOffset: number;
  resumed: boolean;
  signal?: AbortSignal;
  emit: (p: Partial<UploadProgress> & { phase: UploadPhase; loaded: number }) => void;
}) {
  const { file, uploadUrl, signal, emit } = o;
  const total = file.size;
  let offset = o.startOffset;
  const meter = makeMeter(total, offset);
  let failures = 0;

  emit({ phase: 'uploading', loaded: offset, resumed: o.resumed });

  while (offset < total) {
    if (signal?.aborted) throw new VideoUploadCancelled();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      emit({ phase: 'offline', loaded: offset });
      await waitForOnline(signal);
    }

    const end = Math.min(offset + CHUNK_SIZE, total);
    const chunkStart = offset;
    const res = await xhrSend(
      'PATCH',
      uploadUrl,
      file.slice(chunkStart, end),
      {
        'Tus-Resumable': '1.0.0',
        'Upload-Offset': String(chunkStart),
        'Content-Type': 'application/offset+octet-stream',
      },
      signal,
      (sent) => {
        const loaded = chunkStart + sent;
        emit({ phase: 'uploading', loaded, ...meter(loaded), resumed: o.resumed });
      },
    );

    if (res.status >= 200 && res.status < 300) {
      const next = readOffset(res);
      offset = Number.isFinite(next) && next > chunkStart ? next : end;
      failures = 0;
      savePendingOffset(o.target, offset);
      emit({ phase: 'uploading', loaded: offset, ...meter(offset), resumed: o.resumed });
      continue;
    }

    if (res.status === 404 || res.status === 410) {
      throw new VideoUploadError('expired', 'The upload link expired. Start the upload again.');
    }
    if (res.status !== 409 && !isRetryableStatus(res.status)) {
      throw new VideoUploadError('rejected', `Cloudflare refused the upload (HTTP ${res.status}).`);
    }

    // Network drop, 5xx, 429, or an offset mismatch (409): wait, ask the server how much it has, continue.
    if (failures >= RETRY_DELAYS_S.length) {
      throw new VideoUploadError('network', 'The connection kept failing. Your progress is saved: try again to continue.');
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      emit({ phase: 'offline', loaded: offset });
      await waitForOnline(signal);
    } else {
      const delay = RETRY_DELAYS_S[failures];
      for (let left = delay; left > 0; left--) {
        emit({ phase: 'retrying', loaded: offset, retryIn: left });
        await sleep(1000, signal);
      }
    }
    failures++;
    const head = await xhrSend('HEAD', uploadUrl, null, { 'Tus-Resumable': '1.0.0' }, signal, undefined, 30_000);
    const serverOffset = readOffset(head);
    if (head.status === 404 || head.status === 410) {
      throw new VideoUploadError('expired', 'The upload link expired. Start the upload again.');
    }
    if (head.status >= 200 && head.status < 300 && Number.isFinite(serverOffset)) offset = serverOffset;
  }
}

function savePendingOffset(target: string, offset: number) {
  const rec = getPendingUpload(target);
  if (rec) savePending(target, { ...rec, offset });
}

/** Older single-request flow: R2 presigned PUT, or Cloudflare basic POST (≤ 200 MB). */
async function sendSingle(o: {
  target: string;
  file: File;
  mimetype: string;
  uploadUrl: string;
  provider?: string;
  signal?: AbortSignal;
  emit: (p: Partial<UploadProgress> & { phase: UploadPhase; loaded: number }) => void;
}): Promise<'direct' | 'server'> {
  const { file, signal, emit } = o;
  const total = file.size;
  const isStream =
    o.provider === 'CLOUDFLARE_STREAM' || o.uploadUrl.includes('cloudflarestream.com') || o.uploadUrl.includes('videodelivery.net');

  for (let attempt = 0; ; attempt++) {
    const meter = makeMeter(total, 0);
    const onSent = (loaded: number) => emit({ phase: 'uploading', loaded, ...meter(loaded) });
    let body: Blob | FormData = file;
    const headers: Record<string, string> = {};
    if (isStream) {
      const fd = new FormData();
      fd.append('file', file);
      body = fd;
    } else {
      headers['Content-Type'] = o.mimetype;
    }
    const res = await xhrSend(isStream ? 'POST' : 'PUT', o.uploadUrl, body, headers, signal, onSent);
    if (res.status >= 200 && res.status < 300) return 'direct';

    // A one-time Cloudflare URL can't be reused, and a CORS failure won't fix itself: for small files,
    // let our server forward the file instead (the original fallback).
    if (res.status === 0 && total <= SERVER_FALLBACK_LIMIT) {
      const fd = new FormData();
      fd.append('video', file);
      try {
        await api.post(`${o.target}/upload-video`, fd, {
          signal,
          onUploadProgress: (e) => onSent(e.loaded),
        });
      } catch (err: any) {
        if (signal?.aborted) throw new VideoUploadCancelled();
        throw new VideoUploadError(err?.response ? 'rejected' : 'network', serverMessage(err));
      }
      return 'server';
    }
    if (isStream || !isRetryableStatus(res.status) || attempt >= 3) {
      throw new VideoUploadError(isRetryableStatus(res.status) ? 'network' : 'rejected', `Upload failed (HTTP ${res.status}).`);
    }
    await sleep(RETRY_DELAYS_S[attempt] * 1000, signal);
  }
}

export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0 MB';
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}
