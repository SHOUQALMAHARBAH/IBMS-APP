'use client';

import { useEffect, useRef, useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';

/** Owner decision 234, question 14 — ten digits, for a new customer or a number being changed. */
export function isTenDigits(value: string): boolean {
  return /^[0-9]{10}$/.test(value);
}

/**
 * The national number's box: what it accepts, and the sentence under it once the reader leaves it.
 *
 * The browser is told as well, so a form that refuses says the same sentence. The api holds the same
 * rule; this is where the reader finds out.
 */
export function useNationalNumber(value: string, applies = true) {
  const { t } = useLanguage();
  const ref = useRef<HTMLInputElement>(null);
  // A number already typed when the box appears (a draft, or coming back a step) was left once.
  const [left, setLeft] = useState(value !== '');
  const typed = value.trim();
  const problem =
    applies && typed !== '' && !isTenDigits(typed)
      ? t('drNationalNumberNotTenDigits')
      : undefined;
  useEffect(() => {
    ref.current?.setCustomValidity(problem ?? '');
  }, [problem]);
  return {
    error: left ? problem : undefined,
    inputProps: {
      ref,
      inputMode: applies ? ('numeric' as const) : undefined,
      onBlur: () => setLeft(true),
    },
  };
}
