/**
 * Lightweight i18n: English (source) and Ukrainian.
 *
 * - `tr(text)` translates an English UI string (used by newer components).
 * - `translateText(text)` is what the on-screen translator (AutoTranslate)
 *   uses for the rest of the UI: exact dictionary matches first, then patterns
 *   for sentences with numbers in them.
 * The language is per device (localStorage) and switching reloads the app.
 */

import { UK_DICTIONARY, UK_PATTERNS } from './uk';

export type Lang = 'en' | 'uk';
export const LANG_STORAGE_KEY = 'forkcast-lang';
export const LANGUAGES: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'uk', label: 'Українська' },
];

let cachedLang: Lang | null = null;

function readStoredLang(): Lang | null {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'en' || saved === 'uk' ? saved : null;
  } catch {
    return null;
  }
}

/** Current UI language. Server renders and tests are always English. */
export function getLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  if (cachedLang) return cachedLang;
  const stored = readStoredLang();
  const detected =
    typeof navigator !== 'undefined' && /^uk\b/i.test(navigator.language || '') ? 'uk' : 'en';
  cachedLang = stored ?? detected;
  return cachedLang;
}

export function setLang(lang: Lang): void {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
  cachedLang = lang;
  window.location.reload();
}

/** Test hook. */
export function resetLangCacheForTests(lang: Lang | null = null): void {
  cachedLang = lang;
}

/** BCP-47 locale for dates and numbers. */
export function uiLocale(): string {
  return getLang() === 'uk' ? 'uk-UA' : 'en-US';
}

/** Translates a whole UI string, or returns null when there is no translation. */
export function translateText(text: string, lang: Lang = getLang()): string | null {
  if (lang !== 'uk') return null;
  const exact = UK_DICTIONARY[text];
  if (exact !== undefined) return exact;
  for (const [pattern, replace] of UK_PATTERNS) {
    const match = pattern.exec(text);
    if (match) return replace(match);
  }
  return null;
}

/** Translates an English UI string for the current language (falls back to English). */
export function tr(text: string): string {
  return translateText(text) ?? text;
}
