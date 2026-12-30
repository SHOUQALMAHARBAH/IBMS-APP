'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
} from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type {
  RenewalCaseRecord,
  RenewalStatement,
  RenewalStatementKind,
  RenewalTermRow,
  TermChange,
  TermKind,
} from '../../lib/renewal/renewal-api';
import { isAmount } from '../../lib/renewal/renewal-record';
import {
  CHAIN_BREAK_WORD,
  STATEMENT_WORD,
  TERM_CHANGE_WORD,
  TERM_KIND_WORD,
} from '../../lib/renewal/renewal-words';
import { Badge, Button, ConfirmButton, Note, Table, Td, Th, Tr } from '../ui';
import type { BadgeTone } from '../ui';
import {
  rrCardStyle,
  rrHeadingStyle,
  rrLineStyle,
  rrListRowStyle,
  rrListStyle,
  rrQuietStyle,
  rrRowStyle,
  rrStackStyle,
  rrTermTextStyle,
  rrTightStackStyle,
  rrWorseCellStyle,
} from './renewal-record.styles';
import { rwTextLinkStyle } from './renewal-work.styles';

const CHANGE_TONE: Record<TermChange, BadgeTone> = {
  SAME: 'neutral',
  BETTER: 'success',
  WORSE: 'warning',
  CHANGED: 'info',
  UNKNOWN: 'neutral',
};

/** A peril or an extension is a word that is either on the schedule or not — never an amount. */
const IS_A_WORD: readonly TermKind[] = ['PERIL', 'EXTENSION'];

/**
 * MODULE 18 ITEM 7 — WHAT CHANGED: the terms IN FORCE ON THE POLICY'S LAST DAY (after its
 * endorsements) beside the ones the insurer offers, and what that asks of the office.
 *
 * A term that got worse for the customer is marked by its WORD and its weight, not by colour
 * alone. An empty offered side says that no notice carrying terms is recorded yet.
 *
 * The two statements («the insurer's terms got worse», «the risk changed») are recorded by a holder
 * of `renewal.manage`. One recorded by mistake is withdrawn with a written reason, and the
 * statement and its withdrawal both stay listed (owner decision 243/3).
 */
export function RenewalTermsTab({
  record,
  canManage,
  canOpenOpportunity,
  busy,
  error,
  onFlag,
  onWithdraw,
}: {
  record: RenewalCaseRecord;
  canManage: boolean;
  canOpenOpportunity: boolean;
  busy: boolean;
  /** What the api said when a statement was refused — drawn beside the statements. */
  error: string | null;
  onFlag: (
    flag: 'insurerTermsWorsened' | 'riskChangedSinceLastRenewal',
  ) => Promise<void>;
  onWithdraw: (statement: RenewalStatementKind) => void;
}) {
  const { language, t } = useLanguage();
  const hasOffer =
    record.terms.some((row) => row.offered !== null) ||
    record.insurerNotices.some((notice) => notice.premium !== null);
  const mayState = canManage && record.open;
  const chain = record.chain;
  // What stands now, each with its own row; every other row is what was said before it.
  const standing = (
    [
      ['TERMS_WORSENED', record.insurerTermsWorsened],
      ['RISK_CHANGED', record.riskChangedSinceLastRenewal],
    ] as const
  )
    .filter(([, stands]) => stands)
    .map(([kind]) => ({
      kind,
      row: record.statements.find((s) => s.kind === kind && s.act === 'STATED'),
    }));
  const earlier = record.statements.filter(
    (row) => !standing.some((now) => now.row === row),
  );

  const cell = (row: RenewalTermRow, value: string | null): ReactNode => {
    if (IS_A_WORD.includes(row.kind)) {
      return value !== null ? t('m18kTermCovered') : t('m18kTermNotCovered');
    }
    if (value === null) return t('m18kTermNothing');
    if (row.kind !== 'EXCLUSIONS' && isAmount(value)) {
      return formatMoney(value.trim(), language);
    }
    return (
      <bdi dir="auto" style={rrTermTextStyle}>
        {value}
      </bdi>
    );
  };

  /** Who said it or took it back, and when — or that the record does not hold it. */
  const saidBy = (row: RenewalStatement | undefined): string => {
    if (row === undefined || row.at === null) return t('m18kStatedNotRecorded');
    return t(
      row.act === 'WITHDRAWN'
        ? 'm18kWithdrawnBy'
        : row.raisedByCompany
          ? 'm18kStatedByCompany'
          : row.raisedByNotice
            ? 'm18kStatedByNotice'
            : 'm18kStatedBy',
      {
        الاسم: row.byName ?? t('commonNameNotResolved'),
        الوقت: formatDateTime(row.at, language),
      },
    );
  };

  const termName = (row: RenewalTermRow): ReactNode => (
    <>
      {t(TERM_KIND_WORD[row.kind])}
      {row.word !== null ? (
        <>
          {': '}
          <bdi>{row.word}</bdi>
        </>
      ) : null}
    </>
  );

  const oldHeading =
    record.termsAsOf !== null
      ? t('m18kTermsColOld', {
          التاريخ: formatDate(record.termsAsOf, language),
        })
      : t('m18kTermsColOldNoDate');

  // What the office itself stated stands above already; the same words are not drawn twice.
  const reasonsNotStated = record.remarketingReasons.filter((reason) =>
    reason === 'TERMS_WORSENED'
      ? !record.insurerTermsWorsened
      : !record.riskChangedSinceLastRenewal,
  );

  return (
    <div style={rrStackStyle}>
      <section
        style={rrCardStyle}
        aria-labelledby="renewal-terms-heading"
        data-testid="renewal-terms"
      >
        <h2 id="renewal-terms-heading" style={rrHeadingStyle}>
          {t('m18kTermsHeading')}
        </h2>
        {!hasOffer ? (
          <Note tone="neutral" data-testid="renewal-terms-no-offer">
            {t('m18kTermsNoOffer')}
          </Note>
        ) : null}
        {record.terms.length === 0 ? (
          <p style={rrQuietStyle} data-testid="renewal-terms-none">
            {t('m18kTermNothing')}
          </p>
        ) : (
          <Table data-testid="renewal-terms-table" data-pipeline-table="">
            <thead>
              <Tr>
                <Th>{t('m18kTermsColTerm')}</Th>
                <Th>{oldHeading}</Th>
                {hasOffer ? <Th>{t('m18kTermsColOffered')}</Th> : null}
                {hasOffer ? <Th>{t('m18kTermsColChange')}</Th> : null}
              </Tr>
            </thead>
            <tbody>
              {record.terms.map((row, index) => {
                const worse = row.change === 'WORSE';
                return (
                  <Tr
                    key={`${row.kind}-${row.word ?? ''}-${String(index)}`}
                    data-term-row={String(index)}
                    data-term-worse={worse ? 'true' : 'false'}
                  >
                    <Td data-cell-label={t('m18kTermsColTerm')}>
                      {termName(row)}
                    </Td>
                    <Td data-cell-label={oldHeading}>{cell(row, row.old)}</Td>
                    {hasOffer ? (
                      <Td
                        data-cell-label={t('m18kTermsColOffered')}
                        style={worse ? rrWorseCellStyle : undefined}
                      >
                        {cell(row, row.offered)}
                      </Td>
                    ) : null}
                    {hasOffer ? (
                      <Td data-cell-label={t('m18kTermsColChange')}>
                        <Badge
                          tone={CHANGE_TONE[row.change]}
                          data-term-change={t(TERM_CHANGE_WORD[row.change])}
                        >
                          {t(TERM_CHANGE_WORD[row.change])}
                        </Badge>
                      </Td>
                    ) : null}
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
        {record.oldDeductibleAsAtPlacement ? (
          <p style={rrQuietStyle} data-testid="renewal-terms-at-placement">
            {t('m18kTermsDeductibleAtPlacement')}
          </p>
        ) : null}
      </section>

      <section
        style={rrCardStyle}
        aria-labelledby="renewal-statements-heading"
        data-testid="renewal-statements"
      >
        <h2 id="renewal-statements-heading" style={rrHeadingStyle}>
          {t('m18kStatementsHeading')}
        </h2>
        {standing.length > 0 ? (
          standing.map(({ kind, row }) => (
            <div key={kind} style={rrTightStackStyle}>
              <div style={rrRowStyle}>
                <Badge
                  tone="warning"
                  data-renewal-statement={
                    kind === 'TERMS_WORSENED' ? 'terms' : 'risk'
                  }
                >
                  {t(STATEMENT_WORD[kind])}
                </Badge>
                {mayState ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`${t('m18kWithdraw')}: ${t(STATEMENT_WORD[kind])}`}
                    onClick={() => onWithdraw(kind)}
                    data-testid={`renewal-withdraw-${kind}`}
                  >
                    {t('m18kWithdraw')}
                  </Button>
                ) : null}
              </div>
              <p style={rrQuietStyle} data-statement-said-by={kind}>
                {saidBy(row)}
              </p>
            </div>
          ))
        ) : (
          <p style={rrLineStyle} data-testid="renewal-statements-none">
            {t('m18kNoStatement')}
          </p>
        )}
        {earlier.length > 0 ? (
          <ul style={rrListStyle} data-testid="renewal-statement-history">
            {earlier.map((row) => (
              <li
                key={row.id}
                style={rrListRowStyle}
                data-statement-act={row.act}
              >
                <p style={rrLineStyle}>{t(STATEMENT_WORD[row.kind])}</p>
                <p style={rrQuietStyle}>{saidBy(row)}</p>
                {row.reason !== null ? (
                  <p dir="auto" style={rrTermTextStyle}>
                    {t('m18kWithdrawnReason', { السبب: row.reason })}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {record.requiresRemarketing ? (
          <Note tone="warning" data-testid="renewal-remarketing">
            {t('m18kRemarketingNeeded')}{' '}
            {record.minInsurers !== null
              ? t('m18kInsurersAsked', {
                  العدد: formatNumber(record.insurersAsked, language),
                  الحدّ: formatNumber(record.minInsurers, language),
                })
              : t('m18kInsurersAskedNoMin', {
                  العدد: formatNumber(record.insurersAsked, language),
                })}
          </Note>
        ) : null}
        {record.requiresRemarketing && reasonsNotStated.length > 0 ? (
          <div style={rrRowStyle} data-testid="renewal-remarketing-reasons">
            {reasonsNotStated.map((reason) => (
              <Badge key={reason} tone="neutral">
                {t(STATEMENT_WORD[reason])}
              </Badge>
            ))}
          </div>
        ) : null}
        {record.worseKinds.length > 0 ? (
          <div style={rrRowStyle} data-testid="renewal-worse-kinds">
            <span style={rrQuietStyle}>{t('m18kWorseKinds')}</span>
            {record.worseKinds.map((kind) => (
              <Badge key={kind} tone="warning">
                {t(TERM_KIND_WORD[kind])}
              </Badge>
            ))}
          </div>
        ) : null}
        {record.requiresRemarketing &&
        canOpenOpportunity &&
        record.opportunityId !== null ? (
          <p style={rrLineStyle}>
            <Link
              href={`/opportunities/${record.opportunityId}`}
              style={rwTextLinkStyle}
              data-testid="renewal-remarketing-opportunity"
            >
              {t('m18kRequestQuotationsAt')}
            </Link>
          </p>
        ) : null}

        {mayState &&
        (!record.insurerTermsWorsened ||
          !record.riskChangedSinceLastRenewal) ? (
          <>
            <div style={rrRowStyle}>
              {!record.insurerTermsWorsened ? (
                <ConfirmButton
                  variant="secondary"
                  size="sm"
                  tone="primary"
                  disabled={busy}
                  onConfirm={() => onFlag('insurerTermsWorsened')}
                  triggerLabel={t('m18kFlagTermsWorsened')}
                  confirmLabel={t('m18kFlagTermsWorsened')}
                  cancelLabel={t('commonCancel')}
                  heading={t('m18kFlagTermsWorsened')}
                  body={t('m18kFlagsWithdrawable')}
                  testId="renewal-flag-terms"
                />
              ) : null}
              {!record.riskChangedSinceLastRenewal ? (
                <ConfirmButton
                  variant="secondary"
                  size="sm"
                  tone="primary"
                  disabled={busy}
                  onConfirm={() => onFlag('riskChangedSinceLastRenewal')}
                  triggerLabel={t('m18kFlagRiskChanged')}
                  confirmLabel={t('m18kFlagRiskChanged')}
                  cancelLabel={t('commonCancel')}
                  heading={t('m18kFlagRiskChanged')}
                  body={t('m18kFlagsWithdrawable')}
                  testId="renewal-flag-risk"
                />
              ) : null}
            </div>
            <p style={rrQuietStyle}>{t('m18kFlagsWithdrawable')}</p>
          </>
        ) : null}
        {error !== null ? (
          <Note tone="warning" role="alert" data-testid="renewal-flags-error">
            {error}
          </Note>
        ) : null}
      </section>

      <section
        style={rrCardStyle}
        aria-labelledby="renewal-chain-heading"
        data-testid="renewal-chain"
      >
        <h2 id="renewal-chain-heading" style={rrHeadingStyle}>
          {t('m18kChainHeading')}
        </h2>
        <p
          style={rrLineStyle}
          data-chain-years={String(chain.consecutiveYears)}
        >
          {t('m18kChainYears', {
            العدد: formatNumber(chain.consecutiveYears, language),
          })}
        </p>
        <p style={rrQuietStyle}>
          {t('m18kChainStopped', {
            السبب: t(CHAIN_BREAK_WORD[chain.stoppedBy]),
          })}
        </p>
        {chain.groupMedicalYearsLeft !== null && chain.maxYears !== null ? (
          <p style={rrLineStyle} data-testid="renewal-chain-group-medical">
            {t('m18kChainExemptLeft', {
              الباقي: formatNumber(chain.groupMedicalYearsLeft, language),
              الحدّ: formatNumber(chain.maxYears, language),
            })}
            {chain.article !== null ? (
              <>
                {' '}
                <bdi data-law-article={chain.article}>{chain.article}</bdi>
              </>
            ) : null}
          </p>
        ) : null}
      </section>
    </div>
  );
}
