'use client';

import type { ReactNode } from 'react';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type {
  IssueCheck,
  IssueCheckName,
  IssueDifference,
  IssueDifferenceCode,
  PolicyFormFault,
} from '../../lib/gate/gate-policy-company-api';
import { Badge } from '../ui';
import {
  cgPlainTextStyle,
  cgQuietStyle,
  cgRowStyle,
  ciCheckListStyle,
  ciCheckRowStyle,
  ciCompareStyle,
  ciDifferenceStyle,
} from './company-gate.styles';
import { coverWord, type CoverageLists } from './company-words';

const CHECK_KEY: Record<IssueCheckName, TranslationKey> = {
  CUSTOMER: 'm19CiCheckCustomer',
  COVERAGE: 'm19CiCheckCoverage',
  LIMITS: 'm19CiCheckLimits',
  EXCLUSIONS: 'm19CiCheckExclusions',
  PERIOD: 'm19CiCheckPeriod',
  PRICE: 'm19CiCheckPrice',
  PAPERS: 'm19CiCheckPapers',
  APPROVALS: 'm19CiCheckApprovals',
};

/** How the two values of a difference are read; without one, the difference is its sentence alone. */
type ValueKind = 'money' | 'day' | 'text' | null;

const DIFFERENCE: Record<
  IssueDifferenceCode,
  { key: TranslationKey; kind: ValueKind }
> = {
  CUSTOMER_NAME: { key: 'm19CiDiffCustomer', kind: 'text' },
  SUM_INSURED: { key: 'm19CiDiffSum', kind: 'money' },
  PERIL_MISSING: { key: 'm19CiDiffPerilMissing', kind: null },
  PERIL_ADDED: { key: 'm19CiDiffPerilAdded', kind: null },
  EXTENSION_MISSING: { key: 'm19CiDiffExtensionMissing', kind: null },
  EXTENSION_ADDED: { key: 'm19CiDiffExtensionAdded', kind: null },
  CONDITIONS: { key: 'm19CoPrConditions', kind: 'text' },
  LIMIT: { key: 'm19CiDiffLimit', kind: 'money' },
  DEDUCTIBLE: { key: 'm19CoPrDeductible', kind: 'money' },
  EXCLUSIONS: { key: 'm19CoPrExclusions', kind: 'text' },
  STARTS_ON: { key: 'm19CiFrom', kind: 'day' },
  ENDS_ON: { key: 'm19CiTo', kind: 'day' },
  PREMIUM: { key: 'm19CoPrPremium', kind: 'money' },
  TAXES: { key: 'm19CoPrTaxes', kind: 'money' },
  FEES: { key: 'm19CoPrFees', kind: 'money' },
  INFORMATION_NOT_ANSWERED: { key: 'm19CiDiffInformation', kind: null },
  POLICY_FILE_MISSING: { key: 'm19CiDiffFile', kind: null },
  QUOTATION_ENDED: { key: 'm19CiDiffEnded', kind: null },
  CUSTOMER_HAS_NOT_AGREED: { key: 'm19CiDiffAgreement', kind: null },
  APPLICATION_NOT_SENT: { key: 'm19CiDiffNoApplication', kind: null },
  APPLICATION_NOT_ACCEPTED: { key: 'm19CiDiffApplication', kind: null },
};

export const FAULT_KEY: Record<PolicyFormFault, TranslationKey> = {
  POLICY_NUMBER: 'm19CiFaultNumber',
  ISSUED_ON: 'm19CiFaultIssuedOn',
  INCEPTION_DATE: 'm19CiFaultFrom',
  EXPIRY_DATE: 'm19CiFaultTo',
  ENDS_BEFORE_IT_STARTS: 'm19CiFaultPeriod',
  PREMIUM: 'm19CiFaultPremium',
  TAXES: 'm19CiFaultTaxes',
  FEES: 'm19CiFaultFees',
  SUMS_INSURED: 'm19CiFaultSums',
  LIMITS: 'm19CiFaultLimits',
  DEDUCTIBLE: 'm19CiFaultDeductible',
  INSURED: 'm19CiFaultInsured',
  PARTY_WITHOUT_A_NAME: 'm19CiFaultPartyName',
  LOSS_PERIOD_UNIT: 'm19CiFaultLossUnit',
  BENEFICIARY_SHARES: 'm19CiFaultShares',
  INSTALMENTS: 'm19CiFaultInstalments',
  INSTALMENT_DATES: 'm19CiFaultInstalmentDates',
  INSTALMENTS_DO_NOT_ADD_UP: 'm19CiFaultInstalmentsSum',
  CORRECTION_NOTE: 'm19CiFaultCorrection',
};

/**
 * 🔴 MODULE 19 PART 2 ITEM 3 — THE EIGHT CHECKS, ALWAYS ALL EIGHT AND IN ONE ORDER.
 *
 * A check that fails says each difference with what was quoted beside what the policy states, so the
 * person fixes the one that is wrong instead of looking for it. A check the quotation gives nothing to
 * compare with says THAT, and never reads as a match.
 */
export function CompanyIssueChecks({
  checks,
  lists,
}: {
  checks: readonly IssueCheck[];
  lists: CoverageLists | null | undefined;
}) {
  const { t, language } = useLanguage();

  const shown = (
    value: string | null | undefined,
    kind: ValueKind,
  ): ReactNode => {
    if (value == null || value === '') return t('m19CiNothingWritten');
    if (kind === 'day') return formatDate(value, language);
    if (kind === 'money' && Number.isFinite(Number(value))) {
      return formatMoney(value, language);
    }
    return <bdi>{value}</bdi>;
  };
  const line = (difference: IssueDifference, index: number) => {
    const { key, kind } = DIFFERENCE[difference.code];
    const sentence = t(key, {
      البند: difference.item
        ? coverWord(difference.item, lists, language, t)
        : '',
      التاريخ: difference.quoted ? formatDate(difference.quoted, language) : '',
    });
    return (
      <div
        key={`${difference.code}-${String(index)}`}
        style={ciDifferenceStyle}
        data-issue-difference={difference.code}
      >
        <span>
          <bdi>{sentence}</bdi>
        </span>
        {kind === null ? null : (
          <dl style={ciCompareStyle}>
            {(
              [
                ['m19CiQuoted', difference.quoted],
                ['m19CiStated', difference.stated],
              ] as const
            ).map(([term, value]) => (
              <div key={term}>
                <dt style={cgQuietStyle}>{t(term)}</dt>
                <dd style={cgPlainTextStyle}>{shown(value, kind)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    );
  };

  return (
    <ul style={ciCheckListStyle} data-testid="company-issue-checks">
      {checks.map((check) => (
        <li
          key={check.check}
          style={ciCheckRowStyle}
          data-issue-check={check.check}
          data-issue-check-passed={check.passed ? 'true' : 'false'}
        >
          <div style={cgRowStyle}>
            <span>{t(CHECK_KEY[check.check])}</span>
            <Badge
              tone={
                !check.passed
                  ? 'warning'
                  : check.notStated
                    ? 'neutral'
                    : 'success'
              }
            >
              {t(
                !check.passed
                  ? 'm19CiCheckDiffers'
                  : check.notStated
                    ? 'm19CiCheckNotStated'
                    : 'm19CiCheckPasses',
              )}
            </Badge>
          </div>
          {check.differences.map(line)}
        </li>
      ))}
    </ul>
  );
}
