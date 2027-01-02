'use client';

import { useState } from 'react';
import {
  classifyIncident,
  CONTAINMENT_DESCRIPTION_MIN_LENGTH,
  recordIncidentEradication,
  recordIncidentToldInside,
  type IncidentReport,
  type IncidentToldInside,
} from '../../lib/compliance-risk/incident-api';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDateTimeToMinute, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { ChoiceField, NoteField, useAct } from '../employee/staff-form';
import { ActForm, DetailSection, KeyValue, Note } from '../ui';
import { bnLineStyle, bnStackStyle } from './breach-notices.styles';
import { MomentField } from './moment-field';

// CLOSING STAGE 1 — what PRIV-FRM-06 and PRIV-SOP-09 ask of an incident and its panel did not show.

interface SectionProps {
  incident: IncidentReport;
  canRecord: boolean;
  onSaved: () => Promise<void>;
}

/** The report as the paper has it: who, when, what it touched, and who was told inside the office. */
export function IncidentReportSection({
  incident,
  canRecord,
  onSaved,
}: SectionProps) {
  const { t, language } = useLanguage();
  const { busy, error, run } = useAct('incActionError');
  const [whom, setWhom] = useState<IncidentToldInside | ''>('');
  const [when, setWhen] = useState('');
  const at = (iso: string | null) =>
    iso === null
      ? t('c1pNotRecorded')
      : formatDateTimeToMinute(iso, language);
  const department =
    language === 'AR'
      ? (incident.reporterDepartmentAr ?? incident.reporterDepartment)
      : (incident.reporterDepartment ?? incident.reporterDepartmentAr);
  const notTold = (
    [
      ['OFFICER', incident.officerToldAt, t('c1pIncWhomOfficer')],
      ['TECHNICAL', incident.technicalToldAt, t('c1pIncWhomTechnical')],
    ] as const
  ).filter(([, toldAt]) => toldAt === null);

  return (
    <DetailSection icon="alert" title={t('c1pIncReportHeading')}>
      <div style={bnStackStyle} data-testid={`inc-report-${incident.id}`}>
        <p style={bnLineStyle} dir="auto">
          {incident.description}
        </p>
        <KeyValue
          rows={[
            {
              term: t('c1pIncNumber'),
              value: incident.recordNumber
                ? ltrIsolate(incident.recordNumber)
                : t('c1pNotRecorded'),
            },
            {
              term: t('c1pIncReporter'),
              value: <bdi>{incident.reportedByName ?? t('c1pNotRecorded')}</bdi>,
            },
            {
              term: t('c1pIncDepartment'),
              value: <bdi>{department ?? t('c1pNotRecorded')}</bdi>,
            },
            {
              term: t('c1pIncPhone'),
              value: incident.reporterPhone
                ? ltrIsolate(incident.reporterPhone)
                : t('c1pNotRecorded'),
            },
            { term: t('c1pIncReportedAt'), value: at(incident.reportedAt) },
            {
              term: t('c1pIncOccurredAt'),
              value: incident.occurredAt
                ? at(incident.occurredAt)
                : t('c1pIncNotKnown'),
            },
            ...(incident.impactAssessedAt === null
              ? [
                  {
                    term: t('c1pIncTouched'),
                    value: (
                      <bdi>
                        {incident.dataCategoriesAffected ??
                          t('c1pIncNotKnown')}
                      </bdi>
                    ),
                  },
                  {
                    term: t('incSubjectsEstimateLabel'),
                    value:
                      incident.subjectsAffectedEstimate === null
                        ? t('c1pIncNotKnown')
                        : formatNumber(
                            incident.subjectsAffectedEstimate,
                            language,
                          ),
                  },
                ]
              : []),
            {
              term: t('c1pIncOfficerTold'),
              value: at(incident.officerToldAt),
            },
            {
              term: t('c1pIncTechnicalTold'),
              value: at(incident.technicalToldAt),
            },
          ]}
        />
        {canRecord && notTold.length > 0 && incident.status !== 'CLOSED' ? (
          <ActForm
            labels={{ toldWhom: t('c1pIncWhom'), toldAt: t('c1pIncToldAt') }}
            onValidSubmit={() =>
              void run(async () => {
                if (whom === '') return;
                await recordIncidentToldInside(incident.id, {
                  toldWhom: whom,
                  toldAt: new Date(when).toISOString(),
                });
                setWhom('');
                setWhen('');
                await onSaved();
              })
            }
            submitLabel={t('c1pIncToldSave')}
            busyLabel={t('commonWorking')}
            busy={busy}
            size="sm"
            style={bnStackStyle}
            submitTestId="inc-told-save"
          >
            <ChoiceField
              name="toldWhom"
              label={t('c1pIncWhom')}
              required
              value={whom}
              onChange={setWhom}
              options={notTold.map(([value, , label]) => ({ value, label }))}
              emptyLabel={t('c1pChoose')}
              testId="inc-told-whom"
            />
            <MomentField
              name="toldAt"
              label={t('c1pIncToldAt')}
              required
              value={when}
              onChange={setWhen}
              testId="inc-told-at"
            />
          </ActForm>
        ) : null}
        {error ? <Note tone="warning" role="alert">
            {error}
          </Note> : null}
      </div>
    </DetailSection>
  );
}

/** Step 5, and what the close left behind. Nothing here holds the incident up. */
export function IncidentCauseSection({
  incident,
  canRecord,
  onSaved,
}: SectionProps) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('incActionError');
  const [note, setNote] = useState(incident.eradicationNote ?? '');
  if (incident.status === 'REPORTED') return null;
  return (
    <DetailSection icon="search" title={t('c1pIncCauseHeading')}>
      <div style={bnStackStyle} data-testid={`inc-cause-${incident.id}`}>
        <KeyValue
          rows={[
            {
              term: t('c1pIncEradication'),
              value: <bdi>{incident.eradicationNote ?? t('c1pNotRecorded')}</bdi>,
            },
            ...(incident.status === 'CLOSED'
              ? [
                  {
                    term: t('incRootCauseAria'),
                    value: (
                      <bdi>
                        {incident.rootCauseAnalysis ?? t('c1pNotRecorded')}
                      </bdi>
                    ),
                  },
                  {
                    term: t('c1pIncCorrective'),
                    value: (
                      <bdi>
                        {incident.correctiveActions ?? t('c1pNotRecorded')}
                      </bdi>
                    ),
                  },
                ]
              : []),
          ]}
        />
        {canRecord && incident.status !== 'CLOSED' ? (
          <ActForm
            labels={{ eradicationNote: t('c1pIncEradicationLabel') }}
            onValidSubmit={() =>
              void run(async () => {
                await recordIncidentEradication(incident.id, note.trim());
                await onSaved();
              })
            }
            submitLabel={t(
              incident.eradicationNote === null
                ? 'c1pIncEradicationSave'
                : 'c1pIncEradicationChange',
            )}
            busyLabel={t('commonWorking')}
            busy={busy}
            size="sm"
            style={bnStackStyle}
            submitTestId="inc-eradication-save"
          >
            <NoteField
              name="eradicationNote"
              label={t('c1pIncEradicationLabel')}
              hint={t('c1pIncEradicationHint')}
              required
              minLength={CONTAINMENT_DESCRIPTION_MIN_LENGTH}
              value={note}
              onChange={setNote}
              testId="inc-eradication-note"
            />
          </ActForm>
        ) : null}
        {error ? <Note tone="warning" role="alert">
            {error}
          </Note> : null}
      </div>
    </DetailSection>
  );
}

type Answer = 'MATERIAL' | 'NON_MATERIAL' | 'DOUBT';

/** Step 6. Nobody is sure: it is treated as material, and settled before management co-signs it. */
export function IncidentClassificationSection({
  incident,
  canRecord,
  onSaved,
}: SectionProps) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('incActionError');
  const [answer, setAnswer] = useState<Answer | ''>('');
  const [reason, setReason] = useState('');
  const doubt =
    incident.status === 'CLASSIFIED' &&
    incident.classifiedInDoubt &&
    incident.seniorManagementCoSignUserId === null;
  const asks = canRecord && (incident.status === 'IMPACT_ASSESSED' || doubt);
  if (!asks && !incident.classifiedInDoubt && !incident.classificationReason) {
    return null;
  }
  return (
    <DetailSection icon="check" title={t('incColClassification')}>
      <div
        style={bnStackStyle}
        data-testid={`inc-classification-${incident.id}`}
      >
        {incident.classifiedInDoubt ? (
          <Note tone="warning">{t('c1pIncDoubtStands')}</Note>
        ) : null}
        {incident.classificationReason ? (
          <p style={bnLineStyle}>
            {t('c1pIncLighterBecause')}{' '}
            <bdi>{incident.classificationReason}</bdi>
          </p>
        ) : null}
        {asks ? (
          <ActForm
            labels={{
              classification: t('c1pIncIsItMaterial'),
              reason: t('c1pIncLighterReason'),
            }}
            onValidSubmit={() =>
              void run(async () => {
                if (answer === '') return;
                await classifyIncident(
                  incident.id,
                  answer === 'NON_MATERIAL'
                    ? { classification: answer, reason: reason.trim() }
                    : {
                        classification: 'MATERIAL',
                        ...(answer === 'DOUBT' ? { inDoubt: true } : {}),
                      },
                );
                setAnswer('');
                setReason('');
                await onSaved();
              })
            }
            submitLabel={t('c1pIncClassifySave')}
            busyLabel={t('commonWorking')}
            busy={busy}
            size="sm"
            variant="primary"
            style={bnStackStyle}
            submitTestId="inc-classify-save"
          >
            <ChoiceField
              name="classification"
              label={t('c1pIncIsItMaterial')}
              required
              value={answer}
              onChange={setAnswer}
              options={[
                { value: 'MATERIAL', label: t('incClassMaterial') },
                { value: 'NON_MATERIAL', label: t('incClassNonMaterial') },
                ...(doubt
                  ? []
                  : [{ value: 'DOUBT' as const, label: t('c1pIncNotSure') }]),
              ]}
              emptyLabel={t('c1pChoose')}
              testId="inc-classify-answer"
            />
            {answer === 'NON_MATERIAL' ? (
              <NoteField
                name="reason"
                label={t('c1pIncLighterReason')}
                required
                minLength={CONTAINMENT_DESCRIPTION_MIN_LENGTH}
                value={reason}
                onChange={setReason}
                testId="inc-classify-reason"
              />
            ) : null}
          </ActForm>
        ) : null}
        {error ? <Note tone="warning" role="alert">
            {error}
          </Note> : null}
      </div>
    </DetailSection>
  );
}
