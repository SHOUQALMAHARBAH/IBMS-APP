'use client';

import Link from 'next/link';
import { useState } from 'react';
import { hasPermission } from '../../lib/auth/permissions';
import { useAuth } from '../../lib/auth/auth-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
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

const rejectionListStyle = {
  margin: '0.3rem 0 0',
  paddingInlineStart: '1.1rem',
} as const;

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
  rejections = [],
  onChanged,
}: {
  customer: Customer;
  kyc: KycQueueRecord | null;
  /**
   * Module 12 leftovers (owner decision 234, question 25) — every file of this customer that
   * was refused, newest first. A refusal, its reason and who refused stay on record for good.
   */
  rejections?: KycQueueRecord[];
  onChanged: () => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const waits = kyc === null || kyc.status === 'DRAFT';
  const canSend =
    hasPermission(user, 'kyc.capture') && customer.ownerUserId === user?.id;

  /*
   * A REFUSED FILE'S WAY BACK. The file that was refused is closed and is never reopened: its
   * status moves only through the workflow, and REJECTED has no way out. The responsible
   * employee corrects the customer's data and sends a NEW file, of which he is the maker — so
   * whoever approves it is still a second person — and the refused one stays, with its reason.
   */
  const refused = kyc !== null && kyc.status === 'REJECTED';

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const file = kyc !== null && !refused ? kyc : await startKyc(customer.id);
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
      {error ? (
        <Note tone="warning" role="alert">
          {error}
        </Note>
      ) : null}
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
      {rejections.length > 0 ? (
        <section
          aria-label={t('m12lKycRejectionsHeading')}
          data-testid="kyc-rejections"
        >
          <strong>{t('m12lKycRejectionsHeading')}</strong>
          <ul style={rejectionListStyle}>
            {rejections.map((row) => (
              <li key={row.id} data-kyc-rejection={row.id}>
                <span data-kyc-rejection-by="">
                  {row.rejectedAt
                    ? row.rejectedByName
                      ? t('m12lKycRejectedLine', {
                          الاسم: row.rejectedByName,
                          التاريخ: formatDate(row.rejectedAt, language),
                        })
                      : t('m12lKycRejectedLineNoName', {
                          التاريخ: formatDate(row.rejectedAt, language),
                        })
                    : t('m12lKycRejectedLineNothing')}
                </span>{' '}
                <span data-kyc-rejection-reason="">
                  {row.rejectionReason
                    ? t('m12lKycRejectedReason', { السبب: row.rejectionReason })
                    : t('m12lKycRejectedNoReason')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {refused ? (
        canSend ? (
          <div data-kyc-resend="">
            <p style={cardIntroStyle}>{t('m12lKycResendHint')}</p>
            <div style={fileActionRowStyle}>
              <Button
                size="sm"
                loading={busy}
                data-testid="kyc-resend"
                onClick={() => void send()}
              >
                {t('m12lKycResend')}
              </Button>
            </div>
          </div>
        ) : (
          <p style={cardIntroStyle} data-kyc-resend-not-yours="">
            {t('m12lKycResendOnlyResponsible')}
          </p>
        )
      ) : null}
    </div>
  );
}
