import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyRound,
  
  Flame,
  Star,
  Trophy,
  CheckCircle2,
  PlayCircle,
  BookOpen,
} from 'lucide-react';
import { client } from '../lib/api';
import { useAuth } from '../lib/authContext';
import { Link } from '../lib/router';
import type { Course, CourseProgressItem } from '../lib/types';
import { Badge, EmptyState, ProgressBar, Skeleton } from './ui';
import { useTranslation } from 'react-i18next';
import { useCountUp } from '../hooks/useCountUp';

import { COURSE_COVERS } from '../lib/covers';
import { ContinueLearning } from './student/ContinueLearning';
import { HelpCenter } from './HelpCenter';

export function StudentDashboard() {
  const { profile } = useAuth();
  const [courses, setCourses] = useState<CourseProgressItem[]>([]);
  const [catalogCourses, setCatalogCourses] = useState<Course[]>([]);
  const [activeTab, setActiveTab] = useState<'my-courses' | 'catalog' | 'help'>('my-courses');
  const [stats, setStats] = useState<{ xp: number; streakDays: number; rank: number | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const { t } = useTranslation();

  const ownedCourseIds = useMemo(() => new Set((Array.isArray(courses) ? courses : []).map(c => c.id)), [courses]);

  const loadData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [dashboardData, catalogData, statsData] = await Promise.all([
        client.get<CourseProgressItem[]>('/progress/dashboard').catch(() => []),
        client.get<Course[]>('/courses/student').catch(() => []),
        client.get<{ xp: number; streakDays: number; rank: number | null }>('/gamification/my-stats').catch(() => null),
      ]);
      setCourses(Array.isArray(dashboardData) ? dashboardData : []);
      setCatalogCourses(Array.isArray(catalogData) ? catalogData : []);
      setStats(statsData);
    } catch (e) {
      console.error(e);
      setCourses([]);
      setCatalogCourses([]);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-8 animate-fade-up">
      {/* Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-sm text-theme-muted">{t(greetingKey())}</p>
          <h1 className="text-3xl sm:text-4xl font-display font-extrabold mt-1 pb-1 bg-gradient-to-r from-[#12298f] via-accent-700 to-[#1cc0d0] dark:from-white dark:via-accent-200 dark:to-accent-400 bg-clip-text text-transparent">{profile?.full_name}</h1>
        </div>
      </div>

      {/* Resume + access ending soon */}
      <ContinueLearning />

      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 stagger">
        <StatCard
          icon={<Star className="w-5 h-5" />}
          label={t('dashboard.totalXp')}
          value={stats?.xp ?? 0}
          color="text-white"
          bg="bg-gradient-to-br from-gold-300 to-warning-600 shadow-[0_8px_18px_-8px_rgba(234,179,8,0.9)]"
          loading={loading}
        />
        <StatCard
          icon={<Flame className="w-5 h-5" />}
          label={t('dashboard.dayStreak')}
          value={stats?.streakDays ?? 0}
          color="text-white"
          bg="bg-gradient-to-br from-orange-400 to-rose-600 shadow-[0_8px_18px_-8px_rgba(249,115,22,0.9)]"
          loading={loading}
        />
        <StatCard
          icon={<BookOpen className="w-5 h-5" />}
          label={t('dashboard.courses')}
          value={courses.length}
          color="text-white"
          bg="bg-gradient-to-br from-accent-400 to-accent-700 shadow-[0_8px_18px_-8px_rgba(6,182,212,0.9)]"
          loading={loading}
        />
        <StatCard
          icon={<Trophy className="w-5 h-5" />}
          label={t('dashboard.globalRank')}
          value={stats?.rank ? `#${stats.rank}` : '—'}
          color="text-white"
          bg="bg-gradient-to-br from-secondary-400 to-secondary-700 shadow-[0_8px_18px_-8px_rgba(16,185,129,0.9)]"
          loading={loading}
        />
      </div>

      {/* Active courses */}
      <div>
        <div className="flex items-center justify-between gap-4 mb-4 border-b border-theme-border pb-2">
          <div className="flex gap-5 sm:gap-6 overflow-x-auto scrollbar-thin -mb-2 pb-2 min-w-0">
            <button
              onClick={() => setActiveTab('my-courses')}
              className={`shrink-0 whitespace-nowrap text-base sm:text-lg font-display font-bold pb-2 transition-colors relative ${activeTab === 'my-courses' ? 'text-theme-text' : 'text-theme-muted hover:text-theme-text'}`}
            >
              {t('dashboard.yourCourses')}
              {activeTab === 'my-courses' && <div className="absolute -bottom-[9px] inset-x-0 h-[3px] bg-gradient-to-r from-accent-400 to-[#12298f] dark:to-accent-200 rounded-t animate-grow-x" />}
            </button>
            <button
              onClick={() => setActiveTab('catalog')}
              className={`shrink-0 whitespace-nowrap text-base sm:text-lg font-display font-bold pb-2 transition-colors relative ${activeTab === 'catalog' ? 'text-theme-text' : 'text-theme-muted hover:text-theme-text'}`}
            >
              {t('dashboard.courseCatalog')}
              {activeTab === 'catalog' && <div className="absolute -bottom-[9px] inset-x-0 h-[3px] bg-gradient-to-r from-accent-400 to-[#12298f] dark:to-accent-200 rounded-t animate-grow-x" />}
            </button>
            <button
              onClick={() => setActiveTab('help')}
              className={`shrink-0 whitespace-nowrap text-base sm:text-lg font-display font-bold pb-2 transition-colors relative ${activeTab === 'help' ? 'text-theme-text' : 'text-theme-muted hover:text-theme-text'}`}
            >
              {t('nav.help', 'Help & Guides')}
              {activeTab === 'help' && <div className="absolute -bottom-[9px] inset-x-0 h-[3px] bg-gradient-to-r from-accent-400 to-[#12298f] dark:to-accent-200 rounded-t animate-grow-x" />}
            </button>
          </div>
          {courses.length > 0 && activeTab === 'my-courses' && (
            <Link to="/leaderboard" className="hidden sm:inline shrink-0 text-sm text-accent-700 dark:text-accent-300 hover:text-accent-200">
              {t('dashboard.viewLeaderboard')}
            </Link>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-3xl neu-raised overflow-hidden" aria-hidden="true">
                <div className="skeleton-sheen !rounded-none h-32" />
                <div className="p-5 space-y-3">
                  <div className="skeleton-sheen h-5 w-3/4" />
                  <div className="skeleton-sheen h-3 w-1/3" />
                  <div className="skeleton-sheen h-2 w-full mt-6" />
                  <div className="skeleton-sheen h-4 w-28" />
                </div>
              </div>
            ))}
          </div>
        ) : activeTab === 'help' ? (
          <HelpCenter />
        ) : activeTab === 'my-courses' ? (
          (!Array.isArray(courses) || courses.length === 0) ? (
            <EmptyState
              icon={<KeyRound className="w-8 h-8" />}
              title={t('dashboard.noCoursesYet')}
              description={t('dashboard.noCoursesDesc')}
              action={
                <button onClick={() => setActiveTab('catalog')} className="btn-primary">
                  <BookOpen className="w-4 h-4" />
                  {t('dashboard.browseCatalog')}
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 stagger">
              {(Array.isArray(courses) ? courses : []).map((course) => {
                const pct = course.progressPct ?? 0;
                const cover = COURSE_COVERS[course.id] ?? COURSE_COVERS.default;
                return (
                  <Link
                    key={course.id}
                    to={`/course/${course.id}`}
                    className="group neu-raised lift-card rounded-3xl overflow-hidden focus:outline-none focus-visible:ring-4 focus-visible:ring-accent-400/40"
                  >
                    {/* Cover */}
                    <div
                      className="h-32 relative overflow-hidden bg-gradient-to-br bg-theme-secondary"
                      style={{ background: course.thumbnailUrl ? 'none' : cover.gradient }}
                    >
                      {course.thumbnailUrl ? (
                        <img src={course.thumbnailUrl} alt={course.title} className="w-full h-full object-cover absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105" />
                      ) : (
                        <BookOpen className="absolute bottom-3 end-4 w-14 h-14 text-white/25 transition-transform duration-700 group-hover:scale-110 group-hover:-rotate-6" aria-hidden="true" />
                      )}
                      <div className="absolute inset-0 bg-theme-bg/20" />
                      {pct >= 100 ? (
                        <div className="absolute top-2 end-3">
                          <Badge variant="success" className="!bg-black/40 !text-white !border-white/20 backdrop-blur-sm">
                            <CheckCircle2 className="w-3 h-3" />
                            {t('dashboard.complete')}
                          </Badge>
                        </div>
                      ) : (
                        course.isFree && (
                          <div className="absolute top-2 end-3">
                            <Badge variant="success" className="bg-emerald-500/90 text-white border-emerald-400 font-bold shadow-lg shadow-emerald-500/20">
                              FREE
                            </Badge>
                          </div>
                        )
                      )}
                    </div>

                    {/* Content */}
                    <div className="p-5">
                      <p className="font-display font-bold text-theme-text text-lg leading-snug group-hover:text-accent-700 dark:group-hover:text-accent-200 transition-colors">
                        {course.title}
                      </p>
                      <p className="text-xs text-theme-muted mt-1">
                        {course.instructorName ? t('dashboard.byInstructor', { name: course.instructorName }) : ''}
                      </p>
                      <p className="text-xs text-theme-muted mt-1 line-clamp-2">{course.description}</p>

                      <div className="mt-4">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-theme-muted">{t('dashboard.progress')}</span>
                          <span className="font-semibold text-theme-muted">{Math.round(pct)}%</span>
                        </div>
                        <ProgressBar value={pct} variant="accent" className="!h-2.5 !bg-[var(--neu-inset)] shadow-[inset_1px_1px_3px_var(--neu-dark)]" />
                      </div>

                      <div className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-accent-700 dark:text-accent-300">
                        <PlayCircle className="w-4 h-4 transition-transform duration-300 group-hover:scale-125" />
                        <span>{pct > 0 ? t('dashboard.continue') : t('dashboard.startLearning')}</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )
        ) : activeTab === 'catalog' ? (
          (!Array.isArray(catalogCourses) || catalogCourses.length === 0) ? (
            <EmptyState
              icon={<BookOpen className="w-8 h-8" />}
              title={t('dashboard.catalogEmpty')}
              description={t('dashboard.catalogEmptyDesc')}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 stagger">
              {(Array.isArray(catalogCourses) ? catalogCourses : []).map((course) => {
                const cover = COURSE_COVERS[course.id] ?? COURSE_COVERS.default;
                const isOwned = ownedCourseIds.has(course.id);
                return (
                  <div key={course.id} className="relative">
                    {isOwned ? (
                      <div className="group neu-raised rounded-3xl overflow-hidden flex flex-col cursor-not-allowed opacity-80 h-full">
                        <div
                          className="h-32 relative bg-gradient-to-br bg-theme-secondary"
                          style={{ background: course.thumbnailUrl ? 'none' : cover.gradient }}
                        >
                          {course.thumbnailUrl && (
                            <img src={course.thumbnailUrl} alt={course.title} className="w-full h-full object-cover absolute inset-0 grayscale-[50%]" />
                          )}
                          <div className="absolute inset-0 bg-theme-bg/40 backdrop-blur-[2px] z-0" />
                          <div className="absolute inset-0 flex flex-col items-center justify-center z-10">
                            <Badge variant="accent" className="bg-accent-500/90 text-white border-accent-400 font-bold shadow-xl shadow-accent-500/30 px-3 py-1.5 text-xs text-center whitespace-normal">
                              {t('dashboard.alreadyAddedBadge')}
                            </Badge>
                          </div>
                          <div className="absolute top-2 right-2 flex flex-col gap-2 items-end z-20">
                            {course.isFree && (
                              <Badge variant="success" className="bg-emerald-500/90 text-white border-emerald-400 font-bold shadow-lg shadow-emerald-500/20">
                                FREE
                              </Badge>
                            )}
                            <Badge variant="default" className="bg-black/60 backdrop-blur-md border-theme-border">
                              {course.lectures?.length || 0} {t('dashboard.lectures')}
                            </Badge>
                          </div>
                        </div>
                        <div className="p-5 flex-1 flex flex-col">
                          <p className="font-display font-bold text-theme-text text-lg leading-snug">
                            {course.title}
                          </p>
                          <div className="mt-1 flex -space-x-2">
                            {course.instructors?.map((inst: any) => (
                              <div key={inst.instructor.id} className="w-6 h-6 rounded-full border-2 border-base-900 bg-theme-secondary flex items-center justify-center text-[10px] font-bold text-theme-text shadow-sm relative z-[1]" title={inst.instructor.fullName}>
                                {inst.instructor?.profilePictureUrl ? (
                                  <img src={inst.instructor.profilePictureUrl} alt={inst.instructor.fullName} className="w-full h-full rounded-full object-cover" />
                                ) : (
                                  inst.instructor?.fullName?.charAt(0) || '?'
                                )}
                              </div>
                            ))}
                          </div>
                          <p className="text-xs text-theme-muted mt-2 line-clamp-2">{course.description}</p>
                          <div className="mt-auto pt-4 flex gap-2">
                            <div className="btn-secondary w-full justify-center text-xs py-2 pointer-events-none bg-accent-500/10 text-accent-700 dark:text-accent-300 border-accent-500/20">
                              {t('dashboard.alreadyOwned')}
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <a
                        href={`#/course/${course.id}`}
                        className="group neu-raised lift-card rounded-3xl overflow-hidden flex flex-col cursor-pointer h-full focus:outline-none focus-visible:ring-4 focus-visible:ring-accent-400/40"
                      >
                        <div
                          className="h-32 relative overflow-hidden bg-gradient-to-br bg-theme-secondary"
                          style={{ background: course.thumbnailUrl ? 'none' : cover.gradient }}
                        >
                          {course.thumbnailUrl && (
                            <img src={course.thumbnailUrl} alt={course.title} className="w-full h-full object-cover absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105" />
                          )}
                          <div className="absolute inset-0 bg-theme-bg/20" />
                          <div className="absolute top-2 right-2 flex flex-col gap-2 items-end">
                            {course.isFree && (
                              <Badge variant="success" className="bg-emerald-500/90 text-white border-emerald-400 font-bold shadow-lg shadow-emerald-500/20">
                                FREE
                              </Badge>
                            )}
                            <Badge variant="default" className="bg-black/60 backdrop-blur-md border-theme-border">
                              {course.lectures?.length || 0} {t('dashboard.lectures')}
                            </Badge>
                          </div>
                        </div>
                        <div className="p-5 flex-1 flex flex-col">
                          <p className="font-display font-bold text-theme-text text-lg leading-snug group-hover:text-accent-700 dark:group-hover:text-accent-200 transition-colors">
                            {course.title}
                          </p>
                          <div className="mt-1 flex -space-x-2">
                            {course.instructors?.map((inst: any) => (
                              <div key={inst.instructor.id} className="w-6 h-6 rounded-full border-2 border-base-900 bg-theme-secondary flex items-center justify-center text-[10px] font-bold text-theme-text shadow-sm relative z-[1]" title={inst.instructor.fullName}>
                                {inst.instructor?.profilePictureUrl ? (
                                  <img src={inst.instructor.profilePictureUrl} alt={inst.instructor.fullName} className="w-full h-full rounded-full object-cover" />
                                ) : (
                                  inst.instructor?.fullName?.charAt(0) || '?'
                                )}
                              </div>
                            ))}
                          </div>
                          <p className="text-xs text-theme-muted mt-2 line-clamp-2">{course.description}</p>
                          <div className="mt-auto pt-4 flex gap-2">
                            <div className="btn-secondary w-full justify-center text-xs py-2 pointer-events-none">
                              {t('dashboard.viewDetails')}
                            </div>
                          </div>
                        </div>
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : null}
      </div>

    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  color,
  bg,
  loading,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  color: string;
  bg: string;
  loading?: boolean;
}) {
  return (
    <div className="group neu-raised lift-card rounded-3xl p-4 sm:p-5 flex items-center gap-3 sm:gap-4">
      <div className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-2xl neu-inset flex items-center justify-center">
        <span className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl ${bg} flex items-center justify-center ${color} transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110`}>
          {icon}
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-xl sm:text-2xl font-bold text-theme-text leading-tight tabular-nums">
          {loading ? <Skeleton className="h-7 w-16" /> : typeof value === 'number' ? <CountUp value={value} /> : value}
        </p>
        <p className="text-[11px] sm:text-xs text-theme-muted uppercase tracking-wide truncate">{label}</p>
      </div>
    </div>
  );
}

/** Number that counts up when the dashboard loads. */
function CountUp({ value }: { value: number }) {
  return <>{useCountUp(value).toLocaleString()}</>;
}

/** "Good morning / afternoon / evening" by the student's local time. */
function greetingKey() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'dashboard.goodMorning';
  if (h >= 12 && h < 17) return 'dashboard.goodAfternoon';
  return 'dashboard.goodEvening';
}
