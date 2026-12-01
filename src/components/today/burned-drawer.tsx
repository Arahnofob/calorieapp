'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Flame, Loader2, X } from 'lucide-react';
import { tr, uiLocale } from '@/lib/i18n';
import { saveManualBurned, type BurnedCalories } from '@/hooks/use-burned-calories';
import { formatHumanDate } from '@/stores/logger-store';

const QUICK_ADD = [100, 200, 300, 500];

/** Small sheet to type calories burned by hand for a day (added on top of Apple Health). */
export function BurnedDrawer({
  date,
  burned,
  onClose,
}: {
  date: string;
  burned: BurnedCalories | null;
  onClose: () => void;
}) {
  const [value, setValue] = useState(() => (burned?.manualKcal ? String(burned.manualKcal) : ''));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = async (kcal: number) => {
    setSaving(true);
    setError(null);
    try {
      await saveManualBurned(date, kcal);
      onClose();
    } catch (err) {
      setError(
        navigator.onLine === false
          ? tr('No connection. Try again when you are online.')
          : err instanceof Error
            ? err.message
            : String(err)
      );
    } finally {
      setSaving(false);
    }
  };

  const parsed = Math.round(Number(value.replace(',', '.')));
  const valid = value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 20000;
  const hasHealth = burned !== null && burned.activeKcal !== null;
  const fmt = (n: number) => n.toLocaleString(uiLocale());

  const sheet = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('Calories burned')}
      data-testid="burned-drawer"
      className="modal-viewport-overlay z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-6 bg-black/72 animate-backdrop-in"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !saving) void save(parsed);
        }}
        className="w-full max-w-md mx-auto surface-elevated-sheet rounded-t-3xl sm:rounded-3xl px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 animate-sheet-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Flame className="w-5 h-5 text-[var(--macro-calories)]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-foreground">{tr('Calories burned')}</h2>
              <p className="text-xs text-muted-foreground">{formatHumanDate(date)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close')}
            className="touch-target w-8 h-8 rounded-full bg-surface-sub flex items-center justify-center text-muted-foreground"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {hasHealth && (
          <p className="text-xs text-muted-foreground" data-testid="burned-health">
            Apple Health: {tr('active')}{' '}
            <span className="text-foreground tabular-nums">{fmt(burned.activeKcal ?? 0)}</span>
            {burned.restingKcal !== null && (
              <>
                {' · '}
                {tr('resting')} <span className="text-foreground tabular-nums">{fmt(burned.restingKcal)}</span>
              </>
            )}{' '}
            {tr('kcal')}
          </p>
        )}

        <div className="space-y-1.5">
          <label htmlFor="manual-burned" className="text-sm font-semibold text-foreground">
            {hasHealth ? tr('Add on top (kcal)') : tr('Calories burned today (kcal)')}
          </label>
          <input
            id="manual-burned"
            type="number"
            inputMode="numeric"
            min={0}
            max={20000}
            step={1}
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="0"
            className="w-full px-4 py-3 text-2xl font-bold tabular-nums rounded-2xl bg-surface-sub border border-border focus:outline-none focus:border-border-focus text-foreground"
          />
          <div className="flex flex-wrap gap-1.5">
            {QUICK_ADD.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setValue(String((Number(value) || 0) + n))}
                className="px-3 py-1.5 rounded-full text-xs font-semibold bg-card border border-border text-foreground tabular-nums"
              >
                +{n}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground leading-snug">
            {hasHealth
              ? tr('Only add what Apple Health missed, for example a workout without your watch, so nothing is counted twice.')
              : tr('For example from a workout, a fitness tracker or a gym machine. It is shown next to what you ate and does not change your target.')}
          </p>
        </div>

        {error && <p className="text-xs text-[var(--neutral-over)]">{error}</p>}

        <div className="flex gap-2">
          {burned && burned.manualKcal > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void save(0)}
              className="px-4 py-3 rounded-full bg-surface-sub border border-border text-foreground text-sm font-semibold disabled:opacity-50"
            >
              {tr('Remove')}
            </button>
          )}
          <button
            type="submit"
            disabled={!valid || saving}
            className="flex-1 py-3 rounded-full bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {tr('Save')}
          </button>
        </div>
      </form>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
}
