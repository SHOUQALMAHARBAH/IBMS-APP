'use client';

import { useState, type ReactNode } from 'react';
import { ApiError } from '../../lib/auth/api-client';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName } from '../../lib/i18n/names';
import { useAct } from '../employee/staff-form';
import { Toast } from '../ui/Toast';

/** The api found the same money on the same day, and asks before it is written a second time. */
export const REPEATED_RECEIPT = 'RECEIPT_LOOKS_REPEATED';
export const REPEATED_MOVEMENT = 'MONEY_LOOKS_REPEATED';

/** An act of a money screen: busy, its refusal, and the one sentence that says it was done. */
export function useMoneyAct(failKey: TranslationKey) {
  const act = useAct(failKey);
  /* The api refuses once and asks: is this the same money again, is this kind declared. What it asked
     stays on the form, whatever a later press answers, until the act is done or the form is closed. */
  const [asked, setAsked] = useState<readonly string[]>([]);
  const run = (step: () => Promise<void>) =>
    act.run(async () => {
      try {
        await step();
        setAsked([]);
      } catch (err) {
        if (err instanceof ApiError && err.code) {
          const { code } = err;
          setAsked((now) => (now.includes(code) ? now : [...now, code]));
        }
        throw err;
      }
    });
  /** A form opened, or closed: nothing the one before it was told stands on it. */
  const start = () => {
    act.setError(null);
    setAsked([]);
  };
  const [said, setSaid] = useState<{ text: string; token: number }>({
    text: '',
    token: 0,
  });
  const say = (text: string) =>
    setSaid((now) => ({ text, token: now.token + 1 }));
  const toast: ReactNode = (
    <Toast
      message={said.text === '' ? null : said.text}
      token={said.token}
      onDismiss={() => setSaid((now) => ({ ...now, text: '' }))}
      testId="money-act-done"
    />
  );
  return { ...act, run, asked, start, say, toast };
}

/** The insurer's name in the reader's language, or that none is recorded. */
export function useInsurerWord() {
  const { t, language } = useLanguage();
  return (row: { insurerName: string | null; insurerNameAr: string | null }) =>
    row.insurerName === null
      ? t('m8TrNoInsurerName')
      : insurerDisplayName(
          { name: row.insurerName, nameAr: row.insurerNameAr },
          language,
        );
}
