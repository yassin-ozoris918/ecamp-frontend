import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Check, UploadCloud, Lock, RotateCcw, Search } from 'lucide-react';
import { api } from '../lib/api';
import { Spinner } from './ui';

export type VideoSource = 'CLOUDFLARE' | 'AMAAN';

interface AmaanVideo {
  uid: string;
  title: string;
  description: string | null;
  duration: number;
  status: string;
}

/** Cloudflare (default) or Amaan (encrypted). */
export function VideoSourceToggle({
  value,
  onChange,
  disabled,
}: {
  value: VideoSource;
  onChange: (v: VideoSource) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const option = (v: VideoSource, title: string, hint: string, Icon: typeof Lock) => {
    const active = value === v;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={active}
        disabled={disabled}
        onClick={() => onChange(v)}
        className={`flex-1 min-w-0 rounded-xl border p-3 text-start transition-colors disabled:opacity-60 ${
          active
            ? 'border-accent-500/60 bg-accent-500/10'
            : 'border-white/[0.08] hover:border-white/[0.16]'
        }`}
      >
        <span className="flex items-center gap-1.5 text-sm font-semibold text-theme-text">
          <Icon className="w-4 h-4 shrink-0" />
          {title}
        </span>
        <span className="block text-[11px] text-theme-muted mt-0.5">{hint}</span>
      </button>
    );
  };
  return (
    <div role="radiogroup" aria-label={t('videoUpload.source.label')} className="flex gap-2">
      {option('CLOUDFLARE', t('videoUpload.source.cloudflare'), t('videoUpload.source.cloudflareHint'), UploadCloud)}
      {option('AMAAN', t('videoUpload.source.amaan'), t('videoUpload.source.amaanHint'), Lock)}
    </div>
  );
}

function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

const UID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{5,63}$/;

/** Maps a failed link request to a translated message. */
export function amaanLinkError(t: (k: string, o?: any) => string, err: any): string {
  const code = err?.response?.data?.code;
  if (code && ['AMAAN_BAD_ID', 'AMAAN_NOT_FOUND', 'AMAAN_NOT_READY', 'AMAAN_FAILED', 'AMAAN_NOT_CONFIGURED'].includes(code)) {
    return t(`videoUpload.amaan.errors.${code}`);
  }
  const m = err?.response?.data?.message;
  const detail = Array.isArray(m) ? m.join(', ') : typeof m === 'string' ? m : err?.message || '';
  return t('videoUpload.amaan.errors.generic', { detail });
}

/**
 * Lists the ready videos in the Amaan account (newest first, as Amaan returns them) so an admin can pick
 * one, or paste an id. `value` is the chosen uid.
 */
export function AmaanVideoPicker({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (uid: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [videos, setVideos] = useState<AmaanVideo[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [pasted, setPasted] = useState('');

  const loadPage = useCallback(
    async (next: number) => {
      setLoading(true);
      setError(null);
      try {
        const { data } = await api.get('/amaan/videos', { params: { page: next, status: 'completed' } });
        setVideos((prev) => {
          const seen = new Set(prev.map((v) => v.uid));
          return [...(next === 1 ? [] : prev), ...(data.results as AmaanVideo[]).filter((v) => next === 1 || !seen.has(v.uid))];
        });
        setPage(next);
        setHasMore(Boolean(data.hasMore));
      } catch (err: any) {
        if (err?.response?.data?.code === 'AMAAN_NOT_CONFIGURED') setConfigured(false);
        else {
          const m = err?.response?.data?.message;
          setError(t('videoUpload.amaan.loadFailed', { detail: typeof m === 'string' ? m : err?.message || '' }));
        }
      } finally {
        setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    let alive = true;
    api
      .get('/amaan/status')
      .then(({ data }) => {
        if (!alive) return;
        setConfigured(Boolean(data?.configured));
        if (data?.configured) loadPage(1);
      })
      .catch(() => alive && setConfigured(true) /* let the list call report the real error */);
    return () => {
      alive = false;
    };
  }, [loadPage]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? videos.filter((v) => v.title.toLowerCase().includes(q) || v.uid.toLowerCase().includes(q)) : videos;
  }, [videos, query]);

  if (configured === false) {
    return (
      <p className="text-sm rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 p-3 flex gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{t('videoUpload.amaan.notConfigured')}</span>
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-theme-muted">{t('videoUpload.amaan.hint')}</p>

      <div className="relative">
        <Search className="w-4 h-4 text-theme-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
        <input
          dir="auto"
          className="input ps-9"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('videoUpload.amaan.search')}
          aria-label={t('videoUpload.amaan.search')}
          disabled={disabled}
        />
      </div>

      <div className="rounded-xl border border-white/[0.08] max-h-56 overflow-y-auto scrollbar-thin" role="listbox" aria-label={t('videoUpload.source.amaan')}>
        {configured === null || (loading && videos.length === 0) ? (
          <div className="flex items-center justify-center gap-2 p-4 text-xs text-theme-muted">
            <Spinner className="w-4 h-4" /> {t('videoUpload.amaan.loading')}
          </div>
        ) : error && videos.length === 0 ? (
          <div className="p-3 text-xs text-error-300 flex items-start justify-between gap-2">
            <span>{error}</span>
            <button type="button" className="btn-ghost text-xs shrink-0" onClick={() => loadPage(1)}>
              <RotateCcw className="w-3.5 h-3.5" /> {t('videoUpload.amaan.retry')}
            </button>
          </div>
        ) : videos.length === 0 ? (
          <p className="p-3 text-xs text-theme-muted">{t('videoUpload.amaan.empty')}</p>
        ) : (
          <>
            {shown.length === 0 && <p className="p-3 text-xs text-theme-muted">{t('videoUpload.amaan.noMatch')}</p>}
            {shown.map((v) => {
              const selected = v.uid === value;
              return (
                <button
                  key={v.uid}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  disabled={disabled}
                  onClick={() => {
                    setPasted('');
                    onChange(v.uid);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-start border-b border-white/[0.04] last:border-b-0 transition-colors ${
                    selected ? 'bg-accent-500/10' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-theme-text truncate" dir="auto">
                      {v.title || v.uid}
                    </span>
                    <span className="block text-[10px] text-theme-muted font-mono truncate" dir="ltr">
                      {v.uid}
                    </span>
                  </span>
                  <span className="text-xs text-theme-muted font-mono shrink-0" dir="ltr">
                    {formatDuration(v.duration)}
                  </span>
                  {selected && <Check className="w-4 h-4 text-accent-400 shrink-0" aria-label={t('videoUpload.amaan.selected')} />}
                </button>
              );
            })}
            {hasMore && (
              <div className="p-2 text-center">
                <button type="button" className="btn-ghost text-xs" disabled={loading || disabled} onClick={() => loadPage(page + 1)}>
                  {loading ? <Spinner className="w-3.5 h-3.5" /> : null} {t('videoUpload.amaan.loadMore')}
                </button>
              </div>
            )}
            {error && videos.length > 0 && <p className="p-2 text-xs text-error-300">{error}</p>}
          </>
        )}
      </div>

      <label className="block">
        <span className="text-xs text-theme-muted">{t('videoUpload.amaan.pasteLabel')}</span>
        <input
          dir="ltr"
          className="input mt-1 font-mono text-xs"
          value={pasted}
          placeholder={t('videoUpload.amaan.pastePlaceholder')}
          disabled={disabled}
          onChange={(e) => {
            const v = e.target.value;
            setPasted(v);
            const id = v.trim();
            onChange(UID_RE.test(id) ? id : '');
          }}
        />
      </label>
    </div>
  );
}
