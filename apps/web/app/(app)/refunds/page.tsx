'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { ClaimMoneyBoard } from '../../../components/refund/ClaimMoneyBoard';
import { RefundBoard } from '../../../components/refund/RefundBoard';
import { SettingsPage } from '../../../components/templates';
import { ErrorState } from '../../../components/ui';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import { UNSAVED_PAPER_QUERY_KEY } from '../../../lib/paper/unsaved-papers';

/** MODULE 8 part 4 — money on its way back to a customer: a refund, and the money of his claim. */
export default function RefundsPage() {
  return (
    <Suspense fallback={null}>
      <RefundsScreen />
    </Suspense>
  );
}

function RefundsScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const address = useSearchParams();
  const [picked, setPicked] = useState<string | null>(null);
  if (!user) return null;
  const tabs = [
    ...(hasPermission(user, 'refund.disburse')
      ? [{ key: 'refunds', label: t('m8RfTab'), count: null }]
      : []),
    ...(hasPermission(user, 'claim-money.record')
      ? [{ key: 'claims', label: t('m8CmTab'), count: null }]
      : []),
  ];
  const offered = tabs.map(({ key }) => key);
  const arrivedForPaper = address.has(UNSAVED_PAPER_QUERY_KEY);
  const wanted =
    offered.find((name) => name === (picked ?? address.get('tab'))) ??
    offered[0];

  return (
    <main style={pageStackStyle}>
      {wanted === undefined ? (
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm8RfAct', [
            'refund.disburse',
            'claim-money.record',
          ])}
          data-testid="refunds-refused"
        />
      ) : (
        <SettingsPage
          title={t('m8RfNav')}
          description={t('m8RfIntro')}
          createAction={null}
          tabs={tabs}
          activeTab={wanted}
          onSelectTab={setPicked}
          tabStripLabel={t('m8RfNav')}
          data-testid="refunds-page"
        >
          {wanted === 'refunds' ? (
            <RefundBoard
              keepPaperFor={arrivedForPaper ? address.get('keep') : null}
            />
          ) : (
            <ClaimMoneyBoard
              handOverPaperFor={arrivedForPaper ? address.get('claim') : null}
              arrivedAt={address.get('state')}
            />
          )}
        </SettingsPage>
      )}
    </main>
  );
}
