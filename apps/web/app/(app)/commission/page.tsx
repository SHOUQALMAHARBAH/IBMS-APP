'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { cfStackStyle } from '../../../components/claim/claim-follow.styles';
import { AwaitingRateTab } from '../../../components/commission/AwaitingRateTab';
import { InsurersOwingTab } from '../../../components/commission/InsurersOwingTab';
import { LedgerTab } from '../../../components/commission/LedgerTab';
import { RATE_READS, RatesTab } from '../../../components/commission/RatesTab';
import {
  SETTLEMENT_FILTERS,
  SettlementsTab,
} from '../../../components/commission/SettlementsTab';
import { BookSwitch } from '../../../components/commission/shared';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { SettingsPage } from '../../../components/templates';
import { ErrorState } from '../../../components/ui';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { COMMISSION_READS } from '../../../lib/commission/commission-ledger-api';
import type { NumberSeries } from '../../../lib/finance/money-api';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';

const TABS = [
  'statement',
  'settlements',
  'ledger',
  'waiting',
  'rates',
] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, TranslationKey> = {
  statement: 'm9cTabStatement',
  settlements: 'm9cTabSettlements',
  ledger: 'm9cTabLedger',
  waiting: 'm9cTabWaiting',
  rates: 'm9cTabRates',
};

/**
 * MODULE 9 — THE OFFICE'S COMMISSION: what each insurer owes and how late it is, the settlements, the two
 * ledgers, the policies that wait for a rate, and the rates themselves.
 */
export default function CommissionPage() {
  return (
    <Suspense fallback={null}>
      <CommissionScreen />
    </Suspense>
  );
}

function CommissionScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const address = useSearchParams();
  const [picked, setPicked] = usePickedSinceArrival<{
    tab?: Tab;
    series?: NumberSeries;
    rateForm?: boolean;
  }>();
  if (!user) return null;

  const holds = (codes: readonly string[]) =>
    codes.some((code) => hasPermission(user, code));
  const reads = holds(COMMISSION_READS);
  const canManageRates = hasPermission(user, 'commission-rate.manage');
  const offered = TABS.filter((tab) =>
    tab === 'waiting'
      ? reads || holds(RATE_READS)
      : tab === 'rates'
        ? holds(RATE_READS)
        : reads,
  );
  const asked = address.get('tab');
  const tab =
    picked?.tab ??
    offered.find((each) => each === asked) ??
    // Whoever reads the rates and not the money comes for the rates.
    (reads ? offered[0] : offered.at(-1));
  const series: NumberSeries =
    picked?.series ?? (address.get('series') === 'LIFE' ? 'LIFE' : 'GENERAL');
  const filter = SETTLEMENT_FILTERS.find((f) => f === address.get('only'));

  if (tab === undefined) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm9cAct', [
            'commission.calculate',
            'commission.reconcile',
            'financial-report.view',
            'commission-rate.read',
            'commission-rate.manage',
          ])}
          data-testid="commission-refused"
        />
      </main>
    );
  }
  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m9cNav')}
        description={t('m9cIntro')}
        createAction={null}
        tabs={offered.map((key) => ({
          key,
          label: t(TAB_LABEL[key]),
          count: null,
        }))}
        activeTab={tab}
        onSelectTab={(key) => setPicked({ tab: key as Tab, series })}
        tabStripLabel={t('m9cNav')}
        data-testid="commission-page"
      >
        <div style={cfStackStyle}>
          {tab === 'waiting' || tab === 'rates' ? null : (
            <BookSwitch
              value={series}
              onChange={(next) => setPicked({ tab, series: next })}
            />
          )}
          {tab === 'statement' ? (
            <InsurersOwingTab series={series} />
          ) : tab === 'settlements' ? (
            <SettlementsTab
              key={filter ?? 'all'}
              series={series}
              canPrepare={hasPermission(user, 'commission.reconcile')}
              startWith={filter ?? 'all'}
            />
          ) : tab === 'ledger' ? (
            <LedgerTab series={series} />
          ) : tab === 'waiting' ? (
            <AwaitingRateTab
              onRecordRate={
                canManageRates
                  ? () => setPicked({ tab: 'rates', series, rateForm: true })
                  : undefined
              }
            />
          ) : (
            <RatesTab
              canManage={canManageRates}
              opened={picked?.rateForm === true}
              onOpened={(rateForm) =>
                setPicked({ tab: 'rates', series, rateForm })
              }
            />
          )}
        </div>
      </SettingsPage>
    </main>
  );
}
