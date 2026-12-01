'use client';

import { useEffect } from 'react';
import { applyStoredUiStyle } from './ui-style';

/** Puts the saved app style back on <html> once the page has started. */
export function UiStyleSync() {
  useEffect(() => {
    applyStoredUiStyle();
  }, []);
  return null;
}
