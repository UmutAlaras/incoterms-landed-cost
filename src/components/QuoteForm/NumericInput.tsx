'use client';

import { useState, type ChangeEvent, type FocusEvent } from 'react';

export interface NumericInputProps {
  id?: string;
  name?: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  autoComplete?: string;
  /** Keep the previous valid value while empty/clearing (useful for positive-only FX rates). */
  preserveOnEmptyBlur?: boolean;
}

/**
 * Controlled numeric input optimized for smooth editing of decimals,
 * empty drafts, and Turkish comma decimal separators without cursor fights.
 */
export function NumericInput({
  id,
  name,
  value,
  onValueChange,
  min = 0,
  max,
  placeholder = '0',
  disabled = false,
  className = '',
  ariaLabel,
  ariaDescribedBy,
  autoComplete = 'off',
  preserveOnEmptyBlur = false,
}: NumericInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const displayValue = isFocused
    ? draft
    : Number.isFinite(value)
      ? String(value)
      : '';

  function clampValue(num: number): number {
    let next = num;
    if (min !== undefined && next < min) {
      next = min;
    }
    if (max !== undefined && next > max) {
      next = max;
    }
    return next;
  }

  function handleFocus(event: FocusEvent<HTMLInputElement>) {
    setIsFocused(true);
    setDraft(Number.isFinite(value) ? String(value) : '');
    // Select all when focusing a 0 value so typing immediately replaces it
    if (value === 0) {
      const target = event.currentTarget;
      requestAnimationFrame(() => {
        target.select();
      });
    }
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value;
    // Allow digits, single dot or comma, and leading minus only if min < 0
    const normalized = raw.replace(/,/g, '.');
    const pattern = min !== undefined && min < 0 ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/;

    if (!pattern.test(normalized)) {
      return;
    }

    setDraft(raw);

    if (normalized === '' || normalized === '-' || normalized === '.') {
      if (!preserveOnEmptyBlur) {
        const next = clampValue(0);
        if (!Object.is(next, value)) {
          onValueChange(next);
        }
      }
      return;
    }

    const parsed = Number.parseFloat(normalized);
    if (Number.isFinite(parsed)) {
      if (preserveOnEmptyBlur && min !== undefined && parsed < min) {
        return;
      }
      const next = clampValue(parsed);
      if (!Object.is(next, value)) {
        onValueChange(next);
      }
    }
  }

  function handleBlur() {
    setIsFocused(false);
    const normalized = draft.trim().replace(/,/g, '.');
    if (normalized === '' || normalized === '-' || normalized === '.') {
      if (!preserveOnEmptyBlur) {
        const next = clampValue(0);
        if (!Object.is(next, value)) {
          onValueChange(next);
        }
      }
      setDraft('');
      return;
    }
    const parsed = Number.parseFloat(normalized);
    if (Number.isFinite(parsed)) {
      if (preserveOnEmptyBlur && parsed <= 0) {
        setDraft('');
        return;
      }
      const next = clampValue(parsed);
      if (!Object.is(next, value)) {
        onValueChange(next);
      }
    }
    setDraft('');
  }

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode="decimal"
      autoComplete={autoComplete}
      value={displayValue}
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      className={`tabular-nums ${className}`}
    />
  );
}
