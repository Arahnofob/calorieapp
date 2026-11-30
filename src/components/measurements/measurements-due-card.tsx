'use client';

import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Ruler } from 'lucide-react';
import { db } from '@/lib/db/opencalory-db';
import { getTodayIsoDate, useLoggerStore } from '@/stores/logger-store';
import { tr } from '@/lib/i18n';
import {
  isMeasurementDue,
  isReminderSnoozed,
  snoozeReminder,
} from '@/lib/measurements/measurements';

/** Dashboard reminder shown once a month until this person logs their measurements. */
export function MeasurementsDueCard() {
  const entries = useLiveQuery(() => db.bodyMeasurements.toArray(), []);
  const openMeasurements = useLoggerStore((s) => s.openMeasurements);
  const today = getTodayIsoDate();
  const [snoozed, setSnoozed] = useState(() => isReminderSnoozed(today));

  if (entries === undefined || snoozed || !isMeasurementDue(entries, today)) return null;
  const first = entries.length === 0;

  return (
    <section
      data-testid="measurements-due-card"
      aria-label={tr('Monthly measurements')}
      className="bg-card border border-primary/40 rounded-2xl p-4 flex items-start gap-3"
    >
      <span className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
        <Ruler className="w-5 h-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-bold text-foreground">
          {first ? tr('Your first measurements') : tr('Time for your monthly measurements')}
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          {tr('Measure in the morning before breakfast, with a soft tape, in the same spots each month.')}
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            type="button"
            data-testid="measurements-due-open"
            onClick={() => openMeasurements()}
            className="tactile-press px-4 py-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold"
          >
            {tr('Measure now')}
          </button>
          <button
            type="button"
            onClick={() => {
              snoozeReminder(today);
              setSnoozed(true);
            }}
            className="tactile-press px-4 py-2 rounded-full border border-border text-xs font-semibold text-muted-foreground"
          >
            {tr('Remind me later')}
          </button>
        </div>
      </div>
    </section>
  );
}
