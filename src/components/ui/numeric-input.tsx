'use client';

import React, { useState } from 'react';

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max'> {
  value: number;
  /** Called with every valid number typed (not on every keystroke that is mid-edit). */
  onValueChange: (value: number) => void;
  /** Values below this are never committed (e.g. 1 for a weight). */
  min?: number;
  max?: number;
  /** Allow a decimal part ("72.5" or "72,5"). */
  decimal?: boolean;
  /** Allow a leading minus sign. */
  allowNegative?: boolean;
}

function parse(raw: string, decimal: boolean): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === '-.') return null;
  const n = decimal ? Number(cleaned) : Number.parseInt(cleaned, 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * Number field that can be cleared and retyped freely.
 *
 * It keeps what the person is typing as text, commits the number whenever it
 * is valid, and restores the last good value if the field is left empty or
 * invalid. Uses a text input with a numeric keyboard so iPhones show the
 * number pad and a comma decimal separator works.
 */
export function NumericInput({
  value,
  onValueChange,
  min,
  max,
  decimal = false,
  allowNegative = false,
  onBlur,
  onFocus,
  ...rest
}: NumericInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (Number.isFinite(value) ? String(value) : '');
  const pattern = allowNegative ? (decimal ? /^-?\d*[.,]?\d*$/ : /^-?\d*$/) : decimal ? /^\d*[.,]?\d*$/ : /^\d*$/;

  return (
    <input
      {...rest}
      type="text"
      inputMode={allowNegative ? 'text' : decimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      value={shown}
      onFocus={(e) => {
        setDraft(shown);
        onFocus?.(e);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        if (!pattern.test(raw)) return;
        setDraft(raw);
        const n = parse(raw, decimal);
        if (n === null) return;
        if (min !== undefined && n < min) return;
        if (max !== undefined && n > max) return;
        onValueChange(n);
      }}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}
