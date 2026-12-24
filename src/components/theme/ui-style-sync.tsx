'use client';

import { useEffect } from 'react';
import { applyStoredUiStyle } from './ui-style';
import { listenForAudioUnlock } from '@/lib/sound';

/** Puts the saved app style back on <html> once the page has started, and readies sounds. */
export function UiStyleSync() {
  useEffect(() => {
    applyStoredUiStyle();
    listenForAudioUnlock();
  }, []);
  return null;
}
