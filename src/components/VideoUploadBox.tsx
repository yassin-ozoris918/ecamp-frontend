import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Check, UploadCloud, RotateCcw, Upload, WifiOff, X } from 'lucide-react';
import {
  ACCEPTED_VIDEO_EXTENSIONS,
  PAUSE,
  VideoUploadCancelled,
  VideoUploadError,
  formatBytes,
  getPendingUpload,
  uploadVideo,
  videoMimeType,
  type UploadProgress,
} from '../lib/videoUpload';

export type VideoUploadStatus = 'idle' | 'uploading' | 'done' | 'error';

export interface VideoUploadState {
  status: VideoUploadStatus;
  progress: UploadProgress | null;
  error: { code: string; detail: string } | null;
}

/** Drives one upload at a time; warns before leaving the page while it runs. */
export function useVideoUpload() {
  const [state, setState] = useState<VideoUploadState>({ status: 'idle', progress: null, error: null });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (state.status !== 'uploading') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [state.status]);

  // Leaving the screen stops the transfer (it can be continued later with the same file).
  useEffect(() => () => abortRef.current?.abort(PAUSE), []);

  const start = useCallback(async (target: string, file: File): Promise<'done' | 'cancelled' | 'error'> => {
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ status: 'uploading', progress: null, error: null });
    try {
      await uploadVideo({
        target,
        file,
        signal: controller.signal,
        onProgress: (progress) => setState((s) => ({ ...s, progress })),
      });
      setState((s) => ({ ...s, status: 'done' }));
      return 'done';
    } catch (err) {
      if (err instanceof VideoUploadCancelled) {
        setState({ status: 'idle', progress: null, error: null });
        return 'cancelled';
      }
      const code = err instanceof VideoUploadError ? err.code : 'server';
      const detail = err instanceof Error ? err.message : String(err);
      setState((s) => ({ ...s, status: 'error', error: { code, detail } }));
      return 'error';
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => abortRef.current?.abort(), []);
  const reset = useCallback(() => setState({ status: 'idle', progress: null, error: null }), []);

  return { state, start, cancel, reset };
}

function useFormatDuration() {
  const { t } = useTranslation();
  return (seconds: number) => {
    const s = Math.max(1, Math.round(seconds));
    if (s >= 3600) return t('videoUpload.time.hm', { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60) });
    if (s >= 60) return t('videoUpload.time.m', { m: Math.ceil(s / 60) });
    return t('videoUpload.time.s', { s });
  };
}

/**
 * File picker + live progress for one video. Purely presentational: the parent owns the file and
 * the upload state (from useVideoUpload) and decides what Cancel / Retry do.
 */
export function VideoUploadBox({
  file,
  onFileChange,
  state,
  onCancel,
  onRetry,
  resumeTarget,
}: {
  file: File | null;
  onFileChange: (file: File | null, error?: string) => void;
  state: VideoUploadState;
  onCancel?: () => void;
  onRetry?: () => void;
  /** API target whose interrupted upload (if any) should be offered for resuming. */
  resumeTarget?: string;
}) {
  const { t } = useTranslation();
  const formatDuration = useFormatDuration();
  const { status, progress, error } = state;
  const busy = status === 'uploading';
  const pending = resumeTarget && !busy && status !== 'done' ? getPendingUpload(resumeTarget) : null;
  const pendingPercent = pending?.offset && pending.fileSize ? Math.floor((pending.offset / pending.fileSize) * 100) : 0;

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!f) return;
    if (!videoMimeType(f)) {
      onFileChange(null, t('videoUpload.errors.bad_type'));
      return;
    }
    if (f.size === 0) {
      onFileChange(null, t('videoUpload.errors.empty'));
      return;
    }
    onFileChange(f);
  };

  const phase = progress?.phase ?? 'starting';
  const phaseText =
    status === 'done'
      ? t('videoUpload.phase.done')
      : phase === 'retrying'
        ? t('videoUpload.phase.retrying', { seconds: progress?.retryIn ?? 1 })
        : phase === 'uploading' && progress?.resumed
          ? t('videoUpload.phase.resumed')
          : t(`videoUpload.phase.${phase}`);

  const barColor =
    status === 'done'
      ? 'linear-gradient(90deg, #22c55e, #16a34a)'
      : status === 'error'
        ? 'linear-gradient(90deg, #f43f5e, #e11d48)'
        : phase === 'offline' || phase === 'retrying'
          ? 'linear-gradient(90deg, #f59e0b, #d97706)'
          : 'linear-gradient(90deg, #06b6d4, #0284c7)';
  const percent = status === 'done' ? 100 : progress?.percent ?? 0;

  const errorText = error
    ? error.code === 'rejected'
      ? t('videoUpload.errors.rejected', { detail: error.detail })
      : t(`videoUpload.errors.${error.code}`, { defaultValue: error.detail })
    : null;
  const canResume = error?.code === 'network' || error?.code === 'server';

  if (!file) {
    return (
      <div className="space-y-2">
        {pending && (
          <p className="text-xs rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 p-2.5">
            {t('videoUpload.resumeHint', { name: pending.fileName, percent: pendingPercent })}
          </p>
        )}
        <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-white/[0.08] p-6 cursor-pointer hover:border-accent-500/40 focus-within:border-accent-500/60 transition-colors">
          <Upload className="w-6 h-6 text-theme-muted" />
          <span className="text-sm text-theme-muted">{t('videoUpload.selectVideo')}</span>
          <span className="text-xs text-theme-muted">{t('videoUpload.formats')}</span>
          <input
            type="file"
            accept={`video/mp4,video/webm,video/quicktime,video/x-matroska,${ACCEPTED_VIDEO_EXTENSIONS}`}
            className="sr-only"
            onChange={pick}
          />
        </label>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-secondary-500/10 border border-secondary-500/20 p-3 flex flex-col gap-2" aria-live="polite">
      <div className="flex items-center gap-2">
        {status === 'done' ? (
          <Check className="w-4 h-4 text-secondary-300 shrink-0" />
        ) : (
          <UploadCloud className="w-4 h-4 text-secondary-300 shrink-0" />
        )}
        <span className="text-sm text-secondary-200 flex-1 truncate" dir="auto" title={file.name}>
          {file.name}
        </span>
        <span className="text-xs text-theme-muted shrink-0 font-mono">{formatBytes(file.size)}</span>
        {status === 'idle' && (
          <button type="button" onClick={() => onFileChange(null)} className="btn-ghost text-xs shrink-0">
            {t('videoUpload.remove')}
          </button>
        )}
      </div>

      {status === 'idle' && <span className="text-xs text-theme-muted">{t('videoUpload.ready')}</span>}

      {status !== 'idle' && (
        <div className="space-y-1.5">
          <div
            className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div
              className="h-full rounded-full transition-all duration-300 ease-out"
              style={{ width: `${percent}%`, background: barColor }}
            />
          </div>

          {status !== 'error' && (
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium flex items-center gap-1.5 text-cyan-700 dark:text-cyan-300 min-w-0">
                {phase === 'offline' && status === 'uploading' && <WifiOff className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{phaseText}</span>
              </span>
              <span className="text-theme-muted font-mono shrink-0">{percent}%</span>
            </div>
          )}

          {status === 'uploading' && progress && progress.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-theme-muted">
              <span dir="ltr">
                {t('videoUpload.sizeOf', { loaded: formatBytes(progress.loaded), total: formatBytes(progress.total) })}
              </span>
              {phase === 'uploading' && progress.speed > 0 && (
                <span>
                  <span dir="ltr">{t('videoUpload.speed', { speed: formatBytes(progress.speed) })}</span>
                  {progress.eta !== null && <> · {t('videoUpload.eta', { time: formatDuration(progress.eta) })}</>}
                </span>
              )}
            </div>
          )}

          {status === 'error' && errorText && (
            <p className="text-xs text-error-300 flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{errorText}</span>
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            {status === 'uploading' && onCancel && (
              <button type="button" onClick={onCancel} className="btn-ghost text-xs">
                <X className="w-3.5 h-3.5" /> {t('videoUpload.cancel')}
              </button>
            )}
            {status === 'error' && onRetry && (
              <button type="button" onClick={onRetry} className="btn-secondary text-xs">
                <RotateCcw className="w-3.5 h-3.5" /> {canResume ? t('videoUpload.resume') : t('videoUpload.retry')}
              </button>
            )}
            {status === 'error' && (
              <button type="button" onClick={() => onFileChange(null)} className="btn-ghost text-xs">
                {t('videoUpload.remove')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
