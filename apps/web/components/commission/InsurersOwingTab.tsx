'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import {
  listInsurersOwing,
  type StatementTotals,
} from '../../lib/commission/commission-ledger-api';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import type { NumberSeries } from '../../lib/finance/money-api';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfGridStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import {
  moneyFigureStyle,
  moneyHeadStyle,
  moneyNameStyle,
} from '../finance/money.styles';
import { Badge, EmptyState, SkeletonList } from '../ui';
import { useInsurerName } from './shared';

/** What is owed, received, late and by how many days: the same figures on the list and on one statement. */
export function StatementFigures({ totals }: { totals: StatementTotals }) {
  const { t, language } = useLanguage();
  const money = (amount: string) => formatMoney(amount, language);
  const nothing = (amount: string) => Number(amount) === 0;
  return (
    <MoneyFacts
      facts={[
        { term: t('m9cDue'), value: money(totals.due), key: 'due' },
        {
          term: t('m9cReceived'),
          value: money(totals.received),
          key: 'received',
        },
        {
          term: t('m9cLeft'),
          value: <strong>{money(totals.left)}</strong>,
          key: 'left',
        },
        {
          term: t('m9cLate'),
          value: nothing(totals.late) ? (
            money(totals.late)
          ) : (
            <>
              <strong>{money(totals.late)}</strong>{' '}
              <Badge tone="danger">
                {t('m9cMostLate', { الأيام: String(totals.mostDaysLate) })}
              </Badge>
            </>
          ),
          key: 'late',
        },
        ...(nothing(totals.partnerShare)
          ? []
          : [
              {
                term: t('c1ShWhole'),
                value: money(totals.net),
                key: 'whole',
              },
              {
                term: t('c1ShPartner'),
                value: money(totals.partnerShare),
                key: 'partner',
              },
              {
                term: t('c1ShOffice'),
                value: <strong>{money(totals.officeNet)}</strong>,
                key: 'office',
              },
            ]),
        nothing(totals.closed)
          ? null
          : {
              term: t('m9cClosedPart'),
              value: money(totals.closed),
              key: 'closed',
            },
        nothing(totals.toReturn)
          ? null
          : {
              term: t('m9cToReturn'),
              value: money(totals.toReturn),
              key: 'to-return',
            },
        totals.withoutADate === 0
          ? null
          : {
              term: t('m9cStateNoDate'),
              value: t('m9cNoDateCount', {
                العدد: formatNumber(totals.withoutADate, language),
              }),
              key: 'no-date',
            },
      ]}
    />
  );
}

/** MODULE 9 item 7 — what each insurer owes the office and how late it is, the latest one first. */
export function InsurersOwingTab({ series }: { series: NumberSeries }) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const nameOf = useInsurerName();
  const fetcher = useCallback(() => listInsurersOwing(series), [series]);
  const { data, current, failed, reload } = useMoneyData(
    fetcher,
    'm9cLoadError',
  );

  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null || !current)
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  if (data.items.length === 0) {
    return (
      <EmptyState
        title={t('m9cStatementEmpty')}
        description={t('m9cStatementEmptyNext')}
        action={
          hasPermission(user, 'client-accounting.read') ? (
            <Link href="/invoices">{t('m9cOpenInvoices')}</Link>
          ) : undefined
        }
        data-testid="commission-owing-empty"
      />
    );
  }
  return (
    <div style={cfStackStyle} data-testid="commission-owing">
      <section style={cfCardStyle} data-commission-totals={series}>
        <div style={moneyHeadStyle}>
          <span style={cfQuietStyle}>{t('m9cLeft')}</span>
          <span style={cfQuietStyle}>
            {t('m9cAsOf', { التاريخ: formatDate(data.asOf, language) })}
          </span>
        </div>
        <span style={moneyFigureStyle}>
          {formatMoney(data.totals.left, language)}
        </span>
        <StatementFigures totals={data.totals} />
      </section>
      <div style={cfGridStyle}>
        {data.items.map((row) => (
          <section
            key={row.insurer.id}
            style={cfCardStyle}
            data-insurer-owing={row.insurer.id}
          >
            <div style={moneyHeadStyle}>
              <h2 style={moneyNameStyle}>
                <bdi>{nameOf(row.insurer)}</bdi>
              </h2>
              <span style={cfQuietStyle}>
                {t('m9cPoliciesCount', {
                  العدد: formatNumber(row.policies, language),
                })}
              </span>
            </div>
            <StatementFigures totals={row.totals} />
            <Link
              href={`/commission/insurers/${row.insurer.id}?series=${series}`}
            >
              {t('m9cOpenStatement')}
            </Link>
          </section>
        ))}
      </div>
    </div>
  );
}
