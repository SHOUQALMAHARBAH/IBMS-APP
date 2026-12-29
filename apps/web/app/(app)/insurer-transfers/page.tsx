'use client';

import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { SettingsPage } from '../../../components/templates';
import { ErrorState } from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { InsurerTransferBoard } from '../../../components/finance/InsurerTransferBoard';

/**
 * MODULE 8 part 3 item 8 — what waits to go to the insurers, and one transfer for several instalments.
 * Reached from the finance menu by whoever holds `remittance.record`, the code both routes ask for.
 */
export default function InsurerTransfersPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  if (!user) return null;

  return (
    <main style={pageStackStyle}>
      {hasPermission(user, 'remittance.record') ? (
        <SettingsPage
          title={t('m8TrHeading')}
          description={t('m8TrIntro')}
          createAction={null}
          tabs={[]}
          activeTab=""
          onSelectTab={() => undefined}
          tabStripLabel={t('m8TrHeading')}
          data-testid="insurer-transfers-page"
        >
          <InsurerTransferBoard />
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
