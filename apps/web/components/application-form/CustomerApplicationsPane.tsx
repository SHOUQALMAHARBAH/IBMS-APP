'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { listFilledForms } from '../../lib/application-forms/application-forms-api';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { cfStackStyle } from '../claim/claim-follow.styles';
import {
  MONEY_PAGE_SIZE,
  MoneyList,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { Table, Td, Th, Tr } from '../ui';
import { Ltr } from '../ui/Ltr';
import { StateCell } from './ApplicationFormsList';
import { NewApplicationButton } from './NewApplication';
import { applicationAddress, KIND_LABEL } from './words';

/** The customer's own applications, in his file, and the act that begins one for him. */
export function CustomerApplicationsPane({
  customer,
}: {
  customer: { id: string; legalName: string };
}) {
  const { t, language } = useLanguage();
  const [page, setPage] = usePageOf(customer.id);
  const fetcher = useCallback(
    () =>
      listFilledForms({
        customerId: customer.id,
        page,
        pageSize: MONEY_PAGE_SIZE,
      }),
    [customer.id, page],
  );
  const { data, failed, busy, reload } = useMoneyData(fetcher, 'c1aLoadError');
  return (
    <div style={cfStackStyle} data-testid="customer-applications">
      <span>
        <NewApplicationButton start={{ customer }} variant="primary" />
      </span>
      <MoneyList
        page={data}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        empty={{
          title: t('c1aOfCustomerEmpty'),
          next: t('c1aOfCustomerNext'),
        }}
        testId="customer-applications-rows"
      >
        {(rows) => (
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('c1aColNumber')}</Th>
                <Th>{t('policiesLineLabel')}</Th>
                <Th>{t('c1aColKind')}</Th>
                <Th>{t('c1aColState')}</Th>
                <Th>{t('c1aColMade')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Tr key={row.id}>
                  <Td data-cell-label={t('c1aColNumber')}>
                    <Link href={applicationAddress(row.id)}>
                      <Ltr>{row.number}</Ltr>
                    </Link>
                  </Td>
                  <Td data-cell-label={t('policiesLineLabel')}>
                    {row.lineNameAr}
                  </Td>
                  <Td data-cell-label={t('c1aColKind')}>
                    {t(KIND_LABEL[row.applicationKind])}
                  </Td>
                  <Td data-cell-label={t('c1aColState')}>
                    <StateCell row={row} />
                  </Td>
                  <Td data-cell-label={t('c1aColMade')}>
                    <bdi>{row.createdByName ?? t('c1aNobody')}</bdi>
                    {' · '}
                    {formatDate(row.createdAt, language)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </MoneyList>
    </div>
  );
}
