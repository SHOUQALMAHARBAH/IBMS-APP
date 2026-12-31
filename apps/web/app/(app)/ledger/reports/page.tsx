'use client';

import { Suspense, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  MoneyLoadFailed,
  useMoneyData,
} from '../../../../components/finance/money-list';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { AccountTab } from '../../../../components/ledger/AccountTab';
import { InsurerAccountTab } from '../../../../components/ledger/InsurerAccountTab';
import { NetEquityTab } from '../../../../components/ledger/NetEquityTab';
import { useReportRange } from '../../../../components/ledger/ReportFilters';
import {
  BalanceSheetTab,
  IncomeStatementTab,
  TrialBalanceTab,
} from '../../../../components/ledger/StatementTabs';
import { SettingsPage } from '../../../../components/templates';
import { ErrorState, SkeletonList } from '../../../../components/ui';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { jordanDayOf } from '../../../../lib/finance/instalments';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { getPeriods, listAccounts } from '../../../../lib/ledger/ledger-api';
import { usePickedSinceArrival } from '../../../../lib/navigation/arrival';

const TABS = [
  'trial',
  'income',
  'balance',
  'account',
  'insurer',
  'equity',
] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, TranslationKey> = {
  trial: 'm14sTabTrial',
  income: 'm14sTabIncome',
  balance: 'm14sTabBalance',
  account: 'm14sTabAccount',
  insurer: 'm14sTabInsurer',
  equity: 'm14sTabEquity',
};

/** MODULE 14 — the statements. ⛔ Every one is added up from the entries when it is opened. */
export default function LedgerReportsPage() {
  return (
    <Suspense fallback={null}>
      <LedgerReportsScreen />
    </Suspense>
  );
}

function LedgerReportsScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;
  if (!hasPermission(user, 'ledger.read')) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusal(t, 'm14sRefusalReports', 'ledger.read')}
          data-testid="ledger-reports-refused"
        />
      </main>
    );
  }
  return (
    <main style={pageStackStyle}>
      <Reports canRecord={hasPermission(user, 'ledger.period.close')} />
    </main>
  );
}

function Reports({ canRecord }: { canRecord: boolean }) {
  const { t } = useLanguage();
  const asked = useSearchParams().get('tab');
  const [picked, setPicked] = usePickedSinceArrival<Tab>();
  const wanted = picked ?? TABS.find((tab) => tab === asked) ?? 'trial';
  // The years and the accounts are what every statement is chosen by.
  const fetcher = useCallback(
    async () => ({
      years: (await getPeriods()).years,
      accounts: (await listAccounts()).items,
    }),
    [],
  );
  const { data, failed, reload } = useMoneyData(fetcher, 'm14sLoadError');
  const today = jordanDayOf(new Date().toISOString());
  const [range, onRange] = useReportRange(data?.years ?? [], today);
  const shared = { years: data?.years ?? [], today, range, onRange };
  return (
    <SettingsPage
      title={t('m14sNavReports')}
      description={t('m14sReportsIntro')}
      createAction={null}
      tabs={TABS.map((key) => ({ key, label: t(TAB_LABEL[key]), count: null }))}
      activeTab={wanted}
      onSelectTab={(key) => setPicked(key as Tab)}
      tabStripLabel={t('m14sNavReports')}
      data-testid="ledger-reports-page"
    >
      {failed ? (
        <MoneyLoadFailed title={failed} onRetry={() => void reload()} />
      ) : data === null ? (
        <SkeletonList rows={6} label={t('commonLoading')} />
      ) : wanted === 'trial' ? (
        <TrialBalanceTab {...shared} />
      ) : wanted === 'income' ? (
        <IncomeStatementTab {...shared} />
      ) : wanted === 'balance' ? (
        <BalanceSheetTab {...shared} />
      ) : wanted === 'account' ? (
        <AccountTab accounts={data.accounts} {...shared} />
      ) : wanted === 'insurer' ? (
        <InsurerAccountTab {...shared} />
      ) : (
        <NetEquityTab canRecord={canRecord} />
      )}
    </SettingsPage>
  );
}
