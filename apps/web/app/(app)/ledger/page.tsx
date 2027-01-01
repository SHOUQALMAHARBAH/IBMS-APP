'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { EntriesTab } from '../../../components/ledger/EntriesTab';
import { RequestsTab } from '../../../components/ledger/RequestsTab';
import { WaitingTab } from '../../../components/ledger/WaitingTab';
import { SettingsPage } from '../../../components/templates';
import { ErrorState } from '../../../components/ui';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';

const TABS = ['entries', 'requests', 'waiting'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, TranslationKey> = {
  entries: 'm14sTabEntries',
  requests: 'm14sTabRequests',
  waiting: 'm14sTabWaiting',
};

/**
 * MODULE 14 — THE LEDGER: the entries the office's movements became, the ones a person wrote and another has to
 * approve, and what has no account yet.
 */
export default function LedgerPage() {
  return (
    <Suspense fallback={null}>
      <LedgerScreen />
    </Suspense>
  );
}

function LedgerScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const address = useSearchParams();
  const asked = address.get('tab');
  const write = address.get('write');
  const [picked, setPicked] = usePickedSinceArrival<Tab>();
  if (!user) return null;

  const canRead = hasPermission(user, 'ledger.read');
  const canPrepare = hasPermission(user, 'ledger.entry.prepare');
  const canDecide = hasPermission(user, 'ledger.entry.approve');
  const canReopen = hasPermission(user, 'ledger.period.reopen');
  const mayOpen: Record<Tab, boolean> = {
    entries: canRead,
    requests: canPrepare || canDecide || canReopen,
    waiting: canRead,
  };
  const offered = TABS.filter((tab) => mayOpen[tab]);
  const wanted = picked ?? offered.find((tab) => tab === asked) ?? offered[0];

  if (wanted === undefined) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm14sRefusalLedger', [
            'ledger.read',
            'ledger.entry.prepare',
            'ledger.entry.approve',
            'ledger.period.reopen',
          ])}
          data-testid="ledger-refused"
        />
      </main>
    );
  }
  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m14sNavLedger')}
        description={t('m14sLedgerIntro')}
        createAction={null}
        tabs={offered.map((key) => ({
          key,
          label: t(TAB_LABEL[key]),
          count: null,
        }))}
        activeTab={wanted}
        onSelectTab={(key) => setPicked(key as Tab)}
        tabStripLabel={t('m14sNavLedger')}
        data-testid="ledger-page"
      >
        {wanted === 'entries' ? (
          <EntriesTab canPrepare={canPrepare} />
        ) : wanted === 'requests' ? (
          <RequestsTab
            canPrepare={canPrepare}
            canDecide={canDecide}
            canReopen={canReopen}
            arriving={write === 'opening' ? 'opening' : null}
          />
        ) : (
          <WaitingTab
            canManage={hasPermission(user, 'ledger.accounts.manage')}
          />
        )}
      </SettingsPage>
    </main>
  );
}
