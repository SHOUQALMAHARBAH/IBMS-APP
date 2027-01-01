'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { AskPanel } from '../../../components/access-request/AskPanel';
import { RequestsTab } from '../../../components/access-request/RequestsTab';
import { StaffTab } from '../../../components/access-request/StaffTab';
import { TemporaryTab } from '../../../components/access-request/TemporaryTab';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { SettingsPage } from '../../../components/templates';
import { Button, ErrorState, Note } from '../../../components/ui';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasAnyPermission, hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';

const TABS: readonly {
  name: 'requests' | 'temporary' | 'staff';
  label: TranslationKey;
  codes: readonly string[];
}[] = [
  {
    name: 'requests',
    label: 'c1rTabRequests',
    codes: ['access.request', 'user.manage'],
  },
  {
    name: 'temporary',
    label: 'c1rTabTemporary',
    codes: ['access.temporary.grant', 'user.manage'],
  },
  {
    name: 'staff',
    label: 'c1rTabStaff',
    codes: ['user.manage', 'access.request'],
  },
];

/** Who asks for an employee's access, what is held for a time, and who waits for his own. */
export default function AccessRequestsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const params = useSearchParams();
  const askFor = params.get('ask');
  const [picked, setAsking] = usePickedSinceArrival<boolean>();
  const [sent, setSent] = useState(0);
  if (!user) return null;

  const tabs = TABS.filter((tab) => hasAnyPermission(user, [...tab.codes]));
  if (tabs.length === 0) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'c1rAccessRefusal', [
            'access.request',
            'access.temporary.grant',
            'user.manage',
          ])}
          data-testid="access-requests-refused"
        />
      </main>
    );
  }

  const mayAsk = hasPermission(user, 'access.request');
  const asking = mayAsk && (picked ?? askFor !== null);
  const open = (tabs.find((one) => one.name === params.get('tab')) ?? tabs[0])
    .name;
  function select(name: string) {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', name);
    url.searchParams.delete('ask');
    window.history.replaceState(null, '', url);
  }

  // The address forgets who was asked for, so the page opened again does not open the form again.
  function stopAsking() {
    setAsking(false);
    const url = new URL(window.location.href);
    url.searchParams.delete('ask');
    window.history.replaceState(null, '', url);
  }

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('c1rNavAccess')}
        description={t('c1rAccessIntro')}
        createAction={
          mayAsk ? (
            <Button
              variant="primary"
              onClick={() => {
                setSent(0);
                setAsking(true);
              }}
              data-testid="access-ask"
            >
              {t('c1rAsk')}
            </Button>
          ) : null
        }
        tabs={tabs.map(({ name, label }) => ({
          key: name,
          label: t(label),
          count: null,
        }))}
        activeTab={open}
        onSelectTab={select}
        tabStripLabel={t('c1rNavAccess')}
        data-testid="access-requests"
      >
        {sent > 0 ? (
          <Note role="status" data-testid="access-request-sent">
            {t('c1rRequestSent')}
          </Note>
        ) : null}
        {open === 'requests' ? (
          <RequestsTab key={sent} mayAsk={mayAsk} />
        ) : open === 'temporary' ? (
          <TemporaryTab />
        ) : (
          <StaffTab />
        )}
        {asking ? (
          <AskPanel
            employeeId={askFor}
            onClose={stopAsking}
            onSaved={() => {
              stopAsking();
              setSent((n) => n + 1);
            }}
          />
        ) : null}
      </SettingsPage>
    </main>
  );
}
