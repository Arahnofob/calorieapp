import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { resetLangCacheForTests, tr, translateText, uiLocale, getLang } from '../index';
import { UK_DICTIONARY } from '../uk';
import { AutoTranslate } from '@/components/i18n/auto-translate';

describe('i18n', () => {
  afterEach(() => {
    resetLangCacheForTests(null);
    localStorage.clear();
  });

  it('defaults to English in tests and leaves text untouched', () => {
    expect(getLang()).toBe('en');
    expect(tr('Dashboard')).toBe('Dashboard');
    expect(uiLocale()).toBe('en-US');
  });

  it('translates exact strings and sentences with numbers into Ukrainian', () => {
    resetLangCacheForTests('uk');
    expect(tr('Dashboard')).toBe('Головна');
    expect(tr('Log measurements')).toBe('Записати заміри');
    expect(translateText('810 kcal left')).toBe('Залишилось 810 ккал');
    expect(translateText('Logged "Sam salad"')).toBe('Записано: Sam salad');
    expect(translateText('Copied 3 items from yesterday')).toBe('Скопійовано з учора: 3');
    expect(translateText('Something nobody translated')).toBeNull();
    expect(uiLocale()).toBe('uk-UA');
  });

  it('reads the saved language from localStorage', () => {
    localStorage.setItem('forkcast-lang', 'uk');
    expect(getLang()).toBe('uk');
  });

  it('has no empty translations', () => {
    for (const [en, uk] of Object.entries(UK_DICTIONARY)) {
      expect(uk.trim(), en).not.toBe('');
    }
  });

  it('AutoTranslate rewrites rendered text and attributes, including later updates', async () => {
    resetLangCacheForTests('uk');
    function Demo({ label }: { label: string }) {
      return (
        <div>
          <AutoTranslate />
          <h1>{label}</h1>
          <input aria-label="Search for a food" placeholder="Search foods, brands, or staples..." />
          <span data-no-translate>Dashboard</span>
        </div>
      );
    }
    const { rerender } = render(<Demo label="Dashboard" />);
    await act(async () => {});
    expect(screen.getByRole('heading')).toHaveTextContent('Головна');
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('aria-label', 'Пошук продукту');
    expect(input).toHaveAttribute('placeholder', 'Продукти, бренди, страви...');
    expect(screen.getByText('Dashboard')).toBeInTheDocument();

    rerender(<Demo label="Trends" />);
    await act(async () => {});
    expect(screen.getByRole('heading')).toHaveTextContent('Тренди');
  });
});
