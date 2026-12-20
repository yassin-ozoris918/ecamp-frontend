import { useEffect, useMemo, useState, useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { Link } from '../lib/router';
import { useAuth } from '../lib/authContext';
import {
  Users, PlayCircle, BarChart2, Layout, Settings, Clock, TrendingUp, Trophy, File, FileText,
  Download, Folder, FolderOpen, ChevronLeft, ChevronRight, ChevronDown, Search, Lock, EyeOff,
  ArrowLeft, BookOpen, Eye, AlertCircle,
} from 'lucide-react';
import { Badge, Skeleton, EmptyState, Spinner } from './ui';

type Tab = 'OVERVIEW' | 'CONTENT' | 'STUDENTS' | 'FILES';
type FileRow = { id: string; title: string; type: string; createdAt: string };
type Chapter = { id: string; title: string; isPublished: boolean; attachments: FileRow[] };
type Course = {
  id: string; title: string; description?: string | null; thumbnailUrl?: string | null; status: string;
  type: string; isFree: boolean; attachments: FileRow[]; chapters: Chapter[];
  counts: { chapters: number; lectures: number };
};
type Lecture = {
  id: string; title: string; chapterId: string | null; isPublished: boolean; requiresOwnCode: boolean;
  durationDays: number; durationHours: number; durationMinutes: number;
  attachments: FileRow[]; _count: { studentAccess: number; sessions: number }; startedCount: number;
};

const NO_CHAPTER = '__none';

/** Opens a file in a new tab (or downloads it) through the signed link the API gives staff. */
export async function openStaffFile(id: string, download: boolean) {
  // Open the tab first so pop-up blockers allow it, then point it at the signed link.
  const win = window.open('', '_blank');
  try {
    const { data } = await api.get(`/attachments/${id}/view`, { params: download ? { download: 'true' } : {} });
    if (!data?.url) throw new Error('no url');
    if (win) win.location.href = data.url; else window.location.href = data.url;
    return true;
  } catch {
    win?.close();
    return false;
  }
}

export function InstructorCourseDetails({ courseId }: { courseId: string }) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'ADMIN';
  const tabKey = `instructor-course-tab:${courseId}`;

  const [course, setCourse] = useState<Course | null>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [studentsTotal, setStudentsTotal] = useState(0);
  const [tab, setTabState] = useState<Tab>(() => (sessionStorage.getItem(tabKey) as Tab) || 'OVERVIEW');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<'none' | 'notFound' | 'error'>('none');
  const [reload, setReload] = useState(0);

  const setTab = (next: Tab) => {
    setTabState(next);
    sessionStorage.setItem(tabKey, next);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setFailed('none');
      try {
        const [courseRes, statsRes, lecturesRes] = await Promise.all([
          api.get(`/instructor/courses/${courseId}`),
          api.get(`/instructor/courses/${courseId}/analytics`),
          api.get(`/instructor/courses/${courseId}/lectures`),
        ]);
        if (cancelled) return;
        if (!courseRes.data) setFailed('notFound');
        setCourse(courseRes.data);
        setAnalytics(statsRes.data);
        setLectures(lecturesRes.data || []);
        setStudentsTotal(statsRes.data?.enrolledStudents ?? 0);
      } catch (err: any) {
        if (cancelled) return;
        setFailed(err?.response?.status === 403 || err?.response?.status === 404 ? 'notFound' : 'error');
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [courseId, reload]);

  const fileCount = useMemo(() => {
    if (!course) return 0;
    return course.attachments.length
      + course.chapters.reduce((n, c) => n + c.attachments.length, 0)
      + lectures.reduce((n, l) => n + l.attachments.length, 0);
  }, [course, lectures]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (failed !== 'none' || !course) {
    return (
      <div className="space-y-4">
        <BackLink to={isAdmin ? '/admin/courses' : '/instructor/courses'} label={isAdmin ? t('instructor.allCourses') : t('instructor.course.back')} />
        <div className="glass rounded-2xl p-10 text-center">
          <AlertCircle className="w-8 h-8 mx-auto mb-3 text-error-400" />
          <p className="text-theme-text font-semibold">{failed === 'error' ? t('instructor.course.loadFailed') : t('instructor.course.notFound')}</p>
          {failed === 'error' && (
            <button onClick={() => setReload((n) => n + 1)} className="btn-secondary mt-4">{t('instructor.course.retry')}</button>
          )}
        </div>
      </div>
    );
  }

  const tabs: { id: Tab; label: string; icon: ReactNode; count?: number }[] = [
    { id: 'OVERVIEW', label: t('instructor.course.tabs.overview'), icon: <BarChart2 className="w-4 h-4" /> },
    { id: 'CONTENT', label: t('instructor.course.tabs.content'), icon: <BookOpen className="w-4 h-4" />, count: course.counts.lectures },
    { id: 'STUDENTS', label: t('instructor.course.tabs.students'), icon: <Users className="w-4 h-4" />, count: studentsTotal },
    { id: 'FILES', label: t('instructor.course.tabs.files'), icon: <Folder className="w-4 h-4" />, count: fileCount },
  ];

  return (
    <div className="space-y-6 animate-fade-up">
      <BackLink to={isAdmin ? '/admin/courses' : '/instructor/courses'} label={isAdmin ? t('instructor.allCourses') : t('instructor.course.back')} />

      {/* Header */}
      <div className="glass rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row gap-5">
        <div className="w-full sm:w-28 h-40 sm:h-28 rounded-xl overflow-hidden shrink-0 bg-gradient-to-br from-accent-500/30 to-secondary-500/30 flex items-center justify-center">
          {course.thumbnailUrl
            ? <img src={course.thumbnailUrl} alt="" className="w-full h-full object-cover" />
            : <BookOpen className="w-10 h-10 text-theme-muted" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <Badge variant={course.status === 'PUBLISHED' ? 'success' : 'warning'}>
              {t(`instructor.status.${course.status}`, course.status)}
            </Badge>
            {course.isFree && <Badge variant="info">{t('instructor.course.free')}</Badge>}
            {course.type === 'MATERIALS_ONLY' && <Badge variant="gold">{t('instructor.course.materialsOnly')}</Badge>}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-theme-text break-words">{course.title}</h1>
          {course.description && <p className="text-theme-muted mt-1.5 text-sm line-clamp-2">{course.description}</p>}
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-sm text-theme-muted">
            <span className="inline-flex items-center gap-1.5"><Layout className="w-4 h-4" />{t('instructor.course.meta.chapters', { count: course.counts.chapters })}</span>
            <span className="inline-flex items-center gap-1.5"><PlayCircle className="w-4 h-4" />{t('instructor.course.meta.lectures', { count: course.counts.lectures })}</span>
            <span className="inline-flex items-center gap-1.5"><File className="w-4 h-4" />{t('instructor.course.meta.files', { count: fileCount })}</span>
            <span className="inline-flex items-center gap-1.5"><Users className="w-4 h-4" />{t('instructor.course.meta.students', { count: studentsTotal })}</span>
          </div>
        </div>
        {isAdmin && (
          <div className="sm:self-start">
            <Link to={`/instructor/course/${courseId}`} className="btn-secondary inline-flex items-center gap-2">
              <Settings className="w-4 h-4" /> {t('instructor.course.builder')}
            </Link>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div role="tablist" className="flex gap-1 p-1 rounded-xl bg-theme-card border border-theme-border overflow-x-auto">
        {tabs.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={tab === x.id}
            onClick={() => setTab(x.id)}
            className={`flex-1 min-w-fit whitespace-nowrap inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              tab === x.id ? 'bg-accent-500 text-white shadow-sm' : 'text-theme-muted hover:text-theme-text hover:bg-white/5'
            }`}
          >
            {x.icon}
            {x.label}
            {x.count !== undefined && x.count > 0 && (
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${tab === x.id ? 'bg-white/20' : 'bg-theme-secondary'}`}>{x.count}</span>
            )}
          </button>
        ))}
      </div>

      {tab === 'OVERVIEW' && analytics && <OverviewTab courseId={courseId} analytics={analytics} lectures={lectures} />}
      {tab === 'CONTENT' && <ContentTab courseId={courseId} course={course} lectures={lectures} />}
      {tab === 'STUDENTS' && <StudentsTab courseId={courseId} />}
      {tab === 'FILES' && <FilesTab course={course} lectures={lectures} />}
    </div>
  );
}

function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 text-sm text-theme-muted hover:text-theme-text transition-colors">
      <ArrowLeft className="w-4 h-4 rtl:rotate-180" /> {label}
    </Link>
  );
}

function Card({ title, icon, hint, children, className = '' }: { title: string; icon?: ReactNode; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`glass rounded-2xl p-5 ${className}`}>
      <div className="mb-4">
        <h3 className="font-bold text-theme-text flex items-center gap-2">{icon}{title}</h3>
        {hint && <p className="text-xs text-theme-muted mt-0.5">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Stat({ icon, value, label, hint, children }: { icon: ReactNode; value: ReactNode; label: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="glass rounded-2xl p-4 flex flex-col">
      <div className="flex items-center gap-2 text-theme-muted text-sm">{icon}{label}</div>
      <p className="text-3xl font-bold text-theme-text mt-2">{value}</p>
      {hint && <p className="text-xs text-theme-muted mt-1">{hint}</p>}
      {children}
    </div>
  );
}

/* ---------------------------------- Overview ---------------------------------- */

function OverviewTab({ courseId, analytics, lectures }: { courseId: string; analytics: any; lectures: Lecture[] }) {
  const { t, i18n } = useTranslation();
  const videos = lectures.reduce((n, l) => n + l._count.sessions, 0);
  const total = analytics.enrolledStudents || 0;
  const dist = analytics.progressDistribution || {};
  const rows = [
    { label: t('instructor.course.overview.p100'), count: dist['100'] || 0, color: 'bg-emerald-400' },
    { label: t('instructor.course.overview.p51'), count: dist['51-99'] || 0, color: 'bg-accent-400' },
    { label: t('instructor.course.overview.p1'), count: dist['1-50'] || 0, color: 'bg-secondary-400' },
    { label: t('instructor.course.overview.p0'), count: dist['0'] || 0, color: 'bg-theme-border' },
  ];
  const timeline: { date: string; count: number }[] = analytics.enrollmentsTimeline || [];
  const maxDay = Math.max(1, ...timeline.map((x) => x.count));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat icon={<Users className="w-4 h-4 text-secondary-400" />} value={total} label={t('instructor.course.overview.students')}>
          <div className="flex gap-3 text-xs text-theme-muted mt-2 pt-2 border-t border-theme-border">
            <span>{t('instructor.course.overview.fullCourse')}: <b className="text-theme-text">{analytics.fullCourseEnrolled}</b></span>
            <span>{t('instructor.course.overview.lecturesOnly')}: <b className="text-theme-text">{analytics.lectureOnlyEnrolled}</b></span>
          </div>
        </Stat>
        <Stat icon={<PlayCircle className="w-4 h-4 text-accent-400" />} value={analytics.studentsStarted} label={t('instructor.course.overview.started')} hint={t('instructor.course.overview.startedHint')} />
        <Stat icon={<Layout className="w-4 h-4 text-gold-400" />} value={analytics.totalLectures} label={t('instructor.course.overview.lectures')} hint={t('instructor.course.overview.videos', { count: videos })} />
        <Stat icon={<TrendingUp className="w-4 h-4 text-emerald-400" />} value={`${(analytics.courseCompletionEstimate ?? 0).toFixed(0)}%`} label={t('instructor.course.overview.engagement')} hint={t('instructor.course.overview.engagementHint')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title={t('instructor.course.overview.progress')} hint={t('instructor.course.overview.progressHint')} icon={<Trophy className="w-4 h-4 text-accent-400" />}>
          <div className="space-y-4">
            {rows.map((r) => (
              <div key={r.label}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-theme-muted">{r.label}</span>
                  <span className="font-semibold text-theme-text">{t('instructor.course.overview.studentsCount', { count: r.count })}</span>
                </div>
                <div className="h-2 bg-theme-secondary rounded-full overflow-hidden">
                  <div className={`h-full ${r.color} rounded-full`} style={{ width: `${total > 0 ? (r.count / total) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title={t('instructor.course.overview.enrollments')} icon={<TrendingUp className="w-4 h-4 text-emerald-400" />}>
          <div className="flex items-end gap-2 h-40">
            {timeline.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">
                <span className="text-xs font-semibold text-theme-text">{d.count || ''}</span>
                <div className="w-full bg-theme-secondary rounded-md overflow-hidden flex-1 flex items-end">
                  <div className="w-full bg-accent-500/80 group-hover:bg-accent-400 transition-colors rounded-md" style={{ height: `${(d.count / maxDay) * 100}%` }} />
                </div>
                <span className="text-[11px] text-theme-muted">{new Date(d.date).toLocaleDateString(i18n.language, { weekday: 'short' })}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card title={t('instructor.course.overview.topLectures')} icon={<PlayCircle className="w-4 h-4 text-secondary-400" />}>
          {!analytics.topLectures?.length || analytics.topLectures.every((l: any) => !l.watches) ? (
            <p className="text-sm text-theme-muted">{t('instructor.course.overview.noLectureData')}</p>
          ) : (
            <ol className="space-y-2">
              {analytics.topLectures.map((l: any, i: number) => (
                <li key={l.id}>
                  <Link to={`/instructor/courses/${courseId}/lectures/${l.id}`} className="flex items-center gap-3 p-2.5 rounded-xl border border-theme-border hover:border-accent-500/40 transition-colors">
                    <span className="w-6 h-6 rounded-full bg-theme-secondary flex items-center justify-center text-xs font-bold shrink-0">{i + 1}</span>
                    <span className="flex-1 min-w-0 truncate font-medium text-theme-text">{l.title}</span>
                    <span className="text-xs text-theme-muted shrink-0">{t('instructor.course.overview.opens', { count: l.watches })}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card title={t('instructor.course.overview.activity')} icon={<Clock className="w-4 h-4 text-theme-muted" />}>
          {!analytics.recentActivity?.length ? (
            <p className="text-sm text-theme-muted">{t('instructor.course.overview.noActivity')}</p>
          ) : (
            <ul className="space-y-3">
              {analytics.recentActivity.map((a: any, i: number) => (
                <li key={i} className="flex gap-3 items-start">
                  <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${a.type === 'ENROLLMENT' ? 'bg-secondary-400' : 'bg-accent-400'}`} />
                  <div className="min-w-0">
                    <p className="text-sm text-theme-text">
                      <b>{a.studentName}</b>{' '}
                      {a.type === 'ENROLLMENT' ? t('instructor.course.overview.enrolled') : t('instructor.course.overview.openedLecture', { title: a.lectureTitle })}
                    </p>
                    <p className="text-xs text-theme-muted">{new Date(a.date).toLocaleString(i18n.language)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ---------------------------------- Content ---------------------------------- */

function groupByChapter(course: Course, lectures: Lecture[]) {
  const groups = course.chapters.map((c, i) => ({
    id: c.id, n: i + 1, title: c.title, isPublished: c.isPublished, files: c.attachments,
    lectures: lectures.filter((l) => l.chapterId === c.id),
  }));
  const known = new Set(course.chapters.map((c) => c.id));
  const loose = lectures.filter((l) => !l.chapterId || !known.has(l.chapterId));
  if (loose.length) groups.push({ id: NO_CHAPTER, n: 0, title: '', isPublished: true, files: [], lectures: loose });
  return groups;
}

function ContentTab({ courseId, course, lectures }: { courseId: string; course: Course; lectures: Lecture[] }) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const groups = useMemo(() => groupByChapter(course, lectures), [course, lectures]);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const needle = q.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, lectures: needle ? g.lectures.filter((l) => l.title.toLowerCase().includes(needle)) : g.lectures }))
    .filter((g) => !needle || g.lectures.length > 0);

  const toggle = (id: string) => setClosed((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allOpen = closed.size === 0;

  if (!groups.length) {
    return <EmptyState icon={<PlayCircle className="w-8 h-8" />} title={t('instructor.course.content.empty')} description="" />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center">
        <SearchBox value={q} onChange={setQ} placeholder={t('instructor.course.content.search')} />
        <button
          onClick={() => setClosed(allOpen ? new Set(groups.map((g) => g.id)) : new Set())}
          className="text-sm text-theme-muted hover:text-theme-text"
        >
          {allOpen ? t('instructor.course.content.collapseAll') : t('instructor.course.content.expandAll')}
        </button>
      </div>

      {shown.length === 0 && <p className="text-sm text-theme-muted py-6 text-center">{t('instructor.course.content.noMatch')}</p>}

      {shown.map((g) => {
        const open = needle ? true : !closed.has(g.id);
        return (
          <section key={g.id} className="glass rounded-2xl overflow-hidden">
            <button onClick={() => toggle(g.id)} className="w-full flex items-center gap-3 p-4 text-start hover:bg-white/[0.02] transition-colors">
              <ChevronDown className={`w-4 h-4 text-theme-muted transition-transform ${open ? '' : '-rotate-90 rtl:rotate-90'}`} />
              <div className="flex-1 min-w-0">
                {g.id === NO_CHAPTER ? (
                  <p className="font-bold text-theme-text">{t('instructor.course.content.noChapter')}</p>
                ) : (
                  <>
                    <p className="text-xs text-theme-muted">{t('instructor.course.content.chapterN', { n: g.n })}</p>
                    <p className="font-bold text-theme-text truncate">{g.title}</p>
                  </>
                )}
              </div>
              {!g.isPublished && <Badge variant="warning"><EyeOff className="w-3 h-3 me-1 inline" />{t('instructor.course.content.hidden')}</Badge>}
              <span className="text-xs text-theme-muted shrink-0">
                {t('instructor.course.meta.lectures', { count: g.lectures.length })}
                {g.files.length > 0 && ` · ${t('instructor.course.content.files', { count: g.files.length })}`}
              </span>
            </button>

            {open && (
              <div className="border-t border-theme-border">
                {g.files.length > 0 && !needle && (
                  <div className="p-4 bg-accent-500/[0.04] border-b border-theme-border">
                    <p className="text-xs font-semibold text-accent-400 mb-2 flex items-center gap-1.5"><FolderOpen className="w-3.5 h-3.5" />{t('instructor.course.content.chapterFiles')}</p>
                    <div className="flex flex-wrap gap-2">
                      {g.files.map((f) => <FileChip key={f.id} file={f} />)}
                    </div>
                  </div>
                )}
                {g.lectures.length === 0 ? (
                  <p className="p-4 text-sm text-theme-muted">{t('instructor.course.content.noLectures')}</p>
                ) : (
                  <ul className="divide-y divide-theme-border">
                    {g.lectures.map((l, i) => (
                      <li key={l.id}>
                        <Link to={`/instructor/courses/${courseId}/lectures/${l.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.03] transition-colors group">
                          <span className="w-7 h-7 rounded-lg bg-theme-secondary flex items-center justify-center text-xs font-bold text-theme-muted shrink-0">{i + 1}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-theme-text truncate">{l.title}</span>
                              {!l.isPublished && <Badge variant="warning"><EyeOff className="w-3 h-3 me-1 inline" />{t('instructor.course.content.hidden')}</Badge>}
                              {l.requiresOwnCode && <Badge variant="gold"><Lock className="w-3 h-3 me-1 inline" />{t('instructor.course.content.locked')}</Badge>}
                            </div>
                            <p className="text-xs text-theme-muted mt-0.5">
                              {t('instructor.course.overview.videos', { count: l._count.sessions })}
                              {' · '}{t('instructor.course.content.files', { count: l.attachments.length })}
                              {' · '}{t('instructor.course.content.startedOf', { started: l.startedCount, total: l._count.studentAccess })}
                            </p>
                          </div>
                          <span className="hidden sm:inline-flex items-center gap-1 text-sm text-accent-400 opacity-70 group-hover:opacity-100">
                            {t('instructor.course.content.details')}<ChevronRight className="w-4 h-4 rtl:rotate-180" />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/* ---------------------------------- Students ---------------------------------- */

function StudentsTab({ courseId }: { courseId: string }) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  // Wait for the user to stop typing before searching.
  useEffect(() => {
    const id = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 350);
    return () => clearTimeout(id);
  }, [q]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/instructor/courses/${courseId}/students`, { params: { page, limit, ...(search ? { search } : {}) } });
      setRows(res.data.data || []);
      setTotal(res.data.total || 0);
    } catch (err) {
      console.error('Failed to load students:', err);
    }
    setLoading(false);
  }, [courseId, page, limit, search]);

  useEffect(() => { load(); }, [load]);

  const pages = Math.max(1, Math.ceil(total / limit));
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchBox value={q} onChange={setQ} placeholder={t('instructor.course.students.search')} />
        <select
          value={limit}
          onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
          className="input py-1.5 w-auto text-sm"
        >
          {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{t('instructor.course.students.perPage', { count: n })}</option>)}
        </select>
      </div>

      <div className="glass rounded-2xl overflow-hidden relative">
        {loading && (
          <div className="absolute inset-0 bg-black/20 flex items-center justify-center z-10">
            <Spinner className="w-6 h-6 text-accent-400" />
          </div>
        )}

        {!loading && rows.length === 0 ? (
          <EmptyState icon={<Users className="w-8 h-8" />} title={search ? t('instructor.course.students.noMatch') : t('instructor.course.students.empty')} description="" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-theme-card text-theme-muted text-xs uppercase tracking-wide">
                <tr className="text-start">
                  <th className="p-3 w-10 text-center">#</th>
                  <th className="p-3 text-start">{t('instructor.course.students.student')}</th>
                  <th className="p-3 text-start">{t('instructor.course.students.access')}</th>
                  <th className="p-3 text-start">{t('instructor.course.students.status')}</th>
                  <th className="p-3 text-start">{t('instructor.course.students.lectures')}</th>
                  <th className="p-3 text-start">{t('instructor.course.students.since')}</th>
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
                    <td className="p-3">
                      <Badge variant={s.accessType === 'FULL' ? 'accent' : 'default'}>
                        {s.accessType === 'FULL' ? t('instructor.course.students.full') : t('instructor.course.students.lecturesOnly')}
                      </Badge>
                    </td>
                    <td className="p-3">
                      {s.active
                        ? <Badge variant="success">{t('instructor.course.students.active')}</Badge>
                        : <span title={t('instructor.course.students.endedHint')}><Badge variant="error">{t('instructor.course.students.ended')}</Badge></span>}
                    </td>
                    <td className="p-3 text-theme-muted whitespace-nowrap">
                      {s.lecturesStarted ?? 0}
                    </td>
                    <td className="p-3 text-theme-muted whitespace-nowrap">
                      {s.enrollmentDate ? new Date(s.enrollmentDate).toLocaleDateString(i18n.language) : '—'}
                    </td>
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
    </div>
  );
}

export function Pager({ page, pages, onPage, disabled }: { page: number; pages: number; onPage: (p: number) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  if (pages <= 1) return null;
  const nums: (number | '…')[] = [];
  if (pages <= 7) for (let i = 1; i <= pages; i++) nums.push(i);
  else if (page <= 4) nums.push(1, 2, 3, 4, 5, '…', pages);
  else if (page >= pages - 3) nums.push(1, '…', pages - 4, pages - 3, pages - 2, pages - 1, pages);
  else nums.push(1, '…', page - 1, page, page + 1, '…', pages);
  const btn = 'min-w-[32px] h-8 px-2 rounded-lg text-xs font-semibold transition disabled:opacity-30 disabled:cursor-not-allowed';
  return (
    <div className="flex items-center gap-1">
      <button aria-label={t('instructor.course.students.prev')} onClick={() => onPage(Math.max(1, page - 1))} disabled={disabled || page <= 1} className={`${btn} border border-theme-border hover:bg-white/5`}>
        <ChevronLeft className="w-4 h-4 mx-auto rtl:rotate-180" />
      </button>
      {nums.map((n, i) => n === '…'
        ? <span key={`e${i}`} className="px-1">…</span>
        : <button key={n} onClick={() => onPage(n)} disabled={disabled} className={`${btn} ${n === page ? 'bg-accent-500 text-white' : 'border border-theme-border hover:bg-white/5'}`}>{n}</button>)}
      <button aria-label={t('instructor.course.students.next')} onClick={() => onPage(Math.min(pages, page + 1))} disabled={disabled || page >= pages} className={`${btn} border border-theme-border hover:bg-white/5`}>
        <ChevronRight className="w-4 h-4 mx-auto rtl:rotate-180" />
      </button>
    </div>
  );
}

/* ---------------------------------- Files ---------------------------------- */

const TYPES = ['PDF', 'SHEET', 'HOMEWORK', 'ASSIGNMENT', 'REFERENCE', 'OTHER'];

function FilesTab({ course, lectures }: { course: Course; lectures: Lecture[] }) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [type, setType] = useState<string>('ALL');
  const groups = useMemo(() => groupByChapter(course, lectures), [course, lectures]);

  const needle = q.trim().toLowerCase();
  const keep = (f: FileRow) => (type === 'ALL' || f.type === type) && (!needle || f.title.toLowerCase().includes(needle));

  const all = [
    ...course.attachments,
    ...course.chapters.flatMap((c) => c.attachments),
    ...lectures.flatMap((l) => l.attachments),
  ];
  const presentTypes = TYPES.filter((x) => all.some((f) => f.type === x));
  const counts = {
    course: course.attachments.length,
    chapter: course.chapters.reduce((n, c) => n + c.attachments.length, 0),
    lecture: lectures.reduce((n, l) => n + l.attachments.length, 0),
  };

  if (all.length === 0) {
    return <EmptyState icon={<File className="w-8 h-8" />} title={t('instructor.course.files.empty')} description="" />;
  }

  const courseFiles = course.attachments.filter(keep);
  const chapterSections = groups
    .map((g) => ({
      ...g,
      files: g.files.filter(keep),
      lectures: g.lectures.map((l) => ({ ...l, attachments: l.attachments.filter(keep) })).filter((l) => l.attachments.length > 0),
    }))
    .filter((g) => g.files.length > 0 || g.lectures.length > 0);
  const nothing = courseFiles.length === 0 && chapterSections.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} placeholder={t('instructor.course.files.search')} />
        {presentTypes.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {['ALL', ...presentTypes].map((x) => (
              <button
                key={x}
                onClick={() => setType(x)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${type === x ? 'bg-accent-500 text-white border-accent-500' : 'border-theme-border text-theme-muted hover:text-theme-text'}`}
              >
                {x === 'ALL' ? t('instructor.course.files.all') : t(`files.type.${x}`, x)}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="text-xs text-theme-muted">{t('instructor.course.files.summary', counts)}</p>

      {nothing && <p className="text-sm text-theme-muted py-6 text-center">{t('instructor.course.files.noMatch')}</p>}

      {courseFiles.length > 0 && (
        <section className="glass rounded-2xl p-5">
          <h3 className="font-bold text-theme-text flex items-center gap-2"><Folder className="w-4 h-4 text-accent-400" />{t('instructor.course.files.courseFiles')}</h3>
          <p className="text-xs text-theme-muted mb-3">{t('instructor.course.files.courseFilesHint')}</p>
          <FileList files={courseFiles} />
        </section>
      )}

      {chapterSections.map((g) => (
        <section key={g.id} className="glass rounded-2xl p-5 space-y-4">
          <div>
            {g.id === NO_CHAPTER ? (
              <h3 className="font-bold text-theme-text">{t('instructor.course.content.noChapter')}</h3>
            ) : (
              <>
                <p className="text-xs text-theme-muted">{t('instructor.course.content.chapterN', { n: g.n })}</p>
                <h3 className="font-bold text-theme-text">{g.title}</h3>
              </>
            )}
          </div>

          {g.files.length > 0 && (
            <div className="rounded-xl border border-accent-500/20 bg-accent-500/[0.04] p-3">
              <p className="text-xs font-semibold text-accent-400 flex items-center gap-1.5"><FolderOpen className="w-3.5 h-3.5" />{t('instructor.course.files.chapterFiles')}</p>
              <p className="text-[11px] text-theme-muted mb-2">{t('instructor.course.files.chapterFilesHint')}</p>
              <FileList files={g.files} />
            </div>
          )}

          {g.lectures.map((l) => (
            <div key={l.id}>
              <p className="text-sm font-semibold text-theme-text flex items-center gap-1.5 mb-2"><PlayCircle className="w-4 h-4 text-secondary-400" />{l.title}</p>
              <FileList files={l.attachments} />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export function FileList({ files }: { files: FileRow[] }) {
  return (
    <ul className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))]">
      {files.map((f) => <FileItem key={f.id} file={f} />)}
    </ul>
  );
}

function FileItem({ file }: { file: FileRow }) {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState<'' | 'open' | 'download'>('');
  const [error, setError] = useState(false);
  const go = async (download: boolean) => {
    setBusy(download ? 'download' : 'open');
    setError(false);
    const ok = await openStaffFile(file.id, download);
    setError(!ok);
    setBusy('');
  };
  return (
    <li className="flex items-center gap-3 p-3 rounded-xl border border-theme-border bg-theme-card">
      <div className="w-9 h-9 rounded-lg bg-secondary-500/15 text-secondary-400 flex items-center justify-center shrink-0">
        <FileText className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-theme-text line-clamp-2 break-words" title={file.title}>{file.title}</p>
        <p className="text-[11px] text-theme-muted">
          {t(`files.type.${file.type}`, file.type)} · {new Date(file.createdAt).toLocaleDateString(i18n.language)}
        </p>
        {error && <p className="text-[11px] text-error-400">{t('instructor.course.files.openFailed')}</p>}
      </div>
      <button onClick={() => go(false)} disabled={!!busy} title={t('instructor.course.files.open')} aria-label={t('instructor.course.files.open')} className="p-2 rounded-lg hover:bg-white/5 text-theme-muted hover:text-theme-text disabled:opacity-50">
        {busy === 'open' ? <Spinner className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
      <button onClick={() => go(true)} disabled={!!busy} title={t('instructor.course.files.download')} aria-label={t('instructor.course.files.download')} className="p-2 rounded-lg hover:bg-white/5 text-theme-muted hover:text-theme-text disabled:opacity-50">
        {busy === 'download' ? <Spinner className="w-4 h-4" /> : <Download className="w-4 h-4" />}
      </button>
    </li>
  );
}

function FileChip({ file }: { file: FileRow }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => { setBusy(true); await openStaffFile(file.id, false); setBusy(false); }}
      disabled={busy}
      title={t('instructor.course.files.open')}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-theme-border bg-theme-card text-xs text-theme-text hover:border-accent-500/40 max-w-[260px]"
    >
      {busy ? <Spinner className="w-3 h-3" /> : <FileText className="w-3.5 h-3.5 text-accent-400 shrink-0" />}
      <span className="truncate">{file.title}</span>
    </button>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative flex-1 min-w-[200px] max-w-sm">
      <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-theme-muted pointer-events-none" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="input w-full ps-9 py-2 text-sm"
      />
    </div>
  );
}
