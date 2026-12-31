'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { getPeriods } from '../../lib/ledger/ledger-api';
import {
  cfHeadingStyle,
  cfQuietStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { Note, SkeletonList } from '../ui';
import { ReportFiles } from './ReportFiles';

/**
 * MODULE 14 item 7 — the year's final accounts out of the ledger, beside the submission they are for. The
 * system prepares them; somebody outside audits them, and the signed copy is what is uploaded here.
 */
export function FinalAccounts({ year }: { year: number }) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => getPeriods(), []);
  const { data, failed, reload } = useMoneyData(fetcher, 'm14sLoadError');
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={1} label={t('commonLoading')} />;
  }
  const own = data.years.find((y) => Number(y.endsOn.slice(0, 4)) === year);
  return (
    <div style={cfTightStackStyle} data-testid="ledger-final-accounts">
      <h4 style={cfHeadingStyle}>{t('m14sPrepared')}</h4>
      {own ? (
        <>
          <p style={cfQuietStyle}>
            {t('m14sPreparedFor', {
              من: formatDate(own.startsOn, language),
              إلى: formatDate(own.endsOn, language),
            })}{' '}
            {t('m14sPreparedNext')}
          </p>
          {own.closed ? null : (
            <Note tone="warning">{t('m14sPreparedOpenYear')}</Note>
          )}
          <ReportFiles
            report="final-accounts"
            filter={{ from: own.startsOn, to: own.endsOn }}
          />
        </>
      ) : (
        <p style={cfQuietStyle}>
          {t('m14sPreparedNoYear', { السنة: String(year) })}{' '}
          <Link href="/ledger/setup?tab=periods">{t('m14sTabPeriods')}</Link>
        </p>
      )}
    </div>
  );
}
