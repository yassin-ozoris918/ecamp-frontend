import toast from 'react-hot-toast';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  KeyRound,
  PlayCircle,
  Lock,
  Clock,
  Sparkles,
  CheckCircle2,
  ChevronDown,
  ShieldCheck,
  Gift,
  AlarmClock,
  Download,
  Eye,
  FileText,
  FolderOpen,
} from 'lucide-react';
import { LectureRow, lectureStatus } from './student/LectureRow';
import { ProgressRing } from './common/ProgressRing';
import { formatDate, percent } from '../lib/format';
import { api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import { Link, useRouter } from '../lib/router';
import type { Course, Chapter, Lecture, CourseExamItem, CourseAccessSummary } from '../lib/types';
import { Badge, Spinner } from './ui';
import { Modal } from './Modal';
import { useConfirm, ConfirmDialog } from '../hooks/useConfirm';
import { codeErrorLine } from '../lib/codeErrors';
import { useTranslation } from 'react-i18next';
import { SecureFileViewer } from './SecureFileViewer';

/** A file added to a whole chapter or to the whole course (only sent when the student may open it). */
interface GroupFile {
  id: string;
  title: string;
  type: string;
  canDownload: boolean;
}

export function StudentCourseView({ courseId }: { courseId: string }) {
  const { profile } = useAuth();
  const { navigate } = useRouter();
  const { t, i18n } = useTranslation();

  const [course, setCourse] = useState<Course | null>(null);
  const [access, setAccess] = useState<CourseAccessSummary | null>(null);
  // Chapters the student collapsed (all start open).
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [chapters, setChapters] = useState<(Chapter & { lectures: Lecture[]; files?: GroupFile[] })[]>([]);
  const [courseFiles, setCourseFiles] = useState<GroupFile[]>([]);
  const [viewer, setViewer] = useState<{ id: string; title: string } | null>(null);
  const [standaloneLectures, setStandaloneLectures] = useState<Lecture[]>([]);
  const [exams, setExams] = useState<(CourseExamItem & { isPassed?: boolean; attemptsCount?: number; passGrade?: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const { confirm, state: confirmState, handleConfirm, handleCancel } = useConfirm();

  // Redeem state
  const [redeemModal, setRedeemModal] = useState<{ type: 'LECTURE' | 'COURSE', targetId: string } | null>(null);
  const [redeemCode, setRedeemCode] = useState('');
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [redeemSuccess, setRedeemSuccess] = useState(false);

  const [showExpiredModal, setShowExpiredModal] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!profile) {
      navigate('/auth');
      return;
    }

    if (!silent) setLoading(true);
    try {
      const { data } = await api.get(`/progress/course/${courseId}/syllabus`);
      setCourse(data?.course || null);
      setChapters(Array.isArray(data?.chapters) ? data.chapters : []);
      setStandaloneLectures(Array.isArray(data?.standaloneLectures) ? data.standaloneLectures : []);
      setExams(Array.isArray(data?.exams) ? data.exams : []);
      setCourseFiles(Array.isArray(data?.courseFiles) ? data.courseFiles : []);
      setAccess(data?.access ?? null);
    } catch (e: unknown) {
      if (!silent) setError((e as any)?.response?.data?.message || t('courseView.failedLoadSyllabus'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [profile, courseId, navigate]);

  useEffect(() => {
    loadData();
    const poll = setInterval(() => loadData(true), 20000);
    return () => clearInterval(poll);
  }, [loadData]);

  async function openFile(file: GroupFile, download = false) {
    try {
      const res = await api.get(`/attachments/${file.id}/view${download ? '?download=true' : ''}`);
      if (res.data.viewOnly) setViewer({ id: file.id, title: file.title });
      else if (res.data.url) window.open(res.data.url, '_blank', 'noopener,noreferrer');
    } catch (err: unknown) {
      toast.error((err as any)?.response?.data?.message || t('files.openFailed'));
    }
  }

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !redeemModal) return;
    setRedeemBusy(true);
    setRedeemError(null);
    setRedeemSuccess(false);
    try {
      const code = redeemCode.trim().toUpperCase();
      const payload = { 
        code, 
        targetType: redeemModal.type, 
        targetId: redeemModal.targetId 
      };

      await api.post('/activation-codes/redeem', payload);

      setRedeemSuccess(true);
      setRedeemCode('');
      // Reload the syllabus to unlock the content!
      await loadData();
    } catch (err: unknown) {
      setRedeemError(codeErrorLine(t, err));
    } finally {
      setRedeemBusy(false);
    }
  }

  async function startLecture(lecture: Lecture) {
    if (!profile) return;
    const durationParts = [
      lecture.durationDays ? `${lecture.durationDays}d` : '',
      lecture.durationHours ? `${lecture.durationHours}h` : '',
      lecture.durationMinutes ? `${lecture.durationMinutes}m` : ''
    ].filter(Boolean);
    const hasTimeLimit = durationParts.length > 0;
    const durationStr = hasTimeLimit ? durationParts.join(' ') : null;
    const hasViewLimit = typeof lecture.maxViews === 'number' && lecture.maxViews > 0;
    
    let ok = true;
    if (!course?.isFree) {
      if (!hasTimeLimit && !hasViewLimit) {
        ok = true; // Open immediately without popup if no limits exist
      } else {
        const infoItems = [];
        if (hasTimeLimit) {
          infoItems.push(
            <div key="time" className="flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                {t('courseView.timeLimit', 'Time Limit:')} <strong className="font-bold text-orange-300">{durationStr}</strong>
              </span>
            </div>
          );
        }
        if (hasViewLimit) {
          infoItems.push(
            <div key="views" className="flex items-center gap-2">
              <PlayCircle className="w-4 h-4 shrink-0" />
              <span>
                {t('courseView.viewLimit', 'View Limit:')} <strong className="font-bold text-orange-300">{lecture.maxViews}</strong> {t('courseView.views', 'views')}
              </span>
            </div>
          );
        }

        const infoMessage = infoItems.length > 0 ? (
          <div className="flex flex-col gap-2">
            {infoItems}
          </div>
        ) : undefined;

        ok = await confirm(
          t('courseView.startLecture'),
          t('courseView.startLecturePrompt', 'Are you sure you want to start now?'),
          infoMessage
        );
      }
    }
    
    if (ok) {
      try {
        await api.post(`/lectures/${lecture.id}/start-access`);
        navigate(`/lecture/${lecture.id}`);
      } catch (err: unknown) {
        toast.error((err as any)?.response?.data?.message || t('courseView.failedStart'));
      }
    }
  }

  const allLectures = useMemo(
    () => [...chapters.flatMap((c) => c.lectures), ...standaloneLectures],
    [chapters, standaloneLectures],
  );
  const usable = allLectures.filter((l) => l.isUnlocked && !l.isExpired);
  const completedCount = usable.filter((l) => lectureStatus(l) === 'completed').length;
  const itemsDone = usable.reduce((n, l) => n + (l.progress?.done ?? 0), 0);
  const itemsTotal = usable.reduce((n, l) => n + (l.progress?.total ?? 0), 0);
  const coursePct = percent(itemsDone, itemsTotal);
  // Next lecture to work on: one already in progress, else the first not started.
  const nextLecture =
    usable.find((l) => lectureStatus(l) === 'inProgress') ?? usable.find((l) => lectureStatus(l) === 'notStarted') ?? null;

  const toggleChapter = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const openLecture = (l: Lecture) => (l.isStarted ? navigate(`/lecture/${l.id}`) : startLecture(l));
  const unlockLecture = (l: Lecture) => setRedeemModal({ type: 'LECTURE', targetId: l.id });

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Spinner className="w-8 h-8 text-accent-400" />
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center">
        <p className="text-error-400 mb-4">{error || t('courseView.courseNotFound')}</p>
        <Link to="/dashboard" className="btn-secondary">{t('courseView.backToDashboard')}</Link>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-up">
      {/* Course Hero */}
      <div className="glass rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="absolute top-0 end-0 w-96 h-96 bg-accent-500/10 blur-[100px] rounded-full pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row gap-6 md:gap-8 items-start">
          <div className={`${course.thumbnailUrl ? '' : 'hidden md:block'} w-full md:w-64 aspect-video rounded-2xl overflow-hidden shrink-0 bg-gradient-to-br from-accent-500/30 via-accent-700/20 to-secondary-500/20 border border-theme-border`}>
            {course.thumbnailUrl ? (
              <img src={course.thumbnailUrl} alt={course.title} loading="lazy" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <BookOpen className="w-12 h-12 text-accent-600/60 dark:text-accent-300/60" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 w-full">
            <h1 dir="auto" className="text-3xl md:text-4xl font-display font-bold text-theme-text tracking-tight">
              {course.title}
            </h1>
            <p className="text-theme-muted text-base leading-relaxed max-w-3xl mt-2 whitespace-pre-wrap" dir="auto">
              {course.description || t('courseView.noDesc')}
            </p>

            {/* Access status */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {access?.isFree || course.isFree ? (
                <span className="badge bg-secondary-500/10 text-secondary-700 dark:text-secondary-300">
                  <Gift className="w-3.5 h-3.5" />
                  {t('courseView.freeCourse')}
                </span>
              ) : access?.hasFullCourse ? (
                <span className="badge bg-secondary-500/10 text-secondary-700 dark:text-secondary-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {t('courseView.fullAccess')}
                  {access.courseExpiresAt && (
                    <span className="font-normal opacity-80">· {t('courseView.accessUntil', { date: formatDate(access.courseExpiresAt, i18n.language) })}</span>
                  )}
                </span>
              ) : access?.courseExpired ? (
                <span className="badge bg-error-500/10 text-error-600 dark:text-error-300">
                  <AlarmClock className="w-3.5 h-3.5" />
                  {t('courseView.courseExpired')}
                </span>
              ) : null}
            </div>

            {/* Progress + next step */}
            {usable.length > 0 && (
              <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <ProgressRing value={coursePct} size={52} stroke={5} label={t('courseView.courseProgress')}>
                    <span className="text-xs font-bold text-theme-text">{coursePct}%</span>
                  </ProgressRing>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-theme-text">{t('courseView.courseProgress')}</p>
                    <p className="text-xs text-theme-muted">{t('courseView.lecturesCompleted', { done: completedCount, total: usable.length })}</p>
                  </div>
                </div>
                {nextLecture && (
                  <button type="button" onClick={() => openLecture(nextLecture)} className="btn-primary w-full sm:w-auto sm:max-w-sm">
                    <PlayCircle className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t(nextLecture.isStarted ? 'courseView.continueLecture' : 'courseView.startNext', { title: nextLecture.title })}</span>
                  </button>
                )}
              </div>
            )}

            {!course.isFree && !access?.hasFullCourse && (
              <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  onClick={() => setRedeemModal({ type: 'COURSE', targetId: courseId })}
                  className={`${usable.length > 0 ? 'btn-secondary' : 'btn-primary'} w-full sm:w-auto`}
                >
                  <KeyRound className="w-4 h-4" />
                  {t('courseView.unlockFullCourse')}
                </button>
                <p className="text-xs text-theme-muted">{t('courseView.unlockHint')}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Curriculum */}
      <div>
        <h2 className="text-2xl font-display font-bold text-theme-text mb-6">{t('courseView.courseContent')}</h2>
        
        {(chapters.length === 0 && standaloneLectures.length === 0) ? (
          <div className="glass rounded-2xl p-8 text-center">
            <p className="text-theme-muted">{t('courseView.noLectures')}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {courseFiles.length > 0 && (
              <div className="glass rounded-2xl overflow-hidden">
                <GroupFiles label={t('files.courseFiles')} files={courseFiles} onOpen={openFile} />
              </div>
            )}

            {/* Chapters with lectures */}
            {chapters.map((chapter) => {
              const open = !collapsed.has(chapter.id);
              const done = chapter.lectures.filter((l) => lectureStatus(l) === 'completed').length;
              const avail = chapter.lectures.filter((l) => l.isUnlocked && !l.isExpired).length;
              return (
                <div key={chapter.id} className="glass rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleChapter(chapter.id)}
                    aria-expanded={open}
                    className="w-full p-4 flex items-center gap-3 text-start bg-theme-card/40 hover:bg-theme-card transition-colors"
                  >
                    <ChevronDown className={`w-4 h-4 text-theme-muted shrink-0 transition-transform ${open ? '' : '-rotate-90 rtl:rotate-90'}`} />
                    <div className="flex-1 min-w-0">
                      <h3 dir="auto" className="text-lg font-display font-bold text-theme-text">{chapter.title}</h3>
                      {chapter.description && <p dir="auto" className="text-sm text-theme-muted mt-0.5">{chapter.description}</p>}
                    </div>
                    <span className="shrink-0 text-xs text-theme-muted">
                      {avail > 0
                        ? t('courseView.chapterProgress', { done, total: chapter.lectures.length })
                        : t('courseView.meta.lectures', { count: chapter.lectures.length })}
                    </span>
                  </button>
                  {open && (
                    <div className="divide-y divide-theme-border border-t border-theme-border">
                      {!!chapter.files?.length && <GroupFiles label={t('files.chapterFiles')} files={chapter.files} onOpen={openFile} />}
                      {chapter.lectures.length === 0 ? (
                        <p className="p-4 text-sm text-theme-muted">{t('courseView.noLectures')}</p>
                      ) : (
                        chapter.lectures.map((lecture: Lecture, idx: number) => (
                          <LectureRow
                            key={lecture.id}
                            lecture={lecture}
                            index={idx}
                            onStart={startLecture}
                            onUnlock={unlockLecture}
                            onExpired={() => setShowExpiredModal(true)}
                          />
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Standalone lectures (not in a chapter) */}
            {standaloneLectures.length > 0 && (
              <div className="glass rounded-2xl overflow-hidden divide-y divide-theme-border">
                {standaloneLectures.map((lecture: Lecture, idx: number) => (
                  <LectureRow
                    key={lecture.id}
                    lecture={lecture}
                    index={idx}
                    onStart={startLecture}
                    onUnlock={unlockLecture}
                    onExpired={() => setShowExpiredModal(true)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Exams Section */}
        {exams && exams.length > 0 && (
          <div className="mt-12">
            <h2 className="text-2xl font-display font-bold text-theme-text mb-6">{t('courseView.finalExams')}</h2>
            <div className="space-y-4">
              {exams.map((exam: CourseExamItem & { isPassed?: boolean; attemptsCount?: number; passGrade?: number }) => (
                <div key={exam.id} className="glass rounded-2xl p-5 hover:border-white/[0.12] transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                       <div className="w-12 h-12 rounded-xl bg-accent-500/10 flex items-center justify-center text-accent-700 dark:text-accent-300 shrink-0">
                         <Sparkles className="w-6 h-6" />
                       </div>
                       <div>
                         <h3 className="font-bold text-theme-text text-lg">{exam.title}</h3>
                         <p className="text-sm text-theme-muted mt-1">{exam.description || t('courseView.comprehensive')}</p>
                       </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0 gap-2">
                    {exam.isPassed ? (
                          <Badge variant="success">{t('courseView.passed')}</Badge>
                       ) : (exam.attemptsCount ?? 0) >= exam.maxAttempts ? (
                          <Badge variant="error">{t('courseView.failed')}</Badge>
                       ) : (
                          <Badge variant="default">{t('courseView.attemptsLeft', { count: exam.maxAttempts - (exam.attemptsCount ?? 0) })}</Badge>
                       )}
                       
                       {(!exam.isPassed && (exam.attemptsCount ?? 0) < exam.maxAttempts) && (
                          <Link to={`/exam/${exam.id}`} className="btn-primary mt-2">
                             {t('courseView.openExam')}
                          </Link>
                       )}
                       {exam.isPassed && (
                          <Link to={`/exam/${exam.id}`} className="btn-secondary mt-2">
                             {t('courseView.openExam')}
                          </Link>
                       )}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-6 text-sm text-theme-muted border-t border-white/[0.04] pt-4">
                    <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-theme-muted"/> Passing Score: {exam.passGrade}%</div>
                    {exam.timeLimit && <div className="flex items-center gap-2"><Clock className="w-4 h-4 text-theme-muted"/> Time Limit: {exam.timeLimit} mins</div>}
                    <div className="flex items-center gap-2"><BookOpen className="w-4 h-4 text-theme-muted"/> {exam.questions?.length || 0} Questions</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Redeem Modal */}
      <Modal open={!!redeemModal} onClose={() => { setRedeemModal(null); setRedeemSuccess(false); setRedeemError(null); }} title={t('courseView.redeemModalTitle')}>
        {redeemSuccess ? (
          <div className="py-8 flex flex-col items-center text-center animate-fade-up">
            <div className="w-16 h-16 rounded-full bg-success-500/20 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8 text-success-400" />
            </div>
            <h3 className="text-xl font-bold text-theme-text mb-2">{t('courseView.redeemSuccess')}</h3>
            <button onClick={() => { setRedeemModal(null); setRedeemSuccess(false); }} className="btn-primary w-full justify-center">
              {t('common.close')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleRedeem} className="space-y-4">
            <div>
              <label className="label">{t('courseView.redeemModalTitle')}</label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-theme-muted" />
                <input dir="auto"
                  type="text"
                  required
                  className="input pl-10 font-mono tracking-wider uppercase text-lg"
                  placeholder={t('courseView.codePlaceholder')}
                  value={redeemCode}
                  onChange={e => setRedeemCode(e.target.value)}
                  disabled={redeemBusy}
                />
              </div>
              <p className="text-xs text-theme-muted mt-2">
                {t('courseView.redeemModalDesc', { type: redeemModal?.type === 'COURSE' ? 'course' : 'lecture' })}
              </p>
            </div>

            {redeemError && (
              <div className="p-3 rounded-lg bg-error-500/10 text-error-400 text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 shrink-0" />
                {redeemError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRedeemModal(null)} className="btn-ghost" disabled={redeemBusy}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn-primary" disabled={redeemBusy || !redeemCode.trim()}>
                {redeemBusy ? t('courseView.redeeming') : t('courseView.redeem')}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <SecureFileViewer open={!!viewer} onClose={() => setViewer(null)} title={viewer?.title} attachmentId={viewer?.id} />
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        infoMessage={confirmState.infoMessage}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />

      <Modal open={showExpiredModal} onClose={() => setShowExpiredModal(false)} title={t('courseView.expiredAccessTitle')}>
        <div className="p-4 text-center space-y-4">
          <div className="mx-auto w-12 h-12 bg-error-500/10 text-error-400 rounded-full flex items-center justify-center mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <p className="text-theme-text text-lg font-medium">
            {t('courseView.expiredAccessMessage')}
            <a href="tel:01221822703" className="text-primary-400 font-bold hover:underline" dir="ltr">01221822703</a>.
          </p>
          <button onClick={() => setShowExpiredModal(false)} className="btn-primary w-full mt-4">
            {t('common.ok', 'OK')}
          </button>
        </div>
      </Modal>
    </div>
  );
}

/** Files added to a whole chapter or course: a small list above the lectures. */
function GroupFiles({ label, files, onOpen }: { label: string; files: GroupFile[]; onOpen: (f: GroupFile, download?: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <div className="p-3 sm:p-4 bg-accent-500/[0.04]">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-theme-muted mb-2">
        <FolderOpen className="w-3.5 h-3.5" />
        {label}
      </p>
      <ul className="space-y-1.5">
        {files.map((f) => (
          <li key={f.id} className="flex items-center gap-3 rounded-xl border border-theme-border bg-theme-bg px-3 py-2">
            <span className="w-8 h-8 rounded-lg bg-accent-500/10 text-accent-700 dark:text-accent-300 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p dir="auto" className="text-sm font-medium text-theme-text truncate" title={f.title}>
                {f.title}
              </p>
              <p className="text-[11px] text-theme-muted">{t(`files.type.${f.type}`, f.type)}</p>
            </div>
            <button type="button" onClick={() => onOpen(f)} className="btn-primary !py-1.5 !px-3 text-sm shrink-0">
              <Eye className="w-4 h-4" />
              <span className="hidden sm:inline">{t('files.view')}</span>
            </button>
            {f.canDownload && (
              <button
                type="button"
                onClick={() => onOpen(f, true)}
                className="btn-secondary !py-1.5 !px-3 text-sm shrink-0"
                aria-label={t('files.download')}
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline">{t('files.download')}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
