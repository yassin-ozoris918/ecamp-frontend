import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Download, FileText, Printer, RotateCcw, Share2 } from 'lucide-react';
import { api } from '../../../lib/api';
import { Button, Modal, ProgressBar } from '../../ui';
import { buildReportDocument, sectionTitle } from './reportHtml';
import { paginate, renderPdf, type Paginated } from './paginate';
import type { ReportData, ReportSelection } from './types';

type Phase = { step: 'fetch' } | { step: 'layout' } | { step: 'render'; page: number; total: number } | { step: 'ready' } | { step: 'error'; message: string };

const errMsg = (e: any) => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : m || e?.message || 'Error';
};
const sizeText = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const stamp = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;

/** The app's own web fonts (Outfit + Cairo for Arabic), so the report looks like the rest of the admin. */
function appFontHref(): string | null {
  const link = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).find((l) => /fonts\.googleapis\.com/.test(l.href));
  return link?.href ?? null;
}

/**
 * Builds the PDF for what the admin picked on the Devices page, then offers Share (Web Share API with
 * the file, e.g. to WhatsApp on a phone), Download and Print. The file only ever exists in this
 * browser: no upload, no link.
 */
export function DeviceReportDialog({ selection, onClose }: { selection: ReportSelection | null; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [phase, setPhase] = useState<Phase>({ step: 'fetch' });
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState(0);
  const [students, setStudents] = useState(0);
  const paginated = useRef<Paginated | null>(null);
  const cancelled = useRef(false);
  const run = useRef(0);

  const cleanup = () => {
    paginated.current?.destroy();
    paginated.current = null;
  };

  const generate = useCallback(async () => {
    if (!selection) return;
    const id = ++run.current;
    cancelled.current = false;
    const stale = () => cancelled.current || id !== run.current;
    cleanup();
    setFile(null);
    setPhase({ step: 'fetch' });
    try {
      const data = (await api.post('/admin/devices/report', { studentIds: selection.studentIds, requestIds: selection.requestIds })).data as ReportData;
      if (stale()) return;
      setStudents(data.students.length);
      setPhase({ step: 'layout' });
      const { html, title } = buildReportDocument(data, selection, i18n.getFixedT('en'), appFontHref());
      const p = await paginate(html);
      if (stale()) return p.destroy();
      paginated.current = p;
      setPages(p.pages.length);
      setPhase({ step: 'render', page: 0, total: p.pages.length });
      const blob = await renderPdf(
        p,
        { title, subject: `${sectionTitle(selection.section)} · ${data.students.length} students · confidential`, author: data.generatedBy?.fullName ?? 'E.Camp admin' },
        (page, total) => !stale() && setPhase({ step: 'render', page, total }),
        stale,
      );
      if (stale()) return;
      setFile(new File([blob], `ecamp-devices-${selection.section}-${stamp(new Date(data.generatedAt))}.pdf`, { type: 'application/pdf' }));
      setPhase({ step: 'ready' });
    } catch (e: any) {
      if (stale()) return;
      setPhase({ step: 'error', message: errMsg(e) });
    }
  }, [selection, i18n]);

  useEffect(() => {
    if (selection) generate();
    return () => {
      cancelled.current = true;
      cleanup();
    };
  }, [selection, generate]);

  if (!selection) return null;

  const canShare = Boolean(file && typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] }));

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: file.name, text: t('devicesAdmin.report.shareText', { section: t(`devicesAdmin.tabs.${selection.section}`) }) });
    } catch (e: any) {
      if (e?.name !== 'AbortError') toast.error(t('devicesAdmin.report.shareFailed'));
    }
  };
  const download = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  // Same as the Student 360 dossier: the laid-out pages in a new window, then the print dialog.
  const print = () => {
    const html = paginated.current?.printHtml;
    if (!html) return;
    const win = window.open('', '_blank');
    if (!win) return toast.error(t('devicesAdmin.report.popupBlocked'));
    win.document.open();
    win.document.write(html.replace('</body>', '<script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body>'));
    win.document.close();
  };

  const busy = phase.step === 'fetch' || phase.step === 'layout' || phase.step === 'render';
  const progress = phase.step === 'fetch' ? 8 : phase.step === 'layout' ? 20 : phase.step === 'render' ? 20 + Math.round((80 * phase.page) / Math.max(1, phase.total)) : 100;

  return (
    <Modal
      open
      size="md"
      onClose={() => {
        cancelled.current = true;
        onClose();
      }}
      title={t('devicesAdmin.report.title')}
      description={`${t(`devicesAdmin.tabs.${selection.section}`)} · ${t('devicesAdmin.report.items', { count: selection.itemCount })}`}
    >
      {busy && (
        <div className="space-y-3 py-2" aria-live="polite">
          <p className="text-sm text-theme-text">
            {phase.step === 'fetch'
              ? t('devicesAdmin.report.collecting')
              : phase.step === 'layout'
                ? t('devicesAdmin.report.layout')
                : t('devicesAdmin.report.rendering', { page: phase.page, total: phase.total })}
          </p>
          <ProgressBar value={progress} />
        </div>
      )}

      {phase.step === 'error' && (
        <div className="space-y-3">
          <p className="text-sm text-error-600 dark:text-error-400 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              {t('devicesAdmin.report.failed')} {phase.message}
            </span>
          </p>
          <Button variant="secondary" size="sm" icon={<RotateCcw className="w-4 h-4" />} onClick={generate}>
            {t('devicesAdmin.report.retry')}
          </Button>
        </div>
      )}

      {phase.step === 'ready' && file && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-theme-border bg-theme-card/50 p-3">
            <span className="w-11 h-11 rounded-xl bg-error-500/10 text-error-600 dark:text-error-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-theme-text truncate" dir="ltr">
                {file.name}
              </p>
              <p className="text-xs text-theme-muted">
                {t('devicesAdmin.report.summary', { pages, students, size: sizeText(file.size) })}
              </p>
            </div>
          </div>
          <p className="text-xs text-theme-muted flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-warning-500" />
            {t('devicesAdmin.report.privacy')}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {canShare && (
              <Button icon={<Share2 className="w-4 h-4" />} onClick={share}>
                {t('devicesAdmin.report.share')}
              </Button>
            )}
            <Button variant={canShare ? 'secondary' : 'primary'} icon={<Download className="w-4 h-4" />} onClick={download}>
              {t('devicesAdmin.report.download')}
            </Button>
            <Button variant="secondary" icon={<Printer className="w-4 h-4" />} onClick={print}>
              {t('devicesAdmin.report.print')}
            </Button>
          </div>
          {!canShare && <p className="text-[11px] text-theme-muted">{t('devicesAdmin.report.noShare')}</p>}
        </div>
      )}
    </Modal>
  );
}
