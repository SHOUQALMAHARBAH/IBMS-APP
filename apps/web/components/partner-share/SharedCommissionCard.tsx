'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { textIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  COMMISSION_SPLIT_READS,
  getPolicyShares,
} from '../../lib/partner-share/partner-share-api';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
} from '../claim/claim-follow.styles';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import { moneyPartStyle } from '../finance/money.styles';

/** MODULE 13 part 2 — with whom a policy's commission is shared. Nothing is drawn for one that is not. */
export function SharedCommissionCard({ policyId }: { policyId: string }) {
  const { user } = useAuth();
  return COMMISSION_SPLIT_READS.some((code) => hasPermission(user, code)) ? (
    <Shares policyId={policyId} />
  ) : null;
}

function Shares({ policyId }: { policyId: string }) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => getPolicyShares(policyId), [policyId]);
  const { data, failed, reload } = useMoneyData(fetcher, 'm13sLoadError');
  const money = (amount: string) => formatMoney(amount, language);
  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  // What another took the place of, or what was taken off, was so before the policy was issued: nothing of
  // its commission was ever shared by it.
  const splits = data?.splits.filter((split) => !split.replaced) ?? [];
  if (data === null || splits.length === 0) return null;
  const opensPartner =
    hasPermission(user, 'partner-share.read') ||
    hasPermission(user, 'partner-share.pay');
  return (
    <section style={cfCardStyle} data-testid="shared-commission">
      <h3 style={cfHeadingStyle}>{t('m13sCardTitle')}</h3>
      {splits.map((split) => (
        <div key={split.id} style={moneyPartStyle} data-split={split.id}>
          <p style={cfLineStyle}>
            {t('m13sCardLine', {
              لنا: split.ourSharePercent ?? '',
              لهم: split.otherSharePercent ?? '',
              الوسيط: textIsolate(split.partner.name),
            })}
          </p>
          <p style={cfQuietStyle}>
            {[
              split.signedOn
                ? t('m13sSignedLine', {
                    التاريخ: formatDate(split.signedOn, language),
                  })
                : null,
              split.governsFrom
                ? t('m13sGovernsFrom', {
                    التاريخ: formatDate(split.governsFrom, language),
                  })
                : t('m13sGovernsAll'),
            ]
              .filter((part) => part !== null)
              .join(' · ')}
          </p>
          {opensPartner ? (
            <Link
              href={`/partner-shares/${split.partner.id}?series=${data.series}`}
            >
              {t('m13sCardOpenPartner')}
            </Link>
          ) : null}
        </div>
      ))}
      {data.money ? (
        <MoneyFacts
          facts={[
            {
              term: t('m13sCardReceived'),
              value: money(data.money.commissionReceived),
              key: 'received',
            },
            {
              term: t('m13sCardHis'),
              value: money(data.money.partnerShare),
              key: 'partner',
            },
            {
              term: t('m13sCardOurs'),
              value: money(data.money.officeShare),
              key: 'office',
            },
          ]}
        />
      ) : null}
    </section>
  );
}
