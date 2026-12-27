'use client';

import Link from 'next/link';
import { useState } from 'react';
import { hasPermission } from '../../lib/auth/permissions';
import { useAuth } from '../../lib/auth/auth-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  startKyc,
  submitKyc,
  type KycQueueRecord,
} from '../../lib/kyc/kyc-api';
import {
  KYC_AWAITING_DECISION,
  KYC_STATUS_LABEL_KEY,
} from '../../lib/kyc/kyc-status-labels';
import type { Customer } from '../../lib/customer/customer-api';
import { Button, Note } from '../ui';
import { cardIntroStyle, fileActionRowStyle } from './customer.styles';

/**
 * The stage of the customer's «اعرف عميلك» file, and the one act that moves it on from here.
 *
 * The registration wizard submits its own file. An IMPORTED customer's waits in DRAFT, or was never
 * opened, and this is the only control that sends it: the responsible employee's, because the api
 * accepts nobody else.
 */
export function KycStage({
  customer,
  kyc,
  onChanged,
}: {
  customer: Customer;
  kyc: KycQueueRecord | null;
  onChanged: () => void;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const waits = kyc === null || kyc.status === 'DRAFT';
  const canSend =
    hasPermission(user, 'kyc.capture') && customer.ownerUserId === user?.id;

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const file = kyc ?? (await startKyc(customer.id));
      await submitKyc(file.id);
    } catch (err) {
      setError(actionErrorText(err, t, 'm3KycSendError'));
    }
    setBusy(false);
    onChanged();
  }

  return (
    <div data-kyc-stage={kyc?.status ?? 'none'}>
      <p style={cardIntroStyle}>
        {kyc
          ? t('customerKycStageLine', {
              stage: t(KYC_STATUS_LABEL_KEY[kyc.status]),
            })
          : /* A real state, not an error: nobody has opened one for this customer yet. */
            t('customerKycStageNone')}{' '}
        {kyc && KYC_AWAITING_DECISION.includes(kyc.status) ? (
          <Link href="/customers/kyc-queue" data-kyc-queue-link="">
            {t('customerKycStageQueueLink')}
          </Link>
        ) : null}
        {waits && !canSend ? t('m3KycNotSent') : null}
      </p>
      {error ? <Note tone="warning" role="alert">{error}</Note> : null}
      {waits && canSend ? (
        <div style={fileActionRowStyle}>
          <Button
            size="sm"
            loading={busy}
            data-testid="kyc-send"
            onClick={() => void send()}
          >
            {t('m3KycSend')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
