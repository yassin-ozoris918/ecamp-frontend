import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Lock,
  PlayCircle,
  FileQuestion,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  AlertCircle,
  Paperclip,
  Maximize,
  Minimize,
  Gauge,
  ExternalLink,
  Eye,
  EyeOff,
  Download,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import { mountWatermark, viewerCode, type TamperKind } from '../lib/watermark';
import { codeErrorLine } from '../lib/codeErrors';
import { SecureFileViewer } from './SecureFileViewer';
import { Link, useRouter } from '../lib/router';
import type {
  Course,
  Lecture,
  LectureItem,
  PlaylistItem,
} from '../lib/types';
import { Badge, ProgressBar, Spinner } from './ui';
import { InteractiveQuizClient } from './InteractiveQuizClient';
import { useTranslation } from 'react-i18next';

// Minimal type matching official documented API methods
interface AmaanPlayerInstance {
  addEventListener(event: string, callback: (data?: any) => void): void;
  removeEventListener(event: string, callback: (data?: any) => void): void;
  pause?(): void;
}

/** Amaan player host; overridable only at build time for local testing against a stand-in. */
const AMAAN_ORIGIN = (import.meta.env.VITE_AMAAN_PLAYER_ORIGIN as string | undefined) || 'https://api.amaaan.net';

interface AmaanPlayerStatic {
  getInstance(iframe: HTMLIFrameElement): AmaanPlayerInstance;
}

declare global {
  interface Window {
    AmaanPlayer?: AmaanPlayerStatic;
    Stream?: (iframe: HTMLIFrameElement) => any;
  }
}


export function LecturePlaylist({ lectureId }: { lectureId: string }) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const { navigate } = useRouter();

  const [course, setCourse] = useState<Course | null>(null);
  const [chapterTitle, setChapterTitle] = useState<string | null>(null);
  const [lecture, setLecture] = useState<Lecture | null>(null);
  const [allLectures, setAllLectures] = useState<Lecture[]>([]);
  const [items, setItems] = useState<LectureItem[]>([]);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const activeOrderIndexRef = useRef<number | null>(null);
  const [allowedActiveId, setAllowedActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFullyLocked, setIsFullyLocked] = useState(false);
  const [isStarted, setIsStarted] = useState(true);
  const [code, setCode] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);

  // Countdown timer for time-limited courses
  const [timeLeftMs, setTimeLeftMs] = useState<number | null>(null);
  const [isTimerPaused, setIsTimerPaused] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!profile) return;
    if (!silent) {
      setLoading(true);
      setError(null);
    }

    try {
      const { data } = await api.get(`/progress/playlist/${lectureId}`);
      
      if (!data || typeof data !== 'object' || 'statusCode' in data) {
        if (!silent) setError(data?.message || t('common.error'));
        if (!silent) setLoading(false);
        return;
      }

      setLecture(data.lecture || null);
      setCourse(data.course || null);
      setChapterTitle(typeof data.chapterTitle === 'string' ? data.chapterTitle : null);
      setAllLectures(Array.isArray(data.allLectures) ? data.allLectures : []);
      const playlistData = Array.isArray(data.playlist) ? data.playlist : [];
      setItems(playlistData);
      setIsFullyLocked((prev) => {
        const nextLocked = data.isLocked ?? false;
        if (nextLocked && !prev && document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
        return nextLocked;
      });
      setIsStarted(data.isStarted ?? true);
      
      const compIds = new Set<string>();
      for (const p of playlistData) {
        if (p.isCompleted) compIds.add(p.id);
      }
      setCompletedIds(compIds);

      setActiveItemId((current) => {
        if (current) {
          const currentOrder = activeOrderIndexRef.current;
          const exactMatch = playlistData.find((p: PlaylistItem) => p.id === current);
          if (exactMatch) return exactMatch.id;
          const sameOrder = currentOrder !== null ? playlistData.find((p: PlaylistItem) => p.orderIndex === currentOrder) : null;
          if (sameOrder) return sameOrder.id;
        }
        const firstUnlocked = playlistData.find((p: PlaylistItem) => !p.isLocked && !p.isCompleted && !p.isExhausted && !p.isViewExhausted);
        return firstUnlocked?.id ?? playlistData[0]?.id ?? null;
      });

      const expiration = data.expiresAt || data.access_expires_at;
      if (expiration) {
        const expires = new Date(expiration).getTime();
        const remaining = expires - Date.now();
        setTimeLeftMs(remaining > 0 ? remaining : 0);
      } else {
        setTimeLeftMs(null);
      }
    } catch (err: unknown) {
      const res = (err as any)?.response?.data;
      // The lecture was hidden (unpublished): leave the player even during the silent 15s re-check.
      if (res?.code === 'LECTURE_UNPUBLISHED') {
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        setError(t('player.unpublished'));
      } else if (!silent) setError(res?.message || 'Failed to load lecture playlist.');
    }

    if (!silent) setLoading(false);
  }, [profile, lectureId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Re-verify access every 15s so relocked courses immediately kick active viewers out of the player
  useEffect(() => {
    if (isFullyLocked || !isStarted) return;
    const accessPoll = setInterval(() => {
      loadData(true);
    }, 15000);
    return () => clearInterval(accessPoll);
  }, [isFullyLocked, isStarted, loadData]);

  // Countdown ticker
  useEffect(() => {
    if (timeLeftMs === null || isTimerPaused) return;
    if (timeLeftMs <= 0) {
      setError(t('playlist.expired'));
      return;
    }
    const timer = setInterval(() => {
      setTimeLeftMs((prev) => (prev === null ? null : Math.max(0, prev - 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeftMs, isTimerPaused]);

  const playlist = items; // From backend
  const activeItem = useMemo(
    () => playlist.find((p: PlaylistItem) => p.id === activeItemId) ?? null,
    [playlist, activeItemId],
  );

  useEffect(() => {
    if (activeItem) {
      activeOrderIndexRef.current = activeItem.orderIndex;
    }
  }, [activeItem]);

  useEffect(() => {
    if (activeItem) {
      if (!activeItem.isViewExhausted) {
        setAllowedActiveId(activeItem.id);
      } else {
        setAllowedActiveId(prev => (prev !== activeItem.id ? null : prev));
      }
    }
  }, [activeItem?.id, activeItem?.isViewExhausted]);

  const { prevLecture, nextLecture } = useMemo(() => {
    const currentLecIndex = allLectures.findIndex((l) => l.id === lectureId);
    return {
      prevLecture: currentLecIndex > 0 ? allLectures[currentLecIndex - 1] : null,
      nextLecture:
        currentLecIndex >= 0 && currentLecIndex < allLectures.length - 1
          ? allLectures[currentLecIndex + 1]
          : null,
    };
  }, [allLectures, lectureId]);

  const markSessionComplete = useCallback(async (itemId: string) => {
    if (!profile) return;
    try {
      await api.post(`/progress/session/${itemId}/complete`);
      setCompletedIds((prev) => {
        const next = new Set(prev);
        next.add(itemId);
        return next;
      });
      await loadData(true);
    } catch (e) {
      console.error(e);
    }
  }, [profile, loadData]);

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || !profile) return;
    setCodeBusy(true);
    setError(null);
    try {
      await api.post('/activation-codes/redeem', { 
        code: code.trim(), 
        targetId: lecture?.id,
        targetType: 'LECTURE'
      });
      setCode('');
      await loadData();
    } catch (e: unknown) {
      setError(codeErrorLine(t, e));
    }
    setCodeBusy(false);
  }

  async function handleStartLecture() {
    if (!profile || !lecture) return;
    try {
      await api.post(`/lectures/${lecture.id}/start-access`);
      await loadData();
    } catch (e: unknown) {
      setError((e as any)?.response?.data?.message || 'Failed to start lecture.');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner className="w-8 h-8 text-accent-400" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <div className="w-16 h-16 mx-auto rounded-full bg-error-500/15 flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8 text-error-300" />
        </div>
        <p className="text-xl font-display font-bold text-theme-text">{error}</p>
        <Link to="/dashboard" className="btn-secondary mt-6">
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          {t('courseView.backToDashboard')}
        </Link>
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      {/* Header */}
      <div className="mb-6">
        {/* Breadcrumb: course › chapter */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-theme-muted mb-3 min-w-0">
          <Link
            to={course?.id ? `/course/${course.id}` : '/dashboard'}
            className="inline-flex items-center gap-1.5 hover:text-theme-text shrink-0"
            aria-label={t('playlist.backToCourse')}
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span dir="auto" className="truncate max-w-[14rem] sm:max-w-xs font-medium">{course?.title ?? t('playlist.backToCourse')}</span>
          </Link>
          {chapterTitle && (
            <>
              <ChevronRight className="w-3.5 h-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
              <span dir="auto" className="truncate">{chapterTitle}</span>
            </>
          )}
        </nav>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 dir="auto" className="text-2xl sm:text-3xl font-display font-bold text-theme-text">{lecture?.title}</h1>
          </div>
          {timeLeftMs !== null && (
            <CountdownPill 
              ms={timeLeftMs} 
              warningHours={lecture?.warningHours ?? 0} 
              warningMinutes={lecture?.warningMinutes ?? 0} 
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main player area */}
        <div className="lg:col-span-2 space-y-6">
          {isFullyLocked ? (
            <div className="glass rounded-2xl p-8 sm:p-12 text-center animate-scale-in border-warning-500/20">
              <div className="w-20 h-20 mx-auto rounded-full bg-warning-500/10 flex items-center justify-center text-warning-700 dark:text-warning-300 mb-6">
                <Lock className="w-10 h-10" />
              </div>
              <h2 className="text-2xl font-display font-bold text-theme-text mb-2">{t('playlist.lockedTitle')}</h2>
              <p className="text-theme-muted mb-8 max-w-md mx-auto">
                {t('playlist.lockedDesc')}
              </p>
              
              <form onSubmit={handleRedeem} className="max-w-sm mx-auto">
                <div className="flex flex-col gap-3">
                  <input dir="auto"
                    type="text"
                    value={code}
                    onChange={e => setCode(e.target.value)}
                    placeholder={t('courseView.codePlaceholder')}
                    className="input text-center text-lg tracking-wider font-mono"
                    required
                  />
                  <button type="submit" disabled={codeBusy || !code.trim()} className="btn-primary w-full justify-center">
                    {codeBusy ? t('courseView.redeeming') : t('playlist.unlockBtn')}
                  </button>
                </div>
              </form>
            </div>
          ) : !isStarted ? (
            <div className="glass rounded-2xl p-8 sm:p-12 text-center animate-scale-in border-accent-500/20">
              <div className="w-20 h-20 mx-auto rounded-full bg-accent-500/10 flex items-center justify-center text-accent-400 mb-6">
                <PlayCircle className="w-10 h-10" />
              </div>
              <h2 className="text-2xl font-display font-bold text-theme-text mb-2">Lecture Ready</h2>
              <p className="text-theme-muted mb-8 max-w-md mx-auto">
                You have access to this lecture. Click the button below to start your access timer and begin watching.
              </p>
              
              <button onClick={handleStartLecture} className="btn-primary mx-auto">
                <PlayCircle className="w-5 h-5 mr-2" />
                Start Lecture Now
              </button>
            </div>
          ) : activeItem ? (
            activeItem.type === 'SESSION' ? (
              activeItem.isViewExhausted && activeItem.id !== allowedActiveId ? (
                // View limit reached for this session
                <div className="glass rounded-2xl p-8 sm:p-12 text-center animate-scale-in border-error-500/20">
                  <div className="w-20 h-20 mx-auto rounded-full bg-error-500/10 flex items-center justify-center text-error-400 mb-6">
                    <EyeOff className="w-10 h-10" />
                  </div>
                  <h2 className="text-2xl font-display font-bold text-theme-text mb-2">
                    {t('viewLimit.exhaustedTitle')}
                  </h2>
                  <p className="text-theme-muted mb-2 max-w-md mx-auto">
                    {t('viewLimit.exhaustedDesc', { count: activeItem.maxViews ?? 0 })} <strong>{activeItem.title}</strong>
                  </p>
                  <p className="text-xs text-theme-muted max-w-md mx-auto">
                    {t('viewLimit.exhaustedHint')}
                  </p>
                </div>
              ) : (
                <VideoPlayer
                  key={activeItem.orderIndex}
                  item={activeItem}
                  onComplete={() => markSessionComplete(activeItem.id)}
                  isCompleted={activeItem.isCompleted}
                  onViewConsumed={() => loadData(true)}
                />
              )
            ) : activeItem.type === 'QUIZ' ? (
              <InteractiveQuizClient
                lectureId={lectureId}
                quiz={playlist.find(p => p.id === activeItem.id)!}
                onComplete={() => loadData(true)}
                onPauseTimer={() => setIsTimerPaused(true)}
                onResumeTimer={() => setIsTimerPaused(false)}
              />
            ) : null
          ) : (
            <div className="glass rounded-2xl p-10 text-center">
              <p className="text-theme-muted">No content in this lecture yet.</p>
            </div>
          )}

          {/* Always show lecture attachments below the main content area */}
          {!isFullyLocked && (
            <LectureAttachments lectureId={lectureId} />
          )}

          {/* Item description */}
          {activeItem?.description && (
            <div className="glass rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-theme-muted uppercase tracking-wide mb-2">{t('playlist.aboutLesson')}</h3>
              <p className="text-theme-muted leading-relaxed">{activeItem.description}</p>
            </div>
          )}

          {/* Lecture navigation */}
          <div className="flex items-center justify-between gap-3">
            {prevLecture ? (
              <button
                onClick={() => navigate(`/lecture/${prevLecture.id}`)}
                className="btn-secondary"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="truncate max-w-[8rem]">{prevLecture.title}</span>
              </button>
            ) : <div />}
            {nextLecture ? (
              <button
                onClick={() => navigate(`/lecture/${nextLecture.id}`)}
                className="btn-primary"
              >
                <span className="truncate max-w-[8rem]">{nextLecture.title}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : <div />}
          </div>
        </div>

        {/* Playlist sidebar */}
        <div className="lg:col-span-1">
          <div className="glass rounded-2xl overflow-hidden lg:sticky lg:top-6">
            <div className="p-4 border-b border-theme-border">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-theme-text">{t('playlist.playlist')}</h3>
                <Badge variant="accent">
                  {completedIds.size}/{items.length}
                </Badge>
              </div>
              <ProgressBar value={completedIds.size} max={Math.max(1, items.length)} className="mt-3" />
            </div>
            <div className="max-h-[70vh] overflow-y-auto scrollbar-thin divide-y divide-white/[0.04]">
              {playlist.map((entry: PlaylistItem, idx: number) => (
                <button
                  key={entry.orderIndex}
                  disabled={entry.isLocked}
                  onClick={() => {
                    if (entry.isLocked) return;
                    setActiveItemId(entry.id);
                  }}
                  className={`w-full text-start p-4 flex items-start gap-3 transition-colors ${
                    entry.isLocked
                      ? 'opacity-50 cursor-not-allowed'
                      : entry.isViewExhausted
                        ? 'opacity-60 cursor-pointer hover:bg-theme-card'
                        : activeItemId === entry.id
                          ? 'bg-accent-500/10'
                          : 'hover:bg-theme-card'
                  }`}
                >
                  <div className="shrink-0 mt-0.5">
                    {entry.isLocked ? (
                      <div className="w-8 h-8 rounded-lg bg-theme-card flex items-center justify-center text-theme-muted">
                        <Lock className="w-4 h-4" />
                      </div>
                    ) : entry.isCompleted ? (
                      <div className="w-8 h-8 rounded-lg bg-secondary-500/15 flex items-center justify-center text-secondary-700 dark:text-secondary-300">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                    ) : entry.isViewExhausted ? (
                      <div className="w-8 h-8 rounded-lg bg-error-500/15 flex items-center justify-center text-error-400">
                        <EyeOff className="w-4 h-4" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-accent-500/10 flex items-center justify-center text-accent-700 dark:text-accent-300">
                        {idx + 1}
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <ItemIcon type={entry.type} className="w-3.5 h-3.5 text-theme-muted" />
                      <span className="text-[10px] uppercase tracking-wider text-theme-muted">
                        {t(`playlist.itemType.${entry.type}`, entry.type)}
                      </span>
                    </div>
                    <p className={`text-sm font-medium mt-0.5 truncate ${
                      activeItemId === entry.id ? 'text-accent-200' : 'text-theme-muted'
                    }`}>
                      {entry.title}
                    </p>
                    {entry.type === 'SESSION' && entry.maxViews != null && (
                      <p className={`text-xs mt-0.5 flex items-center gap-1 ${
                        entry.isViewExhausted ? 'text-error-400' : 'text-theme-muted'
                      }`}>
                        <Eye className="w-3 h-3" />
                        {t('viewLimit.views', { used: entry.usedViews ?? 0, max: entry.maxViews })}
                      </p>
                    )}
                    {!!entry.duration && (
                      <p className="text-xs text-theme-muted mt-0.5 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDuration(entry.duration)}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}


function ItemIcon({ type, className }: { type: string; className?: string }) {
  if (type === 'QUIZ') return <FileQuestion className={className} />;
  return <PlayCircle className={className} />;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function CountdownPill({ ms, warningHours, warningMinutes }: { ms: number, warningHours: number, warningMinutes: number }) {
  const { t } = useTranslation();
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  const expired = ms <= 0;
  const warningMs = (warningHours * 3600000) + (warningMinutes * 60000);
  const isCritical = ms <= warningMs;
  return (
    <div className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border ${
      expired
        ? 'bg-error-500/10 border-error-500/30 text-error-200'
        : isCritical
          ? 'bg-warning-500/10 border-warning-500/30 text-warning-200'
          : 'bg-theme-card border-theme-border text-theme-muted'
    }`} title={t('time.accessEndsIn')}>
      <Clock className="w-4 h-4" />
      {!expired && <span className="text-xs">{t('time.accessEndsIn')}</span>}
      {!expired && days > 0 && (
        <span className="font-mono text-sm font-semibold">{days} {t('time.dayShort')}</span>
      )}
      <span className="font-mono text-sm font-semibold" dir="ltr">
        {expired ? t('playlist.expired') : `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`}
      </span>
    </div>
  );
}

/**
 * Mounts the protected watermark into the player box (see lib/watermark.ts) for as long as it is on screen.
 * `onTamper` is read through a ref so the layer isn't rebuilt on every render.
 */
function useVideoWatermark(containerRef: React.RefObject<HTMLDivElement>, onTamper: (kind: TamperKind) => void) {
  const { profile } = useAuth();
  const onTamperRef = useRef(onTamper);
  onTamperRef.current = onTamper;
  const userId = profile?.id;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !userId) return;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    return mountWatermark(el, { code: viewerCode(userId), stamp, onTamper: (k) => onTamperRef.current(k) });
  }, [containerRef, userId]);
}

type StreamTokenResponse =
  | { provider?: undefined; playbackUrl: string }
  | { provider: 'AMAAN'; otp: string; playbackInfo: string };

// --- Video Player ---
function VideoPlayer({
  item,
  onComplete,
  isCompleted,
  onViewConsumed,
}: {
  item: LectureItem;
  onComplete: () => void | Promise<void>;
  isCompleted: boolean;
  /** Called after a view is successfully consumed (to reload playlist state) */
  onViewConsumed?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const { t } = useTranslation();

  const completedRef = useRef(isCompleted);
  const [showComplete, setShowComplete] = useState(false);
  
  const [streamData, setStreamData] = useState<StreamTokenResponse | null>(null);
  const [loadingToken, setLoadingToken] = useState(true);
  const [amaanError, setAmaanError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const cfIframeRef = useRef<HTMLIFrameElement>(null);
  const cfPlayerRef = useRef<any>(null);
  const playerInstanceRef = useRef<any>(null);

  // View-limit tracking
  const playbackSessionIdRef = useRef<string | null>(null);
  const accumulatedPlaySecondsRef = useRef(0);
  const viewConsumedRef = useRef(false);
  const lastTimeRef = useRef<number | null>(null);
  const VIEW_THRESHOLD_SECONDS = 10;

  const [isCompleting, setIsCompleting] = useState(false);

  // One device streaming at a time: when this account starts playing in another browser, stop here.
  const [playingElsewhere, setPlayingElsewhere] = useState(false);
  const [streamReloadKey, setStreamReloadKey] = useState(0);

  // Watermark protection: if someone hides or removes it, stop the video and tell the admins (once per video).
  const [protectionStopped, setProtectionStopped] = useState(false);
  const tamperReportedRef = useRef(false);
  useVideoWatermark(containerRef, (kind) => {
    try {
      videoRef.current?.pause();
    } catch {
      /* not a native video */
    }
    try {
      cfPlayerRef.current?.pause?.();
      playerInstanceRef.current?.pause?.();
    } catch {
      /* player not ready */
    }
    setStreamData(null);
    setProtectionStopped(true);
    if (!tamperReportedRef.current) {
      tamperReportedRef.current = true;
      api.post(`/lectures/sessions/${item.id}/protection-event`, { playbackSessionId: playbackSessionIdRef.current, kind }).catch(() => {});
    }
  });

  const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const currentIndex = speeds.indexOf(playbackSpeed);
    const nextIndex = (currentIndex + 1) % speeds.length;
    const nextSpeed = speeds[nextIndex];
    setPlaybackSpeed(nextSpeed);
    if (videoRef.current) {
      videoRef.current.playbackRate = nextSpeed;
    }
    if (cfPlayerRef.current) {
      try {
        cfPlayerRef.current.playbackRate = nextSpeed;
      } catch {
        // Ignore if player is not ready yet
      }
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    const elem = containerRef.current as any;
    if (!elem) return;

    if (!document.fullscreenElement) {
      if (elem.requestFullscreen) {
        await elem.requestFullscreen().catch((err: any) => console.error(err));
      } else if (elem.webkitRequestFullscreen) {
        await elem.webkitRequestFullscreen();
      } else if (elem.msRequestFullscreen) {
        await elem.msRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        await document.exitFullscreen().catch((err: any) => console.error(err));
      } else if ((document as any).webkitExitFullscreen) {
        await (document as any).webkitExitFullscreen();
      }
    }
  };

  const hasVideo = !!item.video_url;

  useEffect(() => {
    let mounted = true;
    if (!hasVideo) {
      setLoadingToken(false);
      return;
    }
    setLoadingToken(true);
    setAmaanError(null);
    setStreamData(null);
    
    setPlayingElsewhere(false);
    api.get(`/lectures/sessions/${item.id}/stream-token`)
      .then((res) => {
        if (!mounted || tamperReportedRef.current) return;
        const data = res.data;
        // Reset view tracking for this new stream session
        accumulatedPlaySecondsRef.current = 0;
        viewConsumedRef.current = false;
        lastTimeRef.current = null;
        playbackSessionIdRef.current = data.playbackSessionId ?? null;

        if (data.provider === 'AMAAN') {
          setStreamData({
            provider: 'AMAAN',
            otp: data.otp,
            playbackInfo: data.playbackInfo,
          });
        } else {
          let url = data.playbackUrl;
          if (url && url.startsWith('/')) {
            url = `${api.defaults.baseURL?.replace(/\/+$/, '') || 'http://localhost:3000'}${url}`;
          }
          setStreamData({ playbackUrl: url });
        }
      })
      .catch((err) => {
        if (mounted) console.error('Failed to get stream token', err);
      })
      .finally(() => {
        if (mounted) setLoadingToken(false);
      });

    return () => {
      mounted = false;
      playerInstanceRef.current = null;
    };
  }, [item.id, hasVideo, streamReloadKey]);

  // Check in every 30 s while a video is loaded; stop if the account is now playing elsewhere.
  useEffect(() => {
    if (!streamData || playingElsewhere) return;
    let stopped = false;
    const check = async () => {
      const psId = playbackSessionIdRef.current;
      if (!psId || psId === 'instructor-bypass') return;
      try {
        const { data } = await api.post(`/lectures/sessions/${item.id}/heartbeat`, { playbackSessionId: psId });
        if (!stopped && data && data.active === false) {
          videoRef.current?.pause();
          setStreamData(null);
          setPlayingElsewhere(true);
        }
      } catch {
        /* network hiccup: try again next time */
      }
    };
    const timer = setInterval(check, 30_000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [streamData, playingElsewhere, item.id]);

  useEffect(() => {
    if (streamData?.provider !== 'AMAAN' || !iframeRef.current) return;
    
    let mounted = true;
    let playerInstance: AmaanPlayerInstance | null = null;
    let handleInit: (() => void) | null = null;
    let handleError: (() => void) | null = null;
    let handleEnded: (() => void) | null = null;
    let handleAmaanTime: ((data?: any) => void) | null = null;

    const loadAmaanPlayer = async () => {
      if (!window.AmaanPlayer) {
        // Load the script
        const scriptId = 'amaan-player-script';
        let script = document.getElementById(scriptId) as HTMLScriptElement;
        
        if (!script) {
          script = document.createElement('script');
          script.id = scriptId;
          script.src = `${AMAAN_ORIGIN}/static/main/js/amaan-player.min.js`;
          document.head.appendChild(script);
        }

        await new Promise<void>((resolve, reject) => {
          if (window.AmaanPlayer) {
            resolve();
          } else {
            script.addEventListener('load', () => resolve());
            script.addEventListener('error', () => reject(new Error('Failed to load Amaan player')));
          }
        });
      }

      if (!mounted || !iframeRef.current) return;

      try {
        const AmaanPlayerStatic = window.AmaanPlayer!;
        playerInstance = AmaanPlayerStatic.getInstance(iframeRef.current);
        playerInstanceRef.current = playerInstance;

        handleInit = () => {
          if (!mounted) return;
          console.log('Amaan player initialized');
        };

        handleError = () => {
          if (!mounted) return;
          setAmaanError(t('player.securePlayFailed'));
        };

        // View limit: count real playback time (same 10-second rule as the other players).
        handleAmaanTime = (data?: any) => {
          if (!mounted) return;
          const now = Number(data?.currentTime ?? data?.data?.currentTime);
          if (!Number.isFinite(now)) return;
          const prev = lastTimeRef.current;
          lastTimeRef.current = now;
          if (prev === null) return;
          const delta = now - prev;
          if (delta > 0 && delta <= 2) {
            accumulatedPlaySecondsRef.current += delta;
            if (!viewConsumedRef.current && accumulatedPlaySecondsRef.current >= VIEW_THRESHOLD_SECONDS) {
              handleConsumeView();
            }
          }
        };

        handleEnded = () => {
          if (!mounted) return;
          handleMarkComplete();
        };

        playerInstance.addEventListener('init', handleInit);
        playerInstance.addEventListener('error', handleError);
        playerInstance.addEventListener('ended', handleEnded);
        playerInstance.addEventListener('timeupdate', handleAmaanTime);
      } catch (err) {
        console.error('Amaan initialization error', err);
        if (mounted) setAmaanError(t('player.secureLoadFailed'));
      }
    };

    loadAmaanPlayer().catch(() => {
      if (mounted) setAmaanError(t('player.secureLoadFailed'));
    });

    return () => {
      mounted = false;
      if (playerInstance) {
        if (handleInit) playerInstance.removeEventListener('init', handleInit);
        if (handleError) playerInstance.removeEventListener('error', handleError);
        if (handleEnded) playerInstance.removeEventListener('ended', handleEnded);
        if (handleAmaanTime) playerInstance.removeEventListener('timeupdate', handleAmaanTime);
      }
    };
  }, [streamData]);

  // Cloudflare Stream Player SDK integration for view-limit tracking, speed control, and auto-completion
  useEffect(() => {
    if (
      !streamData ||
      streamData.provider === 'AMAAN' ||
      (!streamData.playbackUrl.includes('cloudflarestream.com') &&
        !streamData.playbackUrl.includes('videodelivery.net')) ||
      !cfIframeRef.current
    ) {
      cfPlayerRef.current = null;
      return;
    }

    let mounted = true;
    let cfPlayer: any = null;

    const handleCfTimeUpdate = () => {
      if (!mounted || !cfPlayer || cfPlayer.paused || cfPlayer.ended) return;
      const now = Number(cfPlayer.currentTime || 0);
      const prev = lastTimeRef.current;
      lastTimeRef.current = now;

      if (prev !== null) {
        const delta = now - prev;
        if (delta > 0 && delta <= 2) {
          accumulatedPlaySecondsRef.current += delta;
          if (
            !viewConsumedRef.current &&
            accumulatedPlaySecondsRef.current >= VIEW_THRESHOLD_SECONDS
          ) {
            handleConsumeView();
          }
        }
      }
    };

    const handleCfEnded = () => {
      if (!mounted) return;
      handleMarkComplete();
    };

    const initCloudflarePlayer = async () => {
      if (!window.Stream) {
        const scriptId = 'cf-stream-sdk-script';
        let script = document.getElementById(scriptId) as HTMLScriptElement | null;
        if (!script) {
          script = document.createElement('script');
          script.id = scriptId;
          script.src = 'https://embed.cloudflarestream.com/embed/sdk.latest.js';
          script.async = true;
          document.head.appendChild(script);
        }
        await new Promise<void>((resolve, reject) => {
          if (window.Stream) {
            resolve();
          } else {
            script!.addEventListener('load', () => resolve());
            script!.addEventListener('error', () =>
              reject(new Error('Failed to load Cloudflare Stream SDK')),
            );
          }
        });
      }

      if (!mounted || !cfIframeRef.current || !window.Stream) return;

      try {
        cfPlayer = window.Stream(cfIframeRef.current);
        cfPlayerRef.current = cfPlayer;
        cfPlayer.playbackRate = playbackSpeed;
        cfPlayer.addEventListener('timeupdate', handleCfTimeUpdate);
        cfPlayer.addEventListener('ended', handleCfEnded);
      } catch (err) {
        console.warn('Cloudflare Stream SDK attach warning:', err);
      }
    };

    initCloudflarePlayer().catch((err) => {
      console.warn('Could not load Cloudflare Stream SDK:', err);
    });

    return () => {
      mounted = false;
      if (cfPlayer) {
        try {
          cfPlayer.removeEventListener('timeupdate', handleCfTimeUpdate);
          cfPlayer.removeEventListener('ended', handleCfEnded);
        } catch {
          // Ignore cleanup errors
        }
      }
      cfPlayerRef.current = null;
    };
  }, [streamData]);

  async function handleMarkComplete() {
    if (completedRef.current || isCompleting) return;
    setIsCompleting(true);
    try {
      await onComplete();
      completedRef.current = true;
      setShowComplete(true);
      setTimeout(() => setShowComplete(false), 2500);
    } catch (e) {
      console.error(e);
      // Let it be retried by the user if it fails
    } finally {
      setIsCompleting(false);
    }
  }

  /**
   * Consumes one view idempotently when the 10-second threshold is reached.
   * Safe to call multiple times — the backend enforces exactly-once semantics
   * per playbackSessionId.
   */
  async function handleConsumeView() {
    if (viewConsumedRef.current) return; // already consumed for this stream session
    const psId = playbackSessionIdRef.current;
    if (!psId) return; // unlimited (no token issued) or no video
    viewConsumedRef.current = true; // optimistic — prevent race from rapid calls
    try {
      await api.post(`/lectures/sessions/${item.id}/consume-view`, { playbackSessionId: psId });
      onViewConsumed?.();
    } catch (e) {
      // If it fails (e.g. network blip), reset so it can retry next tick
      viewConsumedRef.current = false;
      console.warn('Failed to record view, will retry:', e);
    }
  }

  /**
   * Called on every `timeupdate` event from the native <video> element.
   * Accumulates actual playback time (skips seeks / pauses).
   * Fires view consumption at VIEW_THRESHOLD_SECONDS of cumulative play.
   */
  function handleTimeUpdate() {
    const video = videoRef.current;
    if (!video || video.paused || video.ended) return;

    const now = video.currentTime;
    const prev = lastTimeRef.current;
    lastTimeRef.current = now;

    if (prev !== null) {
      const delta = now - prev;
      // Only count forward progress ≤ 2s (ignores large seeks)
      if (delta > 0 && delta <= 2) {
        accumulatedPlaySecondsRef.current += delta;
        if (
          !viewConsumedRef.current &&
          accumulatedPlaySecondsRef.current >= VIEW_THRESHOLD_SECONDS
        ) {
          handleConsumeView();
        }
      }
    }
  }

  if (!item.video_url) {
    return (
      <div className="glass rounded-2xl p-10 text-center">
        <PlayCircle className="w-10 h-10 mx-auto text-neutral-600 mb-3" />
        <p className="text-theme-muted">Video not available yet for this session.</p>
        {!completedRef.current && (
          <button onClick={handleMarkComplete} className="btn-secondary mt-4">
            {t('playlist.markComplete')}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="glass rounded-2xl overflow-hidden relative" onContextMenu={(e) => e.preventDefault()}>
      <div 
        ref={containerRef} 
        onDoubleClick={toggleFullscreen}
        className="relative bg-black aspect-video flex items-center justify-center overflow-hidden group select-none"
      >
        {protectionStopped ? (
          <div className="text-center p-6 max-w-sm">
            <AlertCircle className="w-8 h-8 mx-auto text-warning-400 mb-3" />
            <p className="text-white font-semibold">{t('player.protectionTitle')}</p>
            <p className="text-white/70 text-sm mt-1">{t('player.protectionDesc')}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-400 text-white px-4 py-2 text-sm font-semibold"
            >
              {t('player.reload')}
            </button>
          </div>
        ) : playingElsewhere ? (
          <div className="text-center p-6 max-w-sm">
            <AlertCircle className="w-8 h-8 mx-auto text-warning-400 mb-3" />
            <p className="text-white font-semibold">{t('player.playingElsewhereTitle')}</p>
            <p className="text-white/70 text-sm mt-1">{t('player.playingElsewhereDesc')}</p>
            <button
              type="button"
              onClick={() => setStreamReloadKey((k) => k + 1)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-400 text-white px-4 py-2 text-sm font-semibold"
            >
              {t('player.watchHere')}
            </button>
          </div>
        ) : loadingToken ? (
          <Spinner className="w-8 h-8 text-accent-400" />
        ) : amaanError ? (
          <div className="text-center p-4">
            <AlertCircle className="w-8 h-8 mx-auto text-error-400 mb-2" />
            <p className="text-theme-muted font-medium">{amaanError}</p>
          </div>
        ) : streamData ? (
          streamData.provider === 'AMAAN' ? (
            (() => {
              const url = new URL(`${AMAAN_ORIGIN}/amaan/player/video/`);
              url.searchParams.set('otp', streamData.otp);
              url.searchParams.set('playbackInfo', streamData.playbackInfo);
              return (
                <iframe
                  ref={iframeRef}
                  src={url.toString()}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                  sandbox="allow-scripts allow-same-origin allow-presentation"
                  allowFullScreen={false}
                />
              );
            })()
          ) : streamData.playbackUrl.includes('/uploads/') || 
              streamData.playbackUrl.endsWith('.mp4') || 
              streamData.playbackUrl.endsWith('.webm') || 
              streamData.playbackUrl.endsWith('.mov') || 
              streamData.playbackUrl.endsWith('.mkv') || 
              streamData.playbackUrl.includes('r2.dev') || 
              streamData.playbackUrl.includes('s3') ? (
            <video
              ref={videoRef}
              src={streamData.playbackUrl}
              className="w-full h-full object-contain"
              controls
              controlsList="nofullscreen nodownload"
              preload="metadata"
              onEnded={handleMarkComplete}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={() => {
                if (videoRef.current) {
                  videoRef.current.playbackRate = playbackSpeed;
                }
              }}
            />
          ) : (
            <iframe
              ref={cfIframeRef}
              src={streamData.playbackUrl}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen={false}
            />
          )
        ) : (
          <div className="text-center">
            <AlertCircle className="w-8 h-8 mx-auto text-error-400 mb-2" />
            <p className="text-theme-muted font-medium">{t('playlist.videoLoadFailed')}</p>
          </div>
        )}

        {streamData && streamData.provider !== 'AMAAN' && (
          <div className="absolute top-4 right-4 flex items-center gap-2 opacity-80 group-hover:opacity-100 transition-all z-[10000]">
            <button
              onClick={cycleSpeed}
              className="p-2.5 bg-black/60 hover:bg-black/90 text-white rounded-xl shadow-lg flex items-center gap-2 text-xs font-semibold"
              title="Playback Speed"
            >
              <Gauge className="w-4 h-4" />
              <span>{playbackSpeed}x</span>
            </button>
            <button 
              onClick={(e) => { e.stopPropagation(); toggleFullscreen(); }}
              className="p-2.5 bg-black/60 hover:bg-black/90 text-white rounded-xl shadow-lg flex items-center gap-2 text-xs font-semibold"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Complete badge animation */}
      {showComplete && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex items-center gap-2 bg-success-500/90 text-white px-4 py-2 rounded-xl shadow-2xl shadow-success-500/20 animate-scale-in">
          <CheckCircle2 className="w-5 h-5" />
          <span className="text-sm font-semibold">{t('playlist.completedToast')}</span>
        </div>
      )}
      <div className="p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <PlayCircle className="w-5 h-5 text-accent-400" />
          <p className="font-semibold text-theme-text">{item.title}</p>
          {isCompleted && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success-500/10 text-success-600 dark:text-success-400 text-sm font-semibold">
              <CheckCircle2 className="w-3 h-3" /> {t('playlist.completed')}
            </div>
          )}
        </div>
        {!isCompleted && (
          <button onClick={handleMarkComplete} className="btn-secondary text-sm py-1.5 px-3">
            {t('playlist.markComplete')}
          </button>
        )}
      </div>
    </div>
  );
}


function LectureAttachments({ lectureId }: { lectureId: string }) {
  const { t } = useTranslation();
  const { data: attachments = [] } = useQuery({
    queryKey: ['attachments', lectureId],
    queryFn: () => api.get(`/attachments/lecture/${lectureId}`).then(r => r.data),
    enabled: !!lectureId
  });

  const [viewer, setViewer] = useState<{ id: string; title: string } | null>(null);

  const handleOpen = async (id: string, title: string, download: boolean, e: React.MouseEvent) => {
    e.preventDefault();
    try {
      const res = await api.get(`/attachments/${id}/view${download ? '?download=true' : ''}`);
      if (res.data.viewOnly) {
        // View-only files are rendered in-app via the authenticated stream (no URL, no native toolbar).
        setViewer({ id, title });
      } else if (res.data.url) {
        window.open(res.data.url, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to open file.');
    }
  };

  if (attachments.length === 0) return null;

  return (
    <div className="mt-6 rounded-2xl border border-theme-border bg-theme-card p-4 text-theme-text">
      <h3 className="text-md font-bold flex items-center gap-2 border-b border-theme-border pb-2 mb-3">
        <Paperclip className="h-4 w-4 text-cyan-400" />
        <span>{t('playlist.attachments')}</span>
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {attachments.map((file: any) => (
          <div key={file.id} className="flex gap-2 w-full">
            <button 
              onClick={(e) => handleOpen(file.id, file.title, false, e)}
              className="flex-1 flex items-center justify-between rounded-xl bg-theme-secondary p-3 text-xs border border-theme-border hover:border-cyan-500/40 transition group text-left"
            >
              <div className="flex items-center gap-2 overflow-hidden max-w-[75%]">
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-theme-secondary text-cyan-400 border border-theme-border shrink-0">
                  {file.type || 'OTHER'}
                </span>
                <span className="font-semibold text-theme-muted group-hover:text-cyan-400 transition truncate">{file.title}</span>
              </div>
              <span className="text-[10px] bg-theme-card px-2 py-1 rounded border border-theme-border uppercase tracking-wider text-cyan-400 font-bold shrink-0 flex items-center gap-1">
                <ExternalLink className="w-3 h-3" /> {t('files.open')}
              </span>
            </button>
            {file.canDownload !== false && (
              <button 
                onClick={(e) => handleOpen(file.id, file.title, true, e)}
                className="flex items-center justify-center rounded-xl bg-theme-secondary px-4 py-3 text-xs border border-theme-border hover:border-cyan-500/40 hover:text-cyan-400 transition group text-theme-muted"
                title={t('playlist.download')}
              >
                <Download className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>
      <SecureFileViewer open={!!viewer} onClose={() => setViewer(null)} title={viewer?.title} attachmentId={viewer?.id} />
    </div>
  );
}
