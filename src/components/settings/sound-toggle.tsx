'use client';

import { useState, useEffect } from 'react';
import { isSoundEnabled, playMistakeSound, setSoundEnabled } from '@/lib/sound';

/** Sounds on/off for this phone (for example the "did you mean" sound in food search). */
export function SoundToggle() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    // Read the saved choice after hydration so server and client HTML match.
    queueMicrotask(() => setOn(isSoundEnabled()));
  }, []);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Sounds"
      data-testid="sound-toggle"
      onClick={() => {
        const next = !on;
        setSoundEnabled(next);
        setOn(next);
        if (next) playMistakeSound();
      }}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
        on ? 'bg-primary' : 'bg-muted'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-background shadow transition-transform ${
          on ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}
