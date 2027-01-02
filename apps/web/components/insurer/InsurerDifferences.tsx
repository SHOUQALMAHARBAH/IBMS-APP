'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { invoiceNumberText } from '../../lib/finance/invoice-number';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  getInsurerDifferences,
  type DifferenceCause,
  type InsurerDifference,
} from '../../lib/insurer-accounting/payables-api';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import { ledgerInsurerName, reportHref } from '../ledger/shared';
import { Button } from '../ui';

const CAUSE: Record<DifferenceCause, TranslationKey> = {
  PART_PAID: 'c1DifPartPaid',
  OPENING_BALANCE: 'c1DifOpening',
  FOR_THE_OFFICE: 'c1DifForOffice',
  INSURER_MONEY: 'c1DifInsurerMoney',
  OTHER: 'c1DifOther',
};
const CAUSES = Object.keys(CAUSE) as DifferenceCause[];
const SHOWN = 5;

/**
 * OWNER DECISION 252/14-ب — «تقول كل شاشة ماذا تعدّ، وتعرض الفرق وسببه برابط إليه». One block for both screens: the
 * insurers' list and the statement of one insurer, each naming the other, so neither figure is read as a mistake.
 */
export function InsurerDifferences({
  on,
  insurerId,
  series,
  asOf,
}: {
  on: 'LIST' | 'STATEMENT';
  insurerId?: string;
  series?: 'GENERAL' | 'LIFE';
  asOf?: string;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const fetcher = useCallback(
    () => getInsurerDifferences({ insurerId, series, asOf }),
    [insurerId, series, asOf],
  );
  const { data, failed, reload } = useMoneyData(fetcher, 'c1DifLoadError');
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) return null;
  const differing = data.items.filter((i) => i.causes.length > 0);
  const readsLedger = hasPermission(user, 'ledger.read');
  const readsList = hasPermission(user, 'insurer-accounting.read');
  return (
    <section
      style={cfCardStyle}
      aria-labelledby="insurer-differences"
      data-testid="insurer-differences"
    >
      <h2 id="insurer-differences" style={cfHeadingStyle}>
        {t(on === 'LIST' ? 'c1DifOnList' : 'c1DifOnStatement')}
      </h2>
      <p style={cfQuietStyle}>{t('c1DifWhat')}</p>
      {differing.length === 0 ? (
        <p style={cfLineStyle}>{t('c1DifNone')}</p>
      ) : (
        <div style={cfStackStyle}>
          {differing.map((item) => (
            <div
              key={item.insurer.id}
              style={cfTightStackStyle}
              data-differing-insurer={item.insurer.id}
              data-difference={item.difference}
            >
              {on === 'LIST' ? (
                <h3 style={cfHeadingStyle}>
                  {readsLedger ? (
                    <Link
                      href={reportHref('insurer', { insurer: item.insurer.id })}
                    >
                      {ledgerInsurerName(item.insurer, language)}
                    </Link>
                  ) : (
                    ledgerInsurerName(item.insurer, language)
                  )}
                </h3>
              ) : null}
              <MoneyFacts
                facts={[
                  {
                    term: t('c1DifInStatement'),
                    value: formatMoney(item.inStatement, language),
                  },
                  {
                    term: t('c1DifInList'),
                    value: formatMoney(item.inList, language),
                  },
                  {
                    term: t('c1DifBetween'),
                    value: (
                      <strong>{formatMoney(item.difference, language)}</strong>
                    ),
                    key: 'difference',
                  },
                ]}
              />
              {CAUSES.map((cause) => (
                <OneCause
                  key={cause}
                  cause={cause}
                  rows={item.causes.filter((c) => c.cause === cause)}
                />
              ))}
            </div>
          ))}
        </div>
      )}
      {on === 'STATEMENT' && readsList ? (
        <p style={cfLineStyle}>
          <Link href="/insurer-accounting">{t('c1DifOpenList')}</Link>
        </p>
      ) : null}
    </section>
  );
}

function OneCause({
  cause,
  rows,
}: {
  cause: DifferenceCause;
  rows: InsurerDifference['causes'];
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  const where = placeOf(cause, (code) => hasPermission(user, code));
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <div data-cause={cause}>
      <p style={cfLineStyle}>
        {t(CAUSE[cause])}
        {where ? (
          <>
            {' '}
            <Link href={where.href}>{t(where.label)}</Link>
          </>
        ) : null}
      </p>
      <ul style={cfListStyle}>
        {shown.map((row, i) => (
          <li key={row.invoice?.id ?? i}>
            {row.invoice ? (
              <>
                <InvoiceOf invoice={row.invoice} />
                {' · '}
              </>
            ) : null}
            {formatMoney(row.amount, language)}
          </li>
        ))}
      </ul>
      {rows.length > shown.length ? (
        <Button variant="secondary" onClick={() => setAll(true)}>
          {t('c1DifShowAll', { العدد: String(rows.length) })}
        </Button>
      ) : null}
    </div>
  );
}

function InvoiceOf({
  invoice,
}: {
  invoice: NonNullable<InsurerDifference['causes'][number]['invoice']>;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const name = invoice.number
    ? invoiceNumberText(invoice.number, t)
    : invoice.oldReference
      ? t('m7ObNameRef', { الرقم: ltrIsolate(invoice.oldReference) })
      : t('m7ObName');
  const text =
    invoice.instalments > 1
      ? `${name} · ${t('m9cInstalmentOf', {
          الرقم: String(invoice.instalment),
          العدد: String(invoice.instalments),
        })}`
      : name;
  return hasPermission(user, 'client-accounting.read') ? (
    <Link href={`/invoices/${invoice.id}`}>{text}</Link>
  ) : (
    <>{text}</>
  );
}

/** The screen where the cause is dealt with, for who may open it. */
function placeOf(
  cause: DifferenceCause,
  holds: (code: string) => boolean,
): { href: string; label: TranslationKey } | null {
  if (cause === 'FOR_THE_OFFICE' && holds('remittance.record')) {
    return { href: '/insurer-transfers', label: 'c1DifOpenTransfers' };
  }
  if (cause === 'INSURER_MONEY' && holds('trust-account.read')) {
    return { href: '/trust-account?tab=papers', label: 'c1DifOpenPapers' };
  }
  return null;
}
