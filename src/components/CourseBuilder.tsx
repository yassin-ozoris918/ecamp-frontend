import toast from 'react-hot-toast';
import axios from 'axios';
import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useQueryClient, useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Plus,
  BookOpen,
  FileQuestion,
  Trash2,
  Sparkles,
  Upload,
  Check,
  ChevronDown,
  ChevronRight,
  Users,
  GraduationCap,
  Pencil,
  Settings,
  ArrowUp,
  ArrowDown,
  Download,
  Lock,
  Unlock as LockOpen,
  FolderInput,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import { Link } from '../lib/router';
import type { Course, BuilderChapter, BuilderLecture, BuilderItem, CourseInstructor, UserListItem, ExamQuestion, ExamAnswer, GeneratedQuestion } from '../lib/types';
import { Badge, EmptyState, Skeleton } from './ui';
import { Modal } from './Modal';
import { AIQuizModal } from './InstructorDashboard';
import { useConfirm, ConfirmDialog } from '../hooks/useConfirm';
import { QuizBuilderModal } from './QuizBuilderModal';
import { AttachmentsModal } from './AttachmentsModal';
import { LectureSequenceBuilder } from './LectureSequenceBuilder';
import { LectureFilesSection } from './LectureFilesSection';
import { AIQuestionReviewStudio } from './AIQuestionReviewStudio';
import { CourseTargetingModal } from './CourseTargetingModal';
import { InlineRename } from './common/InlineRename';
import { LectureMoveCopyModal } from './LectureMoveCopyModal';

export function CourseSettingsPanel({ courseId }: { courseId: string }) {
  const queryClient = useQueryClient();
  const [selectedInstructorId, setSelectedInstructorId] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [targetingModalOpen, setTargetingModalOpen] = useState(false);

  const { data: globalInstructors = [] } = useQuery({
    queryKey: ['global', 'instructors'],
    queryFn: async () => {
      const res = await api.get('/admin/users?role=INSTRUCTOR');
      return res.data.items || res.data;
    }
  });

  const { data: courseDetails } = useQuery({
    queryKey: ['course', courseId],
    queryFn: async () => {
      const res = await api.get(`/courses/${courseId}`);
      return res.data;
    }
  });

  const assignMutation = useMutation({
    mutationFn: async (instructorId: string) => {
      return api.post(`/courses/${courseId}/instructors`, { instructorId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['course', courseId] });
      setSelectedInstructorId('');
      setFeedback('Instructor successfully added to the database team!');
    },
    onError: (err: unknown) => {
      setFeedback((err as any)?.response?.data?.message || 'Failed to assign instructor.');
    }
  });

  const toggleFreeMutation = useMutation({
    mutationFn: async (isFree: boolean) => {
      return api.put(`/courses/${courseId}`, { 
        title: courseDetails.title,
        description: courseDetails.description,
        audienceType: courseDetails.audienceType,
        isFree
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['course', courseId] });
      setFeedback('Course pricing status updated.');
    },
    onError: (err: unknown) => {
      setFeedback((err as any)?.response?.data?.message || 'Failed to update course.');
    }
  });

  const toggleDownloadMutation = useMutation({
    mutationFn: async (allowFileDownload: boolean) => {
      return api.put(`/courses/${courseId}`, {
        title: courseDetails.title,
        description: courseDetails.description,
        audienceType: courseDetails.audienceType,
        allowFileDownload
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['course', courseId] });
      queryClient.invalidateQueries({ queryKey: ['attachments'] });
      setFeedback('Course file download policy updated.');
    },
    onError: (err: unknown) => {
      setFeedback((err as any)?.response?.data?.message || 'Failed to update course.');
    }
  });

  const removeMutation = useMutation({
    mutationFn: async (targetInstructorId: string) => {
      return api.delete(`/courses/${courseId}/instructors/${targetInstructorId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['course', courseId] });
      setFeedback('Instructor successfully removed.');
    },
    onError: (err: unknown) => {
      setFeedback((err as any)?.response?.data?.message || 'Failed to remove instructor.');
    }
  });

  return (
    <div className="rounded-2xl border border-theme-border bg-theme-card p-6 text-theme-text space-y-6">
      <div className="flex items-center justify-between border-b border-theme-border pb-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-cyan-400" />
          <div>
            <h3 className="text-md font-bold">Target Academic Audience</h3>
            <p className="text-xs text-theme-muted">Determines catalog visibility for students based on their profile.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setTargetingModalOpen(true)}
            className="btn-ghost py-1 px-3 text-xs border border-theme-border hover:bg-theme-secondary"
          >
            Edit Targeting
          </button>
        </div>
      </div>

      {courseDetails && (
        <div className="mt-4 rounded-xl bg-theme-secondary/30 p-4 border border-theme-border text-sm">
          {courseDetails.audienceType === 'HIGH_SCHOOL' ? (
            <div className="grid grid-cols-2 gap-y-3">
              <div className="col-span-2 font-bold text-cyan-400 mb-1">Education Level: High School</div>
              <div><span className="text-theme-muted">School System:</span> <span className="font-medium ml-2">{courseDetails.targetHighSchoolSystem || 'Any'}</span></div>
              <div><span className="text-theme-muted">Grade:</span> <span className="font-medium ml-2">{courseDetails.targetHighSchoolGrade?.replace('_', ' ') || 'Any'}</span></div>
              <div><span className="text-theme-muted">Study Mode:</span> <span className="font-medium ml-2">{courseDetails.targetStudyMode || 'Any'}</span></div>
              <div><span className="text-theme-muted">Study Language:</span> <span className="font-medium ml-2">{courseDetails.targetStudyLanguage || 'Any'}</span></div>
              {courseDetails.targetHighSchoolSystem === 'TRADITIONAL' && (
                <div><span className="text-theme-muted">Branch:</span> <span className="font-medium ml-2">{courseDetails.targetTraditionalBranch || 'Any'}</span></div>
              )}
              {courseDetails.targetHighSchoolSystem === 'BACCALAUREATE' && (
                <div className="col-span-2"><span className="text-theme-muted">Baccalaureate Path:</span> <span className="font-medium ml-2">{courseDetails.targetBaccalaureatePath || 'Any'}</span></div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-y-3">
              <div className="col-span-1 md:col-span-2 font-bold text-cyan-400 mb-1">Education Level: University</div>
              <div className="col-span-1 md:col-span-2"><span className="text-theme-muted">University:</span> <span className="font-medium ml-2">{courseDetails.targetUniversityId ? courseDetails.targetUniversityRel?.nameEn || courseDetails.targetUniversityId : 'Any'}</span></div>
              <div><span className="text-theme-muted">Faculty / College:</span> <span className="font-medium ml-2">{courseDetails.targetFacultyId ? courseDetails.targetFacultyRel?.nameEn || courseDetails.targetFacultyId : 'Any'}</span></div>
              <div><span className="text-theme-muted">Department:</span> <span className="font-medium ml-2">{courseDetails.targetDepartmentId ? courseDetails.targetDepartmentRel?.nameEn || courseDetails.targetDepartmentId : 'Any'}</span></div>
              <div className="col-span-1 md:col-span-2"><span className="text-theme-muted">Program / Specialization:</span> <span className="font-medium ml-2">{courseDetails.targetProgramId ? courseDetails.targetProgramRel?.nameEn || courseDetails.targetProgramId : 'Any'}</span></div>
            </div>
          )}
        </div>
      )}

      {courseDetails && (
        <CourseTargetingModal 
          isOpen={targetingModalOpen} 
          onClose={() => setTargetingModalOpen(false)} 
          course={courseDetails} 
        />
      )}

      <div className="flex items-center justify-between border-b border-theme-border pb-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-emerald-400" />
          <div>
            <h3 className="text-md font-bold">Course Pricing</h3>
            <p className="text-xs text-theme-muted">Make course free and bypass activation codes.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {courseDetails?.isFree && (
            <span className="rounded-full bg-emerald-500/10 border border-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-400 uppercase tracking-wider">
              FREE
            </span>
          )}
          <button
            onClick={() => toggleFreeMutation.mutate(!courseDetails?.isFree)}
            disabled={toggleFreeMutation.isPending}
            className={`btn-ghost py-1 px-3 text-xs border ${courseDetails?.isFree ? 'border-emerald-500/30 hover:bg-emerald-500/10' : 'border-theme-border hover:bg-theme-secondary'}`}
          >
            {courseDetails?.isFree ? 'Make Paid' : 'Make Free'}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between border-b border-theme-border pb-4">
        <div className="flex items-center gap-2">
          <Download className="h-5 w-5 text-amber-400" />
          <div>
            <h3 className="text-md font-bold">File Downloads</h3>
            <p className="text-xs text-theme-muted">Default for all lecture files in this course. Individual files can override it.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${courseDetails?.allowFileDownload === false ? 'bg-red-500/10 border-red-400/20 text-red-400' : 'bg-emerald-500/10 border-emerald-400/20 text-emerald-400'}`}>
            {courseDetails?.allowFileDownload === false ? 'View only' : 'Downloadable'}
          </span>
          <button
            id="toggle-course-file-download"
            onClick={() => toggleDownloadMutation.mutate(courseDetails?.allowFileDownload === false)}
            disabled={!courseDetails || toggleDownloadMutation.isPending}
            className="btn-ghost py-1 px-3 text-xs border border-theme-border hover:bg-theme-secondary"
          >
            {courseDetails?.allowFileDownload === false ? 'Allow Downloads' : 'Disable Downloads'}
          </button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-cyan-400" />
          <h3 className="text-md font-bold">Assigned Teaching Team</h3>
        </div>

        {feedback && (
          <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/20 p-3 text-xs text-cyan-300">{feedback}</div>
        )}

        <div className="space-y-2">
          {courseDetails?.instructors?.map((item: CourseInstructor) => (
            <div key={item.instructor.id} className="flex items-center justify-between rounded-xl bg-theme-secondary p-3 text-xs border border-theme-border">
              <div className="flex flex-col">
                <span className="font-semibold text-theme-muted">{item.instructor.email}</span>
                <span className="text-[10px] text-theme-muted font-mono">ID: {item.instructor.id.slice(0,8)}...</span>
              </div>
              <button 
                onClick={() => removeMutation.mutate(item.instructor.id)}
                disabled={removeMutation.isPending}
                className="p-1 rounded text-theme-muted hover:text-error-400 hover:bg-error-500/10 transition-colors disabled:opacity-50"
                title="Remove Instructor"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); if(selectedInstructorId) assignMutation.mutate(selectedInstructorId); }} className="flex gap-2 pt-2 border-t border-theme-border/60">
          <select value={selectedInstructorId} onChange={(e) => setSelectedInstructorId(e.target.value)} className="flex-1 rounded-xl border border-theme-border bg-theme-secondary p-3 text-xs outline-none text-theme-muted focus:border-cyan-500">
            <option value="">Select Instructor to Add...</option>
            {globalInstructors.map((ins: UserListItem) => (
              <option key={ins.id} value={ins.id}>{ins.fullName} ({ins.email})</option>
            ))}
          </select>
          <button type="submit" disabled={!selectedInstructorId || assignMutation.isPending} className="rounded-xl bg-cyan-500 px-4 py-3 text-xs font-bold text-black hover:bg-cyan-400 transition disabled:opacity-40">
            Add Teacher
          </button>
        </form>
      </div>
    </div>
  );
}

export interface Exam {
  id: string;
  title: string;
  description: string;
  timeLimit: number | null;
  maxAttempts: number;
  passGrade: number;
  isPublished: boolean;
  chapterId?: string;
  _count?: { attempts: number };
  questions?: ExamQuestion[];
}

export function CourseBuilder({ courseId }: { courseId: string }) {
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [chapters, setChapters] = useState<BuilderChapter[]>([]);
  const [unassignedLectures, setUnassignedLectures] = useState<BuilderLecture[]>([]);
  const [items, setItems] = useState<Record<string, BuilderItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());
  const [expandedLecs, setExpandedLecs] = useState<Set<string>>(new Set());
  const [createChapOpen, setCreateChapOpen] = useState(false);
  const [createLecOpen, setCreateLecOpen] = useState(false);
  const { confirm, state: confirmState, handleConfirm, handleCancel } = useConfirm();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);

  const [editExam, setEditExam] = useState<Exam | null>(null);
  const [editQuiz, setEditQuiz] = useState<any | null>(null);

  const [exams, setExams] = useState<Exam[]>([]);
  const [createExamOpen, setCreateExamOpen] = useState(false);
  const [createChapterExamId, setCreateChapterExamId] = useState<string | null>(null);
  const [addQuestionTargetId, setAddQuestionTargetId] = useState<string | null>(null);
  const [addQuestionTargetType, setAddQuestionTargetType] = useState<'EXAM' | 'QUIZ' | null>(null);
  const [aiStudioExamId, setAiStudioExamId] = useState<string | null>(null);
  const [aiStudioQuestions, setAiStudioQuestions] = useState<GeneratedQuestion[]>([]);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeAiExamId, setActiveAiExamId] = useState<string | null>(null);
  const [isAiExtracting, setIsAiExtracting] = useState(false);
  
  // Attachments state
  const [attachmentsModalOpen, setAttachmentsModalOpen] = useState(false);
  const [attachmentsTargetId, setAttachmentsTargetId] = useState<string>('');
  const [attachmentsTargetType, setAttachmentsTargetType] = useState<'COURSE' | 'CHAPTER'>('COURSE');
  const [attachmentsTitle, setAttachmentsTitle] = useState<string>('');
  
  const [issueCertOpen, setIssueCertOpen] = useState(false);

  const [aiModalLecInfo, setAiModalLecInfo] = useState<{
    lectureId: string;
    title?: string;
    description?: string;
    passGrade?: number;
    timeLimit?: number;
  } | null>(null);

  const examsByChapter = useMemo(() => {
    const map: Record<string, Exam[]> = {};
    for (const exam of exams) {
      if (exam.chapterId) {
        (map[exam.chapterId] ??= []).push(exam);
      }
    }
    return map;
  }, [exams]);

  const finalExams = useMemo(() => exams.filter(e => !e.chapterId), [exams]);

  // Only the first load shows the full-page spinner; later reloads (after a rename, move, lock…)
  // refresh in place so the page does not jump.
  const loadedCourseRef = useRef<string | null>(null);
  const load = useCallback(async () => {
    if (!profile) return;
    if (loadedCourseRef.current !== courseId) setLoading(true);

    try {
      const [builderRes, examsRes] = await Promise.all([
        api.get(`/courses/${courseId}/builder`),
        api.get(`/exams/course/${courseId}`)
      ]);

      setCourse(builderRes.data.course);
      setChapters(builderRes.data.chapters || []);
      setUnassignedLectures(builderRes.data.unassignedLectures || []);

      const itemsMap: Record<string, BuilderItem[]> = {};
      const allLectures: BuilderLecture[] = [
        ...(builderRes.data.unassignedLectures || []),
        ...(builderRes.data.chapters || []).flatMap((c: BuilderChapter) => c.lectures || []),
      ];
      allLectures.forEach((lec: BuilderLecture) => {
        itemsMap[lec.id] = lec.items;
      });
      setItems(itemsMap);

      setExams(examsRes.data);
      loadedCourseRef.current = courseId;
    } catch (e) {
      console.error(e);
    }

    setLoading(false);
  }, [profile, courseId]);

  useEffect(() => { load(); }, [load]);

  // --- Reorder chapters (up / down arrows on each chapter)
  const [chapterBusy, setChapterBusy] = useState(false);
  const moveChapter = async (index: number, dir: 'up' | 'down') => {
    const to = dir === 'up' ? index - 1 : index + 1;
    if (to < 0 || to >= chapters.length) return;
    const next = [...chapters];
    [next[index], next[to]] = [next[to], next[index]];
    setChapters(next.map((c, i) => ({ ...c, orderIndex: i })));
    setChapterBusy(true);
    try {
      await api.post('/reorder', { entityType: 'chapter', parentId: courseId, items: next.map((c, i) => ({ id: c.id, orderIndex: i })) });
    } catch (err: unknown) {
      toast.error((err as any)?.response?.data?.message || 'Could not reorder the chapters.');
    } finally {
      setChapterBusy(false);
      load();
    }
  };

  // --- Publish / hide lectures (e.g. hide everything at the end of the term, release again one by one)
  const [bulkBusy, setBulkBusy] = useState(false);
  const [publishAllOpen, setPublishAllOpen] = useState(false);
  const lectureCounts = useMemo(() => {
    const all = [...unassignedLectures, ...chapters.flatMap((c) => c.lectures || [])];
    const hidden = all.filter((l) => l.isPublished === false).length;
    return { total: all.length, hidden, published: all.length - hidden };
  }, [chapters, unassignedLectures]);

  const hideAllLectures = async () => {
    const ok = await confirm(
      'Hide all lectures from students',
      `All ${lectureCounts.published} published lectures of this course will be hidden from students. Nothing is deleted: access, progress and codes are kept. You can then publish them again one by one, and students are notified each time.`,
    );
    if (!ok) return;
    setBulkBusy(true);
    try {
      const res = await api.post('/lectures/publish-many', { courseId, published: false });
      toast.success(`${res.data?.changed ?? 0} lectures hidden from students.`);
      await load();
    } catch (err: unknown) {
      toast.error((err as any)?.response?.data?.message || 'Could not hide the lectures.');
    } finally {
      setBulkBusy(false);
    }
  };

  const publishAllLectures = async (notify: boolean) => {
    setBulkBusy(true);
    try {
      const res = await api.post('/lectures/publish-many', { courseId, published: true, notify });
      publishedToast(res.data, notify, true);
      setPublishAllOpen(false);
      await load();
    } catch (err: unknown) {
      toast.error((err as any)?.response?.data?.message || 'Could not publish the lectures.');
    } finally {
      setBulkBusy(false);
    }
  };

  const toggleChapter = (id: string) => {
    setExpandedChapters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAiFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeAiExamId) return;

    const formData = new FormData();
    formData.append('file', file);

    setIsAiExtracting(true);
    try {
      const { data } = await api.post(`/admin/exams/${activeAiExamId}/extract`, formData);
      setAiStudioQuestions(data.questions);
      setAiStudioExamId(activeAiExamId);
    } catch (err: unknown) {
      toast.error((err as any)?.response?.data?.message || 'Extraction failed. Ensure you uploaded a valid PDF or Word document.');
    } finally {
      setIsAiExtracting(false);
      setActiveAiExamId(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };



  function toggleLec(id: string) {
    setExpandedLecs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <Link to="/instructor" className="inline-flex items-center gap-1.5 text-sm text-theme-muted hover:text-theme-text">
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </Link>

      {loading ? (
        <Skeleton className="h-32" />
      ) : !course ? (
        <EmptyState title="Course not found" description="You may not have access to this course." />
      ) : (
        <>
          {/* Course header */}
          <div className="glass rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="flex-1">
                <Badge variant={course.status === 'PUBLISHED' ? 'success' : 'warning'}>{course.status}</Badge>
                {isEditingTitle ? (
                  <div className="mt-2 space-y-2">
                    <input dir="auto" className="input text-xl font-display font-bold bg-theme-card border-theme-border text-theme-text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                    <textarea dir="auto" className="input text-sm text-theme-muted min-h-[80px]" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
                    <div className="flex gap-2">
                      <button onClick={async () => {
                        try {
                          await api.put(`/courses/${course.id}`, { title: editTitle, description: editDesc, audienceType: course.audienceType });
                          setCourse({ ...course, title: editTitle, description: editDesc });
                          setIsEditingTitle(false);
                        } catch(e) { console.error(e); toast.error('Failed to update course'); }
                      }} className="btn-primary py-1 px-3 text-xs">Save Changes</button>
                      <button onClick={() => setIsEditingTitle(false)} className="btn-ghost py-1 px-3 text-xs">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="group relative">
                    <h1 className="text-2xl sm:text-3xl font-display font-bold text-theme-text mt-2 flex items-center gap-2">
                      {course.title}
                      <button onClick={() => { setEditTitle(course.title); setEditDesc(course.description || ''); setIsEditingTitle(true); }} className="opacity-0 group-hover:opacity-100 p-1 text-theme-muted hover:text-theme-text transition">
                        <Pencil className="w-4 h-4" />
                      </button>
                    </h1>
                    <p className="text-sm text-theme-muted mt-2">{course.description}</p>
                  </div>
                )}
                {course.validity_days && (
                  <p className="text-xs text-theme-muted mt-2">{course.validity_days}-day access window per student</p>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                {course.status === 'PUBLISHED' ? (
                  <button
                    onClick={async () => {
                      try {
                        await api.patch(`/courses/${course.id}/unpublish`);
                        setCourse({ ...course, status: 'DRAFT' });
                        toast.success('Course is now unpublished and returned to Draft status.');
                      } catch(e) {
                        console.error(e);
                      }
                    }}
                    className="btn-ghost border border-theme-border"
                  >
                    Unpublish to Draft
                  </button>
                ) : (
                  <button
                    onClick={async () => {
                      try {
                        await api.patch(`/courses/${course.id}/publish`);
                        setCourse({ ...course, status: 'PUBLISHED' });
                        toast.success('Course is active and published!');
                      } catch(e) {
                        console.error(e);
                      }
                    }}
                    className="btn-secondary"
                  >
                    Publish Course
                  </button>
                )}
              </div>
            </div>
          </div>

          <CourseSettingsPanel courseId={course.id} />

          {/* Global Course Settings */}
          <div className="glass rounded-2xl p-6">
            <h2 className="text-xl font-display font-bold text-theme-text mb-4">Global Content</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {course.type !== 'MATERIALS_ONLY' && (
                <div>
                  <label className="label">Introductory Video URL</label>
                  <div className="flex gap-2">
                    <input dir="auto" className="input" placeholder="e.g. https://youtube.com/..." defaultValue={course.introductoryVideoUrl || ''} id="introVideoUrl" />
                    <button onClick={async () => {
                      const val = (document.getElementById('introVideoUrl') as HTMLInputElement).value;
                      await api.post(`/courses/${course.id}/intro`, { url: val });
                      toast.success('Saved');
                    }} className="btn-secondary whitespace-nowrap">Save URL</button>
                  </div>
                </div>
              )}
              <div>
                <label className="label">Course Attachments</label>
                <button 
                  onClick={() => {
                    setAttachmentsTargetType('COURSE');
                    setAttachmentsTargetId(course.id);
                    setAttachmentsTitle('Course Attachments');
                    setAttachmentsModalOpen(true);
                  }} 
                  className="btn-secondary w-full"
                >
                  <Upload className="w-4 h-4" /> Manage Attachments
                </button>
              </div>
              <div>
                <label className="label">Course Thumbnail</label>
                <div className="flex gap-2">
                  <input type="file" accept="image/*" id="thumbnailFile" className="input text-sm p-1.5" />
                  <button onClick={async () => {
                    const input = document.getElementById('thumbnailFile') as HTMLInputElement;
                    if (!input.files?.[0]) return toast.error('Please select an image file first');
                    const formData = new FormData();
                    formData.append('file', input.files[0]);
                    try {
                      const res = await api.post(`/courses/${course.id}/thumbnail`, formData);
                      setCourse({ ...course, thumbnailUrl: res.data.url });
                      toast.success('Thumbnail uploaded successfully');
                    } catch(e) { console.error(e); toast.error('Failed to upload thumbnail'); }
                  }} className="btn-secondary whitespace-nowrap">Upload</button>
                </div>
                {course.thumbnailUrl && <a href={course.thumbnailUrl} target="_blank" rel="noreferrer" className="text-xs text-accent-400 hover:underline mt-2 inline-block">View Current Thumbnail</a>}
              </div>
            </div>
          </div>

          {/* Chapters & Lectures */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-display font-bold text-theme-text">Course Curriculum</h2>
              {lectureCounts.hidden > 0 && (
                <p className="text-xs text-theme-muted mt-1 flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5 text-rose-500" />
                  <span dir="ltr">{lectureCounts.hidden} of {lectureCounts.total} lectures hidden from students</span>
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {lectureCounts.published > 0 && (
                <button type="button" onClick={hideAllLectures} disabled={bulkBusy} className="btn-ghost border border-theme-border">
                  <EyeOff className="w-4 h-4" /> Hide all lectures
                </button>
              )}
              {lectureCounts.hidden > 0 && (
                <button type="button" onClick={() => setPublishAllOpen(true)} disabled={bulkBusy} className="btn-secondary">
                  <Eye className="w-4 h-4" /> Publish all lectures
                </button>
              )}
              <button onClick={() => setCreateChapOpen(true)} className="btn-primary">
                <Plus className="w-4 h-4" /> Add Chapter
              </button>
            </div>
          </div>
          <PublishDialog
            open={publishAllOpen}
            title="Publish all lectures"
            description={`All ${lectureCounts.hidden} hidden lectures will be visible to students again. To release them gradually, publish them one by one from each lecture's eye button instead.`}
            confirmText="Publish all"
            busy={bulkBusy}
            onClose={() => setPublishAllOpen(false)}
            onConfirm={publishAllLectures}
          />

          {(chapters.length === 0 && unassignedLectures.length === 0) ? (
            <EmptyState
              icon={<BookOpen className="w-8 h-8" />}
              title="Curriculum is empty"
              description="Start by adding chapters and lectures to your course."
              action={
                <div className="flex items-center gap-2">
                  <button onClick={() => setCreateChapOpen(true)} className="btn-primary"><Plus className="w-4 h-4" /> Add Chapter</button>
                </div>
              }
            />
          ) : (
            <div className="space-y-4">
              {/* Render Chapters */}
              {chapters.map((chapter: BuilderChapter, chIdx: number) => {
                const expandedChap = expandedChapters.has(chapter.id);
                return (
                  <div key={chapter.id} className="border border-white/[0.04] bg-white/[0.01] rounded-2xl overflow-hidden">
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={expandedChap}
                      onClick={() => toggleChapter(chapter.id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleChapter(chapter.id);
                        }
                      }}
                      className="w-full p-4 flex items-center gap-3 hover:bg-theme-card transition-colors cursor-pointer"
                    >
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); moveChapter(chIdx, 'up'); }}
                          disabled={chIdx === 0 || chapterBusy}
                          className="text-theme-muted hover:text-accent-700 dark:hover:text-accent-300 disabled:opacity-30 disabled:hover:text-theme-muted transition-colors"
                          aria-label="Move chapter up"
                          title="Move chapter up"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); moveChapter(chIdx, 'down'); }}
                          disabled={chIdx === chapters.length - 1 || chapterBusy}
                          className="text-theme-muted hover:text-accent-700 dark:hover:text-accent-300 disabled:opacity-30 disabled:hover:text-theme-muted transition-colors"
                          aria-label="Move chapter down"
                          title="Move chapter down"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>
                      {expandedChap ? <ChevronDown className="w-4 h-4 text-theme-muted" /> : <ChevronRight className="w-4 h-4 text-theme-muted" />}
                      <div className="flex-1 text-start min-w-0">
                        <InlineRename
                          value={chapter.title}
                          label="Rename chapter"
                          className="font-display font-bold text-lg text-theme-text"
                          onSave={async (title) => {
                            await api.put(`/chapters/${chapter.id}`, { title });
                            await load();
                          }}
                        />
                        <p className="text-xs text-theme-muted">{chapter.lectures.length} lectures</p>
                      </div>
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          const ok = await confirm('Delete Chapter', 'Delete this chapter and all its content?');
                          if (!ok) return;
                          try {
                            await api.delete(`/chapters/${chapter.id}`);
                            queryClient.invalidateQueries({ queryKey: ['courseBuilder', courseId] });
                            load();
                          } catch (err) {
                            console.error(err);
                          }
                        }}
                        className="p-2 rounded-lg text-theme-muted hover:text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {expandedChap && (
                      <div className="p-4 pt-0 space-y-3 bg-white/[0.01] border-t border-white/[0.04]">
                        {chapter.lectures.length === 0 ? (
                          <p className="text-sm text-theme-muted text-center py-4">No lectures in this chapter yet.</p>
                        ) : (
                            <LectureList lectures={chapter.lectures} items={items} expandedLecs={expandedLecs} toggleLec={toggleLec} load={load} setAiModalLecInfo={setAiModalLecInfo} isMaterialsOnly={course.type === 'MATERIALS_ONLY'} onAddQuestion={(id: string, type: 'EXAM'|'QUIZ') => { setAddQuestionTargetId(id); setAddQuestionTargetType(type); }} onEditQuizSettings={(quiz) => setEditQuiz(quiz)} />
                        )}
                        
                        {/* Chapter Exams */}
                        {(examsByChapter[chapter.id]?.length ?? 0) > 0 && (
                          <div className="pt-2 border-t border-white/[0.04] mt-4">
                            <h4 className="text-xs font-bold text-theme-muted uppercase tracking-wider mb-3 pl-2">Chapter Milestone Exams</h4>
                            <div className="space-y-3">
                              {examsByChapter[chapter.id]?.map((exam) => (
                                <div key={exam.id} className="glass rounded-xl p-4 hover:border-white/[0.12] transition-colors border border-white/[0.04]">
                                  <div className="flex items-start justify-between mb-2">
                                    <div className="flex items-center gap-3">
                                      <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                                        <FileQuestion className="w-4 h-4" />
                                      </div>
                                      <div className="flex flex-col">
                                          <h4 className="font-semibold text-theme-text">{exam.title}</h4>
                                        <p className="text-xs text-theme-muted">{exam.description || 'No description provided.'}</p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                       <button 
                                         onClick={() => setEditExam(exam)}
                                         className="p-2 hover:bg-emerald-500/10 rounded-md transition-colors group" title="Edit Exam Settings"
                                       >
                                         <Settings className="w-4 h-4 text-theme-muted group-hover:text-emerald-400" />
                                       </button>
                                       <button 
                                         onClick={async () => {
                                           const ok = await confirm('Delete Exam', 'Are you sure you want to delete this exam?');
                                           if (!ok) return;
                                           await api.delete(`/exams/${exam.id}`);
                                           load();
                                         }}
                                         className="p-2 hover:bg-error-500/10 rounded-md transition-colors group" title="Delete Exam"
                                       >
                                         <Trash2 className="w-4 h-4 text-theme-muted group-hover:text-error-400" />
                                       </button>
                                    </div>
                                  </div>
                                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-theme-muted border-t border-white/[0.04] pt-3">
                                    <div><span className="text-theme-muted">Pass:</span> {exam.passGrade}%</div>
                                    <div><span className="text-theme-muted">Time:</span> {exam.timeLimit ? `${exam.timeLimit}m` : 'None'}</div>
                                    <div><span className="text-theme-muted">Attempts:</span> {exam.maxAttempts}</div>
                                    <div><span className="text-theme-muted">Qs:</span> {exam.questions?.length || 0}</div>
                                    
                                    <div className="flex-1 text-end space-x-2">
                                      <button 
                                        onClick={() => { setActiveAiExamId(exam.id); fileInputRef.current?.click(); }}
                                        disabled={isAiExtracting && activeAiExamId === exam.id}
                                        className="btn-ghost text-[10px] py-1 px-2 text-emerald-400 hover:text-emerald-300"
                                        title="Extract questions from PDF or Word document"
                                      >
                                        <Sparkles className="w-3 h-3 inline mr-1" />
                                        {isAiExtracting && activeAiExamId === exam.id ? 'Extracting...' : 'AI Extract PDF'}
                                      </button>
                                      <button 
                                        onClick={() => { setAddQuestionTargetId(exam.id); setAddQuestionTargetType('EXAM'); }}
                                        className="btn-ghost text-[10px] py-1 px-2"
                                      >
                                        <Plus className="w-3 h-3 inline mr-0.5" /> Add Q
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="flex gap-2">
                          <button onClick={() => { setActiveChapterId(chapter.id); setCreateLecOpen(true); }} className="btn-secondary text-xs flex-1 py-2">
                            <Plus className="w-3.5 h-3.5" /> Add Lecture
                          </button>
                          <button 
                            onClick={() => {
                              setCreateChapterExamId(chapter.id);
                              setCreateExamOpen(true);
                            }} 
                            className="btn-secondary text-xs flex-1 py-2"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Exam
                          </button>
                          <button 
                            onClick={() => {
                              setAttachmentsTargetType('CHAPTER');
                              setAttachmentsTargetId(chapter.id);
                              setAttachmentsTitle(`${chapter.title} — files`);
                              setAttachmentsModalOpen(true);
                            }} 
                            className="btn-secondary text-xs flex-1 py-2"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Files
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Render Unassigned Lectures */}
              {unassignedLectures.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-theme-muted tracking-wider uppercase pl-2 pt-4">Unassigned Lectures</h3>
                  <LectureList lectures={unassignedLectures} items={items} expandedLecs={expandedLecs} toggleLec={toggleLec} load={load} setAiModalLecInfo={setAiModalLecInfo} isMaterialsOnly={course.type === 'MATERIALS_ONLY'} onAddQuestion={(id: string, type: 'EXAM'|'QUIZ') => { setAddQuestionTargetId(id); setAddQuestionTargetType(type); }} onEditQuizSettings={(quiz) => setEditQuiz(quiz)} />
                </div>
              )}
            </div>
          )}

          {/* Final Exams */}
          <div className="flex items-center justify-between pt-4 pb-2">
            <div>
              <h2 className="text-xl font-display font-bold text-theme-text">Final Exams</h2>
              <p className="text-sm text-theme-muted mt-1">Add comprehensive exams separate from regular lecture quizzes.</p>
            </div>
            <button onClick={() => setCreateExamOpen(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Exam
            </button>
          </div>

          {finalExams.length === 0 ? (
            <div className="glass rounded-2xl p-6 text-center text-sm text-theme-muted">
              No final exams created yet.
            </div>
          ) : (
            <div className="space-y-3">
              {finalExams.map((exam) => (
                <div key={exam.id} className="glass rounded-2xl p-5 hover:border-white/[0.12] transition-colors">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-accent-500/10 flex items-center justify-center text-accent-700 dark:text-accent-300">
                        <FileQuestion className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-theme-text text-lg">{exam.title}</h3>
                        <p className="text-sm text-theme-muted">{exam.description || 'No description provided.'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                       <button 
                         onClick={() => setEditExam(exam)}
                         className="p-2 rounded-lg text-theme-muted hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                         title="Edit Exam Settings"
                       >
                         <Settings className="w-4 h-4" />
                       </button>
                       <button 
                         onClick={async () => {
                           const ok = await confirm('Delete Exam', 'Are you sure you want to delete this exam?');
                           if (!ok) return;
                           await api.delete(`/exams/${exam.id}`);
                           load();
                         }}
                         className="p-2 rounded-lg text-theme-muted hover:text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition-colors"
                       >
                         <Trash2 className="w-4 h-4" />
                       </button>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-theme-muted border-t border-white/[0.04] pt-4">
                    <div><span className="text-theme-muted">Passing Score:</span> {exam.passGrade}%</div>
                    <div><span className="text-theme-muted">Time Limit:</span> {exam.timeLimit ? `${exam.timeLimit} mins` : 'None'}</div>
                    <div><span className="text-theme-muted">Attempts allowed:</span> {exam.maxAttempts}</div>
                    <div><span className="text-theme-muted">Questions:</span> {exam.questions?.length || 0}</div>
                    
                    <div className="flex-1 text-end space-x-2">
                      <button 
                        onClick={() => { setActiveAiExamId(exam.id); fileInputRef.current?.click(); }}
                        disabled={isAiExtracting && activeAiExamId === exam.id}
                        className="btn-ghost text-xs text-emerald-400 hover:text-emerald-300"
                        title="Extract questions from PDF or Word document"
                      >
                        <Sparkles className="w-3.5 h-3.5 inline mr-1" />
                        {isAiExtracting && activeAiExamId === exam.id ? 'Extracting...' : 'AI Extract PDF'}
                      </button>
                      <button 
                        onClick={() => { setAddQuestionTargetId(exam.id); setAddQuestionTargetType('EXAM'); }}
                        className="btn-ghost text-xs"
                      >
                        <Plus className="w-3.5 h-3.5 inline mr-0.5" /> Add Question
                      </button>
                    </div>
                  </div>
                  {exam.questions && exam.questions.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-white/[0.04] space-y-2">
                      <p className="text-xs font-bold text-theme-muted uppercase tracking-wider mb-2">Questions ({exam.questions.length})</p>
                      {(exam.questions as ExamQuestion[])?.map((q: ExamQuestion, i: number) => (
                        <div key={q.id} className="text-sm bg-white/[0.02] p-3 rounded-lg flex items-start gap-3 text-theme-muted">
                          <span className="text-accent-700 dark:text-accent-300 font-bold mt-0.5">Q{i+1}.</span>
                          <div className="flex-1">
                            <p>{q.text}</p>
                            {q.type === 'MCQ' || q.type === 'TRUE_FALSE' ? (
                              <div className="mt-2 space-y-1">
                                {(q.answers as ExamAnswer[])?.map((a: ExamAnswer) => (
                                  <div key={a.id} className={`text-xs flex items-center gap-2 ${a.isCorrect ? 'text-success-300' : 'text-theme-muted'}`}>
                                    {a.isCorrect ? <Check className="w-3 h-3" /> : <span className="w-3 h-3" />}
                                    {a.text}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-1 text-xs text-theme-muted italic">[{q.type === 'ESSAY' ? 'Essay' : 'Short Answer'}]</p>
                            )}
                          </div>
                          <Badge variant="default">{q.points} pts</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Certificates section hidden — feature deferred for future release */}
        </>
      )}

      <CreateChapterModal
        open={createChapOpen}
        courseId={courseId}
        sortOrder={chapters.length}
        onClose={() => setCreateChapOpen(false)}
        onCreated={() => { setCreateChapOpen(false); load(); }}
      />

      <CreateLectureModal
        open={createLecOpen}
        courseId={courseId}
        chapterId={activeChapterId}
        sortOrder={unassignedLectures.length}
        isMaterialsOnly={course?.type === 'MATERIALS_ONLY'}
        onClose={() => { setCreateLecOpen(false); setActiveChapterId(null); }}
        onCreated={() => { setCreateLecOpen(false); setActiveChapterId(null); load(); }}
      />

      <CreateExamModal
        open={createExamOpen}
        courseId={courseId}
        chapterId={createChapterExamId || undefined}
        onClose={() => { setCreateExamOpen(false); setCreateChapterExamId(null); }}
        onCreated={() => { setCreateExamOpen(false); setCreateChapterExamId(null); load(); }}
        onAIGenerate={(examId) => {
          setCreateExamOpen(false);
          setCreateChapterExamId(null);
          setActiveAiExamId(examId);
          fileInputRef.current?.click();
        }}
      />

      <EditExamSettingsModal
        open={!!editExam}
        exam={editExam}
        onClose={() => setEditExam(null)}
        onUpdated={() => { setEditExam(null); load(); }}
      />
      
      <EditQuizSettingsModal
        open={!!editQuiz}
        quiz={editQuiz}
        onClose={() => setEditQuiz(null)}
        onUpdated={() => { setEditQuiz(null); load(); }}
      />

      {addQuestionTargetId && (
        <QuizBuilderModal
          isOpen={true}
          onClose={() => { setAddQuestionTargetId(null); setAddQuestionTargetType(null); }}
          targetId={addQuestionTargetId as string}
          type={addQuestionTargetType || 'EXAM'}
          onCreated={() => { setAddQuestionTargetId(null); setAddQuestionTargetType(null); load(); }}
        />
      )}

      <IssueCertificateModal
        open={issueCertOpen}
        courseId={courseId}
        onClose={() => setIssueCertOpen(false)}
        onIssued={() => { setIssueCertOpen(false); load(); }}
      />

      {aiModalLecInfo && (
        <AIQuizModal
          open={!!aiModalLecInfo}
          onClose={() => setAiModalLecInfo(null)}
          onGenerate={async (questions) => {
            await saveGeneratedQuiz(aiModalLecInfo.lectureId, questions as any, aiModalLecInfo);
            setAiModalLecInfo(null);
            load();
          }}
        />
      )}

      {/* Attachments Modal */}
      <AttachmentsModal
        isOpen={attachmentsModalOpen}
        onClose={() => setAttachmentsModalOpen(false)}
        targetId={attachmentsTargetId}
        targetType={attachmentsTargetType}
        title={attachmentsTitle}
        courseId={courseId}
      />
      
      <input 
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={handleAiFileChange}
      />
      
      {aiStudioExamId && (
        <AIQuestionReviewStudio
          examId={aiStudioExamId}
          initialQuestions={aiStudioQuestions}
          onSaved={() => {
            setAiStudioExamId(null);
            setAiStudioQuestions([]);
            load();
          }}
          onCancel={() => {
            setAiStudioExamId(null);
            setAiStudioQuestions([]);
          }}
        />
      )}
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  );
}

/** Toast after publishing: say whether students are being told about it. */
function publishedToast(res: { notified?: number | boolean } | undefined, notify: boolean, many = false) {
  const notified = typeof res?.notified === 'number' ? res.notified > 0 : !!res?.notified;
  if (!notify) toast.success(many ? 'Lectures published without notifying students.' : 'Lecture published without notifying students.');
  else if (notified) toast.success(many ? 'Lectures published. Students will be notified in about 2 minutes.' : 'Lecture published. Students will be notified in about 2 minutes.');
  else toast.success(many ? 'Lectures published. No notification: they have no videos or files yet.' : 'Lecture published. No notification: it has no videos or files yet.');
}

/** Publish dialog with the "notify students" choice (on by default). */
function PublishDialog({
  open,
  title,
  description,
  confirmText,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmText: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (notify: boolean) => void;
}) {
  const [notify, setNotify] = useState(true);
  useEffect(() => {
    if (open) setNotify(true);
  }, [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="button" onClick={() => onConfirm(notify)} disabled={busy} className="btn-primary">
            <Eye className="w-4 h-4" /> {confirmText}
          </button>
        </>
      }
    >
      <label className="flex items-start gap-3 rounded-xl border border-theme-border p-3 cursor-pointer hover:bg-theme-card transition-colors">
        <input type="checkbox" className="mt-1 accent-accent-500" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
        <span className="text-sm">
          <span className="font-semibold text-theme-text">Notify students</span>
          <span className="block text-xs text-theme-muted mt-0.5">
            Students who can open it get a "new lecture" notification, as if it had just been released.
          </span>
        </span>
      </label>
    </Modal>
  );
}

function LectureActions({ lecture, onUpdated }: { lecture: BuilderLecture; onUpdated: () => void }) {
  const { confirm, state: confirmState, handleConfirm, handleCancel } = useConfirm();
  const [moveOpen, setMoveOpen] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  const locked = !!lecture.requiresOwnCode;
  const published = lecture.isPublished !== false;
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishBusy, setPublishBusy] = useState(false);

  const changePublished = async (next: boolean, notify = true) => {
    setPublishBusy(true);
    try {
      const res = await api.patch(`/lectures/${lecture.id}/publish`, { published: next, notify });
      if (next) publishedToast(res.data, notify);
      else toast.success('Lecture hidden from students.');
      setPublishOpen(false);
      onUpdated();
    } catch (err: unknown) {
      toast.error((err as any)?.response?.data?.message || 'Could not change the lecture.');
    } finally {
      setPublishBusy(false);
    }
  };

  const togglePublished = async () => {
    if (!published) {
      setPublishOpen(true);
      return;
    }
    const ok = await confirm(
      'Hide lecture from students',
      'Students will no longer see this lecture, its videos, quizzes or files. Nothing is deleted: their access, progress and codes are kept, and you can publish it again at any time.',
    );
    if (ok) await changePublished(false);
  };

  const toggleLock = async () => {
    const ok = await confirm(
      locked ? 'Include lecture in the course again' : 'Lock lecture',
      locked
        ? 'Students with full-course access will be able to open this lecture again.'
        : 'Students with full-course access (or a materials code, or a free course) will no longer open this lecture or its files. They must redeem a lecture code for it. Students who already unlocked it with a lecture code keep it.',
    );
    if (!ok) return;
    setLockBusy(true);
    try {
      await api.put(`/lectures/${lecture.id}`, { requiresOwnCode: !locked });
      toast.success(locked ? 'Lecture is part of the course again.' : 'Lecture locked: it now needs its own code.');
      onUpdated();
    } catch (err: unknown) {
      toast.error((err as any)?.response?.data?.message || 'Could not change the lock.');
    } finally {
      setLockBusy(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={togglePublished}
          disabled={publishBusy}
          className={`p-2 rounded-lg transition-colors disabled:opacity-50 ${
            published ? 'text-theme-muted hover:text-accent-600 dark:hover:text-accent-300 hover:bg-accent-500/10' : 'text-rose-600 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20'
          }`}
          aria-label={published ? 'Hide lecture from students' : 'Publish lecture'}
          title={published ? 'Published: students can see it. Click to hide it.' : 'Hidden from students. Click to publish it.'}
        >
          {published ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={toggleLock}
          disabled={lockBusy}
          className={`p-2 rounded-lg transition-colors disabled:opacity-50 ${
            locked ? 'text-amber-500 bg-amber-500/10 hover:bg-amber-500/20' : 'text-theme-muted hover:text-amber-500 hover:bg-amber-500/10'
          }`}
          aria-label={locked ? 'Include lecture in the course again' : 'Lock lecture (require its own code)'}
          title={locked ? 'Locked: needs its own lecture code. Click to include it in the course again.' : 'Lock: require its own lecture code'}
        >
          {locked ? <Lock className="w-4 h-4" /> : <LockOpen className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMoveOpen(true)}
          className="p-2 rounded-lg text-theme-muted hover:text-accent-600 dark:hover:text-accent-300 hover:bg-accent-500/10 transition-colors"
          aria-label="Move or copy lecture"
          title="Move or copy to another chapter / course"
        >
          <FolderInput className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={async () => {
            const ok = await confirm('Delete Lecture', 'Delete this lecture and all its content?');
            if (!ok) return;
            try {
              await api.delete(`/lectures/${lecture.id}`);
              onUpdated();
            } catch (err) {
              console.error(err);
            }
          }}
          className="p-2 rounded-lg text-theme-muted hover:text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition-colors"
          aria-label="Delete lecture"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* The dialogs render in a portal, but React still bubbles their clicks to this lecture row
          (which toggles open/closed on click). Stop them here so using a dialog never toggles the row. */}
      <div className="contents" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <LectureMoveCopyModal
          open={moveOpen}
          lecture={lecture.courseId ? { id: lecture.id, title: lecture.title, courseId: lecture.courseId, chapterId: lecture.chapterId } : null}
          onClose={() => setMoveOpen(false)}
          onDone={onUpdated}
        />

        <PublishDialog
          open={publishOpen}
          title="Publish lecture"
          description={`"${lecture.title}" will be visible to students again, with their access and progress as before.`}
          confirmText="Publish"
          busy={publishBusy}
          onClose={() => setPublishOpen(false)}
          onConfirm={(notify) => changePublished(true, notify)}
        />

        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          message={confirmState.message}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
        />
      </div>
    </>
  );
}




function AddItemButton({
  lectureId,
  type,
  onAdded,
  onAIGenerate,
}: {
  lectureId: string;
  type: 'SESSION' | 'QUIZ';
  onAdded: () => void;
  onAIGenerate?: (info: { title: string; description?: string; passGrade?: number; timeLimit?: number }) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="btn-secondary text-xs"
      >
        <Plus className="w-3.5 h-3.5" />
        {type === 'SESSION' ? 'Session' : 'Quiz'}
      </button>
      {open && (
        <AddItemModal
          open={open}
          lectureId={lectureId}
          type={type}
          sortOrder={100}
          onClose={() => setOpen(false)}
          onAdded={() => { setOpen(false); onAdded(); }}
          onAIGenerate={onAIGenerate}
        />
      )}
    </>
  );
}
function AddItemModal({
  open,
  lectureId,
  type,
  sortOrder,
  onClose,
  onAdded,
  onAIGenerate,
}: {
  open: boolean;
  lectureId: string;
  type: 'SESSION' | 'QUIZ' | 'HOMEWORK';
  sortOrder: number;
  onClose: () => void;
  onAdded: () => void;
  onAIGenerate?: (info: { title: string; description?: string; passGrade?: number; timeLimit?: number }) => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'processing' | 'done'>('idle');
  const [passingScore, setPassingScore] = useState('70');
  const [timeLimit, setTimeLimit] = useState('');
  const [maxAttempts, setMaxAttempts] = useState('3');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska'];
    if (!allowedTypes.includes(file.type)) {
      setError('Invalid file type. Only MP4, MOV, MKV, and WebM are allowed.');
      setVideoFile(null);
      return;
    }
    setError(null);
    setVideoFile(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (type === 'SESSION' && !videoFile) {
      setError('Please select a video file.');
      return;
    }
    setBusy(true);
    setError(null);

    try {
      const endpoint = type === 'SESSION' ? '/sessions' : type === 'QUIZ' ? '/quizzes' : '/homeworks';
      const { data } = await api.post(endpoint, {
        lectureId,
        title: title.trim(),
        description: description.trim() || null,
        timeLimit: type === 'QUIZ' && timeLimit ? Number(timeLimit) : undefined,
        passGrade: type === 'QUIZ' && passingScore ? Number(passingScore) : undefined,
        maxAttempts: type === 'QUIZ' && maxAttempts ? Number(maxAttempts) : undefined,
        sortOrder,
      });

      if (type === 'SESSION' && videoFile) {
        setUploading(true);
        setUploadProgress(0);
        setUploadStatus('uploading');

        let directUploadSuccessful = false;
        try {
          // 1. Initialize Upload
          const initRes = await api.post(`/sessions/${data.id}/video/upload/init`, {
            filename: videoFile.name,
            mimetype: videoFile.type || 'video/mp4',
            fileSize: videoFile.size,
          });
          const { uploadUrl, objectKey, assetUrl, provider } = initRes.data;
          const isCloudflareStream =
            provider === 'CLOUDFLARE_STREAM' ||
            uploadUrl.includes('cloudflarestream.com') ||
            uploadUrl.includes('videodelivery.net');
          const cfFormData = isCloudflareStream ? new FormData() : null;
          if (cfFormData) cfFormData.append('file', videoFile);

          // 2. Direct R2 Upload via presigned URL
          if (isCloudflareStream) {
            await axios.post(uploadUrl, cfFormData, {
              onUploadProgress: (progressEvent) => {
                if (progressEvent.total) {
                  const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                  setUploadProgress(pct);
                  if (pct >= 100) setUploadStatus('processing');
                }
              },
            });
          } else await axios.put(uploadUrl, videoFile, {
            headers: {
              'Content-Type': videoFile.type || 'video/mp4'
            },
            onUploadProgress: (progressEvent) => {
              if (progressEvent.total) {
                const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                setUploadProgress(pct);
                if (pct >= 100) setUploadStatus('processing');
              }
            },
          });

          // 3. Finalize Upload
          await api.post(`/sessions/${data.id}/video/upload/complete`, {
            objectKey,
            assetUrl
          });

          directUploadSuccessful = true;
        } catch (directUploadError) {
          console.warn('Direct upload failed (possibly due to CORS), falling back to backend upload:', directUploadError);
          // Fallback to Phase 13 backend upload
          setUploadProgress(0);
          setUploadStatus('uploading');
          const formData = new FormData();
          formData.append('video', videoFile);
          
          await api.post(`/sessions/${data.id}/upload-video`, formData, {
            onUploadProgress: (progressEvent) => {
              if (progressEvent.total) {
                const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                setUploadProgress(pct);
                if (pct >= 100) setUploadStatus('processing');
              }
            },
          });
          directUploadSuccessful = true;
        }

        if (directUploadSuccessful) {
          setUploadStatus('done');
          setUploadProgress(100);
        }
      }

      setTitle('');
      setDescription('');
      setVideoFile(null);
      setPassingScore('70');
      setTimeLimit('');
      setUploadProgress(0);
      setUploadStatus('idle');
      onAdded();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
      setUploading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Add ${type.charAt(0) + type.slice(1).toLowerCase()}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Title</label>
          <input dir="auto" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </div>
        {type === 'SESSION' && (
          <div>
            <label className="label">Video</label>
            {videoFile ? (
              <div className="rounded-xl bg-secondary-500/10 border border-secondary-500/20 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-secondary-300 shrink-0" />
                  <span className="text-sm text-secondary-200 flex-1 truncate">{videoFile.name}</span>
                  {!uploading && (
                    <button type="button" onClick={() => setVideoFile(null)} className="btn-ghost text-xs shrink-0">Remove</button>
                  )}
                </div>
                {uploading && (
                  <div className="space-y-1.5">
                    {/* Progress bar */}
                    <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300 ease-out"
                        style={{
                          width: `${uploadProgress}%`,
                          background: uploadStatus === 'done'
                            ? 'linear-gradient(90deg, #22c55e, #16a34a)'
                            : uploadStatus === 'processing'
                            ? 'linear-gradient(90deg, #f59e0b, #d97706)'
                            : 'linear-gradient(90deg, #06b6d4, #0284c7)',
                        }}
                      />
                    </div>
                    {/* Status text */}
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium" style={{
                        color: uploadStatus === 'done' ? '#4ade80'
                          : uploadStatus === 'processing' ? '#fbbf24'
                          : '#67e8f9'
                      }}>
                        {uploadStatus === 'done' ? '✓ Upload complete'
                          : uploadStatus === 'processing' ? '⚙ Processing on server…'
                          : `⬆ Uploading…`}
                      </span>
                      <span className="text-xs text-theme-muted font-mono">
                        {uploadProgress}%
                      </span>
                    </div>
                  </div>
                )}
                {!uploading && uploadProgress === 0 && (
                  <span className="text-xs text-theme-muted">Ready to upload</span>
                )}
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-white/[0.08] p-6 cursor-pointer hover:border-accent-500/40 transition-colors">
                <Upload className="w-6 h-6 text-theme-muted" />
                <span className="text-sm text-theme-muted">
                  Click to select video
                </span>
                <span className="text-xs text-theme-muted">MP4, MOV, MKV, WebM</span>
                <input type="file" accept="video/mp4,video/webm,video/quicktime,video/x-matroska" className="hidden" onChange={handleUpload} />
              </label>
            )}
          </div>
        )}
        {type === 'QUIZ' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Passing Score (%)</label>
              <input dir="auto" type="number" min={0} max={100} className="input" value={passingScore} onChange={(e) => setPassingScore(e.target.value)} />
            </div>
            <div>
              <label className="label">Time Limit (min)</label>
              <input dir="auto" type="number" min={1} className="input" value={timeLimit} onChange={(e) => setTimeLimit(e.target.value)} placeholder="Optional" />
            </div>
            <div>
              <label className="label">Max Attempts</label>
              <input dir="auto" type="number" min={1} className="input" value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} placeholder="e.g. 3" />
            </div>
          </div>
        )}
        <div>
          <label className="label">Description (optional)</label>
          <textarea dir="auto" className="input min-h-[80px]" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        {error && <p className="text-sm text-error-300 bg-error-500/10 p-3 rounded-lg">{error}</p>}
        <div className="flex justify-end gap-2">
          {type === 'QUIZ' && onAIGenerate && (
            <button type="button" onClick={() => onAIGenerate({ title: title || 'Generated Quiz' })} className="btn-ghost">
              <Sparkles className="w-4 h-4" /> Generate with AI
            </button>
          )}
          <button type="button" onClick={onClose} disabled={uploading} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy || uploading || !title.trim() || (type === 'SESSION' && !videoFile)} className="btn-primary">
            {uploading
              ? (uploadStatus === 'processing' ? 'Processing…' : `Uploading ${uploadProgress}%`)
              : busy ? 'Saving…'
              : 'Add'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CreateLectureModal({
  open,
  courseId,
  chapterId,
  sortOrder,
  isMaterialsOnly,
  onClose,
  onCreated,
}: {
  open: boolean;
  courseId: string;
  chapterId?: string | null;
  sortOrder: number;
  isMaterialsOnly?: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationDays, setDurationDays] = useState(0);
  const [durationHours, setDurationHours] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState(0);
  const [warningHours, setWarningHours] = useState(0);
  const [warningMinutes, setWarningMinutes] = useState(0);
  // View limit config
  const [viewLimitMode, setViewLimitMode] = useState<'unlimited' | 'limited'>('unlimited');
  const [maxViewsInput, setMaxViewsInput] = useState('3');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    // Validate maxViews
    let maxViews: number | null = null;
    if (viewLimitMode === 'limited') {
      const parsed = parseInt(maxViewsInput, 10);
      if (!maxViewsInput || isNaN(parsed) || parsed < 1 || String(parsed) !== maxViewsInput) {
        setFormError('Maximum views must be a positive whole number (e.g. 3).');
        return;
      }
      maxViews = parsed;
    }

    setBusy(true);
    try {
      const payload: Record<string, any> = {
        courseId,
        chapterId: chapterId || undefined,
        sortOrder,
        title: title.trim(),
        description: description ? description.trim() : '',
        durationDays: parseInt(String(durationDays), 10) || 0,
        durationHours: parseInt(String(durationHours), 10) || 0,
        durationMinutes: parseInt(String(durationMinutes), 10) || 0,
        warningHours: parseInt(String(warningHours), 10) || 0,
        warningMinutes: parseInt(String(warningMinutes), 10) || 0,
      };
      if (maxViews !== null) payload.maxViews = maxViews;
      await api.post('/lectures', payload);
      setTitle('');
      setDescription('');
      setViewLimitMode('unlimited');
      setMaxViewsInput('3');
      onCreated();
    } catch(err) {
      console.error(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add Lecture">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Lecture Title</label>
          <input dir="auto" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </div>
        <div>
          <label className="label">Description (optional)</label>
          <textarea dir="auto" className="input min-h-[80px]" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="label">Days</label>
            <input dir="auto" type="number" min="0" className="input" value={durationDays} onChange={(e) => setDurationDays(parseInt(e.target.value) || 0)} />
          </div>
          <div>
            <label className="label">Hours</label>
            <input dir="auto" type="number" min="0" className="input" value={durationHours} onChange={(e) => setDurationHours(parseInt(e.target.value) || 0)} />
          </div>
          <div>
            <label className="label">Minutes</label>
            <input dir="auto" type="number" min="0" className="input" value={durationMinutes} onChange={(e) => setDurationMinutes(parseInt(e.target.value) || 0)} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Warning Hours</label>
            <input dir="auto" type="number" min="0" className="input" value={warningHours} onChange={(e) => setWarningHours(parseInt(e.target.value) || 0)} />
          </div>
          <div>
            <label className="label">Warning Minutes</label>
            <input dir="auto" type="number" min="0" className="input" value={warningMinutes} onChange={(e) => setWarningMinutes(parseInt(e.target.value) || 0)} />
          </div>
        </div>

        {/* ── Video Session View Limit ─────────────────────────────────── */}
        {!isMaterialsOnly && (
          <div className="rounded-xl border border-theme-border bg-theme-card/50 p-4 space-y-3">
            <p className="text-sm font-semibold text-theme-text">Video Session View Limit</p>
            <p className="text-xs text-theme-muted">
              Each video session inside this lecture independently inherits this limit.
              Quizzes and exams are never affected.
            </p>
            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="viewLimitMode"
                  value="unlimited"
                  checked={viewLimitMode === 'unlimited'}
                  onChange={() => setViewLimitMode('unlimited')}
                  className="accent-accent-500"
                />
                <span className="text-sm text-theme-text">Unlimited</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="viewLimitMode"
                  value="limited"
                  checked={viewLimitMode === 'limited'}
                  onChange={() => setViewLimitMode('limited')}
                  className="accent-accent-500"
                />
                <span className="text-sm text-theme-text">Limit views</span>
              </label>
            </div>
            {viewLimitMode === 'limited' && (
              <div className="flex items-center gap-3 pl-6">
                <label className="text-sm text-theme-muted whitespace-nowrap">Maximum views per session:</label>
                <input
                  dir="auto"
                  type="number"
                  min="1"
                  step="1"
                  className="input w-24"
                  value={maxViewsInput}
                  onChange={(e) => setMaxViewsInput(e.target.value)}
                  placeholder="e.g. 3"
                />
              </div>
            )}
            {formError && (
              <p className="text-xs text-error-400">{formError}</p>
            )}
          </div>
        )}
        {/* ─────────────────────────────────────────────────────────────── */}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Adding…' : 'Add Lecture'}</button>
        </div>
      </form>
    </Modal>
  );
}

function CreateExamModal({
  open,
  courseId,
  chapterId,
  onClose,
  onCreated,
  onAIGenerate,
}: {
  open: boolean;
  courseId?: string;
  chapterId?: string;
  onClose: () => void;
  onCreated: () => void;
  onAIGenerate?: (examId: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [timeLimit, setTimeLimit] = useState('');
  const [passingScore, setPassingScore] = useState('70');
  const [maxAttempts, setMaxAttempts] = useState('1');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/exams', {
        courseId,
        chapterId,
        title: title.trim(),
        description: description.trim() || null,
        timeLimit: timeLimit ? Number(timeLimit) : null,
        passingScore: Number(passingScore),
        maxAttempts: Number(maxAttempts)
      });
      setTitle('');
      setDescription('');
      setTimeLimit('');
      setPassingScore('70');
      setMaxAttempts('1');
      onCreated();
    } catch(err) {
      console.error(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={chapterId ? "Add Chapter Exam" : "Add Final Exam"}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Exam Title</label>
          <input dir="auto" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea dir="auto" className="input min-h-[80px]" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Passing Score (%)</label>
            <input dir="auto" type="number" min={0} max={100} className="input" value={passingScore} onChange={(e) => setPassingScore(e.target.value)} required />
          </div>
          <div>
            <label className="label">Time Limit (mins)</label>
            <input dir="auto" type="number" min={1} className="input" value={timeLimit} onChange={(e) => setTimeLimit(e.target.value)} placeholder="Optional" />
          </div>
        </div>
        <div>
          <label className="label">Max Attempts Allowed</label>
          <input dir="auto" type="number" min={1} className="input" value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} required />
        </div>
        <div className="flex justify-end gap-2">
          {onAIGenerate && (
            <button
              type="button"
              onClick={async () => {
                if (!title.trim()) { toast.error('Please enter an Exam title first.'); return; }
                setBusy(true);
                try {
                  const res = await api.post('/exams', {
                    courseId,
                    chapterId,
                    title: title.trim(),
                    description: description.trim() || null,
                    timeLimit: timeLimit ? Number(timeLimit) : null,
                    passingScore: Number(passingScore),
                    maxAttempts: Number(maxAttempts)
                  });
                  onCreated();
                  onAIGenerate(res.data.id);
                } catch (e: any) {
                  toast.error('Failed to create exam: ' + (e?.response?.data?.message || e.message));
                } finally {
                  setBusy(false);
                }
              }}
              className="btn-ghost"
            >
              <Sparkles className="w-4 h-4" /> Generate with AI
            </button>
          )}
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Adding…' : 'Add Exam'}</button>
        </div>
      </form>
    </Modal>
  );
}



function IssueCertificateModal({
  open,
  courseId,
  onClose,
  onIssued,
}: {
  open: boolean;
  courseId: string;
  onClose: () => void;
  onIssued: () => void;
}) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post(`/certificates/issue`, {
        courseId,
        studentEmail: email.trim()
      });
      setEmail('');
      onIssued();
    } catch(err: unknown) {
      setError((err as any)?.response?.data?.message || 'Failed to issue certificate.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Issue Certificate">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Student Email</label>
          <input dir="auto" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus placeholder="student@example.com" />
          <p className="text-xs text-theme-muted mt-2">Enter the email of the student who successfully completed the course.</p>
        </div>
        
        {error && <p className="text-sm text-error-300 bg-error-500/10 p-3 rounded-lg">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy || !email.trim()} className="btn-primary">{busy ? 'Issuing…' : 'Issue Certificate'}</button>
        </div>
      </form>
    </Modal>
  );
}



  async function saveGeneratedQuiz(
    lectureId: string,
    questions: GeneratedQuestion[],
    quizMeta?: { title?: string; description?: string; passGrade?: number; timeLimit?: number }
  ) {
    try {
      const { data: quiz } = await api.post('/quizzes', {
        lectureId,
        title: quizMeta?.title?.trim() || 'Quiz',
        description: quizMeta?.description?.trim() || undefined,
        passGrade: quizMeta?.passGrade ? Number(quizMeta.passGrade) : 60,
        timeLimit: quizMeta?.timeLimit ? Number(quizMeta.timeLimit) : undefined,
        sortOrder: 100,
      });
    
    for (let qi = 0; qi < questions.length; qi++) {
      const q = questions[qi];
      const options = q.answers?.map(a => a.text) ?? q.options ?? [];
      let correctOptionIndex = q.answers?.findIndex(a => a.isCorrect) ?? -1;
      if (correctOptionIndex === -1) correctOptionIndex = q.correctOptionIndex ?? 0;

      await api.post(`/quizzes/questions`, {
        quizId: quiz.id,
        text: q.text ?? (q as any).question,
        options,
        correctOptionIndex,
        points: q.points ?? 1
      });
    }
  } catch (e) {
    console.error(e);
  }
}

export function LectureList({ lectures, items, expandedLecs, toggleLec, load, setAiModalLecInfo, onAddQuestion, onEditQuizSettings, isMaterialsOnly }: {
  lectures: BuilderLecture[];
  items: Record<string, BuilderItem[]>;
  expandedLecs: Set<string>;
  toggleLec: (id: string) => void;
  load: () => Promise<void>;
  setAiModalLecInfo: (info: { lectureId: string; title?: string; description?: string; passGrade?: number; timeLimit?: number } | null) => void;
  isMaterialsOnly?: boolean;
  onAddQuestion: (id: string, type: 'EXAM' | 'QUIZ') => void;
  onEditQuizSettings?: (quiz: any) => void;
}) {
  const [localLectures, setLocalLectures] = useState(() => {
    return [...lectures].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  });

  useEffect(() => {
    setLocalLectures([...lectures].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
  }, [lectures]);

  const reorderMutation = useMutation({
    mutationFn: async (newItems: any[]) => {
      const payload = newItems.map((item, index) => ({
        id: item.id,
        orderIndex: index,
      }));
      const isUnassigned = newItems.length > 0 && newItems[0].chapterId === null;
      const entityType = isUnassigned ? 'unassigned-lecture' : 'lecture';
      const parentId = isUnassigned ? newItems[0].courseId : newItems[0].chapterId;
      await api.post(`/reorder`, {
        entityType,
        parentId,
        items: payload
      });
    },
    onSuccess: () => {
      load();
    }
  });

  function moveItem(index: number, direction: 'up' | 'down') {
    const newItems = [...localLectures];
    if (direction === 'up' && index > 0) {
      const temp = newItems[index];
      newItems[index] = newItems[index - 1];
      newItems[index - 1] = temp;
    } else if (direction === 'down' && index < newItems.length - 1) {
      const temp = newItems[index];
      newItems[index] = newItems[index + 1];
      newItems[index + 1] = temp;
    } else {
      return;
    }
    const withUpdatedOrder = newItems.map((item, i) => ({ ...item, sortOrder: i }));
    setLocalLectures(withUpdatedOrder);
    reorderMutation.mutate(withUpdatedOrder);
  }
  return (
    <div className="space-y-3 relative">
      {reorderMutation.isPending && (
        <div className="absolute inset-0 bg-theme-bg/50 backdrop-blur-[1px] z-10 flex items-center justify-center rounded-xl">
          <div className="animate-spin rounded-full h-6 w-6 border-2 border-accent-400 border-t-transparent" />
        </div>
      )}
      {localLectures.map((lec: BuilderLecture, idx: number) => {
        const lecItems = items[lec.id] ?? [];
        const expanded = expandedLecs.has(lec.id);
        return (
          <div key={lec.id} className="glass rounded-2xl overflow-hidden">
            <div
              role="button"
              tabIndex={0}
              aria-expanded={expanded}
              onClick={() => toggleLec(lec.id)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleLec(lec.id);
                }
              }}
              className="w-full p-4 flex items-center gap-3 hover:bg-white/[0.02] transition-colors cursor-pointer"
            >
              <div className="flex flex-col gap-1 mr-1" onClick={(e) => e.stopPropagation()}>
                <button 
                  onClick={(e) => { e.stopPropagation(); moveItem(idx, 'up'); }}
                  disabled={idx === 0}
                  className="text-theme-muted hover:text-accent-700 dark:text-accent-300 disabled:opacity-30 disabled:hover:text-theme-muted transition-colors"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button 
                  onClick={(e) => { e.stopPropagation(); moveItem(idx, 'down'); }}
                  disabled={idx === localLectures.length - 1}
                  className="text-theme-muted hover:text-accent-700 dark:text-accent-300 disabled:opacity-30 disabled:hover:text-theme-muted transition-colors"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
              {expanded ? <ChevronDown className="w-4 h-4 text-theme-muted" /> : <ChevronRight className="w-4 h-4 text-theme-muted" />}
              <div className="w-8 h-8 rounded-lg bg-accent-500/10 flex items-center justify-center text-accent-700 dark:text-accent-300 text-sm font-bold">
                {idx + 1}
              </div>
              <div className="flex-1 text-start min-w-0">
                <InlineRename
                  value={lec.title}
                  label="Rename lecture"
                  className="font-semibold text-theme-text"
                  onSave={async (title) => {
                    await api.put(`/lectures/${lec.id}`, { title });
                    await load();
                  }}
                />
                <p className="text-xs text-theme-muted flex items-center gap-2">
                  <span>{lecItems.length} items</span>
                  {lec.isPublished === false && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-300">
                      <EyeOff className="w-3 h-3" /> Hidden from students
                    </span>
                  )}
                  {lec.requiresOwnCode && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                      <Lock className="w-3 h-3" /> Needs its own code
                    </span>
                  )}
                </p>
              </div>
              <LectureActions lecture={lec} onUpdated={load} />
            </div>

            {expanded && (
              <div className="p-4 pt-0 space-y-3 border-t border-white/[0.04] mt-1">
                {lecItems.length === 0 ? (
                  <p className="text-sm text-theme-muted text-center py-4">No items yet.</p>
                ) : (
                  <LectureSequenceBuilder 
                    lectureId={lec.id} 
                    initialItems={lecItems} 
                    onReordered={load}
                    onAddQuestion={onAddQuestion}
                    onEditQuizSettings={onEditQuizSettings}
                  />
                )}
                <div className="flex flex-wrap gap-2 pt-2">
                  {!isMaterialsOnly && <AddItemButton lectureId={lec.id} type="SESSION" onAdded={load} />}
                  <AddItemButton 
                    lectureId={lec.id} 
                    type="QUIZ" 
                    onAdded={load} 
                    onAIGenerate={(info) => setAiModalLecInfo({ lectureId: lec.id, ...info })} 
                  />
                </div>
                <LectureFilesSection lectureId={lec.id} courseId={lec.courseId} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function CreateChapterModal({ open, courseId, sortOrder, onClose, onCreated }: {
  open: boolean;
  courseId: string;
  sortOrder: number;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/chapters', {
        courseId,
        title: title.trim(),
        description: description.trim() || null,
        orderIndex: sortOrder,
      });
      setTitle('');
      setDescription('');
      onCreated();
    } catch(err) {
      console.error(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add Chapter">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Chapter Title</label>
          <input dir="auto" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </div>
        <div>
          <label className="label">Description (optional)</label>
          <textarea dir="auto" className="input min-h-[80px]" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Adding…' : 'Add Chapter'}</button>
        </div>
      </form>
    </Modal>
  );
}

function EditExamSettingsModal({
  open,
  exam,
  onClose,
  onUpdated
}: {
  open: boolean;
  exam: Exam | null;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [title, setTitle] = useState('');
  const [passingScore, setPassingScore] = useState('');
  const [timeLimit, setTimeLimit] = useState('');
  const [maxAttempts, setMaxAttempts] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (exam) {
      setTitle(exam.title || '');
      setPassingScore(exam.passGrade?.toString() || '70');
      setTimeLimit(exam.timeLimit?.toString() || '');
      setMaxAttempts(exam.maxAttempts?.toString() || '1');
    }
  }, [exam]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!exam) return;
    setBusy(true);
    try {
      await api.put(`/admin/exams/${exam.id}`, {
        title: title.trim(),
        passingScore: Number(passingScore),
        timeLimit: timeLimit ? Number(timeLimit) : null,
        maxAttempts: Number(maxAttempts)
      });
      onUpdated();
      onClose();
    } catch(err) {
      console.error(err);
      toast.error((err as any)?.response?.data?.message || 'Could not save the exam settings.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Edit Exam Settings">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Exam name</label>
          <input dir="auto" className="input" value={title} maxLength={255} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Passing Score (%)</label>
            <input dir="auto" type="number" min={0} max={100} className="input" value={passingScore} onChange={(e) => setPassingScore(e.target.value)} required />
          </div>
          <div>
            <label className="label">Time Limit (mins)</label>
            <input dir="auto" type="number" min={1} className="input" value={timeLimit} onChange={(e) => setTimeLimit(e.target.value)} placeholder="Optional" />
          </div>
        </div>
        <div>
          <label className="label">Max Attempts Allowed</label>
          <input dir="auto" type="number" min={1} className="input" value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} required />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost" disabled={busy}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Save Settings'}</button>
        </div>
      </form>
    </Modal>
  );
}

function EditQuizSettingsModal({
  open,
  quiz,
  onClose,
  onUpdated
}: {
  open: boolean;
  quiz: any | null;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [title, setTitle] = useState('');
  const [passingScore, setPassingScore] = useState('');
  const [timeLimit, setTimeLimit] = useState('');
  const [maxAttempts, setMaxAttempts] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (quiz) {
      setTitle(quiz.title || '');
      setPassingScore(quiz.passGrade?.toString() || '70');
      setTimeLimit(quiz.timeLimit?.toString() || '');
      setMaxAttempts(quiz.maxAttempts?.toString() || '1');
    }
  }, [quiz]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!quiz) return;
    setBusy(true);
    try {
      if (!title.trim()) {
        toast.error('The quiz name cannot be empty.');
        return;
      }
      await api.put(`/quizzes/${quiz.id}`, {
        title: title.trim(),
        passGrade: Number(passingScore),
        timeLimit: timeLimit ? Number(timeLimit) : null,
        maxAttempts: Number(maxAttempts)
      });
      onUpdated();
      onClose();
    } catch(err) {
      console.error(err);
      toast.error((err as any)?.response?.data?.message || 'Could not save the quiz settings.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Edit Quiz Settings">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Quiz name</label>
          <input dir="auto" className="input" value={title} maxLength={255} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Passing Score (%)</label>
            <input dir="auto" type="number" min={0} max={100} className="input" value={passingScore} onChange={(e) => setPassingScore(e.target.value)} required />
          </div>
          <div>
            <label className="label">Time Limit (mins)</label>
            <input dir="auto" type="number" min={1} className="input" value={timeLimit} onChange={(e) => setTimeLimit(e.target.value)} placeholder="Optional" />
          </div>
        </div>
        <div>
          <label className="label">Max Attempts Allowed</label>
          <input dir="auto" type="number" min={1} className="input" value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} required />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost" disabled={busy}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Save Settings'}</button>
        </div>
      </form>
    </Modal>
  );
}
