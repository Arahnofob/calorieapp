import 'fake-indexeddb/auto';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { db } from '@/lib/db/opencalory-db';
import { useLoggerStore } from '@/stores/logger-store';
import { mealSlotForTime, mealSlotOfEntry } from '../meals';
import { loggingTargetLabel } from '../label';
import { recentFoods } from '../relog';
import { lookupBarcodeWaterfall } from '@/hooks/use-barcode-lookup';
import { parseOffProduct } from '@/lib/foods/off-adapter';
import type { FoodLogEntry } from '@/types/nutrition';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
}));

const entry = (id: string, date: string, mealSlot: string, name: string, createdAt = 1): FoodLogEntry => ({
  id, date, mealSlot, foodId: id, name, source: 'staple', amount: 1, unit: 'serving',
  nutritionSnapshot: { calories: 200, protein: 10, carbs: 20, fat: 5, fiber: 1, micros: {} }, createdAt,
});

describe('meal slots', () => {
  it('maps times of day and old entries to meals', () => {
    expect(mealSlotForTime(new Date(2026, 10, 30, 8))).toBe('breakfast');
    expect(mealSlotForTime(new Date(2026, 10, 30, 13))).toBe('lunch');
    expect(mealSlotForTime(new Date(2026, 10, 30, 19))).toBe('dinner');
    expect(mealSlotForTime(new Date(2026, 10, 30, 23))).toBe('snacks');
    expect(mealSlotOfEntry({ mealSlot: 'log', createdAt: new Date(2026, 10, 30, 12).getTime() })).toBe('lunch');
    expect(mealSlotOfEntry({ mealSlot: 'dinner', createdAt: 0 })).toBe('dinner');
  });

  it('labels logging sheets with the meal and a friendly date', () => {
    useLoggerStore.setState({});
    expect(loggingTargetLabel('2026-11-14', 'lunch')).toMatch(/^Lunch · /);
    expect(loggingTargetLabel('2026-11-14', 'log')).not.toMatch(/·/);
  });
});

describe('quick re-logging', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    useLoggerStore.setState({ activeDate: '2026-11-20', undoToast: null, isDockOpen: false, dockMealSlot: null });
  });
  afterEach(async () => {
    await db.foodLogs.clear();
  });

  it('lists recent foods once each, newest first', async () => {
    await db.foodLogs.bulkAdd([
      entry('a', '2026-11-18', 'lunch', 'Borscht', 1),
      entry('b', '2026-11-19', 'lunch', 'Borscht', 2),
      entry('c', '2026-11-19', 'dinner', 'Varenyky', 3),
    ]);
    expect((await recentFoods()).map((e) => e.name)).toEqual(['Varenyky', 'Borscht']);
  });

  it('copies yesterday’s meal into an empty meal with undo', async () => {
    await db.foodLogs.bulkAdd([entry('y1', '2026-11-19', 'breakfast', 'Syrnyky'), entry('y2', '2026-11-19', 'breakfast', 'Coffee')]);
    const { default: HomePage } = await import('@/app/page');
    render(<HomePage />);
    const copy = await screen.findByTestId('meal-breakfast-copy');
    expect(copy).toHaveTextContent('Copy yesterday (2)');
    await act(async () => {
      fireEvent.click(copy);
    });
    await waitFor(() => expect(within(screen.getByTestId('meal-breakfast')).getByText('Syrnyky')).toBeInTheDocument());
    expect((await db.foodLogs.where('date').equals('2026-11-20').toArray()).every((e) => e.mealSlot === 'breakfast')).toBe(true);
    await act(async () => {
      await useLoggerStore.getState().undoToast?.onUndo();
    });
    expect(await db.foodLogs.where('date').equals('2026-11-20').count()).toBe(0);
  });

  it('one-tap logs a recent food from the + menu to the chosen meal', async () => {
    await db.foodLogs.bulkAdd([entry('r1', '2026-11-19', 'dinner', 'Holubtsi')]);
    const { default: HomePage } = await import('@/app/page');
    render(<HomePage />);
    fireEvent.click(await screen.findByTestId('meal-lunch-log'));
    const recents = await screen.findByTestId('dock-recents');
    await act(async () => {
      fireEvent.click(within(recents).getByText('Holubtsi'));
    });
    await waitFor(async () => {
      const today = await db.foodLogs.where('date').equals('2026-11-20').toArray();
      expect(today.map((e) => [e.name, e.mealSlot])).toEqual([['Holubtsi', 'lunch']]);
    });
  });
});

describe('barcode products without nutrition', () => {
  afterEach(() => vi.restoreAllMocks());

  it('flags Open Food Facts products that list no nutrition at all', () => {
    const noFacts = parseOffProduct('0068100058925', { status: 1, product: { product_name: 'Kraft Dinner', brands: 'Kraft' } });
    expect(noFacts?.nutritionMissing).toBe(true);
    const zeroCal = parseOffProduct('0049000042566', {
      status: 1,
      product: { product_name: 'Coke Zero', nutriments: { 'energy-kcal_100g': 0, proteins_100g: 0 } },
    });
    expect(zeroCal?.nutritionMissing).toBeUndefined();
  });

  it('turns a no-nutrition hit into "missing" with the name for the add form', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status: 1, product: { product_name: 'Kraft Dinner', brands: 'Kraft' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const res = await lookupBarcodeWaterfall('0068100058925');
    expect(res).toEqual({ status: 'missing', barcode: '0068100058925', partial: { name: 'Kraft Dinner', brand: 'Kraft' } });
  });
});
