'use client';

import { useSyncExternalStore } from 'react';
import { UI_STYLE_STORAGE_KEY } from './ui-style-boot';

export { UI_STYLE_STORAGE_KEY };

/**
 * Overall look of the app, independent of the colour palette:
 *  - classic: cards and pills (the original look)
 *  - paper: white, no boxes, thin dividers, one big "left" number
 *  - mono: black and white, a huge number, one-line meals
 * Stored per device, applied as a class on <html> before the first paint.
 */
export type UiStyle = 'classic' | 'paper' | 'mono';

export const UI_STYLES: { id: UiStyle; label: string; description: string }[] = [
  { id: 'classic', label: 'Classic', description: 'Cards with soft colours' },
  { id: 'paper', label: 'Paper', description: 'White, airy, thin lines' },
  { id: 'mono', label: 'Mono', description: 'Black and white, big numbers' },
];

const CHANGE_EVENT = 'forkcast-style-change';

function readStyle(): UiStyle {
  if (typeof document === 'undefined') return 'classic';
  const cl = document.documentElement.classList;
  if (cl.contains('style-paper')) return 'paper';
  if (cl.contains('style-mono')) return 'mono';
  return 'classic';
}

export function setUiStyle(style: UiStyle): void {
  const root = document.documentElement;
  root.classList.remove('style-paper', 'style-mono');
  if (style !== 'classic') root.classList.add(`style-${style}`);
  try {
    if (style === 'classic') localStorage.removeItem(UI_STYLE_STORAGE_KEY);
    else localStorage.setItem(UI_STYLE_STORAGE_KEY, style);
  } catch {
    // Private mode: applies now, not remembered.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * Re-applies the saved style after React has taken over <html> (hydration
 * resets its class list to the server's), then tells listeners.
 */
export function applyStoredUiStyle(): void {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(UI_STYLE_STORAGE_KEY);
  } catch {
    saved = null;
  }
  const style: UiStyle = saved === 'paper' || saved === 'mono' ? saved : 'classic';
  const root = document.documentElement;
  root.classList.remove('style-paper', 'style-mono');
  if (style !== 'classic') root.classList.add(`style-${style}`);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** The current style; components re-render when it changes. */
export function useUiStyle(): UiStyle {
  return useSyncExternalStore(subscribe, readStyle, () => 'classic');
}
