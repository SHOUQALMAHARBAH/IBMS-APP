'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { SettingsPage } from '../../../components/templates';
import { BalanceTab } from '../../../components/trust-account/BalanceTab';
import { CancellationsTab } from '../../../components/trust-account/CancellationsTab';
import { DifferencesTab } from '../../../components/trust-account/DifferencesTab';
import { LedgerTab } from '../../../components/trust-account/LedgerTab';
import { PapersTab } from '../../../components/trust-account/PapersTab';
import { StatementsTab } from '../../../components/trust-account/StatementsTab';
import { ErrorState } from '../../../components/ui';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import type { TrustHolder } from '../../../lib/finance/money-api';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';

const TABS = [
  'balance',
  'ledger',
  'papers',
  'statements',
  'differences',
  'cancellations',
] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, TranslationKey> = {
  balance: 'm8TaTabBalance',
  ledger: 'm8TaTabLedger',
  papers: 'm8TaTabPapers',
  statements: 'm8TaTabStatements',
  differences: 'm8TaTabDifferences',
  cancellations: 'm14vTab',
};

/**
 * MODULE 8 part 1 — THE TRUST ACCOUNT: money that is not the office's. Its balance, whose it is, the
 * numbered papers, the bank's statements and every difference between the two.
 */
export default function TrustAccountPage() {
  return (
    <Suspense fallback={null}>
      <TrustAccountScreen />
    </Suspense>
  );
}

function TrustAccountScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const asked = useSearchParams().get('tab');
  const [picked, setPicked] = usePickedSinceArrival<Tab>();
  const [holder, setHolder] = useState<TrustHolder>('CUSTOMER');
  if (!user) return null;

  const canManage = hasPermission(user, 'trust-account.manage');
  const canRead = hasPermission(user, 'trust-account.read');
  const canInvestigate = hasPermission(
    user,
    'reconciliation-exception.investigate',
  );
  const canAskToCancel = hasPermission(user, 'voucher.cancel.request');
  const canDecideCancel = hasPermission(user, 'voucher.cancel.approve');
  const mayOpen: Record<Tab, boolean> = {
    balance: canRead,
    ledger: canRead,
    // Whoever may ask for a voucher to be cancelled reads the vouchers.
    papers: canRead || canAskToCancel,
    statements: canRead,
    differences: canInvestigate,
    cancellations: canAskToCancel || canDecideCancel,
  };
  const offered = TABS.filter((tab) => mayOpen[tab]);
  const wanted = picked ?? offered.find((tab) => tab === asked) ?? offered[0];

  if (wanted === undefined) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm8TaAct', [
            'trust-account.read',
            'reconciliation-exception.investigate',
            'voucher.cancel.request',
            'voucher.cancel.approve',
          ])}
          data-testid="trust-account-refused"
        />
      </main>
    );
  }
  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m8TaNav')}
        description={t('m8TaIntro')}
        createAction={null}
        tabs={offered.map((key) => ({
          key,
          label: t(TAB_LABEL[key]),
          count: null,
        }))}
        activeTab={wanted}
        onSelectTab={(key) => setPicked(key as Tab)}
        tabStripLabel={t('m8TaNav')}
        data-testid="trust-account-page"
      >
        {wanted === 'balance' ? (
          <BalanceTab
            canManage={canManage}
            onOpenHolder={(next) => {
              setHolder(next);
              setPicked('ledger');
            }}
          />
        ) : wanted === 'ledger' ? (
          <LedgerTab holder={holder} onHolder={setHolder} />
        ) : wanted === 'papers' ? (
          <PapersTab canManage={canManage} canAskToCancel={canAskToCancel} />
        ) : wanted === 'statements' ? (
          <StatementsTab canManage={canManage} />
        ) : wanted === 'cancellations' ? (
          <CancellationsTab canDecide={canDecideCancel} />
        ) : (
          <DifferencesTab
            canClose={hasPermission(user, 'reconciliation-exception.resolve')}
            canReadStatements={canRead}
          />
        )}
      </SettingsPage>
    </main>
  );
}
