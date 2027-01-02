'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import type { CheckResult } from '../../lib/privacy-program/privacy-rounds-api';
import { ChoiceField, NoteField } from '../employee/staff-form';
import { RESULT_WORD } from './rounds-words';

/** «In order» or «a fault was found», and what the fault is. */
export function ResultFields({
  result,
  onResult,
  note,
  onNote,
  noteName,
  noteLabel,
  noteHint,
}: {
  result: CheckResult | '';
  onResult: (next: CheckResult | '') => void;
  note: string;
  onNote: (next: string) => void;
  noteName: string;
  noteLabel: string;
  noteHint: string;
}) {
  const { t } = useLanguage();
  return (
    <>
      <ChoiceField
        label={t('c1rFieldResult')}
        name="result"
        required
        value={result}
        onChange={onResult}
        options={(['IN_ORDER', 'FAULT_FOUND'] as const).map((value) => ({
          value,
          label: t(RESULT_WORD[value]),
        }))}
        emptyLabel={t('c1rChoose')}
        testId="check-result"
      />
      {result === 'FAULT_FOUND' ? (
        <NoteField
          label={noteLabel}
          hint={noteHint}
          name={noteName}
          required
          minLength={3}
          value={note}
          onChange={onNote}
          testId="check-note"
        />
      ) : null}
    </>
  );
}
