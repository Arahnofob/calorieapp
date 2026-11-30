'use client';

import React, { useEffect, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { tr } from '@/lib/i18n';
import { profileScopedKey } from '@/lib/household/active-profile';
import {
  currentSubscription,
  disableReminders,
  enableReminders,
  pushSupport,
  saveReminderPrefs,
  sendTestReminder,
  type ClientReminderPrefs,
} from '@/lib/push/push-client';

const PREFS_KEY = 'reminder_prefs';
const DEFAULT: ClientReminderPrefs = { log: true, weigh: true, measure: true };

function readPrefs(): ClientReminderPrefs {
  try {
    const raw = window.localStorage.getItem(profileScopedKey(PREFS_KEY));
    return raw ? { ...DEFAULT, ...(JSON.parse(raw) as Partial<ClientReminderPrefs>) } : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/** Settings card: turn on the evening reminder and choose what it may remind about. */
export function RemindersCard() {
  const [support] = useState(() => pushSupport());
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [prefs, setPrefs] = useState<ClientReminderPrefs>(() => readPrefs());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (support !== 'supported') return;
    let cancelled = false;
    void currentSubscription().then((sub) => {
      if (!cancelled) setEnabled(Boolean(sub) && Notification.permission === 'granted');
    });
    return () => {
      cancelled = true;
    };
  }, [support]);

  const updatePrefs = async (next: ClientReminderPrefs) => {
    setPrefs(next);
    try {
      window.localStorage.setItem(profileScopedKey(PREFS_KEY), JSON.stringify(next));
    } catch {
      // ignore
    }
    const sub = await currentSubscription();
    if (sub) await saveReminderPrefs(sub, next);
  };

  const toggle = async () => {
    setBusy(true);
    setMessage(null);
    if (enabled) {
      await disableReminders();
      setEnabled(false);
    } else {
      const result = await enableReminders(prefs);
      if (result === 'ok') setEnabled(true);
      else setMessage(result === 'denied' ? tr('Notifications are blocked. Allow them in iPhone Settings → Forkcast.') : tr('Could not turn on reminders. Try again.'));
    }
    setBusy(false);
  };

  return (
    <section data-testid="reminders-card" className="bg-card border border-border/50 rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
            {enabled ? <Bell className="w-4 h-4" aria-hidden="true" /> : <BellOff className="w-4 h-4" aria-hidden="true" />}
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-foreground">{tr('Reminders')}</h2>
            <p className="text-xs text-muted-foreground">{tr('One evening notification, only when it helps.')}</p>
          </div>
        </div>
        {support === 'supported' && (
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(enabled)}
            aria-label={tr('Reminders')}
            data-testid="reminders-toggle"
            disabled={busy || enabled === null}
            onClick={() => void toggle()}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 disabled:opacity-60 ${enabled ? 'bg-primary' : 'bg-surface-sub border border-border'}`}
          >
            <span className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${enabled ? 'left-6' : 'left-1'}`} />
          </button>
        )}
      </div>

      {support === 'needs-home-screen' && (
        <p className="text-xs text-muted-foreground rounded-xl bg-surface-sub px-3 py-2.5">
          {tr('To get reminders on iPhone, add Forkcast to your Home Screen (Share → Add to Home Screen), open it from there, and come back here.')}
        </p>
      )}
      {support === 'unsupported' && (
        <p className="text-xs text-muted-foreground">{tr('This browser does not support notifications.')}</p>
      )}

      {support === 'supported' && (
        <div className="space-y-2">
          {(
            [
              ['log', 'Evening reminder if nothing is logged'],
              ['weigh', 'Sunday: weigh-in reminder after a week without one'],
              ['measure', 'Sunday: monthly measurements reminder'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-3 text-sm text-foreground">
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={(e) => void updatePrefs({ ...prefs, [key]: e.target.checked })}
                className="w-4 h-4 accent-[var(--primary)]"
              />
              {tr(label)}
            </label>
          ))}
          {enabled && (
            <button
              type="button"
              onClick={async () => {
                const n = await sendTestReminder();
                setMessage(n > 0 ? tr('Test notification sent.') : tr('Could not send a test notification.'));
              }}
              className="text-xs font-semibold text-primary"
            >
              {tr('Send a test notification')}
            </button>
          )}
        </div>
      )}
      {message && <p className="text-xs text-muted-foreground" role="status">{message}</p>}
    </section>
  );
}
