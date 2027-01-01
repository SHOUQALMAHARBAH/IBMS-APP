'use client';

/**
 * A CONSENT RECORD'S ACTS — lifted out of `app/(app)/consent/page.tsx` when that screen moved onto
 * `ListPage` in message 70 §5.
 *
 * Two controls behind one condition, and `Pipeline` takes a row's action as a VALUE. ⚠️ The pair
 * is the two-step withdrawal the PDPL SLA is measured against — a REQUEST starts the statutory
 * clock and a CONFIRMATION stops it — so they are deliberately two presses and not one.
 */

import { Button } from '../ui/Button';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  downloadConsentSignedPaper,
  type ConsentRecord,
} from '../../lib/pdpl/consent-api';
import { OperationPaperButton } from '../operation-form/OperationPaperPanel';
import { OpenPaperButton } from '../regulatory-returns/shared';
import type { ConsentAct } from './ConsentWithdrawal';
import { consentActionRowStyle } from './consent.styles';

export function ConsentRowActions({
  record,
  canManage,
  busyId,
  onRequestWithdrawal,
  onAct,
}: {
  record: ConsentRecord;
  canManage: boolean;
  busyId: string | null;
  onRequestWithdrawal: (id: string) => void;
  onAct: (act: ConsentAct) => void;
}) {
  const { t } = useLanguage();

  /* ⛔ A withdrawn or never-granted consent has nothing to withdraw, and a reader without
     `consent.manage` may not act at all — so the cell says so with the declared em dash rather
     than drawing two controls whose press can only fail. */
  /* OWNER DECISION 242/4 — a consent whose signed paper the office holds says so here, on every
     list, and opens it. It outlives a withdrawal: the paper is the proof of what was agreed. One
     an erasure emptied is said to be erased, with nothing to open. */
  const signedCopy =
    canManage && record.hasSignedPaper ? (
      <OpenPaperButton
        label={t('m18bConsentSignedPaperOpen')}
        fileName={null}
        fallbackName={t('m18bConsentSignedPaperFile')}
        fetchPaper={() => downloadConsentSignedPaper(record.id)}
        testId={`consent-signed-paper-open-${record.id}`}
      />
    ) : record.signedPaperErased ? (
      <span data-testid={`consent-signed-paper-erased-${record.id}`}>
        {t('m18bConsentSignedPaperErased')}
      </span>
    ) : null;
  /* The office's own paper of this consent, or of its withdrawal, filled from the record. */
  const signedPaper =
    canManage && !record.signedPaperErased ? (
      <>
        {signedCopy}
        <OperationPaperButton
          operation={record.withdrawnAt ? 'CONSENT_WITHDRAWAL' : 'CONSENT'}
          recordId={record.id}
          address="/consent"
          size="sm"
        />
      </>
    ) : (
      signedCopy
    );

  if (canManage && record.withdrawnAt && !record.withdrawalToldOn) {
    return (
      <span style={consentActionRowStyle}>
        {signedPaper}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onAct({ kind: 'told', record })}
          data-testid={`consent-told-${record.id}`}
        >
          {t('c1pConsentToldOpen')}
        </Button>
      </span>
    );
  }
  if (!canManage || !record.isActive) {
    return signedPaper ? (
      <span style={consentActionRowStyle}>{signedPaper}</span>
    ) : (
      <>{t('commonEmptyField')}</>
    );
  }

  return (
    <span style={consentActionRowStyle}>
      {signedPaper}
      {record.withdrawalRequestedAt ? null : (
        <Button
          variant="secondary"
          size="sm"
          disabled={busyId === record.id}
          onClick={() => onRequestWithdrawal(record.id)}
        >
          {t('consRequestWithdrawal')}
        </Button>
      )}
      <Button
        variant="secondary"
        size="sm"
        disabled={busyId === record.id}
        onClick={() => onAct({ kind: 'withdraw', record })}
      >
        {t('consConfirmWithdrawal')}
      </Button>
    </span>
  );
}
