'use client';

import { useState } from 'react';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { BarredKindsTab } from '../../../../components/money-settings/BarredKindsTab';
import { PaymentMeansTab } from '../../../../components/money-settings/PaymentMeansTab';
import { SettingsPage } from '../../../../components/templates';
import { ErrorState } from '../../../../components/ui';
import { useAuth } from '../../../../lib/auth/auth-context';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';

/** MODULE 8 — what the office itself decides about money: its means of payment, and the kinds of art. 16/ي/٨. */
export default function MoneySettingsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [tab, setTab] = useState('means');
  if (!user) return null;
  return (
    <main style={pageStackStyle}>
      {hasPermission(user, 'money-settings.manage') ? (
        <SettingsPage
          title={t('m8MsNav')}
          description={t('m8MsIntro')}
          createAction={null}
          tabs={[
            { key: 'means', label: t('m8MsMeansTab'), count: null },
            { key: 'barred', label: t('m8MsBarredTab'), count: null },
          ]}
          activeTab={tab}
          onSelectTab={setTab}
          tabStripLabel={t('m8MsNav')}
          data-testid="money-settings-page"
        >
          {tab === 'means' ? <PaymentMeansTab /> : <BarredKindsTab />}
        </SettingsPage>
      ) : (
        <ErrorState
          title={permissionRefusal(t, 'm8MsAct', 'money-settings.manage')}
          data-testid="money-settings-refused"
        />
      )}
    </main>
  );
}
