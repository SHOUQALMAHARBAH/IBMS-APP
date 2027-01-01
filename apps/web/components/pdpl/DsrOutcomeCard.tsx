'use client';

import { useState } from 'react';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadDsrCopy,
  fulfilDsr,
  partiallyFulfilDsr,
  rejectDsr,
  type DsrHandling,
  type DsrOutcome,
  type DsrTouched,
} from '../../lib/pdpl/dsr-api';
import { ConfirmedDownloadButton } from '../auth/ConfirmedDownload';
import { Badge, Card, ErrorState, Form, Note } from '../ui';
import {
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  ChoiceField,
  NoteField,
  PanelSubmit,
  TextField,
  useAct,
} from '../employee/staff-form';

const OUTCOME_WORD = {
  DONE: 'drDsrOutcomeDone',
  PARTLY_DONE: 'drDsrOutcomePartly',
  REFUSED: 'drDsrOutcomeRefused',
} satisfies Record<DsrOutcome, TranslationKey>;

const TOUCHED_WORD = {
  COPY_GIVEN: 'drTouchedCopy',
  CUSTOMER_DETAILS: 'drTouchedDetails',
  CUSTOMER_FILE: 'drTouchedFile',
  MARKETING_CONSENT: 'drTouchedMarketing',
  OTHER_CONSENT: 'drTouchedConsent',
} satisfies Record<DsrTouched, TranslationKey>;

/** The api's floor on a written outcome. */
const REASON_MIN = 10;

/** What was decided and why. Written once for each decision and never rewritten. */
export function DsrOutcomeCard({
  request,
  canRecord,
  onRecorded,
}: {
  request: DsrHandling;
  canRecord: boolean;
  onRecorded: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const act = useAct('drDsrActError');
  const [outcome, setOutcome] = useState<DsrOutcome | ''>('');
  const [reason, setReason] = useState('');
  const [kept, setKept] = useState('');
  const [handedOver, setHandedOver] = useState('');
  const open = canRecord && request.status === 'IN_PROGRESS';
  /* OWNER DECISION 242/7 — «a copy of his data» is done once the copy was downloaded, or once it is
     written how it was handed over. An insured person has no file to download here, so for him it
     is always written. The api refuses the rest by name; this only asks for what it will ask. */
  const closesACopy = request.type === 'ACCESS' && outcome === 'DONE';
  const copyTakenAt = request.copy?.takenAt ?? null;
  const hasNoFile = request.customer === null;
  const mustWriteHandOver = closesACopy && (hasNoFile || copyTakenAt === null);

  async function record() {
    const why = reason.trim();
    if (outcome === 'DONE') {
      // Only an erased file is recorded as erased, and nothing holds a file that is gone.
      await fulfilDsr(
        request.id,
        request.type === 'DELETION' ? true : undefined,
        why,
        closesACopy ? handedOver.trim() : undefined,
      );
    } else if (outcome === 'PARTLY_DONE') {
      await partiallyFulfilDsr(request.id, {
        retentionScheduleReference: kept.trim(),
        partialFulfilmentJustification: why,
      });
    } else {
      await rejectDsr(request.id, why);
    }
    await onRecorded();
  }

  const numberInFileName = request.customer?.customerNumber ?? '';

  return (
    <Card data-testid="dsr-outcome">
      <div style={cfStackStyle}>
        <h2 style={cfHeadingStyle}>{t('drDsrOutcomeHeading')}</h2>
        {request.outcomes.length === 0 ? (
          <p style={cfQuietStyle} data-testid="dsr-outcome-none">
            {t('drDsrOutcomeNone')}
          </p>
        ) : (
          <ul style={cfListStyle}>
            {request.outcomes.map((row) => (
              <li
                key={row.recordedAt}
                style={cfTightStackStyle}
                data-dsr-outcome={row.outcome}
              >
                <div style={cfRowStyle}>
                  <Badge
                    tone={row.outcome === 'REFUSED' ? 'neutral' : 'success'}
                  >
                    {t(OUTCOME_WORD[row.outcome])}
                  </Badge>
                  <span style={cfQuietStyle}>
                    {t('drDsrOutcomeBy', {
                      الاسم: row.recordedByName ?? t('commonNameNotResolved'),
                      التاريخ: formatDate(row.recordedAt, language),
                    })}
                  </span>
                </div>
                <p style={cfLineStyle} dir="auto">
                  {row.reason}
                </p>
                {row.touched.length > 0 ? (
                  <p style={cfQuietStyle}>
                    {row.touched.map((k) => t(TOUCHED_WORD[k])).join(' · ')}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {request.outcomes.length > 0 && request.status !== 'CLOSED' ? (
          <Note tone="info" data-testid="dsr-outcome-next">
            {t('drDsrOutcomeSaved')}
          </Note>
        ) : null}
        {open ? (
          <Form
            labels={{
              outcome: t('drDsrOutcomeHeading'),
              reason: t('drDsrOutcomeReason'),
              kept: t('drDsrOutcomeKept'),
              handedOver: t('m18bDsrCopyHowHandedOver'),
            }}
            onValidSubmit={() => void act.run(record)}
            style={cfStackStyle}
            data-testid="dsr-outcome-form"
          >
            {act.error ? <ErrorState title={act.error} /> : null}
            <ChoiceField
              label={t('drDsrOutcomeHeading')}
              name="outcome"
              required
              value={outcome}
              onChange={setOutcome}
              emptyLabel={t('drDsrOutcomeChoose')}
              options={(['DONE', 'PARTLY_DONE', 'REFUSED'] as const).map(
                (value) => ({ value, label: t(OUTCOME_WORD[value]) }),
              )}
              testId="dsr-outcome-choice"
            />
            {outcome === 'PARTLY_DONE' ? (
              <TextField
                label={t('drDsrOutcomeKept')}
                hint={t('drDsrOutcomeKeptHint')}
                name="kept"
                required
                maxLength={200}
                value={kept}
                onChange={setKept}
                testId="dsr-outcome-kept"
              />
            ) : null}
            {closesACopy ? (
              <div style={cfTightStackStyle} data-dsr-copy-state="">
                {hasNoFile ? (
                  <Note tone="info" data-testid="dsr-outcome-copy-insured">
                    {t(
                      request.otherSubject
                        ? 'c1pDsrOtherCopy'
                        : 'm18bDsrCopyInsuredNote',
                    )}
                  </Note>
                ) : copyTakenAt !== null ? (
                  <Note tone="info" data-testid="dsr-outcome-copy-taken">
                    {t('drDsrCopyTaken', {
                      التاريخ: formatDate(copyTakenAt, language),
                    })}
                  </Note>
                ) : (
                  <Note tone="warning" data-testid="dsr-outcome-copy-missing">
                    {t('m18bDsrCopyNotDownloaded')}
                  </Note>
                )}
                {!hasNoFile &&
                copyTakenAt === null &&
                request.identityVerified ? (
                  <div>
                    <ConfirmedDownloadButton
                      label={t('drDsrCopyDownload')}
                      testId="dsr-outcome-copy-download"
                      fetchFile={() => downloadDsrCopy(request.id)}
                      // The name of a saved FILE, not a drawn sentence: no isolate mark goes in it.
                      fileName={t('drDsrCopyFileName', {
                        الرقم: numberInFileName,
                      })}
                      after={onRecorded}
                    />
                  </div>
                ) : null}
                {mustWriteHandOver ? (
                  <NoteField
                    label={t('m18bDsrCopyHowHandedOver')}
                    hint={t('m18bDsrCopyHowHandedOverHint')}
                    name="handedOver"
                    required
                    minLength={REASON_MIN}
                    value={handedOver}
                    onChange={setHandedOver}
                    testId="dsr-outcome-copy-handed-over"
                  />
                ) : null}
              </div>
            ) : null}
            <NoteField
              label={t('drDsrOutcomeReason')}
              hint={t('drDsrOutcomeReasonHint')}
              name="reason"
              required
              minLength={REASON_MIN}
              value={reason}
              onChange={setReason}
              testId="dsr-outcome-reason"
            />
            <PanelSubmit
              label={t('drDsrOutcomeSave')}
              busy={act.busy}
              testId="dsr-outcome-save"
            />
          </Form>
        ) : null}
      </div>
    </Card>
  );
}
