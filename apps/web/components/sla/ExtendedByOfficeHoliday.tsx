'use client';

import type { CSSProperties } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';

const noteStyle: CSSProperties = {
  display: 'block',
  fontSize: 'var(--text-xs)',
  color: 'var(--text-secondary)',
};

/**
 * OWNER DECISION 200 RULING 5 — «وبجانب كل موعد امتدّ بها: المهلة امتدّت بعطلة أعلنها المكتب». Stands beside
 * every deadline, and draws nothing where no holiday of the office moved it. ⛔ The api says which.
 */
export function ExtendedByOfficeHoliday({
  extended,
}: {
  /** `extendedByOfficeHoliday` of the deadline, as the api sent it. */
  extended: boolean | undefined;
}) {
  const { t } = useLanguage();
  if (!extended) return null;
  return (
    <span style={noteStyle} data-extended-by-office-holiday="">
      {t('c2ExtSentence')}
    </span>
  );
}
