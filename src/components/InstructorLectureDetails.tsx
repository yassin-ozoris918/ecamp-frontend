import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { Link } from '../lib/router';
import { PlayCircle, Eye, EyeOff, Users, User, ArrowLeft, Lock, Clock, Film, Folder, AlertCircle } from 'lucide-react';
import { Badge, Skeleton, EmptyState, Spinner } from './ui';
import { FileList, Pager } from './InstructorCourseDetails';

const PAGE_SIZE = 20;

function fmtSeconds(s: number) {
  if (!s) return '';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

export function InstructorLectureDetails({ courseId, lectureId }: { courseId: string; lectureId: string }) {
  const { t } = useTranslation();
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<'WATCHERS' | 'UNWATCHED'>('WATCHERS');
  const [watchingId, setWatchingId] = useState<string | null>(null);
  const [watchError, setWatchError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setFailed(false);
      try {
        const res = await api.get(`/instructor/courses/${courseId}/lectures/${lectureId}/analytics`);
        if (!cancelled) setAnalytics(res.data);
      } catch {
        if (!cancelled) setFailed(true);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [courseId, lectureId]);

  const watch = async (sessionId: string) => {
    setWatchingId(sessionId);
    setWatchError(null);
    const win = window.open('', '_blank');
    try {
      await api.post(`/lectures/${lectureId}/start-access`);
      const token = await api.get(`/lectures/sessions/${sessionId}/stream-token`);
      const url: string | undefined = token.data?.playbackUrl;
      if (!url) throw new Error('no url');
      const full = url.startsWith('http') ? url : `https://${url}`;
      if (win) win.location.href = full; else window.open(full, '_blank');
    } catch {
      win?.close();
      setWatchError(sessionId);
    }
    setWatchingId(null);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const lecture = analytics?.lecture;
  if (failed || !lecture) {
    return (
      <div className="space-y-4">
        <Link to={`/instructor/courses/${courseId}`} className="inline-flex items-center gap-1.5 text-sm text-theme-muted hover:text-theme-text">
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t('instructor.course.back')}
        </Link>
        <div className="glass rounded-2xl p-10 text-center">
          <AlertCircle className="w-8 h-8 mx-auto mb-3 text-error-400" />
          <p className="font-semibold text-theme-text">{t('instructor.course.lecture.notFound')}</p>
        </div>
      </div>
    );
  }

  const durationParts = [
    lecture.durationDays ? t('instructor.course.lecture.days', { count: lecture.durationDays }) : '',
    lecture.durationHours ? t('instructor.course.lecture.hours', { count: lecture.durationHours }) : '',
    lecture.durationMinutes ? t('instructor.course.lecture.minutes', { count: lecture.durationMinutes }) : '',
  ].filter(Boolean);

  return (
    <div className="space-y-6 animate-fade-up">
      <Link to={`/instructor/courses/${courseId}`} className="inline-flex items-center gap-1.5 text-sm text-theme-muted hover:text-theme-text transition-colors">
        <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {t('instructor.course.lecture.backToCourse', { title: lecture.course?.title })}
      </Link>

      {/* Header */}
      <div className="glass rounded-2xl p-5 sm:p-6">
        <p className="text-xs text-theme-muted">{lecture.chapter?.title || t('instructor.course.lecture.noChapter')}</p>
        <h1 className="text-2xl sm:text-3xl font-bold font-display text-theme-text mt-1 break-words">{lecture.title}</h1>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {!lecture.isPublished && <Badge variant="warning"><EyeOff className="w-3 h-3 me-1 inline" />{t('instructor.course.content.hidden')}</Badge>}
          {lecture.requiresOwnCode && <Badge variant="gold"><Lock className="w-3 h-3 me-1 inline" />{t('instructor.course.content.locked')}</Badge>}
          <span className="inline-flex items-center gap-1.5 text-sm text-theme-muted">
            <Clock className="w-4 h-4" />
            {t('instructor.course.lecture.duration')}: {durationParts.length ? durationParts.join(' ') : t('instructor.course.lecture.unlimited')}
          </span>
          {lecture.maxViews ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-theme-muted"><Eye className="w-4 h-4" />{t('instructor.course.lecture.maxViews', { count: lecture.maxViews })}</span>
          ) : null}
        </div>
        {lecture.description && <p className="text-sm text-theme-muted mt-3 whitespace-pre-line">{lecture.description}</p>}
      </div>

      {/* Numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Tile icon={<Users className="w-4 h-4 text-secondary-400" />} label={t('instructor.course.lecture.canWatch')} value={analytics.enrolledStudents} hint={t('instructor.course.lecture.canWatchHint')} />
        <Tile icon={<Eye className="w-4 h-4 text-accent-400" />} label={t('instructor.course.lecture.watched')} value={analytics.watchedStudents} />
        <Tile icon={<EyeOff className="w-4 h-4 text-error-400" />} label={t('instructor.course.lecture.notWatched')} value={analytics.unwatchedStudents} />
        <Tile icon={<PlayCircle className="w-4 h-4 text-emerald-400" />} label={t('instructor.course.lecture.watchRate')} value={`${(analytics.watchRate ?? 0).toFixed(0)}%`} />
      </div>

      {/* Videos and files */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="glass rounded-2xl p-5">
          <h3 className="font-bold text-theme-text flex items-center gap-2 mb-3"><Film className="w-4 h-4 text-accent-400" />{t('instructor.course.lecture.videos')}</h3>
          {lecture.sessions.length === 0 ? (
            <p className="text-sm text-theme-muted">{t('instructor.course.lecture.noVideos')}</p>
          ) : (
            <ol className="space-y-2">
              {lecture.sessions.map((s: any, i: number) => (
                <li key={s.id} className="flex items-center gap-3 p-3 rounded-xl border border-theme-border bg-theme-card">
                  <span className="w-7 h-7 rounded-lg bg-theme-secondary flex items-center justify-center text-xs font-bold text-theme-muted shrink-0">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-theme-text truncate">{s.title}</p>
                    <p className="text-[11px] text-theme-muted">
                      {fmtSeconds(s.duration)}
                      {!s.isPublished && <> · {t('instructor.course.content.hidden')}</>}
                    </p>
                    {watchError === s.id && <p className="text-[11px] text-error-400">{t('instructor.course.lecture.watchFailed')}</p>}
                  </div>
                  <button onClick={() => watch(s.id)} disabled={!!watchingId} className="btn-primary text-sm py-1.5 px-3 inline-flex items-center gap-1.5">
                    {watchingId === s.id ? <Spinner className="w-4 h-4" /> : <PlayCircle className="w-4 h-4" />}
                    {t('instructor.course.lecture.watch')}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="glass rounded-2xl p-5">
          <h3 className="font-bold text-theme-text flex items-center gap-2 mb-3"><Folder className="w-4 h-4 text-secondary-400" />{t('instructor.course.lecture.files')}</h3>
          {lecture.attachments.length === 0
            ? <p className="text-sm text-theme-muted">{t('instructor.course.lecture.noFiles')}</p>
            : <FileList files={lecture.attachments} />}
        </section>
      </div>

      {/* Who started / who didn't */}
      <section className="space-y-3">
        <div role="tablist" className="inline-flex gap-1 p-1 rounded-xl bg-theme-card border border-theme-border">
          {(['WATCHERS', 'UNWATCHED'] as const).map((x) => (
            <button
              key={x}
              role="tab"
              aria-selected={tab === x}
              onClick={() => setTab(x)}
              className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors ${tab === x ? 'bg-accent-500 text-white' : 'text-theme-muted hover:text-theme-text'}`}
            >
              {x === 'WATCHERS'
                ? t('instructor.course.lecture.watchersTab', { count: analytics.watchedStudents })
                : t('instructor.course.lecture.unwatchedTab', { count: analytics.unwatchedStudents })}
            </button>
          ))}
        </div>
        <StudentList key={tab} courseId={courseId} lectureId={lectureId} kind={tab} />
      </section>
    </div>
  );
}

function Tile({ icon, label, value, hint }: { icon: ReactNode; label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center gap-2 text-sm text-theme-muted">{icon}{label}</div>
      <p className="text-3xl font-bold text-theme-text mt-2">{value}</p>
      {hint && <p className="text-xs text-theme-muted mt-1">{hint}</p>}
    </div>
  );
}

function StudentList({ courseId, lectureId, kind }: { courseId: string; lectureId: string; kind: 'WATCHERS' | 'UNWATCHED' }) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const path = kind === 'WATCHERS' ? 'students' : 'unwatched-students';
      const res = await api.get(`/instructor/courses/${courseId}/lectures/${lectureId}/${path}`, { params: { page, limit: PAGE_SIZE } });
      setRows(res.data.data || []);
      setTotal(res.data.total || 0);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  }, [courseId, lectureId, kind, page]);

  useEffect(() => { load(); }, [load]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="glass rounded-2xl overflow-hidden relative">
      {loading && (
        <div className="absolute inset-0 bg-black/20 flex items-center justify-center z-10"><Spinner className="w-6 h-6 text-accent-400" /></div>
      )}
      {!loading && rows.length === 0 ? (
        <EmptyState
          icon={<User className="w-8 h-8" />}
          title={kind === 'WATCHERS' ? t('instructor.course.lecture.noWatchers') : t('instructor.course.lecture.everyoneWatched')}
          description=""
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-theme-card text-theme-muted text-xs uppercase tracking-wide">
              <tr>
                <th className="p-3 w-10 text-center">#</th>
                <th className="p-3 text-start">{t('instructor.course.students.student')}</th>
                {kind === 'WATCHERS' && <th className="p-3 text-start">{t('instructor.course.lecture.firstOpened')}</th>}
                {kind === 'WATCHERS' && <th className="p-3 text-start">{t('instructor.course.lecture.lastOpened')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-theme-border">
              {rows.map((s, i) => (
                <tr key={s.id} className="hover:bg-white/[0.02]">
                  <td className="p-3 text-center text-xs text-theme-muted font-mono">{from + i}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-3 min-w-[200px]">
                      {s.profilePictureUrl
                        ? <img src={s.profilePictureUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                        : <div className="w-8 h-8 rounded-full bg-accent-500/20 flex items-center justify-center text-accent-400 font-bold text-xs">{s.fullName?.[0] || '?'}</div>}
                      <div className="min-w-0">
                        <p className="font-medium text-theme-text truncate">{s.fullName}</p>
                        <p className="text-xs text-theme-muted truncate" dir="ltr">{s.email}</p>
                      </div>
                    </div>
                  </td>
                  {kind === 'WATCHERS' && <td className="p-3 text-theme-muted whitespace-nowrap">{s.firstWatched ? new Date(s.firstWatched).toLocaleString(i18n.language) : '—'}</td>}
                  {kind === 'WATCHERS' && <td className="p-3 text-theme-muted whitespace-nowrap">{s.lastWatched ? new Date(s.lastWatched).toLocaleString(i18n.language) : '—'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 border-t border-theme-border text-xs text-theme-muted">
          <span>{t('instructor.course.students.showing', { from, to, total })}</span>
          <Pager page={page} pages={pages} onPage={setPage} disabled={loading} />
        </div>
      )}
    </div>
  );
}
