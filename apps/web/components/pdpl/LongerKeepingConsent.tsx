'use client';

import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { NoteField } from '../employee/staff-form';
import { DateField } from '../ui';
import {
  cfFormStyle,
  cfQuietStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';

/** Module 11 — the one purpose that carries what for and until when. */
export const LONGER_KEEPING = 'KEEPING_RECORDS_LONGER';

/** The api's floor, `STATED_PURPOSE_MIN_LENGTH`. */
const PURPOSE_MIN = 10;

export function LongerKeepingFields({
  statedPurpose,
  onStatedPurpose,
  validUntil,
  onValidUntil,
}: {
  statedPurpose: string;
  onStatedPurpose: (value: string) => void;
  validUntil: string;
  onValidUntil: (value: string) => void;
}) {
  const { t } = useLanguage();
  return (
    <div style={cfFormStyle}>
      <NoteField
        label={t('drConsPurpose')}
        hint={t('drConsPurposeHint')}
        name="statedPurpose"
        required
        minLength={PURPOSE_MIN}
        value={statedPurpose}
        onChange={onStatedPurpose}
        testId="consent-stated-purpose"
      />
      <DateField
        label={t('drConsUntil')}
        name="validUntil"
        required
        value={validUntil}
        onChange={onValidUntil}
        testId="consent-valid-until"
      />
    </div>
  );
}

/** What stands in the register for such an agreement: his words, and the last day of them. */
export function ConsentToKeepLonger({
  statedPurpose,
  validUntil,
  hasEnded,
}: {
  statedPurpose: string;
  validUntil: string;
  hasEnded: boolean;
}) {
  const { t, language } = useLanguage();
  return (
    <span
      style={cfTightStackStyle}
      data-longer-keeping={hasEnded ? 'ended' : 'stands'}
    >
      <span>{t('drPurposeLongerKeeping')}</span>
      <span style={cfQuietStyle} dir="auto">
        {statedPurpose}
      </span>
      <span style={cfQuietStyle}>
        {t('drConsUntilLine', { التاريخ: formatDate(validUntil, language) })}
        {hasEnded ? ` — ${t('drConsEnded')}` : null}
      </span>
    </span>
  );
}
