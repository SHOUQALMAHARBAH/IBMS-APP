'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChequeBoard } from '../../../components/cheque/ChequeBoard';
import { cfRowStyle } from '../../../components/claim/claim-follow.styles';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { OpenForUnsavedPaper } from '../../../components/paper/OfferedPapers';
import { SettingsPage } from '../../../components/templates';
import { Button, ErrorState } from '../../../components/ui';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import type {
  ChequeDirection,
  ChequeState,
} from '../../../lib/finance/money-api';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { usePickedSinceArrival } from '../../../lib/navigation/arrival';

const STATES = ['due', 'waiting', 'returned', 'done'] as const;
const TAB_LABEL: Record<ChequeState, TranslationKey> = {
  due: 'm8ChTabDue',
  waiting: 'm8ChTabWaiting',
  returned: 'm8ChTabReturned',
  done: 'm8ChTabDone',
};
const directionIn = (text: string | null): ChequeDirection | null =>
  text === 'in' ? 'INCOMING' : text === 'out' ? 'OUTGOING' : null;

/** MODULE 8 part 2 — cheques in and out. A cheque is not money until the bank collects it. */
export default function ChequesPage() {
  return (
    <Suspense fallback={null}>
      <ChequesScreen />
    </Suspense>
  );
}

function ChequesScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const address = useSearchParams();
  const customerId = address.get('customer') ?? '';
  const instalmentId = address.get('instalment') ?? '';
  const [picked, setState] = usePickedSinceArrival<ChequeState>();
  const state =
    picked ?? STATES.find((s) => s === address.get('state')) ?? 'waiting';
  // «سجِّل الشيك» on an invoice arrives with the customer and the instalment, and opens the form.
  const [recording, setRecording] = useState<ChequeDirection | null>(() =>
    customerId === '' ? null : 'INCOMING',
  );
  if (!user) return null;

  return (
    <main style={pageStackStyle}>
      {hasPermission(user, 'cheque.record') ? (
        <SettingsPage
          title={t('m8ChNav')}
          description={t('m8ChIntro')}
          createAction={
            <div style={cfRowStyle}>
              <Button
                variant="primary"
                onClick={() => setRecording('INCOMING')}
                data-testid="cheque-record-in"
              >
                {t('m8ChRecordIn')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setRecording('OUTGOING')}
                data-testid="cheque-record-out"
              >
                {t('m8ChRecordOut')}
              </Button>
            </div>
          }
          tabs={STATES.map((key) => ({
            key,
            count: null,
            label: t(TAB_LABEL[key]),
          }))}
          activeTab={state}
          onSelectTab={(key) => setState(key as ChequeState)}
          tabStripLabel={t('m8ChNav')}
          data-testid="cheques-page"
        >
          <OpenForUnsavedPaper
            onArrive={(at) =>
              setRecording(directionIn(at.get('record')) ?? 'INCOMING')
            }
          />
          <ChequeBoard
            state={state}
            onState={setState}
            recording={recording}
            onRecording={setRecording}
            presetCustomerId={customerId}
            presetInstalmentId={instalmentId}
          />
        </SettingsPage>
      ) : (
        <ErrorState
          title={permissionRefusal(t, 'm8ChAct', 'cheque.record')}
          data-testid="cheques-refused"
        />
      )}
    </main>
  );
}
