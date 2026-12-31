'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { listPoliciesAwaitingRate } from '../../lib/commission/commission-ledger-api';
import { invoiceNumberText } from '../../lib/finance/invoice-number';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { cfLineStyle, cfStackStyle } from '../claim/claim-follow.styles';
import {
  MoneyList,
  MONEY_PAGE_SIZE,
  useMoneyData,
} from '../finance/money-list';
import { Badge, Button, Table, Td, Th, Tr } from '../ui';
import { PolicyCell, useInsurerName } from './shared';

/** MODULE 9 item 13 — invoices that went out with no commission rate written for the day of issue. */
export function AwaitingRateTab({
  onRecordRate,
}: {
  /** Absent for whoever may not write a rate. */
  onRecordRate?: () => void;
}) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const nameOf = useInsurerName();
  const [page, setPage] = useState(0);
  const fetcher = useCallback(
    () => listPoliciesAwaitingRate({ page, pageSize: MONEY_PAGE_SIZE }),
    [page],
  );
  const { data, failed, busy, reload } = useMoneyData(fetcher, 'm9cLoadError');
  return (
    <div style={cfStackStyle}>
      <p style={cfLineStyle}>{t('m9cWaitingIntro')}</p>
      <MoneyList
        page={data}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        empty={{ title: t('m9cWaitingEmpty'), next: t('m9cWaitingEmptyNext') }}
        testId="commission-awaiting-rate"
      >
        {(rows) => (
          <>
            {onRecordRate ? (
              <div>
                <Button
                  variant="primary"
                  onClick={onRecordRate}
                  data-testid="awaiting-rate-record"
                >
                  {t('m9cWaitingOpenRates')}
                </Button>
              </div>
            ) : null}
            <Table data-pipeline-table="">
              <thead>
                <tr>
                  <Th>{t('m9cColPolicy')}</Th>
                  <Th>{t('m8ColInsurer')}</Th>
                  <Th>{t('m9cWaitingDay')}</Th>
                  <Th numeric>{t('m9cWaitingPremium')}</Th>
                  <Th>{t('m9cWaitingInvoice')}</Th>
                  <Th>{t('crateColRate')}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const invoice = invoiceNumberText(row.invoiceNumber, t);
                  return (
                    <Tr key={row.invoiceId} data-awaiting-rate={row.policy.id}>
                      <Td data-cell-label={t('m9cColPolicy')}>
                        <PolicyCell policy={row.policy} />
                      </Td>
                      <Td data-cell-label={t('m8ColInsurer')}>
                        <bdi>{nameOf(row.insurer)}</bdi>
                      </Td>
                      <Td data-cell-label={t('m9cWaitingDay')}>
                        {formatDate(row.rateDay, language)}
                      </Td>
                      <Td numeric data-cell-label={t('m9cWaitingPremium')}>
                        {formatMoney(row.premiumAmount, language)}
                      </Td>
                      <Td data-cell-label={t('m9cWaitingInvoice')}>
                        {hasPermission(user, 'client-accounting.read') ? (
                          <Link href={`/invoices/${row.invoiceId}`}>
                            {invoice}
                          </Link>
                        ) : (
                          invoice
                        )}
                      </Td>
                      <Td data-cell-label={t('crateColRate')}>
                        <Badge tone="warning">{t('m9cNotRecorded')}</Badge>
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </>
        )}
      </MoneyList>
    </div>
  );
}
