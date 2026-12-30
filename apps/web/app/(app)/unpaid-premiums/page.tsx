'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { SettingsPage } from '../../../components/templates';
import { ErrorState } from '../../../components/ui';
import {
  UnpaidBoard,
  UNPAID_STATES,
} from '../../../components/unpaid-premium/UnpaidBoard';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import type { UnpaidState } from '../../../lib/finance/money-api';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import { UNSAVED_PAPER_QUERY_KEY } from '../../../lib/paper/unsaved-papers';

const CODES = [
  'receipt.record',
  'uncollected-debt.close.request',
  'uncollected-debt.close.approve',
] as const;

/** MODULE 8 — what customers did not pay the office, and what was done about each. */
export default function UnpaidPremiumsPage() {
  return (
    <Suspense fallback={null}>
      <UnpaidPremiumsScreen />
    </Suspense>
  );
}

function UnpaidPremiumsScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const address = useSearchParams();
  const [state, setState] = useState<UnpaidState>(
    () => UNPAID_STATES.find((s) => s === address.get('state')) ?? 'owed',
  );
  if (!user) return null;
  const act = address.get('act');
  const instalmentId = address.get('instalment');
  const arrivedFor =
    address.has(UNSAVED_PAPER_QUERY_KEY) &&
    instalmentId !== null &&
    (act === 'direct' || act === 'tell')
      ? ({ act, instalmentId } as const)
      : null;

  return (
    <main style={pageStackStyle}>
      {CODES.some((code) => hasPermission(user, code)) ? (
        <SettingsPage
          title={t('m8UpNav')}
          description={t('m8UpIntro')}
          createAction={null}
          tabs={UNPAID_STATES.map((key) => ({
            key,
            count: null,
            label: t(
              key === 'owed'
                ? 'm8UpTabOwed'
                : key === 'waiting'
                  ? 'm8UpTabWaiting'
                  : 'm8UpClosedName',
            ),
          }))}
          activeTab={state}
          onSelectTab={(key) => setState(key as UnpaidState)}
          tabStripLabel={t('m8UpNav')}
          data-testid="unpaid-premiums-page"
        >
          <UnpaidBoard
            state={state}
            onState={setState}
            arrivedFor={arrivedFor}
          />
        </SettingsPage>
      ) : (
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm8UpAct', [
            'receipt.record',
            'uncollected-debt.close.request',
            'uncollected-debt.close.approve',
          ])}
          data-testid="unpaid-premiums-refused"
        />
      )}
    </main>
  );
}
