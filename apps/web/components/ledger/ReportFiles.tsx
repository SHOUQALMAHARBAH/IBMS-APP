'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadReport,
  type ReportFilter,
  type ReportName,
} from '../../lib/ledger/ledger-api';
import { cfRowStyle } from '../claim/claim-follow.styles';
import { StoredFileButton } from '../module12/Module12bShared';

const REPORT_LABEL: Record<ReportName, TranslationKey> = {
  'trial-balance': 'm14sTabTrial',
  'income-statement': 'm14sTabIncome',
  'balance-sheet': 'm14sTabBalance',
  'final-accounts': 'm14sFinalAccounts',
};

/** Excel and PDF of what is on the screen, with the same days and the same type. */
export function ReportFiles({
  report,
  filter,
}: {
  report: ReportName;
  filter: ReportFilter;
}) {
  const { t } = useLanguage();
  return (
    <div style={cfRowStyle}>
      {(['xlsx', 'pdf'] as const).map((format) => (
        <StoredFileButton
          key={format}
          label={t(format === 'xlsx' ? 'm9cExcel' : 'm9cPdf')}
          fileName={t(REPORT_LABEL[report])}
          fetchFile={() => downloadReport(report, format, filter)}
          testId={`ledger-${report}-${format}`}
        />
      ))}
    </div>
  );
}
