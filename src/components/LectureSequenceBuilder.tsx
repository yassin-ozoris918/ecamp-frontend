import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ArrowUp, ArrowDown, FileQuestion, PlayCircle, Paperclip, Trash2, Edit3, Settings, FolderInput, Upload, Lock } from 'lucide-react';
import { SessionMoveModal } from './SessionMoveModal';
import { Badge, Spinner } from './ui';
import { useConfirm, ConfirmDialog } from '../hooks/useConfirm';
import { InlineRename } from './common/InlineRename';
import { SessionVideoUploadModal } from './SessionVideoUploadModal';
import { useTranslation } from 'react-i18next';

function ItemIcon({ type, className }: { type: string; className?: string }) {
  if (type === 'QUIZ') return <FileQuestion className={className} />;

  if (type === 'ATTACHMENT') return <Paperclip className={className} />;
  return <PlayCircle className={className} />;
}

function DeleteItemButton({ itemId, type, onDeleted }: { itemId: string; type: 'SESSION' | 'QUIZ' | 'ATTACHMENT'; onDeleted: () => void }) {
  const { confirm, state: confirmState, handleConfirm, handleCancel } = useConfirm();

  return (
    <>
      <button
        onClick={async (e) => {
          e.stopPropagation();
          const ok = await confirm('Delete Item', 'Are you sure you want to delete this item?');
          if (!ok) return;
          try {
            const endpoint = type === 'SESSION' ? 'sessions' : type === 'QUIZ' ? 'quizzes' : 'attachments';
            await api.delete(`/${endpoint}/${itemId}`);
            onDeleted();
          } catch(err) {
            console.error(err);
          }
        }}
        className="p-1.5 rounded-lg text-theme-muted hover:text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition-colors"
        title="Delete Item"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </>
  );
}

export function LectureSequenceBuilder({ 
  lectureId, 
  initialItems, 
  onReordered,
  onAddQuestion,
  onEditQuizSettings
}: { 
  lectureId: string; 
  initialItems: any[];
  onReordered: () => void;
  onAddQuestion?: (id: string, type: 'EXAM'|'QUIZ') => void;
  onEditQuizSettings?: (quiz: any) => void;
}) {
  const sortItems = (list: any[]) =>
    // Sort by sortOrder (the canonical field saved by reorder API)
    [...list].sort((a, b) => (a.sortOrder ?? a.orderIndex ?? 0) - (b.sortOrder ?? b.orderIndex ?? 0));
  const [items, setItems] = useState(() => sortItems(initialItems));
  const [moving, setMoving] = useState<{ id: string; title: string } | null>(null);
  const [uploadFor, setUploadFor] = useState<{ id: string; title: string } | null>(null);
  const { t } = useTranslation();

  // Keep in sync when the parent reloads (after a rename, reorder, add or delete).
  useEffect(() => {
    setItems(sortItems(initialItems));
  }, [initialItems]);

  const renameItem = async (item: any, title: string) => {
    const endpoint = item.type === 'QUIZ' ? `/quizzes/${item.id}` : `/sessions/${item.id}`;
    await api.put(endpoint, { title });
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, title } : i)));
    onReordered();
  };

  const reorderMutation = useMutation({
    mutationFn: async (newItems: any[]) => {
      const payload = newItems.map((item, index) => ({
        id: item.id,
        type: item.type,
        orderIndex: index,
      }));
      await api.put(`/lectures/${lectureId}/reorder`, { items: payload });
    },
    onSuccess: () => {
      onReordered();
    }
  });

  function moveItem(index: number, direction: 'up' | 'down') {
    const newItems = [...items];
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
    // Patch sortOrder on local copies so subsequent sorts remain stable
    const withUpdatedOrder = newItems.map((item, i) => ({ ...item, sortOrder: i }));
    setItems(withUpdatedOrder);
    reorderMutation.mutate(withUpdatedOrder);
  }

  if (items.length === 0) {
    return <p className="text-sm text-theme-muted text-center py-4">No items yet.</p>;
  }

  return (
    <div className="space-y-2 relative">
      {reorderMutation.isPending && (
        <div className="absolute inset-0 bg-theme-bg/50 backdrop-blur-[1px] z-10 flex items-center justify-center rounded-xl">
          <Spinner className="w-6 h-6 text-accent-400" />
        </div>
      )}
      {items.map((item, index) => (
        <div 
          key={item.id} 
          onClick={() => {
            if (item.type === 'QUIZ' && onAddQuestion) {
              onAddQuestion(item.id, 'QUIZ');
            }
          }}
          className={`flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.04] transition-colors ${item.type === 'QUIZ' ? 'cursor-pointer hover:border-cyan-500/50 hover:bg-cyan-500/5' : 'hover:border-white/[0.1]'}`}
        >
          <div className="flex flex-col gap-1">
            <button 
              onClick={(e) => { e.stopPropagation(); moveItem(index, 'up'); }}
              disabled={index === 0}
              className="text-theme-muted hover:text-accent-700 dark:text-accent-300 disabled:opacity-30 disabled:hover:text-theme-muted transition-colors"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button 
              onClick={(e) => { e.stopPropagation(); moveItem(index, 'down'); }}
              disabled={index === items.length - 1}
              className="text-theme-muted hover:text-accent-700 dark:text-accent-300 disabled:opacity-30 disabled:hover:text-theme-muted transition-colors"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </div>
          
          <ItemIcon type={item.type} className="w-5 h-5 text-theme-muted" />
          
          <div className="flex-1 min-w-0">
            {item.type === 'SESSION' || item.type === 'QUIZ' ? (
              <InlineRename
                value={item.title}
                label={item.type === 'QUIZ' ? 'Rename quiz' : 'Rename session'}
                className="text-sm font-medium text-theme-muted"
                onSave={(title) => renameItem(item, title)}
              />
            ) : (
              <span className="text-sm font-medium text-theme-muted block truncate">{item.title}</span>
            )}
            <span className="text-[10px] text-theme-muted uppercase tracking-wider flex items-center gap-1.5">
              {item.type}
              {item.type === 'SESSION' && typeof item.videoUrl === 'string' && item.videoUrl.startsWith('amaan:') && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/10 px-1.5 py-0.5 normal-case tracking-normal font-semibold text-emerald-700 dark:text-emerald-300">
                  <Lock className="w-2.5 h-2.5" /> {t('videoUpload.amaan.badge')}
                </span>
              )}
            </span>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            {item.type === 'QUIZ' && onEditQuizSettings && (
              <button 
                onClick={(e) => { e.stopPropagation(); onEditQuizSettings(item); }} 
                className="p-1.5 rounded-lg text-theme-muted hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors" 
                title="Edit Quiz Settings"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            )}
            {item.type === 'QUIZ' && onAddQuestion && (
              <button 
                onClick={(e) => { e.stopPropagation(); onAddQuestion(item.id, 'QUIZ'); }} 
                className="p-1.5 rounded-lg text-theme-muted hover:text-cyan-300 hover:bg-cyan-500/10 transition-colors" 
                title="Open Quiz Builder"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
            {item.type === 'SESSION' && !item.videoUrl && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setUploadFor({ id: item.id, title: item.title }); }}
                className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors"
                title={t('videoUpload.uploadVideo')}
              >
                <Upload className="w-3 h-3" />
                {t('videoUpload.noVideo')} · {t('videoUpload.uploadVideo')}
              </button>
            )}
            {item.type === 'SESSION' && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setMoving({ id: item.id, title: item.title }); }}
                className="p-1.5 rounded-lg text-theme-muted hover:text-accent-600 dark:hover:text-accent-300 hover:bg-accent-500/10 transition-colors"
                title="Move to another lecture"
                aria-label="Move session to another lecture"
              >
                <FolderInput className="w-3.5 h-3.5" />
              </button>
            )}
            <DeleteItemButton itemId={item.id} type={item.type} onDeleted={onReordered} />
            <Badge variant="default" className="text-[10px] bg-black/40">
              idx: {index}
            </Badge>
          </div>
        </div>
      ))}
      <SessionVideoUploadModal session={uploadFor} onClose={() => setUploadFor(null)} onUploaded={() => { setUploadFor(null); onReordered(); }} />
      <SessionMoveModal open={!!moving} session={moving} fromLectureId={lectureId} onClose={() => setMoving(null)} onDone={onReordered} />
    </div>
  );
}
