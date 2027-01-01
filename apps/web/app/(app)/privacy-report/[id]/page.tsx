'use client';

import { useCallback } from 'react';
import { useParams } from 'next/navigation';

import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfStackStyle,
} from '../../../../components/claim/claim-follow.styles';
import {
  MoneyLoadFailed,
  useMoneyData,
} from '../../../../components/finance/money-list';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { StoredFileButton } from '../../../../components/module12/Module12bShared';
import { FiguresList } from '../../../../components/privacy-report/FiguresList';
import {
  ErrorState,
  PageHeader,
  SkeletonList,
} from '../../../../components/ui';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { formatDate } from '../../../../lib/i18n/format';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import {
  getPrivacyReport,
  printPrivacyReport,
} from '../../../../lib/privacy-report/privacy-report-api';

/** One report as it was issued: its figures are those of its own day. */
export default function IssuedPrivacyReportPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  return (
    <main style={pageStackStyle}>
      {hasPermission(user, 'privacy-report.issue') ? (
        <IssuedReport key={id} id={id} />
      ) : (
        <ErrorState
          title={permissionRefusal(t, 'c1tReportAct', 'privacy-report.issue')}
          data-testid="privacy-report-refused"
        />
      )}
    </main>
  );
}

function IssuedReport({ id }: { id: string }) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => getPrivacyReport(id), [id]);
  const { data, failed, reload } = useMoneyData(fetcher, 'c1tReportLoadFailed');
  if (!data)
    return failed ? (
      <MoneyLoadFailed title={failed} onRetry={() => void reload()} />
    ) : (
      <SkeletonList label={t('commonLoading')} />
    );
  const day = (value: string) => formatDate(value, language);
  const period = {
    البداية: day(data.periodStart),
    النهاية: day(data.periodEnd),
  };
  return (
    <div style={cfStackStyle} data-testid="privacy-report-issued">
      <PageHeader
        title={t('c1tReportTitle')}
        description={t('c1tReportIssuedLine', {
          ...period,
          الاسم: data.issuedByName ?? '',
          اليوم: day(data.issuedAt),
        })}
        actions={
          <StoredFileButton
            label={t('c1tPrint')}
            fileName={`${t('c1tReportTitle')} ${data.periodEnd}`}
            fetchFile={() => printPrivacyReport(id)}
            testId="privacy-report-print"
          />
        }
      />
      {data.note ? (
        <section style={cfCardStyle}>
          <h2 style={cfHeadingStyle}>{t('c1tReportNote')}</h2>
          <p style={cfLineStyle}>{data.note}</p>
        </section>
      ) : null}
      <FiguresList figures={data.figures} />
    </div>
  );
}
