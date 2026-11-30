'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Ruler, Trash2, X } from 'lucide-react';
import { db, generateId } from '@/lib/db/opencalory-db';
import { getTodayIsoDate, useLoggerStore } from '@/stores/logger-store';
import { EASE_EXPRESSIVE, SPRING_SHEET, isTestEnvironment, triggerHaptic } from '@/lib/motion';
import { useFocusTrap } from '@/hooks/use-focus-trap';
import { tr } from '@/lib/i18n';
import {
  MEASUREMENT_SITES,
  formatCm,
  formatDelta,
  parseCm,
  sortMeasurements,
} from '@/lib/measurements/measurements';
import type { BodyMeasurementEntry, MeasurementSite } from '@/types/nutrition';

interface ContentProps {
  initialEntry: BodyMeasurementEntry | null;
  onClose: () => void;
}

function MeasurementsContent({ initialEntry, onClose }: ContentProps) {
  const showUndoToast = useLoggerStore((s) => s.showUndoToast);
  const all = useLiveQuery(() => db.bodyMeasurements.toArray(), []);
  const [date, setDate] = useState(initialEntry?.date ?? getTodayIsoDate());
  const [values, setValues] = useState<Record<MeasurementSite, string>>(() => {
    const start = {} as Record<MeasurementSite, string>;
    for (const site of MEASUREMENT_SITES) {
      const v = initialEntry?.sites[site.id];
      start[site.id] = typeof v === 'number' ? String(v) : '';
    }
    return start;
  });
  const [note, setNote] = useState(initialEntry?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(sheetRef, true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // The most recent earlier measurement of each site, for "Last time".
  const previous = useMemo(() => {
    const result: Partial<Record<MeasurementSite, number>> = {};
    for (const entry of sortMeasurements(all ?? [])) {
      if (initialEntry && entry.id === initialEntry.id) continue;
      if (entry.date > date) continue;
      for (const site of MEASUREMENT_SITES) {
        const v = entry.sites[site.id];
        if (result[site.id] === undefined && typeof v === 'number') result[site.id] = v;
      }
    }
    return result;
  }, [all, date, initialEntry]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const sites: Partial<Record<MeasurementSite, number>> = {};
    for (const site of MEASUREMENT_SITES) {
      const parsed = parseCm(values[site.id]);
      if (parsed !== null) sites[site.id] = parsed;
    }
    if (Object.keys(sites).length === 0) {
      setError(tr('Enter at least one measurement.'));
      return;
    }
    setSaving(true);
    const now = Date.now();
    const entry: BodyMeasurementEntry = {
      id: initialEntry?.id ?? generateId(),
      date,
      sites,
      ...(note.trim() ? { note: note.trim() } : {}),
      createdAt: initialEntry?.createdAt ?? now,
      updatedAt: now,
    };
    try {
      await db.bodyMeasurements.put(entry);
      triggerHaptic(10);
      showUndoToast({
        message: tr('Measurements saved'),
        onUndo: async () => {
          if (initialEntry) await db.bodyMeasurements.put({ ...initialEntry, updatedAt: Date.now() });
          else await db.bodyMeasurements.delete(entry.id);
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialEntry) return;
    await db.bodyMeasurements.delete(initialEntry.id);
    showUndoToast({
      message: tr('Measurements deleted'),
      onUndo: async () => {
        await db.bodyMeasurements.put({ ...initialEntry, updatedAt: Date.now() });
      },
    });
    onClose();
  };

  const isTest = isTestEnvironment();
  const title = initialEntry ? tr('Edit measurements') : tr('Log measurements');

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="measurements-drawer"
      initial={isTest ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={isTest ? undefined : { opacity: 0 }}
      transition={{ duration: 0.24, ease: EASE_EXPRESSIVE }}
      className="modal-viewport-overlay z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-6 bg-black/72"
      onClick={onClose}
    >
      <motion.div
        ref={sheetRef}
        initial={isTest ? false : { opacity: 0, y: 48, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={isTest ? undefined : { opacity: 0, y: 36, scale: 0.95 }}
        transition={SPRING_SHEET}
        className="w-full max-w-lg mx-auto surface-elevated-sheet rounded-t-3xl sm:rounded-3xl px-4 sm:px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 h-1 rounded-full bg-border mx-auto mb-3 shrink-0 sm:hidden" aria-hidden="true" />
        <div className="shrink-0 flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-primary/15 flex items-center justify-center text-primary">
              <Ruler className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">{title}</h2>
              <p className="text-[11px] text-muted-foreground">
                {tr('Fill in only what you measured. Values are in centimetres.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close measurements')}
            className="touch-target tactile-press p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-surface-sub"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto pt-3 space-y-3">
          <label className="flex items-center justify-between gap-3 text-xs font-medium text-muted-foreground">
            <span>{tr('Date')}</span>
            <input
              id="measurements-date"
              type="date"
              value={date}
              max={getTodayIsoDate()}
              onChange={(e) => setDate(e.target.value || getTodayIsoDate())}
              className="px-3 py-1.5 rounded-xl bg-surface-sub border border-border text-base sm:text-sm text-foreground"
            />
          </label>

          <div className="divide-y divide-border/50 rounded-2xl border border-border/60 bg-card">
            {MEASUREMENT_SITES.map((site) => {
              const parsed = parseCm(values[site.id]);
              const prev = previous[site.id];
              const delta = parsed !== null && prev !== undefined ? parsed - prev : null;
              return (
                <div key={site.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  <label htmlFor={`measure-${site.id}`} className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">{tr(site.label)}</span>
                    <span className="block text-[11px] text-muted-foreground leading-snug">{tr(site.hint)}</span>
                    {prev !== undefined && (
                      <span className="block text-[11px] text-muted-foreground tabular-nums">
                        {tr('Last time')}: {formatCm(prev)} {tr('cm')}
                        {delta !== null && (
                          <span className="ml-1.5 font-semibold text-foreground">({formatDelta(delta)})</span>
                        )}
                      </span>
                    )}
                  </label>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      id={`measure-${site.id}`}
                      data-testid={`measure-${site.id}`}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder={prev !== undefined ? formatCm(prev) : '—'}
                      value={values[site.id]}
                      onChange={(e) => {
                        setError(null);
                        setValues((v) => ({ ...v, [site.id]: e.target.value }));
                      }}
                      className="w-20 px-2.5 py-2 rounded-xl bg-surface-sub border border-border text-base sm:text-sm font-semibold text-right tabular-nums text-foreground"
                    />
                    <span className="text-xs text-muted-foreground w-6">{tr('cm')}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <label className="block">
            <span className="block text-xs font-medium text-muted-foreground mb-1">{tr('Note (optional)')}</span>
            <input
              id="measurements-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={tr('e.g. after holidays')}
              className="w-full px-3 py-2 rounded-xl bg-surface-sub border border-border text-base sm:text-sm text-foreground"
            />
          </label>

          {error && (
            <p role="alert" className="text-xs font-medium text-[var(--neutral-over)]">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            {initialEntry && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                aria-label={tr('Delete')}
                className="tactile-press px-4 py-2.5 rounded-full border border-border text-muted-foreground hover:text-foreground"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              data-testid="measurements-save"
              className="tactile-press flex-1 py-2.5 px-4 rounded-full bg-primary text-primary-foreground font-semibold text-xs hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tr('Save measurements')}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

export function MeasurementsDrawer({
  open,
  initialEntry = null,
  onClose,
}: {
  open: boolean;
  initialEntry?: BodyMeasurementEntry | null;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <MeasurementsContent key={initialEntry?.id ?? 'new'} initialEntry={initialEntry} onClose={onClose} />
      )}
    </AnimatePresence>
  );
}
