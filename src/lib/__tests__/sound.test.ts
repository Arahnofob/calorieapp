import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('sound', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  function fakeAudio() {
    const oscillators: unknown[] = [];
    const param = () => ({ setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
    class FakeContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      resume = vi.fn(() => Promise.resolve());
      createOscillator() {
        const o = { type: '', frequency: param(), connect: (n: unknown) => n, start: vi.fn(), stop: vi.fn() };
        oscillators.push(o);
        return o;
      }
      createGain() {
        return { gain: param(), connect: (n: unknown) => n };
      }
    }
    vi.stubGlobal('AudioContext', FakeContext);
    return oscillators;
  }

  it('is on by default and remembers the choice', async () => {
    const s = await import('../sound');
    expect(s.isSoundEnabled()).toBe(true);
    s.setSoundEnabled(false);
    expect(s.isSoundEnabled()).toBe(false);
    s.setSoundEnabled(true);
    expect(s.isSoundEnabled()).toBe(true);
  });

  it('plays two soft notes when on, nothing when off', async () => {
    const oscillators = fakeAudio();
    const s = await import('../sound');
    s.playMistakeSound();
    expect(oscillators).toHaveLength(2);
    s.setSoundEnabled(false);
    s.playMistakeSound();
    expect(oscillators).toHaveLength(2);
    vi.unstubAllGlobals();
  });
});
