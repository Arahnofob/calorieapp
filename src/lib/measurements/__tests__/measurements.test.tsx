import 'fake-indexeddb/auto';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { db } from '@/lib/db/opencalory-db';
import { useLoggerStore } from '@/stores/logger-store';
import {
  addDaysIso,
  formatDelta,
  isMeasurementDue,
  isReminderSnoozed,
  nextMeasurementDate,
  parseCm,
  siteProgress,
  snoozeReminder,
} from '../measurements';
import { MeasurementsDrawer } from '@/components/measurements/measurements-drawer';
import { MeasurementsDueCard } from '@/components/measurements/measurements-due-card';
import type { BodyMeasurementEntry } from '@/types/nutrition';

const entry = (id: string, date: string, sites: BodyMeasurementEntry['sites']): BodyMeasurementEntry => ({
  id,
  date,
  sites,
  createdAt: Date.parse(date),
  updatedAt: Date.parse(date),
});

describe('measurement helpers', () => {
  it('is due when nothing was measured or the last set is 30+ days old', () => {
    expect(isMeasurementDue([], '2026-11-30')).toBe(true);
    const list = [entry('a', '2026-11-10', { waist: 80 })];
    expect(nextMeasurementDate(list)).toBe('2026-12-10');
    expect(isMeasurementDue(list, '2026-12-09')).toBe(false);
    expect(isMeasurementDue(list, '2026-12-10')).toBe(true);
  });

  it('tracks a site across months', () => {
    const list = [
      entry('a', '2026-09-01', { waist: 84, hips: 100 }),
      entry('b', '2026-10-01', { waist: 82.5 }),
      entry('c', '2026-11-01', { waist: 81 }),
    ];
    const waist = siteProgress(list, 'waist');
    expect(waist.latest).toBe(81);
    expect(waist.previous).toBe(82.5);
    expect(waist.first).toBe(84);
    expect(formatDelta(waist.latest! - waist.first!)).toBe('−3');
    expect(siteProgress(list, 'hips')).toMatchObject({ latest: 100, previous: null, first: null });
  });

  it('parses centimetres with comma or dot and rejects nonsense', () => {
    expect(parseCm('82,5')).toBe(82.5);
    expect(parseCm(' 90 ')).toBe(90);
    expect(parseCm('')).toBeNull();
    expect(parseCm('-3')).toBeNull();
    expect(parseCm('abc')).toBeNull();
    expect(addDaysIso('2026-12-15', 30)).toBe('2027-01-14');
  });

  it('snoozes the reminder for a few days', () => {
    localStorage.clear();
    expect(isReminderSnoozed('2026-11-30')).toBe(false);
    snoozeReminder('2026-11-30');
    expect(isReminderSnoozed('2026-12-02')).toBe(true);
    expect(isReminderSnoozed('2026-12-03')).toBe(false);
  });
});

describe('measurement screens', () => {
  beforeEach(async () => {
    localStorage.clear();
    await db.delete();
    await db.open();
    useLoggerStore.setState({ activeSheet: null, editingMeasurement: null, undoToast: null });
  });

  afterEach(async () => {
    await db.bodyMeasurements.clear();
  });

  it('saves only the sites that were filled in', async () => {
    render(<MeasurementsDrawer open onClose={() => {}} />);
    fireEvent.change(screen.getByTestId('measure-waist'), { target: { value: '81,5' } });
    fireEvent.change(screen.getByTestId('measure-hips'), { target: { value: '98' } });
    await act(async () => {
      fireEvent.click(screen.getByTestId('measurements-save'));
    });
    await waitFor(async () => expect(await db.bodyMeasurements.count()).toBe(1));
    const [saved] = await db.bodyMeasurements.toArray();
    expect(saved.sites).toEqual({ waist: 81.5, hips: 98 });
    expect(useLoggerStore.getState().undoToast?.message).toBe('Measurements saved');
  });

  it('refuses to save an empty form', async () => {
    render(<MeasurementsDrawer open onClose={() => {}} />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('measurements-save'));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Enter at least one measurement.');
    expect(await db.bodyMeasurements.count()).toBe(0);
  });

  it('shows the monthly reminder until measured, and opens the sheet', async () => {
    render(<MeasurementsDueCard />);
    await screen.findByTestId('measurements-due-card');
    fireEvent.click(screen.getByTestId('measurements-due-open'));
    expect(useLoggerStore.getState().activeSheet).toBe('measurements');
  });
});
