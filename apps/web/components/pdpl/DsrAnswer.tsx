'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadDsrCopy,
  withdrawDsrConsent,
  type DsrHandling,
  type DsrType,
} from '../../lib/pdpl/dsr-api';
import { ConfirmedDownloadButton } from '../auth/ConfirmedDownload';
import { Card, ConfirmButton, ErrorState, Note } from '../ui';
import {
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { useAct } from '../employee/staff-form';

/** What the system can do today about the thing that was asked. One card for each kind of request. */
export function DsrAnswer({
  request,
  onChanged,
}: {
  request: DsrHandling;
  onChanged: () => Promise<void>;
}) {
  const { t } = useLanguage();
  if (request.otherSubject) {
    return (
      <AnswerCard heading="c1pDsrOtherHeading" testId="dsr-other-subject">
        <p style={cfLineStyle}>{t('c1pDsrOtherHow')}</p>
      </AnswerCard>
    );
  }
  switch (request.type) {
    case 'ACCESS':
      return <CopyCard request={request} onChanged={onChanged} />;
    case 'CORRECTION':
      return <CorrectionCard request={request} />;
    case 'DELETION':
      return <ErasureCard request={request} />;
    default:
      return <ConsentsCard request={request} onChanged={onChanged} />;
  }
}

function AnswerCard({
  heading,
  testId,
  children,
}: {
  heading: TranslationKey;
  testId: string;
  children: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <Card data-testid={testId}>
      <div style={cfStackStyle}>
        <h2 style={cfHeadingStyle}>{t(heading)}</h2>
        {children}
      </div>
    </Card>
  );
}

function CopyCard({
  request,
  onChanged,
}: {
  request: DsrHandling;
  onChanged: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  // OWNER DECISION 242/7 — how the copy was handed over, kept with the request it closed.
  const handedOver = request.copy?.handedOverNote ? (
    <Note tone="info" data-testid="dsr-copy-handed-over">
      <span dir="auto">
        {t('m18bDsrCopyHandedOver', { النص: request.copy.handedOverNote })}
      </span>
    </Note>
  ) : null;
  if (!request.customer) {
    return (
      <AnswerCard heading="drDsrCopyHeading" testId="dsr-copy">
        <p style={cfLineStyle}>{t('drDsrCopyInsured')}</p>
        {handedOver}
      </AnswerCard>
    );
  }
  const { customerNumber } = request.customer;
  return (
    <AnswerCard heading="drDsrCopyHeading" testId="dsr-copy">
      <p style={cfLineStyle}>{t('drDsrCopyWhat')}</p>
      <p style={cfQuietStyle} data-testid="dsr-copy-sections">
        {request.copy?.sections.join(' · ')}
      </p>
      {request.identityVerified ? (
        <div>
          <ConfirmedDownloadButton
            label={t('drDsrCopyDownload')}
            testId="dsr-copy-download"
            fetchFile={() => downloadDsrCopy(request.id)}
            fileName={t('drDsrCopyFileName', { الرقم: customerNumber })}
            after={onChanged}
          />
        </div>
      ) : (
        <p style={cfLineStyle}>{t('drDsrCopyAfterIdentity')}</p>
      )}
      {request.copy?.takenAt ? (
        <Note tone="info" data-testid="dsr-copy-taken">
          {t('drDsrCopyTaken', {
            التاريخ: formatDate(request.copy.takenAt, language),
          })}
        </Note>
      ) : null}
      {handedOver}
      <p style={cfQuietStyle}>{t('drDsrCopyGive')}</p>
    </AnswerCard>
  );
}

function CorrectionCard({ request }: { request: DsrHandling }) {
  const { t, language } = useLanguage();
  return (
    <AnswerCard heading="drDsrCorrectHeading" testId="dsr-correction">
      <p style={cfLineStyle}>{t('drDsrCorrectHow')}</p>
      <p style={cfLineStyle} data-testid="dsr-corrections-count">
        {t('drDsrCorrectCount', {
          العدد: formatNumber(request.correctionsRecorded ?? 0, language),
        })}
      </p>
      {request.customer && !request.customer.erased ? (
        <Link
          href={`/customers/${request.customer.id}`}
          data-testid="dsr-open-customer"
        >
          {t('drDsrCorrectOpen')}
        </Link>
      ) : null}
    </AnswerCard>
  );
}

const ERASURE_ANSWER = {
  NOT_DUE: 'drDsrEraseNotDue',
  DUE: 'drDsrEraseDue',
  COURT_HOLD: 'drDsrEraseHold',
  ERASED: 'drDsrEraseDone',
} satisfies Record<
  NonNullable<DsrHandling['erasure']>['answer'],
  TranslationKey
>;

function ErasureCard({ request }: { request: DsrHandling }) {
  const { t, language } = useLanguage();
  const { erasure } = request;
  return (
    <AnswerCard heading="drDsrEraseHeading" testId="dsr-erasure">
      {erasure ? (
        <>
          <p style={cfLineStyle}>
            {t('drDsrEraseLaw', {
              السنوات: formatNumber(erasure.keptYears, language),
            })}
          </p>
          <Note tone="info" data-erasure-answer={erasure.answer}>
            {t(ERASURE_ANSWER[erasure.answer])}
          </Note>
          {erasure.answer === 'DUE' ? (
            <Link href="/retention-disposal">{t('drDsrEraseOpenPage')}</Link>
          ) : null}
        </>
      ) : (
        <p style={cfLineStyle}>{t('drDsrEraseInsured')}</p>
      )}
    </AnswerCard>
  );
}

const CONSENT_WORDS: Partial<
  Record<DsrType, { heading: TranslationKey; how: TranslationKey }>
> = {
  OBJECTION: { heading: 'drDsrObjectHeading', how: 'drDsrObjectHow' },
  RESTRICTION: { heading: 'drDsrHideHeading', how: 'drDsrHideHow' },
};

function ConsentsCard({
  request,
  onChanged,
}: {
  request: DsrHandling;
  onChanged: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const act = useAct('drDsrActError');
  const words = CONSENT_WORDS[request.type] ?? {
    heading: 'drDsrWithdrawHeading' as const,
    how: 'drDsrWithdrawHow' as const,
  };
  const consents = request.consents ?? [];
  // An objection and a hiding are answered by the marketing consent alone.
  const mayTakeBack = (isMarketing: boolean) =>
    request.status === 'IN_PROGRESS' &&
    (request.type === 'CONSENT_WITHDRAWAL' || isMarketing);

  return (
    <AnswerCard heading={words.heading} testId="dsr-consents">
      <p style={cfLineStyle}>{t(words.how)}</p>
      {act.error ? <ErrorState title={act.error} /> : null}
      {consents.length === 0 ? (
        <p style={cfQuietStyle} data-testid="dsr-consents-none">
          {t('drDsrConsentNone')}
        </p>
      ) : (
        <ul style={cfListStyle}>
          {consents.map((consent) => {
            const purpose = t(ENUM_LABEL.ConsentPurpose[consent.purpose]);
            return (
              <li
                key={consent.id}
                style={cfListRowStyle}
                data-dsr-consent={consent.id}
                data-stands={consent.stands ? 'true' : 'false'}
              >
                <span>
                  {purpose}
                  {' — '}
                  {consent.withdrawnAt
                    ? t('drDsrConsentWithdrawn', {
                        التاريخ: formatDate(consent.withdrawnAt, language),
                      })
                    : consent.grantedAt
                      ? t('drDsrConsentStands', {
                          التاريخ: formatDate(consent.grantedAt, language),
                        })
                      : t('drDsrConsentRefused')}
                </span>
                {consent.stands && mayTakeBack(consent.isMarketing) ? (
                  <ConfirmButton
                    size="sm"
                    variant="secondary"
                    tone="primary"
                    triggerLabel={t('drDsrConsentTakeBack')}
                    heading={t(words.heading)}
                    body={t('drDsrConsentTakeBackBody', { الموافقة: purpose })}
                    confirmLabel={t('drDsrConsentTakeBack')}
                    cancelLabel={t('commonCancel')}
                    onConfirm={() =>
                      act.run(async () => {
                        await withdrawDsrConsent(request.id, consent.id);
                        await onChanged();
                      })
                    }
                    testId={`dsr-consent-withdraw-${consent.id}`}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </AnswerCard>
  );
}
