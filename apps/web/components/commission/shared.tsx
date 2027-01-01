'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import {
  COMMISSION_READS,
  type CommissionDue,
  type CommissionLine,
  type InsurerNames,
  type MovementKind,
  type PolicyNames,
  type SettlementState,
  type StatementState,
} from '../../lib/commission/commission-ledger-api';
import { invoiceNumberText } from '../../lib/finance/invoice-number';
import type { NumberSeries } from '../../lib/finance/money-api';
import { SERIES_LABEL } from '../../lib/finance/money-words';
import { textIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName, lineDisplayName } from '../../lib/i18n/names';
import { permissionRefusalAnyOf } from '../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../lib/i18n/translations';
import { cfQuietStyle, cfTightStackStyle } from '../claim/claim-follow.styles';
import { StateButtons } from '../finance/money-list';
import { ErrorState, Table, Td, Th, Tr } from '../ui';
import type { BadgeTone } from '../ui/Badge';
import { Ltr } from '../ui/Ltr';

export const MOVEMENT_KIND_LABEL: Record<MovementKind, TranslationKey> = {
  EARNED: 'm9cKindEarned',
  REVERSED: 'm9cKindReversed',
  ADJUSTED: 'm9cKindAdjusted',
};
export const STATEMENT_STATE: Record<
  StatementState,
  { label: TranslationKey; tone: BadgeTone }
> = {
  DUE: { label: 'm9cStateDue', tone: 'neutral' },
  LATE: { label: 'm9cStateLate', tone: 'danger' },
  RECEIVED: { label: 'm9cStateReceived', tone: 'success' },
  TO_RETURN: { label: 'm9cStateToReturn', tone: 'warning' },
  REVERSED: { label: 'm9cStateReversed', tone: 'neutral' },
  CLOSED: { label: 'm9cStateClosed', tone: 'neutral' },
  NO_DATE: { label: 'm9cStateNoDate', tone: 'warning' },
};
export const SETTLEMENT_STATE: Record<
  SettlementState,
  { label: TranslationKey; tone: BadgeTone }
> = {
  WAITING: { label: 'm9cSWaiting', tone: 'info' },
  SHORT: { label: 'm9cSShort', tone: 'warning' },
  PAID: { label: 'm9cSPaid', tone: 'success' },
  OVER: { label: 'm9cSOver', tone: 'warning' },
  CLOSED: { label: 'm9cSClosed', tone: 'neutral' },
  WITHDRAWN: { label: 'm14cSWithdrawn', tone: 'neutral' },
};

export function useInsurerName() {
  const { language } = useLanguage();
  return (insurer: InsurerNames) => insurerDisplayName(insurer, language);
}

/** Art. 17/د: general and life are two ledgers. One is on screen at a time, and nothing adds them. */
export function BookSwitch({
  value,
  onChange,
}: {
  value: NumberSeries;
  onChange: (next: NumberSeries) => void;
}) {
  const { t } = useLanguage();
  return (
    <div style={cfTightStackStyle}>
      <StateButtons
        label={t('m9cBook')}
        value={value}
        onChange={onChange}
        options={(['GENERAL', 'LIFE'] as const).map((series) => ({
          value: series,
          label: t(SERIES_LABEL[series]),
        }))}
        testId="commission-book"
      />
      <p style={cfQuietStyle}>{t('m9cBookNotice')}</p>
    </div>
  );
}

/** Whoever may not open the policies reads its number all the same. */
export function PolicyCell({
  policy,
}: {
  policy: Omit<PolicyNames, 'issuedOn'>;
}) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const number = policy.policyNumber ? (
    <Ltr>{policy.policyNumber}</Ltr>
  ) : (
    t('m9cColPolicy')
  );
  return (
    <>
      {hasPermission(user, 'policy.read') ? (
        <Link href={`/policies/${policy.id}`}>{number}</Link>
      ) : (
        number
      )}
      <p style={cfQuietStyle}>
        <bdi>{lineDisplayName(policy, language)}</bdi>
      </p>
    </>
  );
}

/** What a movement is, which instalment it is of, and the one it corrects. */
export function MovementCell({ line }: { line: CommissionLine }) {
  const { t } = useLanguage();
  return (
    <>
      <strong>{invoiceNumberText(line.number, t)}</strong>
      <p style={cfQuietStyle}>{t(MOVEMENT_KIND_LABEL[line.kind])}</p>
      {line.instalment ? (
        <p style={cfQuietStyle}>
          {t('m9cInstalmentOf', {
            الرقم: String(line.instalment.sequence),
            العدد: String(line.instalment.count),
          })}
        </p>
      ) : null}
      {line.original ? (
        <p style={cfQuietStyle}>
          {t('m9cCorrects', { الرقم: invoiceNumberText(line.original, t) })}
        </p>
      ) : null}
    </>
  );
}

/** The day, and what it was counted from: the law, the agreement, and a life annuity's free look. */
export function DueCell({ due }: { due: CommissionDue }) {
  const { t, language } = useLanguage();
  const day = (iso: string) => formatDate(iso, language);
  const { freeLookSource: source } = due;
  return (
    <div data-commission-due={due.dueOn ?? ''}>
      {due.dueOn ? (
        <strong>{day(due.dueOn)}</strong>
      ) : (
        t(due.freeLookNotEntered ? 'm9cDueFreeLookMissing' : 'm9cDueNoFigure')
      )}
      {due.dueOn && due.lawDueOn ? (
        <p style={cfQuietStyle}>
          {due.lawWorkingDays === null
            ? t('m9cDueLaw', { التاريخ: day(due.lawDueOn) })
            : t('m9cDueLawFrom', {
                التاريخ: day(due.lawDueOn),
                الأيام: String(due.lawWorkingDays),
              })}
        </p>
      ) : null}
      {due.dueOn && !due.lawDueOn ? (
        <p style={cfQuietStyle}>{t('m9cDueNoFigure')}</p>
      ) : null}
      {due.agreementDueOn ? (
        <p style={cfQuietStyle}>
          {t('m9cDueAgreement', { التاريخ: day(due.agreementDueOn) })}
        </p>
      ) : null}
      {due.freeLookEndsOn ? (
        <p style={cfQuietStyle} data-free-look={due.freeLookEndsOn}>
          {t('m9cDueFreeLook', {
            التاريخ: day(due.freeLookEndsOn),
            الأيام: String(due.freeLookDays ?? ''),
          })}
          {source?.instrument ? (
            <>
              {'. '}
              {t('m9cDueFreeLookSource', {
                الصك: textIsolate(source.instrument),
                المادة: textIsolate(source.article ?? ''),
              })}
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/** What the settlement being prepared would hold. Its three columns are what a side panel has room for. */
export function DraftLines({ lines }: { lines: readonly CommissionLine[] }) {
  const { t, language } = useLanguage();
  return (
    <Table data-pipeline-table="">
      <thead>
        <tr>
          <Th>{t('m9cColMovement')}</Th>
          <Th>{t('m9cColPolicy')}</Th>
          <Th numeric>{t('m9cTotal')}</Th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <Tr key={line.id} data-commission-line={line.id}>
            <Td data-cell-label={t('m9cColMovement')}>
              <MovementCell line={line} />
            </Td>
            <Td data-cell-label={t('m9cColPolicy')}>
              <PolicyCell policy={line.policy} />
              <p style={cfQuietStyle}>
                {t('m9cColPaidOn')}: {formatDate(line.occurredOn, language)}
              </p>
            </Td>
            <Td numeric data-cell-label={t('m9cTotal')}>
              <strong>{formatMoney(line.totalAmount, language)}</strong>
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

/** The policies of one settlement. */
export function LinesTable({ lines }: { lines: readonly CommissionLine[] }) {
  const { t, language } = useLanguage();
  const money = (amount: string) => formatMoney(amount, language);
  return (
    <Table data-pipeline-table="">
      <thead>
        <tr>
          <Th>{t('m9cColMovement')}</Th>
          <Th>{t('m9cColPolicy')}</Th>
          <Th>{t('m9cColPaidOn')}</Th>
          <Th numeric>{t('m9cNet')}</Th>
          <Th numeric>{t('m9cTax')}</Th>
          <Th numeric>{t('m9cTotal')}</Th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <Tr key={line.id} data-commission-line={line.id}>
            <Td data-cell-label={t('m9cColMovement')}>
              <MovementCell line={line} />
            </Td>
            <Td data-cell-label={t('m9cColPolicy')}>
              <PolicyCell policy={line.policy} />
            </Td>
            <Td data-cell-label={t('m9cColPaidOn')}>
              {formatDate(line.occurredOn, language)}
            </Td>
            <Td numeric data-cell-label={t('m9cNet')}>
              {money(line.netAmount)}
            </Td>
            <Td numeric data-cell-label={t('m9cTax')}>
              {money(line.taxAmount)}
            </Td>
            <Td numeric data-cell-label={t('m9cTotal')}>
              <strong>{money(line.totalAmount)}</strong>
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

/** The two record pages: the way back to their list, or the sentence for whoever may not read them. */
export function CommissionReader({
  back,
  children,
}: {
  back: { href: string; label: TranslationKey };
  children: ReactNode;
}) {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  if (!COMMISSION_READS.some((code) => hasPermission(user, code)))
    return (
      <ErrorState
        title={permissionRefusalAnyOf(t, 'm9cAct', [
          'commission.calculate',
          'commission.reconcile',
          'financial-report.view',
        ])}
        data-testid="commission-refused"
      />
    );
  return (
    <>
      <Link href={back.href}>{t(back.label)}</Link>
      {children}
    </>
  );
}
