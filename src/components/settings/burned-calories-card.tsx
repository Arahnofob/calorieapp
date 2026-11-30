'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, CheckCircle2, Clock, Copy, Flame, RefreshCw } from 'lucide-react';
import { getActiveProfileId } from '@/lib/household/active-profile';
import { syncRequestHeaders } from '@/lib/db/cloud-sync';
import { getTodayIsoDate } from '@/stores/logger-store';
import { triggerHaptic } from '@/lib/motion';
import { tr, uiLocale } from '@/lib/i18n';

/** English text; translated with tr(). Kept short so it fits on a phone. */
export const BURNED_SETUP_STEPS = [
  'Open the Shortcuts app and tap + to make a new shortcut. Name it “Forkcast calories”.',
  'Add “Find Health Samples”: Type is Active Energy, Start Date is Today.',
  'Add “Calculate Statistics”: Sum of the Health Samples.',
  'Add “Find Health Samples” again: Type is Resting Energy, Start Date is Today, then “Calculate Statistics”: Sum. (Optional: without it you see only active calories.)',
  'Add “Get Contents of URL” and paste the address above. Tap “Show More”: Method POST, Header “Authorization” with the value “Bearer ” followed by your household password.',
  'Request Body: JSON. Add a Number field “activeKcal” set to the first Statistics result, and “restingKcal” set to the second.',
  'Tap ▶ once and allow access to Health. Within a minute, Today shows “Burned”.',
  'Open the Automation tab → + → Time of Day (for example 12:00). Choose Daily and “Run Immediately”, then pick this shortcut. Add a few times (12:00, 18:00, 22:00) so the number stays fresh.',
];

export function BurnedCaloriesCard() {
  const [origin, setOrigin] = useState('');
  const [profileId] = useState(() => getActiveProfileId() ?? 'p1');
  const [timeZone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Toronto';
    } catch {
      return 'America/Toronto';
    }
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [today, setToday] = useState<{ activeKcal: number; restingKcal: number | null } | null>(null);
  const [checked, setChecked] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setOrigin(window.location.origin), 0);
    return () => clearTimeout(timer);
  }, []);

  const endpointUrl = `${origin}/api/activity?profile=${profileId}&tz=${encodeURIComponent(timeZone)}`;

  const check = useCallback(async () => {
    setIsChecking(true);
    try {
      const res = await fetch(`/api/activity?date=${getTodayIsoDate()}`, {
        cache: 'no-store',
        headers: syncRequestHeaders(),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          day?: { activeKcal: number; restingKcal: number | null } | null;
          lastSyncedAt?: number | null;
        };
        setToday(data.day ?? null);
        setLastSyncedAt(data.lastSyncedAt ?? null);
      }
    } catch {
      // Offline: keep what we had.
    } finally {
      setChecked(true);
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void check(), 0);
    return () => clearTimeout(timer);
  }, [check]);

  const copyUrl = async () => {
    triggerHaptic(8);
    try {
      await navigator.clipboard?.writeText(endpointUrl);
    } catch {
      // Clipboard unavailable; the address is visible to copy by hand.
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section
      aria-label={tr('Burned calories from Apple Health')}
      data-testid="burned-calories-card"
      className="bg-card border border-border/50 rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-2xl bg-[var(--macro-calories)]/15 flex items-center justify-center text-[var(--macro-calories)] shrink-0">
            <Flame className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-foreground tracking-tight">{tr('Burned calories from Apple Health')}</h2>
            <p className="text-xs text-muted-foreground">
              {tr('An iPhone Shortcut sends today’s active and resting energy several times a day.')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void check()}
          disabled={isChecking}
          className="touch-target tactile-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-surface-sub text-foreground hover:bg-surface-elevated disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{tr('Check Status')}</span>
        </button>
      </div>

      <div className="rounded-xl bg-surface-sub/60 border border-border/50 p-3 text-xs space-y-1.5" data-testid="burned-status">
        {lastSyncedAt ? (
          <>
            <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--macro-carbs)]">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tr('Connected')}</span>
            </p>
            <p className="text-muted-foreground">
              {tr('Last update')}:{' '}
              <span className="text-foreground tabular-nums">
                {new Date(lastSyncedAt).toLocaleString(uiLocale(), { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
            </p>
            {today && (
              <p className="text-muted-foreground">
                {tr('Today')}:{' '}
                <span className="text-foreground tabular-nums">
                  {tr('active')} {today.activeKcal.toLocaleString(uiLocale())}
                  {today.restingKcal !== null &&
                    ` · ${tr('resting')} ${today.restingKcal.toLocaleString(uiLocale())}`}{' '}
                  {tr('kcal')}
                </span>
              </p>
            )}
          </>
        ) : (
          <p className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{checked ? tr('Not set up yet. Follow the steps below once on each iPhone.') : tr('Checking...')}</span>
          </p>
        )}
      </div>

      <details className="group rounded-xl bg-surface-sub/60 border border-border/50 p-3 text-xs" data-testid="burned-setup">
        <summary className="cursor-pointer select-none list-none flex items-center justify-between gap-2">
          <span className="font-semibold text-foreground">{tr('How to set it up (5 minutes)')}</span>
          <span className="text-[10px] text-muted-foreground group-open:hidden shrink-0">{tr('Show')}</span>
          <span className="text-[10px] text-muted-foreground hidden group-open:inline shrink-0">{tr('Hide')}</span>
        </summary>

        <div className="mt-3 space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">{tr('Address for “Get Contents of URL”')}</span>
              <button
                type="button"
                onClick={() => void copyUrl()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-card border border-border/60 text-[11px] font-semibold text-foreground"
              >
                {copied ? <Check className="w-3 h-3" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
                <span>{copied ? tr('Copied') : tr('Copy')}</span>
              </button>
            </div>
            <code data-no-translate className="block break-all rounded-lg bg-card border border-border/60 px-2 py-1.5 font-mono text-[10.5px] text-foreground">
              {endpointUrl}
            </code>
            <p className="text-[11px] text-muted-foreground">
              {tr('This address is personal: each of you sets it up on your own iPhone while signed in as yourself.')}
            </p>
          </div>

          <ol className="list-decimal pl-4 space-y-1.5 text-foreground leading-relaxed">
            {BURNED_SETUP_STEPS.map((step) => (
              <li key={step}>{tr(step)}</li>
            ))}
          </ol>
          <p className="text-[11px] text-muted-foreground">
            {tr('Burned calories are shown for information. Your calorie target already includes your activity level, so it does not change.')}
          </p>
        </div>
      </details>
    </section>
  );
}
