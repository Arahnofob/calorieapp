import { describe, expect, it } from 'vitest';
import { combineIntoOneMeal, defaultOneMealName } from '../combine';
import type { FoodLogEntry } from '@/types/nutrition';

const e = (id: string, name: string, amount: number, kcal: number, protein: number, sodium: number): FoodLogEntry => ({
  id,
  date: '2026-12-01',
  mealSlot: 'breakfast',
  foodId: id,
  name,
  source: 'ai_scan',
  amount,
  unit: 'g',
  nutritionSnapshot: { calories: kcal, protein, carbs: 10, fat: 2.25, fiber: 1, micros: { sodiumMg: sodium } },
  createdAt: 100,
});

describe('log AI foods as one meal', () => {
  it('sums calories, macros, micros and weight, and keeps the ingredients in the note', () => {
    const one = combineIntoOneMeal([e('a', 'Toast', 60, 156, 5.4, 300), e('b', 'Egg', 50, 75, 6.3, 70)], 'Egg on toast');
    expect(one).toMatchObject({ id: 'a', name: 'Egg on toast', amount: 110, unit: 'g', source: 'ai_scan', mealSlot: 'breakfast' });
    expect(one.nutritionSnapshot).toMatchObject({ calories: 231, protein: 11.7, carbs: 20, fat: 4.5, fiber: 2 });
    expect(one.nutritionSnapshot.micros.sodiumMg).toBe(370);
    expect(one.note).toBe('Toast 60 g, Egg 50 g');
  });

  it('names the meal from the AI, else from the first foods', () => {
    const items = [{ name: 'Toast' }, { name: 'Egg' }, { name: 'Butter' }] as never;
    expect(defaultOneMealName({ mealName: 'Сніданок з тостом', items })).toBe('Сніданок з тостом');
    expect(defaultOneMealName({ items })).toBe('Toast + Egg +1');
    expect(defaultOneMealName({ items: [{ name: 'Toast' }, { name: 'Egg' }] as never })).toBe('Toast + Egg');
  });
});
