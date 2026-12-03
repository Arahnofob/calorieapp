import { describe, expect, it } from 'vitest';
import { correctFoodQuery, correctFoodWord } from '../spelling';

describe('food search spelling correction', () => {
  it('fixes common typos towards food words', () => {
    expect(correctFoodQuery('Cooked rise')).toBe('Cooked rice');
    expect(correctFoodQuery('brocoli')).toBe('broccoli');
    expect(correctFoodQuery('avacado')).toBe('avocado');
    expect(correctFoodQuery('chiken breast')).toBe('chicken breast');
    expect(correctFoodQuery('bananna')).toBe('banana');
  });

  it('leaves real words, brands people search for, short words and other alphabets alone', () => {
    for (const q of ['cooked rice', 'risotto', 'kombucha', 'kefir', 'tortilla', 'rose', 'yoghurt', 'tomatoes', 'oats', 'egg', 'рис варений', '2% milk', 'greek yogurt']) {
      expect(correctFoodQuery(q), q).toBeNull();
    }
  });

  it('only corrects to a word starting with the same letter', () => {
    const fixed = correctFoodWord('rise');
    expect(fixed?.[0]).toBe('r');
  });
});
