'use client';

/**
 * Small interface sounds, made with Web Audio (no sound files to download).
 * - Off when the user turns "Sounds" off in Settings (stored per phone).
 * - On iPhone the audio session is "ambient": it mixes with music instead of
 *   pausing it and stays quiet when the silent switch is on.
 * - iOS only allows sound after a tap or key press, so the first gesture
 *   on the page unlocks it.
 */

const SOUND_KEY = 'forkcast-sounds';

let ctx: AudioContext | null = null;
let unlockListening = false;

export function isSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0');
  } catch {
    // Private mode: applies now, not remembered.
  }
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    // Safari 16.4+: mix with other audio and respect the silent switch.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Call once on app start: the first tap or key press unlocks audio on iOS. */
export function listenForAudioUnlock(): void {
  if (unlockListening || typeof window === 'undefined') return;
  unlockListening = true;
  const unlock = () => {
    const c = getContext();
    if (c && c.state === 'suspended') void c.resume().catch(() => {});
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

function tone(c: AudioContext, frequency: number, start: number, duration: number, volume: number): void {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, start);
  // Soft attack and release so it never clicks.
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** A gentle two-note "oops" (high, then lower) for "you may have meant ...". */
export function playMistakeSound(): void {
  if (!isSoundEnabled()) return;
  const c = getContext();
  if (!c) return;
  if (c.state === 'suspended') void c.resume().catch(() => {});
  const now = c.currentTime + 0.01;
  tone(c, 660, now, 0.12, 0.07);
  tone(c, 494, now + 0.11, 0.16, 0.06);
}
