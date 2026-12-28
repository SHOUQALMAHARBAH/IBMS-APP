'use client';

import Link from 'next/link';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate } from '../../lib/i18n/format';
import type { ExpiringItem } from '../../lib/staff/office-staff-api';
import { Badge, EmptyState, Table, Td, Th, Tr } from '../ui';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import { rrNameCellStyle } from '../regulatory-returns/regulatory-returns.styles';
import { ShowAllButton, useShownRows } from '../regulatory-returns/shared';

/* MODULE 16 — approvals and certificates that end soon or have ended. An alert; it holds nothing. */

const FIRST_ROWS = 25;

export function ExpiryTab({
  items,
  canOpenEmployees,
}: {
  items: readonly ExpiringItem[];
  canOpenEmployees: boolean;
}) {
  const { t, language } = useLanguage();
  const rows = useShownRows(items, FIRST_ROWS);

  if (items.length === 0) {
    return (
      <EmptyState
        title={t('m16oExpiryEmpty')}
        description={t('m16oExpiryEmptyNext')}
        data-testid="os-expiry-empty"
      />
    );
  }
  return (
    <div style={brPanelStackStyle} data-testid="os-expiry">
      <p style={cfQuietStyle}>{t('m16oExpiryIntro')}</p>
      <Table data-pipeline-table="true" data-testid="os-expiry-list">
        <thead>
          <tr>
            <Th>{t('m16oColName')}</Th>
            <Th>{t('m16oColKind')}</Th>
            <Th>{t('m16oColWhat')}</Th>
            <Th>{t('m16oColExpires')}</Th>
            <Th>{t('m16oColState')}</Th>
          </tr>
        </thead>
        <tbody>
          {rows.shown.map((item) => (
            <Tr key={`${item.kind}-${item.id}`} data-expiring={item.id}>
              <Td style={rrNameCellStyle} data-cell-label={t('m16oColName')}>
                {canOpenEmployees ? (
                  <Link href={`/employees/${item.employeeId}`}>
                    <bdi>{item.fullName}</bdi>
                  </Link>
                ) : (
                  <bdi>{item.fullName}</bdi>
                )}
              </Td>
              <Td data-cell-label={t('m16oColKind')}>
                {t(
                  item.kind === 'APPROVAL'
                    ? 'm16oExpiryKindApproval'
                    : 'm16oExpiryKindCertificate',
                )}
              </Td>
              <Td style={rrNameCellStyle} data-cell-label={t('m16oColWhat')}>
                <bdi>{item.what}</bdi>
              </Td>
              <Td data-cell-label={t('m16oColExpires')}>
                {formatDate(item.expiresOn, language)}
              </Td>
              <Td data-cell-label={t('m16oColState')}>
                {item.state === 'ENDED' ? (
                  <Badge tone="danger">{t('m16oExpiryEnded')}</Badge>
                ) : (
                  <Badge tone="warning">{t('m16oExpiryEnding')}</Badge>
                )}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      <ShowAllButton
        total={items.length}
        all={rows.all}
        hidden={rows.hidden}
        onToggle={() => rows.setAll(!rows.all)}
        testId="os-expiry-all"
      />
    </div>
  );
}
