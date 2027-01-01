'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';
import { SettingsPage } from '../../../components/templates';
import { ErrorState } from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { OfficeTransfers } from '../../../components/gate/GateTransfers';
import { InsurerTransferBoard } from '../../../components/finance/InsurerTransferBoard';
import { PremiumsForOffice } from '../../../components/finance/PremiumsForOffice';

/**
 * MODULE 8 part 3 item 8 — what waits to go to the insurers, and one transfer for several instalments.
 * Reached from the finance menu by whoever holds `remittance.record`, the code both routes ask for.
 */
export default function InsurerTransfersPage() {
  return (
    <Suspense fallback={null}>
      <InsurerTransfersScreen />
    </Suspense>
  );
}

function InsurerTransfersScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const address = useSearchParams();
  // The bell's link opens on what it counted; «اعرض كل الأقساط» lifts it for this visit.
  const [lifted, setLifted] = usePickedSinceArrival<true>();
  const [picked, setPicked] = usePickedSinceArrival<'waiting' | 'sent'>();
  const tab = picked ?? (address.get('tab') === 'sent' ? 'sent' : 'waiting');
  if (!user) return null;

  return (
    <main style={pageStackStyle}>
      {hasPermission(user, 'remittance.record') ? (
        <SettingsPage
          title={t('m8TrHeading')}
          description={t(tab === 'sent' ? 'm17TrOfficeIntro' : 'm8TrIntro')}
          createAction={null}
          tabs={[
            { key: 'waiting', label: t('m17TrWaitingHeading'), count: null },
            { key: 'sent', label: t('m17TrOfficeHeading'), count: null },
          ]}
          activeTab={tab}
          onSelectTab={(key) => setPicked(key === 'sent' ? 'sent' : 'waiting')}
          tabStripLabel={t('m8TrHeading')}
          data-testid="insurer-transfers-page"
        >
          {tab === 'sent' ? (
            <OfficeTransfers />
          ) : (
            <>
              <PremiumsForOffice />
              <InsurerTransferBoard
                pressingOnly={address.has('due') && lifted === null}
                onShowAll={() => setLifted(true)}
              />
            </>
          )}
        </SettingsPage>
      ) : (
        <ErrorState
          title={permissionRefusal(t, 'm8TrRefusalAct', 'remittance.record')}
          data-testid="insurer-transfers-refused"
        />
      )}
    </main>
  );
}
