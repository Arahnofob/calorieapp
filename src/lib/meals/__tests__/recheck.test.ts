import { describe, expect, it } from 'vitest';
import { entriesToDraftItems, entryGrams } from '../recheck';
import { useLoggerStore } from '@/stores/logger-store';
import type { FoodLogEntry } from '@/types/nutrition';

const entry = (over: Partial<FoodLogEntry>): FoodLogEntry => ({
  id: 'e1',
  date: '2026-11-30',
  mealSlot: 'breakfast',
  foodId: 'f1',
  name: 'Sourdough toast',
  source: 'ai_scan',
  amount: 60,
  unit: 'g',
  nutritionSnapshot: { calories: 156, protein: 5.4, carbs: 30, fat: 1.2, fiber: 1.8, micros: { sodiumMg: 300 } },
  createdAt: 1,
  ...over,
});

describe('recalculate a logged meal with AI', () => {
  it('works out grams from g/ml and units like "slice (35g)"', () => {
    expect(entryGrams(entry({}))).toBe(60);
    expect(entryGrams(entry({ amount: 2, unit: 'slice (35g)' }))).toBe(70);
    expect(entryGrams(entry({ amount: 1, unit: 'serving' }))).toBeNull();
  });

  it('turns logged foods back into per-100 g draft items with the same totals', () => {
    const [item] = entriesToDraftItems([entry({})]);
    expect(item).toMatchObject({ id: 'e1', name: 'Sourdough toast', grams: 60, verifiedSource: null });
    expect(item.per100g.calories).toBe(260);
    expect(item.microsPer100g?.sodiumMg).toBe(500);
    expect(Math.round((item.per100g.calories * item.grams) / 100)).toBe(156);
  });

  it('keeps foods logged in servings as one portion, with the amount in the name', () => {
    const [item] = entriesToDraftItems([entry({ amount: 1, unit: 'serving', source: 'off', foodId: 'off:123' })]);
    expect(item.name).toBe('Sourdough toast (1 serving)');
    expect(item.grams).toBe(100);
    expect(item.per100g.calories).toBe(156);
    expect(item.verifiedSource).toBe('off');
    expect(item.verifiedFoodId).toBe('off:123');
  });

  it('opens the AI sheet for the meal and drops an unsaved update when closed', () => {
    const store = useLoggerStore.getState();
    store.startAiRecheck({
      imageDataUrl: null,
      contextPrompt: '',
      items: entriesToDraftItems([entry({})]),
      recheck: { entryIds: ['e1'], date: '2026-11-30', mealSlot: 'breakfast' },
    });
    expect(useLoggerStore.getState().activeSheet).toBe('ai-scan');
    expect(useLoggerStore.getState().activeMealSlot).toBe('breakfast');
    useLoggerStore.getState().closeSheet();
    expect(useLoggerStore.getState().aiDraft).toBeNull();

    // A normal draft survives closing, as before.
    useLoggerStore.getState().setAiDraft({ imageDataUrl: null, contextPrompt: 'x', items: [] });
    useLoggerStore.getState().closeSheet();
    expect(useLoggerStore.getState().aiDraft).not.toBeNull();
    useLoggerStore.getState().resetDraft();
  });
});
