import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Modal } from './common/Modal';
import { VideoUploadBox, useVideoUpload } from './VideoUploadBox';
import { useConfirm, ConfirmDialog } from '../hooks/useConfirm';
import { AmaanVideoPicker, VideoSourceToggle, amaanLinkError, type VideoSource } from './AmaanVideoPicker';
import { api } from '../lib/api';
import { discardPendingUpload } from '../lib/videoUpload';

/**
 * Upload a video to a session that has none yet: e.g. the page was closed or reloaded during the
 * first upload. Choosing the same file again continues the interrupted upload from where it stopped.
 */
export function SessionVideoUploadModal({
  session,
  onClose,
  onUploaded,
}: {
  session: { id: string; title: string } | null;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upload = useVideoUpload();
  const { confirm, state: confirmState, handleConfirm, handleCancel } = useConfirm();
  const [source, setSource] = useState<VideoSource>('CLOUDFLARE');
  const [amaanUid, setAmaanUid] = useState('');
  const [linking, setLinking] = useState(false);
  const uploading = upload.state.status === 'uploading';
  const target = session ? `/sessions/${session.id}` : '';

  const start = async () => {
    if (!file || !session) return;
    const result = await upload.start(target, file);
    if (result === 'done') {
      toast.success(t('videoUpload.phase.done'));
      setFile(null);
      upload.reset();
      onUploaded();
    }
  };

  const linkAmaan = async () => {
    if (!session || !amaanUid) return;
    setLinking(true);
    setError(null);
    try {
      await api.post(`${target}/video/amaan`, { uid: amaanUid });
      await discardPendingUpload(target); // an interrupted Cloudflare upload for this session isn't needed now
      toast.success(t('videoUpload.amaan.linked'));
      setAmaanUid('');
      onUploaded();
    } catch (err) {
      setError(amaanLinkError(t, err));
    } finally {
      setLinking(false);
    }
  };

  const askCancel = async () => {
    const ok = await confirm(
      t('videoUpload.confirmCancelTitle'),
      t('videoUpload.confirmCancelExisting'),
      undefined,
      t('videoUpload.cancel'),
      t('videoUpload.keepUploading'),
    );
    if (ok) upload.cancel();
    return ok;
  };

  const close = async () => {
    if (linking) return;
    if (uploading && !(await askCancel())) return;
    setFile(null);
    setAmaanUid('');
    setSource('CLOUDFLARE');
    setError(null);
    upload.reset();
    onClose();
  };

  return (
    <Modal open={!!session} onClose={close} title={session ? t('videoUpload.uploadVideoTitle', { title: session.title }) : ''}>
      <div className="space-y-4">
        <VideoSourceToggle
          value={source}
          disabled={uploading || linking}
          onChange={(v) => {
            setSource(v);
            setError(null);
          }}
        />
        {source === 'AMAAN' ? (
          <AmaanVideoPicker
                value={amaanUid}
                onChange={(uid) => {
                  setAmaanUid(uid);
                  setError(null); // the last error was about the previous choice
                }}
                disabled={linking}
              />
        ) : (
        <VideoUploadBox
          file={file}
          onFileChange={(f, err) => {
            setFile(f);
            setError(err ?? null);
            if (!uploading) upload.reset();
          }}
          state={upload.state}
          onCancel={askCancel}
          onRetry={start}
          resumeTarget={target}
        />
        )}
        {error && <p className="text-sm text-error-300 bg-error-500/10 p-3 rounded-lg">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="btn-ghost">
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          {source === 'AMAAN' ? (
            <button type="button" onClick={linkAmaan} disabled={!amaanUid || linking} className="btn-primary">
              {linking ? t('videoUpload.amaan.linking') : t('videoUpload.amaan.link')}
            </button>
          ) : (
            <button
              type="button"
              onClick={start}
              disabled={!file || uploading || upload.state.status === 'error' || upload.state.status === 'done'}
              className="btn-primary"
            >
              {uploading ? `${upload.state.progress?.percent ?? 0}%` : t('videoUpload.uploadVideo')}
            </button>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
        cancelText={confirmState.cancelText}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </Modal>
  );
}
