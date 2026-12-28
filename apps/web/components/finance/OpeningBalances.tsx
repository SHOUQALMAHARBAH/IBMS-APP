'use client';

import type { ReactNode } from 'react';

import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { Card } from '../ui/Card';
import { Table, Td, Th, Tr } from '../ui/Table';
import { quietLineStyle } from './invoice.styles';

/** The one line a report says about the debts it leaves out of its figures (module 7 item 16). */
export function OpeningBalanceLine({ amount }: { amount: string | undefined }) {
  const { t, language } = useLanguage();
  if (!amount || Number(amount) === 0) return null;
  return (
    <p style={quietLineStyle} data-opening-balance-line="">
      {t('m7ObApart', { المبلغ: formatMoney(amount, language) })}
    </p>
  );
}

/** The opening balances of an accounts screen, under the new business and never added to it. */
export function OpeningBalancesCard({
  nameLabel,
  columns,
  rows,
  totals,
}: {
  nameLabel: string;
  columns: string[];
  rows: { id: string; name: string; cells: ReactNode[] }[];
  totals: ReactNode[];
}) {
  const { t } = useLanguage();
  if (rows.length === 0) return null;
  return (
    <Card title={t('m7ObHeading')} padded={false}>
      <Table data-testid="opening-balances">
        <thead>
          <Tr>
            <Th>{nameLabel}</Th>
            {columns.map((column) => (
              <Th key={column}>{column}</Th>
            ))}
          </Tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Tr key={row.id}>
              <Td>
                <bdi>{row.name}</bdi>
              </Td>
              {row.cells.map((cell, i) => (
                <Td key={columns[i]}>{cell}</Td>
              ))}
            </Tr>
          ))}
          <Tr>
            <Td>{t('m7ObTotal')}</Td>
            {totals.map((cell, i) => (
              <Td key={columns[i]}>{cell}</Td>
            ))}
          </Tr>
        </tbody>
      </Table>
    </Card>
  );
}
