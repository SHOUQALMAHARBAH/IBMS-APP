'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { ChartTab } from '../../../../components/ledger/ChartTab';
import { PeriodsTab } from '../../../../components/ledger/PeriodsTab';
import { RulesTab } from '../../../../components/ledger/RulesTab';
import { SettingsPage } from '../../../../components/templates';
import { ErrorState } from '../../../../components/ui';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../../lib/i18n/translations';
import { usePickedSinceArrival } from '../../../../lib/navigation/arrival';

const TABS = ['accounts', 'rules', 'periods'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, TranslationKey> = {
  accounts: 'm14sTabChart',
  rules: 'm14sTabRules',
  periods: 'm14sTabPeriods',
};

/** MODULE 14 — what the ledger stands on: the office's accounts, its posting rules, its years and months. */
export default function LedgerSetupPage() {
  return (
    <Suspense fallback={null}>
      <LedgerSetupScreen />
    </Suspense>
  );
}

function LedgerSetupScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const asked = useSearchParams().get('tab');
  const [picked, setPicked] = usePickedSinceArrival<Tab>();
  if (!user) return null;
  const canManage = hasPermission(user, 'ledger.accounts.manage');
  const canClose = hasPermission(user, 'ledger.period.close');
  const canReopen = hasPermission(user, 'ledger.period.reopen');
  const canSet = canManage || hasPermission(user, 'ledger.read');
  const offered = canSet
    ? TABS
    : canClose || canReopen
      ? (['periods'] as const)
      : [];
  const wanted = picked ?? offered.find((tab) => tab === asked) ?? offered[0];
  if (wanted === undefined) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm14sRefusalSetup', [
            'ledger.read',
            'ledger.accounts.manage',
            'ledger.period.close',
            'ledger.period.reopen',
          ])}
          data-testid="ledger-setup-refused"
        />
      </main>
    );
  }
  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m14sNavSetup')}
        description={t('m14sSetupIntro')}
        createAction={null}
        tabs={offered.map((key) => ({
          key,
          label: t(TAB_LABEL[key]),
          count: null,
        }))}
        activeTab={wanted}
        onSelectTab={(key) => setPicked(key as Tab)}
        tabStripLabel={t('m14sNavSetup')}
        data-testid="ledger-setup-page"
      >
        {wanted === 'accounts' ? (
          <ChartTab
            canManage={canManage}
            canPrepare={hasPermission(user, 'ledger.entry.prepare')}
          />
        ) : wanted === 'rules' ? (
          <RulesTab canManage={canManage} />
        ) : (
          <PeriodsTab
            canManage={canManage}
            canClose={canClose}
            canReopen={canReopen}
            canAnswer={
              canReopen ||
              hasPermission(user, 'ledger.entry.prepare') ||
              hasPermission(user, 'ledger.entry.approve')
            }
          />
        )}
      </SettingsPage>
    </main>
  );
}
