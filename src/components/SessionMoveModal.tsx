import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Info, Loader2, MoveRight } from 'lucide-react';
import { Modal } from './Modal';
import { api } from '../lib/api';
import { apiErrorMessage, useContentTree } from '../lib/contentOrganizer';

/**
 * Move one video session to another lecture: same chapter, another chapter, or another course.
 * The video is not re-uploaded; students' progress on it moves with it.
 */
export function SessionMoveModal({
  open,
  session,
  fromLectureId,
  onClose,
  onDone,
}: {
  open: boolean;
  session: { id: string; title: string } | null;
  fromLectureId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const tree = useContentTree(open);
  const [courseId, setCourseId] = useState('');
  const [lectureId, setLectureId] = useState('');
  const [busy, setBusy] = useState(false);

  const fromCourseId = useMemo(
    () => tree.data?.find((c) => c.lectures.some((l) => l.id === fromLectureId))?.id ?? '',
    [tree.data, fromLectureId],
  );

  // Start in the current course when the dialog opens (not on every re-render).
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setCourseId('');
      setLectureId('');
    }
    wasOpen.current = open;
  }, [open]);
  useEffect(() => {
    if (open && !courseId && fromCourseId) setCourseId(fromCourseId);
  }, [open, courseId, fromCourseId]);

  const course = tree.data?.find((c) => c.id === courseId);
  const groups = useMemo(() => {
    if (!course) return [];
    const byChapter = course.chapters.map((ch) => ({ id: ch.id, title: ch.title, lectures: course.lectures.filter((l) => l.chapterId === ch.id) }));
    const loose = course.lectures.filter((l) => !l.chapterId);
    return [...byChapter, ...(loose.length ? [{ id: 'none', title: 'No chapter', lectures: loose }] : [])].filter((g) => g.lectures.length);
  }, [course]);
  const target = course?.lectures.find((l) => l.id === lectureId);
  const materialsOnly = course?.type === 'MATERIALS_ONLY';
  const crossCourse = !!courseId && !!fromCourseId && courseId !== fromCourseId;

  const submit = async () => {
    if (!session || !lectureId || lectureId === fromLectureId) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/content/sessions/${session.id}/move`, { lectureId });
      toast.success(`“${session.title}” moved to ${data?.toLecture ?? 'the lecture'}.`);
      onDone();
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not move the session.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title={`Move “${session?.title ?? ''}”`} description="Pick the lecture this video should go to. It is added at the end of that lecture.">
      <div className="space-y-4">
        {tree.isLoading ? (
          <div className="flex justify-center py-6 text-theme-muted"><Loader2 className="w-5 h-5 animate-spin" /></div>
        ) : tree.isError ? (
          <p className="text-sm text-rose-500">Could not load courses.</p>
        ) : (
          <>
            <div>
              <label className="label">Course</label>
              <select
                className="input"
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setLectureId('');
                }}
              >
                {tree.data?.map((c) => (
                  <option key={c.id} value={c.id} disabled={c.type === 'MATERIALS_ONLY'}>
                    {c.title}
                    {c.id === fromCourseId ? ' (this course)' : ''}
                    {c.type === 'MATERIALS_ONLY' ? ' — materials only, no videos' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Lecture</label>
              <select className="input" value={lectureId} onChange={(e) => setLectureId(e.target.value)} disabled={materialsOnly || groups.length === 0}>
                <option value="">{groups.length ? 'Choose a lecture…' : 'This course has no lectures yet'}</option>
                {groups.map((g) => (
                  <optgroup key={g.id} label={g.title}>
                    {g.lectures.map((l) => (
                      <option key={l.id} value={l.id} disabled={l.id === fromLectureId}>
                        {l.title}
                        {l.id === fromLectureId ? ' — current' : ''}
                        {l.isPublished === false ? ' (hidden)' : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </>
        )}

        <div className="flex gap-2 rounded-xl border border-theme-border bg-theme-card p-3 text-xs text-theme-muted">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-accent-500" />
          <p>
            The video is not uploaded again, and students keep their progress on it. Anyone watching it right now has to
            reopen it. Students are not notified, since moving only reorganises content.
            {crossCourse && <strong className="block mt-1 text-theme-text">It will leave this course: only students of the new course will see it.</strong>}
            {target?.isPublished === false && <strong className="block mt-1 text-theme-text">That lecture is hidden from students until you publish it.</strong>}
          </p>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn-primary" onClick={submit} disabled={busy || !lectureId || lectureId === fromLectureId || tree.isLoading}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <MoveRight className="w-4 h-4" />}
            Move session
          </button>
        </div>
      </div>
    </Modal>
  );
}
