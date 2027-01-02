'use client';

import { formatDate, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { RopaEntry } from '../../lib/pdpl/ropa-entry-api';
import { cfRowStyle, cfStackStyle } from '../claim/claim-follow.styles';
import { MoneyFacts } from '../finance/money-list';
import { Button } from '../ui';
import { departmentWord } from './OwnerDepartment';
import { LEGAL_BASIS_WORD } from './RopaEntryForm';

/** One line of the register, whole. What an older line does not say is said to be missing. */
export function RopaEntryFile({
  entry,
  busy,
  onEdit,
  onReview,
}: {
  entry: RopaEntry;
  busy: boolean;
  onEdit: () => void;
  onReview: () => void;
}) {
  const { t, language } = useLanguage();
  const missing = t('c1vNotRecorded');
  const fact = (key: string, term: string, value: string | null) => ({
    key,
    term,
    value: value || missing,
  });
  return (
    <div style={cfStackStyle} data-testid="ropa-file">
      <MoneyFacts
        facts={[
          fact('serial', t('c1vSerial'), formatNumber(entry.serial, language)),
          fact(
            'department',
            t('c1vOwnerDepartment'),
            entry.ownerDepartment &&
              departmentWord(entry.ownerDepartment, language),
          ),
          fact(
            'data',
            t('ropaColDataCategories'),
            entry.categoriesOfData.join('، '),
          ),
          fact(
            'subjects',
            t('c1vSubjects'),
            entry.subjectCategories.join('، '),
          ),
          fact('purpose', t('ropaPurposeLabel'), entry.purpose),
          fact(
            'basis',
            t('c1vBasis'),
            entry.legalBasis && t(LEGAL_BASIS_WORD[entry.legalBasis]),
          ),
          fact(
            'recipients',
            t('ropaColRecipients'),
            entry.recipients.join('، '),
          ),
          fact(
            'abroad',
            t('c1vAbroad'),
            entry.crossBorderTransfer === null
              ? null
              : t(entry.crossBorderTransfer ? 'commonYes' : 'commonNo'),
          ),
          fact(
            'retention',
            t('ropaColRetentionMonths'),
            entry.retentionPeriodMonths === null
              ? null
              : formatNumber(entry.retentionPeriodMonths, language),
          ),
          fact('security', t('c1vSecurity'), entry.securityControls),
          fact(
            'review',
            t('c1vLastReview'),
            entry.lastReviewedOn
              ? t('c1vReviewedBy', {
                  التاريخ: formatDate(entry.lastReviewedOn, language),
                  الاسم: entry.lastReviewedByName ?? '—',
                })
              : t('c1vNeverReviewed'),
          ),
        ]}
      />
      <div style={cfRowStyle}>
        <Button
          variant="primary"
          loading={busy}
          onClick={onReview}
          data-testid="ropa-review"
        >
          {t('c1vYearToday')}
        </Button>
        <Button onClick={onEdit}>{t('m11dEditRopa')}</Button>
      </div>
    </div>
  );
}
