import 'fake-indexeddb/auto';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { resetLangCacheForTests } from '@/lib/i18n';
import { getGuide } from '@/lib/guide/content';

vi.mock('next/navigation', () => ({
  usePathname: () => '/guide',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
}));

describe('Quick guide', () => {
  afterEach(() => {
    resetLangCacheForTests(null);
    localStorage.clear();
  });

  it('has the same steps in English and Ukrainian', () => {
    const en = getGuide('en');
    const uk = getGuide('uk');
    expect(uk.steps.map((s) => s.id)).toEqual(en.steps.map((s) => s.id));
    expect(en.steps.map((s) => s.id)).toEqual(
      expect.arrayContaining(['calories', 'meals', 'ai', 'barcode'])
    );
  });

  it('renders every section and marks the guide as seen', async () => {
    const { default: GuidePage } = await import('../page');
    render(<GuidePage />);
    for (const step of getGuide('en').steps) {
      expect(screen.getByTestId(`guide-${step.id}`)).toBeInTheDocument();
    }
    expect(screen.getByText('Here are your calories')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('How to use Forkcast');
    expect(localStorage.getItem('forkcast-guide-seen')).toBe('1');
  });

  it('renders in Ukrainian when selected', async () => {
    resetLangCacheForTests('uk');
    const { default: GuidePage } = await import('../page');
    render(<GuidePage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Як користуватися Forkcast');
  });
});
