'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import type { NumberSeries } from '../../lib/finance/money-api';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  listPartnerShares,
  type PartnerBalance,
} from '../../lib/partner-share/partner-share-api';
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
import { EmptyState, SkeletonList } from '../ui';
import { Ltr } from '../ui/Ltr';

/** The same four figures on the list, on its total and on one statement. */
export function PartnerFigures({
  figures,
}: {
  figures: Pick<PartnerBalance, 'owed' | 'paid' | 'left' | 'toGiveBack'>;
}) {
  const { t, language } = useLanguage();
  const money = (amount: string) => formatMoney(amount, language);
  return (
    <MoneyFacts
      facts={[
        { term: t('m13sOwed'), value: money(figures.owed), key: 'owed' },
        { term: t('m13sPaid'), value: money(figures.paid), key: 'paid' },
        {
          term: t('m13sLeft'),
          value: <strong>{money(figures.left)}</strong>,
          key: 'left',
        },
        Number(figures.toGiveBack) === 0
          ? null
          : {
              term: t('m13sGiveBackOwed'),
              value: <strong>{money(figures.toGiveBack)}</strong>,
              key: 'give-back',
            },
      ]}
    />
  );
}

/** MODULE 13 part 2 — what the office owes each partner broker, whoever is owed most first. */
export function PartnersBoard({ series }: { series: NumberSeries }) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => listPartnerShares(series), [series]);
  const { data, current, failed, reload } = useMoneyData(
    fetcher,
    'm13sLoadError',
  );

  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null || !current)
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  if (data.items.length === 0) {
    return (
      <EmptyState
        title={t('m13sEmpty')}
        description={t('m13sEmptyNext')}
        action={
          hasPermission(user, 'co-brokerage.manage') ||
          hasPermission(user, 'co-brokerage.read') ? (
            <Link href="/co-brokerage">{t('m13sOpenAgreements')}</Link>
          ) : undefined
        }
        data-testid="partner-shares-empty"
      />
    );
  }
  return (
    <div style={cfStackStyle} data-testid="partner-shares-list">
      <section style={cfCardStyle} data-partner-totals={series}>
        <div style={moneyHeadStyle}>
          <span style={cfQuietStyle}>{t('m13sLeft')}</span>
          <span style={cfQuietStyle}>
            {t('m9cAsOf', { التاريخ: formatDate(data.asOf, language) })}
          </span>
        </div>
        <span style={moneyFigureStyle}>
          {formatMoney(data.totals.left, language)}
        </span>
        <PartnerFigures figures={data.totals} />
      </section>
      <div style={cfGridStyle}>
        {data.items.map((row) => (
          <section
            key={row.partner.id}
            style={cfCardStyle}
            data-partner={row.partner.id}
          >
            <div style={moneyHeadStyle}>
              <h2 style={moneyNameStyle}>
                <bdi>{row.partner.name}</bdi>
              </h2>
              <span style={cfQuietStyle}>
                {t('m13sPolicies', {
                  العدد: formatNumber(row.policies, language),
                })}
              </span>
            </div>
            {row.partner.licenseNumber ? (
              <p style={cfQuietStyle}>
                {t('m13sLicence')}: <Ltr>{row.partner.licenseNumber}</Ltr>
              </p>
            ) : null}
            <PartnerFigures figures={row} />
            <Link href={`/partner-shares/${row.partner.id}?series=${series}`}>
              {t('m13sOpenStatement')}
            </Link>
          </section>
        ))}
      </div>
    </div>
  );
}
