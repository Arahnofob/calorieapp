'use client';

import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Plus, Ruler } from 'lucide-react';
import { db } from '@/lib/db/opencalory-db';
import { useLoggerStore } from '@/stores/logger-store';
import { tr, uiLocale } from '@/lib/i18n';
import {
  MEASUREMENT_SITES,
  formatCm,
  formatDelta,
  nextMeasurementDate,
  siteProgress,
  sortMeasurements,
} from '@/lib/measurements/measurements';

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Small line of a site's history; the latest point is highlighted. */
function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="block h-6" aria-hidden="true" />;
  const w = 72;
  const h = 24;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 4) + 2, h - 2 - ((v - min) / span) * (h - 4)]);
  const last = pts[pts.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="block">
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" />
      <circle cx={last[0]} cy={last[1]} r="2.5" fill="var(--primary)" />
    </svg>
  );
}

/** Trends section: latest body measurements, changes, and the monthly history. */
export function MeasurementsSection() {
  const entries = useLiveQuery(() => db.bodyMeasurements.toArray(), []);
  const openMeasurements = useLoggerStore((s) => s.openMeasurements);
  if (entries === undefined) return null;

  const sorted = sortMeasurements(entries);
  const next = nextMeasurementDate(entries);
  const rows = MEASUREMENT_SITES.map((site) => ({ site, ...siteProgress(entries, site.id) })).filter(
    (r) => r.latest !== null
  );

  return (
    <section data-testid="measurements-section" className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-full liquid-pill-glass flex items-center justify-center text-foreground shrink-0">
            <Ruler className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-foreground tracking-tight">{tr('Body measurements')}</h2>
            <p className="text-xs text-muted-foreground">
              {next ? `${tr('Next check')}: ${formatDate(next)}` : tr('Measurements · monthly')}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="measurements-add"
          onClick={() => openMeasurements()}
          className="tactile-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          {tr('Log measurements')}
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl bg-surface-sub/60 px-4 py-5 text-center">
          <p className="text-sm font-semibold text-foreground">{tr('No measurements yet')}</p>
          <p className="text-xs text-muted-foreground mt-1">
            {tr('Once a month, measure your waist, hips and more to see changes the scale misses.')}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-[11px] text-muted-foreground text-left">
                <th className="font-medium py-1.5 pr-2" />
                <th className="font-medium py-1.5 px-2 text-right">{tr('cm')}</th>
                <th className="font-medium py-1.5 px-2 text-right">{tr('Last time')}</th>
                <th className="font-medium py-1.5 px-2 text-right">{tr('Since first')}</th>
                <th className="py-1.5 pl-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ site, latest, previous, first, history }) => (
                <tr key={site.id} className="border-t border-border/50">
                  <td className="py-2 pr-2 font-semibold text-foreground whitespace-nowrap">{tr(site.label)}</td>
                  <td className="py-2 px-2 text-right font-bold text-foreground">{latest !== null ? formatCm(latest) : '—'}</td>
                  <td className="py-2 px-2 text-right text-muted-foreground">
                    {previous !== null && latest !== null ? formatDelta(latest - previous) : '—'}
                  </td>
                  <td className="py-2 px-2 text-right text-muted-foreground">
                    {first !== null && latest !== null ? formatDelta(latest - first) : '—'}
                  </td>
                  <td className="py-2 pl-2 text-muted-foreground">
                    <Spark values={history.map((h) => h.value)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sorted.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-xs font-semibold text-foreground select-none">
            {tr('Measurement history')} ({sorted.length})
          </summary>
          <ul className="mt-2 divide-y divide-border/50">
            {sorted.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">{formatDate(entry.date)}</span>
                  <span className="block text-[11px] text-muted-foreground truncate">
                    {MEASUREMENT_SITES.filter((s) => typeof entry.sites[s.id] === 'number')
                      .map((s) => `${tr(s.label)} ${formatCm(entry.sites[s.id] as number)}`)
                      .join(' · ')}
                    {entry.note ? ` — ${entry.note}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openMeasurements(entry)}
                  aria-label={tr('Edit measurements')}
                  className="touch-target p-2 rounded-full text-muted-foreground hover:text-foreground hover:bg-surface-sub shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
