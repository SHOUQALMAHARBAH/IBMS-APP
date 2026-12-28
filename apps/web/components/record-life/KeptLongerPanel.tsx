'use client';

import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { ExtendRetentionInput } from '../../lib/pdpl/retention-disposal-api';
import {
  listContractsKeptLonger,
  type KeptContract,
} from '../../lib/record-life/office-records-api';
import { EmptyState, ErrorState, SkeletonList, Table, Td, Th, Tr } from '../ui';
import { Ltr } from '../ui/Ltr';
import { Pagination } from '../ui/Pagination';
import { cfQuietStyle, cfStackStyle } from '../claim/claim-follow.styles';
import { CustomerLine } from './customer-line';

/* MODULE 11 item 8 — the contracts kept beyond the default period, each with its reason. */

const PAGE_SIZE = 25;
const BASIS_WORD = {
  LEGISLATIVE_PROVISION: 'rdNoticeBasisLegislative',
  LEGAL_HOLD_OR_DISPUTE: 'rdNoticeBasisHold',
  CUSTOMER_EXPLICIT_CONSENT: 'rdNoticeBasisConsent',
} satisfies Record<ExtendRetentionInput['basis'], TranslationKey>;

export function KeptLongerPanel() {
  const { t, language } = useLanguage();
  const [rows, setRows] = useState<KeptContract[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    void (async () => {
      try {
        setRows(await listContractsKeptLonger());
      } catch (err) {
        setFailed(actionErrorText(err, t, 'm11rKeptLoadError'));
      }
    })();
  }, [t]);

  if (failed) return <ErrorState title={failed} />;
  if (rows === null) return <SkeletonList rows={5} label={t('rdLoading')} />;
  const shown = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <div style={cfStackStyle} data-testid="kept-longer">
      <p style={cfQuietStyle}>{t('m11rKeptIntro')}</p>
      {rows.length === 0 ? (
        <EmptyState
          title={t('m11rKeptNone')}
          description={t('m11rKeptNoneNext')}
          data-testid="kept-longer-none"
        />
      ) : (
        <>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={rows.length}
            onPageChange={setPage}
            placement="above"
          />
          <Table data-testid="kept-longer-table" data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m11rColContract')}</Th>
                <Th>{t('m11ColCustomer')}</Th>
                <Th>{t('m11ColEnded')}</Th>
                <Th>{t('m11rColWhy')}</Th>
                <Th>{t('m11rColUntil')}</Th>
                <Th>{t('m11rColBy')}</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <Tr key={`${row.causeId}-${row.policyId ?? ''}`}>
                  <Td data-cell-label={t('m11rColContract')}>
                    {row.policyId === null ? (
                      t('m11rNoContract')
                    ) : (
                      <Ltr>{row.policyNumber ?? '—'}</Ltr>
                    )}
                  </Td>
                  <Td data-cell-label={t('m11ColCustomer')}>
                    <CustomerLine
                      number={row.customerNumber}
                      name={row.customerName}
                    />
                  </Td>
                  <Td data-cell-label={t('m11ColEnded')}>
                    {row.policyEndedOn
                      ? formatDate(row.policyEndedOn, language)
                      : '—'}
                  </Td>
                  <Td data-cell-label={t('m11rColWhy')}>
                    {row.basis === null
                      ? t('m11rCourtHold')
                      : t(BASIS_WORD[row.basis])}
                    <br />
                    <span style={cfQuietStyle} dir="auto">
                      {row.reason}
                    </span>
                  </Td>
                  <Td data-cell-label={t('m11rColUntil')}>
                    {row.keptUntil
                      ? formatDate(row.keptUntil, language)
                      : t('m11rUntilReleased')}
                  </Td>
                  <Td data-cell-label={t('m11rColBy')}>
                    <bdi>{row.byName ?? '—'}</bdi>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </div>
  );
}
