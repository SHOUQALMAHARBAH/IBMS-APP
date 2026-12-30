'use client';

import { useState, type ReactNode } from 'react';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName } from '../../lib/i18n/names';
import { useAct } from '../employee/staff-form';
import { Toast } from '../ui/Toast';

/** An act of a money screen: busy, its refusal, and the one sentence that says it was done. */
export function useMoneyAct(failKey: TranslationKey) {
  const act = useAct(failKey);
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
  return { ...act, say, toast };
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
