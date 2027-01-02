'use client';

import { useCallback } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import {
  getCustomerMoney,
  type ClaimFigures,
  type MoneyOfOne,
} from '../../lib/customer/customer-money-api';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { rwTextLinkStyle } from '../renewal/renewal-work.styles';
import { lineDisplayName, orgUnitDisplayName } from '../../lib/i18n/names';
import {
  cfCardStyle,
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { MoneyFacts, useMoneyData } from '../finance/money-list';
import {
  moneyHeadStyle,
  moneyNameStyle,
  moneyPartStyle,
} from '../finance/money.styles';
import { EmptyState, ErrorState } from '../ui/EmptyState';
import { LtrOr } from '../ui/Ltr';
import { SkeletonList } from '../ui/Skeleton';
import { Button } from '../ui';

/**
 * ط٢١٦ (owner decision 253) — what was asked of one customer, paid, left and late, by insurance, with his claims beside
 * it. The api adds it up with the statement of account's own rules, so this screen adds nothing.
 */
export function CustomerMoney({ customerId }: { customerId: string }) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const fetcher = useCallback(() => getCustomerMoney(customerId), [customerId]);
  const { data, failed, reload } = useMoneyData(fetcher, 'c2MoneyFailed');
  if (failed !== null) {
    return (
      <ErrorState
        title={failed}
        action={
          <Button variant="secondary" size="sm" onClick={() => void reload()}>
            {t('m8Retry')}
          </Button>
        }
      />
    );
  }
  if (data === null)
    return <SkeletonList rows={3} label={t('commonLoading')} />;
  if (data.policies.length === 0 && data.other.length === 0) {
    return (
      <EmptyState
        title={t('c2MoneyNone')}
        description={t('c2MoneyNoneNext')}
        data-testid="customer-money-empty"
      />
    );
  }
  const { total } = data;
  const amount = (text: string) => formatMoney(text, language);
  return (
    <div style={cfStackStyle} data-testid="customer-money">
      <p style={cfQuietStyle}>
        {t('c2MoneyAsOf', { التاريخ: formatDate(data.asOf, language) })}
      </p>
      <section style={cfCardStyle} data-money-of="all">
        <h3 style={moneyNameStyle}>{t('c2MoneyAll')}</h3>
        <Sums money={total.money} />
        <MoneyFacts
          facts={[
            Number(total.keptForHim) > 0
              ? { term: t('c2MoneyKept'), value: amount(total.keptForHim) }
              : null,
            Number(total.toBePaidToHim) > 0
              ? { term: t('c2MoneyBack'), value: amount(total.toBePaidToHim) }
              : null,
          ]}
        />
        {total.claims === null ? (
          <p style={cfQuietStyle}>{t('c2MoneyClaimsNotYours')}</p>
        ) : (
          <Claims figures={total.claims} />
        )}
        {hasPermission(user, 'customer-statement.prepare') ? (
          <p style={cfLineStyle}>
            <a
              href={`/customer-statements?customer=${customerId}`}
              style={rwTextLinkStyle}
            >
              {t('c2MoneyStatement')}
            </a>
          </p>
        ) : null}
      </section>
      {data.policies.map((p) => (
        <section
          key={p.policyId}
          style={cfCardStyle}
          data-money-of={p.policyId}
        >
          <div style={moneyHeadStyle}>
            <h3 style={moneyNameStyle}>
              {lineDisplayName(
                { insuranceLine: p.line.en, insuranceLineAr: p.line.ar },
                language,
              )}
            </h3>
            {hasPermission(user, 'policy.read') ? (
              <a href={`/policies/${p.policyId}`}>
                <LtrOr value={p.number} fallback={t('policiesNoNumberYet')} />
              </a>
            ) : (
              <LtrOr value={p.number} fallback={t('policiesNoNumberYet')} />
            )}
          </div>
          <p style={cfQuietStyle}>
            <bdi>
              {orgUnitDisplayName(
                { name: p.insurer.en, nameAr: p.insurer.ar },
                language,
              )}
            </bdi>
          </p>
          {p.money.length === 0 ? (
            <p style={cfLineStyle}>{t('c2MoneyNoInvoice')}</p>
          ) : (
            <Sums money={p.money} />
          )}
          {p.claims === null ? null : <Claims figures={p.claims} />}
        </section>
      ))}
      {data.other.length === 0 ? null : (
        <section style={cfCardStyle} data-money-of="other">
          <h3 style={moneyNameStyle}>{t('c2MoneyOther')}</h3>
          <Sums money={data.other} />
        </section>
      )}
    </div>
  );
}

/** One line of figures for each currency: two currencies are never added. */
function Sums({ money }: { money: MoneyOfOne[] }) {
  const { t, language } = useLanguage();
  return money.map((m) => {
    const amount = (text: string) => formatMoney(text, language, m.currency);
    return (
      <div key={m.currency} data-money-currency={m.currency}>
        <MoneyFacts
          facts={[
            { term: t('c2MoneyAsked'), key: 'asked', value: amount(m.asked) },
            { term: t('c2MoneyPaid'), key: 'paid', value: amount(m.paid) },
            {
              term: t('c2MoneyLeft'),
              key: 'left',
              value: <strong>{amount(m.left)}</strong>,
            },
            { term: t('c2MoneyLate'), key: 'late', value: amount(m.late) },
          ]}
        />
      </div>
    );
  });
}

function Claims({ figures }: { figures: ClaimFigures }) {
  const { t, language } = useLanguage();
  const count = (n: number) => formatNumber(n, language);
  const amount = (text: string) => formatMoney(text, language);
  const none = figures.open + figures.finished === 0;
  return (
    <div style={moneyPartStyle} data-money-claims="">
      <h4 style={moneyNameStyle}>{t('c2MoneyClaims')}</h4>
      {none ? (
        <p style={cfQuietStyle}>{t('c2MoneyClaimsNone')}</p>
      ) : (
        <MoneyFacts
          facts={[
            {
              term: t('c2MoneyOpen'),
              key: 'claims-open',
              value: count(figures.open),
            },
            {
              term: t('c2MoneyFinished'),
              key: 'claims-finished',
              value: count(figures.finished),
            },
            {
              term: t('c2MoneyDecided'),
              key: 'claims-decided',
              value: amount(figures.decided),
            },
            {
              term: t('c2MoneyReached'),
              key: 'claims-paid',
              value: amount(figures.paid),
            },
            Number(figures.held) > 0
              ? { term: t('c2MoneyHeld'), value: amount(figures.held) }
              : null,
            Number(figures.left) > 0
              ? { term: t('c2MoneyStill'), value: amount(figures.left) }
              : null,
          ]}
        />
      )}
    </div>
  );
}
