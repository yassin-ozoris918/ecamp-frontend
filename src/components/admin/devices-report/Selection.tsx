import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileDown } from 'lucide-react';
import { Button } from '../../ui';
import { REPORT_MAX_STUDENTS } from './types';

/** Picked ids for one list; cleared when the list's filter changes (resetKey). */
export function useSelection(shownIds: string[], resetKey: string) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => setPicked(new Set()), [resetKey]);
  // Only what's still on screen counts (a row may disappear after an approve/reject).
  const selected = useMemo(() => shownIds.filter((id) => picked.has(id)), [shownIds, picked]);
  const toggle = useCallback(
    (id: string) =>
      setPicked((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    [],
  );
  const allSelected = shownIds.length > 0 && selected.length === shownIds.length;
  const toggleAll = () => setPicked(allSelected ? new Set() : new Set(shownIds));
  const clear = () => setPicked(new Set());
  return { selected, isSelected: (id: string) => picked.has(id), toggle, toggleAll, allSelected, clear };
}

export function SelectBox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={label}
      title={label}
      className="w-4 h-4 shrink-0 accent-accent-500 cursor-pointer"
      onClick={(e) => e.stopPropagation()}
    />
  );
}

/** "Select all (N) · 3 selected · Clear · Export PDF", above each Devices list. */
export function SelectionBar({
  shown,
  sel,
  students,
  onExport,
}: {
  shown: number;
  sel: ReturnType<typeof useSelection>;
  /** Distinct students behind the selection (the report's limit is on students). */
  students: number;
  onExport: () => void;
}) {
  const { t } = useTranslation();
  if (!shown) return null;
  const tooMany = students > REPORT_MAX_STUDENTS;
  const some = sel.selected.length > 0 && !sel.allSelected;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-theme-border bg-theme-card/50 px-3 py-2">
      <label className="inline-flex items-center gap-2 text-sm text-theme-text cursor-pointer select-none">
        <input
          type="checkbox"
          checked={sel.allSelected}
          ref={(el) => {
            if (el) el.indeterminate = some;
          }}
          onChange={sel.toggleAll}
          className="w-4 h-4 accent-accent-500 cursor-pointer"
        />
        {t('devicesAdmin.report.selectAll', { count: shown })}
      </label>
      {sel.selected.length > 0 && (
        <>
          <span className="text-xs text-theme-muted">{t('devicesAdmin.report.selected', { count: sel.selected.length })}</span>
          <button type="button" onClick={sel.clear} className="text-xs font-semibold text-accent-700 dark:text-accent-300 hover:underline">
            {t('devicesAdmin.report.clear')}
          </button>
        </>
      )}
      {tooMany && <span className="text-xs text-warning-600 dark:text-warning-400">{t('devicesAdmin.report.tooMany', { max: REPORT_MAX_STUDENTS, count: students })}</span>}
      <Button size="sm" className="ms-auto" icon={<FileDown className="w-4 h-4" />} disabled={!sel.selected.length || tooMany} onClick={onExport}>
        {t('devicesAdmin.report.export')}
        {sel.selected.length ? ` (${sel.selected.length})` : ''}
      </Button>
    </div>
  );
}
