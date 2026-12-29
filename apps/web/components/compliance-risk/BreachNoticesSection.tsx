'use client';

import { useState, type ReactNode } from 'react';
import {
  answerIncidentSeriousHarm,
  INCIDENT_NOTICE_PARTIES,
  recordIncidentDiscovery,
  recordIncidentNotice,
  type BreachClock,
  type BreachClockStanding,
  type IncidentNoticeParty,
  type IncidentReport,
} from '../../lib/compliance-risk/incident-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDateTimeToMinute, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  ActForm,
  Badge,
  DetailSection,
  Field,
  Note,
  Select,
  TextArea,
  TextInput,
  type BadgeTone,
} from '../ui';
import {
  bnClocksStyle,
  bnClockStyle,
  bnHeadingStyle,
  bnLineStyle,
  bnPartStyle,
  bnStackStyle,
  bnTextStyle,
} from './breach-notices.styles';

/**
 * MODULE 11 item 10 — the two notices of a breach, in the order the officer meets them: when it was
 * discovered, whether serious harm is likely, how long is left to tell each party, and what was
 * already told.
 *
 * Every time here is counted by the api from the legal-values register. Lateness is said and never
 * stops a notice from being recorded.
 */

/** Total over the parties: a new one is a compile error here, never a code on the screen. */
export const NOTICE_PARTY_LABEL_KEY: Record<
  IncidentNoticeParty,
  TranslationKey
> = {
  PEOPLE_CONCERNED: 'm11dPartyPeople',
  DATA_PROTECTION_UNIT: 'incRegulatorDataProtectionUnit',
  CBJ: 'incRegulatorCbj',
  NCSC: 'incRegulatorNcsc',
};

const STANDING: Record<
  BreachClockStanding,
  { labelKey: TranslationKey; tone: BadgeTone }
> = {
  NOT_COUNTED: { labelKey: 'm11dStandingNotCounted', tone: 'neutral' },
  OPEN: { labelKey: 'm11dStandingOpen', tone: 'warning' },
  OVERDUE: { labelKey: 'm11dStandingOverdue', tone: 'danger' },
  GIVEN_IN_TIME: { labelKey: 'm11dStandingInTime', tone: 'success' },
  GIVEN_LATE: { labelKey: 'm11dStandingLate', tone: 'danger' },
};

export function BreachClockBadge({ clock }: { clock: BreachClock }) {
  const { t } = useLanguage();
  const { labelKey, tone } = STANDING[clock.standing];
  return <Badge tone={tone}>{t(labelKey)}</Badge>;
}

/** What is typed for one incident and not saved yet. The page keeps it, so closing the panel does not. */
export interface BreachDraft {
  discoveredAt: string;
  likely: '' | 'yes' | 'no';
  reason: string;
  party: '' | IncidentNoticeParty;
  givenAt: string;
  channel: string;
  text: string;
}
export const EMPTY_BREACH_DRAFT: BreachDraft = {
  discoveredAt: '',
  likely: '',
  reason: '',
  party: '',
  givenAt: '',
  channel: '',
  text: '',
};

export function BreachNoticesSection({
  incident,
  canRecord,
  draft,
  onDraft,
  onSaved,
  regulatorsTold,
}: {
  incident: IncidentReport;
  canRecord: boolean;
  draft: BreachDraft;
  onDraft: (next: Partial<BreachDraft>) => void;
  onSaved: () => Promise<void>;
  /** The regulators told, by name. An old incident may name one that is no longer chosen. */
  regulatorsTold: readonly ReactNode[];
}) {
  const { t, language } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const at = (iso: string) => formatDateTimeToMinute(iso, language);
  const { breachClocks: clocks } = incident;

  async function save(
    act: () => Promise<unknown>,
    cleared: Partial<BreachDraft>,
  ) {
    setBusy(true);
    setError(null);
    try {
      await act();
      onDraft(cleared);
      await onSaved();
    } catch (err) {
      setError(actionErrorText(err, t, 'm11dDpiaActError'));
    } finally {
      setBusy(false);
    }
  }

  const discovery = (
    <div style={bnStackStyle}>
      {incident.discoveredAt ? (
        <p style={bnLineStyle} data-testid={`breach-discovered-${incident.id}`}>
          {t('m11dDiscoveredAt')} {at(incident.discoveredAt)}
        </p>
      ) : (
        <Note tone="warning" data-testid={`breach-no-discovery-${incident.id}`}>
          {t('m11dNoDiscovery')}
        </Note>
      )}
      {!incident.discoveredAt && canRecord ? (
        <ActForm
          labels={{ discoveredAt: t('m11dDiscoveredAtLabel') }}
          onValidSubmit={() =>
            void save(
              () =>
                recordIncidentDiscovery(
                  incident.id,
                  new Date(draft.discoveredAt).toISOString(),
                ),
              { discoveredAt: '' },
            )
          }
          submitLabel={t('m11dDiscoverySave')}
          busyLabel={t('commonWorking')}
          busy={busy}
          size="sm"
          style={bnStackStyle}
          submitTestId="breach-discovery-save"
        >
          <Field
            label={t('m11dDiscoveredAtLabel')}
            name="discoveredAt"
            hint={t('m11dDiscoveredAtHint')}
            required
          >
            {(p) => (
              <TextInput
                {...p}
                name="discoveredAt"
                type="datetime-local"
                required
                value={draft.discoveredAt}
                onChange={(e) => onDraft({ discoveredAt: e.target.value })}
                data-testid="breach-discovery-at"
              />
            )}
          </Field>
        </ActForm>
      ) : null}
    </div>
  );

  const answered = incident.seriousHarmLikely !== null;
  const harm = (
    <div style={bnPartStyle}>
      <h4 style={bnHeadingStyle}>{t('m11dHarmQuestion')}</h4>
      <div data-testid={`breach-harm-${incident.id}`}>
        <p style={bnLineStyle}>
          {t(
            incident.seriousHarmLikely === null
              ? 'm11dHarmUnanswered'
              : incident.seriousHarmLikely
                ? 'm11dHarmYes'
                : 'm11dHarmNo',
          )}
        </p>
        {incident.seriousHarmReason ? (
          <p style={bnTextStyle} dir="auto">
            {incident.seriousHarmReason}
          </p>
        ) : null}
      </div>
      {canRecord ? (
        <ActForm
          labels={{
            likely: t('m11dHarmQuestion'),
            harmReason: t('m11dHarmReason'),
          }}
          onValidSubmit={() =>
            void save(
              () =>
                answerIncidentSeriousHarm(incident.id, {
                  likely: draft.likely === 'yes',
                  reason: draft.reason.trim(),
                }),
              { likely: '', reason: '' },
            )
          }
          submitLabel={t(answered ? 'm11dHarmChange' : 'm11dHarmSave')}
          busyLabel={t('commonWorking')}
          busy={busy}
          size="sm"
          style={bnStackStyle}
          submitTestId="breach-harm-save"
        >
          <Field label={t('m11dHarmQuestion')} name="likely" required>
            {(p) => (
              <Select
                {...p}
                name="likely"
                required
                value={draft.likely}
                onChange={(e) =>
                  onDraft({ likely: e.target.value as BreachDraft['likely'] })
                }
                data-testid="breach-harm-likely"
              >
                <option value="">{t('m11dHarmChoose')}</option>
                <option value="yes">{t('m11dHarmYes')}</option>
                <option value="no">{t('m11dHarmNo')}</option>
              </Select>
            )}
          </Field>
          <Field
            label={t('m11dHarmReason')}
            name="harmReason"
            hint={t('m11dHarmReasonHint')}
            required
          >
            {(p) => (
              <TextArea
                {...p}
                name="harmReason"
                dir="auto"
                rows={2}
                required
                minLength={10}
                maxLength={2000}
                value={draft.reason}
                onChange={(e) => onDraft({ reason: e.target.value })}
                data-testid="breach-harm-reason"
              />
            )}
          </Field>
        </ActForm>
      ) : null}
    </div>
  );

  const clockLine = (
    key: 'people' | 'unit',
    label: string,
    clock: BreachClock,
  ) => (
    <li key={key} data-breach-clock={key} data-standing={clock.standing}>
      <div style={bnClockStyle}>
        <strong>{label}</strong>
        <BreachClockBadge clock={clock} />
      </div>
      <p style={bnLineStyle}>
        {clock.hours === null
          ? incident.discoveredAt
            ? t('m11dClockNoHours')
            : null
          : clock.dueAt
            ? t('m11dClockDue', {
                hours: formatNumber(clock.hours, language),
                at: at(clock.dueAt),
              })
            : t('m11dClockWithin', {
                hours: formatNumber(clock.hours, language),
              })}
      </p>
      {clock.givenAt ? (
        <p style={bnLineStyle}>
          {t('m11dClockGivenAt', { at: at(clock.givenAt) })}
        </p>
      ) : null}
    </li>
  );

  return (
    <DetailSection
      icon="clock"
      title={t('m11dBreachHeading')}
      data-testid={`breach-${incident.id}`}
      data-breach-state={clocks.state}
    >
      <div style={bnStackStyle}>
        {error ? (
          <Note tone="warning" role="alert" data-testid="breach-error">
            {error}
          </Note>
        ) : null}
        {discovery}
        {harm}
        <div style={bnPartStyle}>
          {clocks.state === 'WAITING_FOR_ANSWER' ? (
            <Note tone="info">{t('m11dHarmWaiting')}</Note>
          ) : clocks.state === 'NOT_LIKELY' ? (
            <Note tone="neutral">{t('m11dHarmNotLikely')}</Note>
          ) : null}
          <ul style={bnClocksStyle}>
            {clockLine('people', t('m11dClockPeople'), clocks.people)}
            {clockLine('unit', t('m11dClockUnit'), clocks.unit)}
          </ul>
          <p style={bnTextStyle}>{t('m11dClockSource')}</p>
        </div>
        <div style={bnPartStyle} data-testid={`breach-notices-${incident.id}`}>
          <h4 style={bnHeadingStyle}>{t('m11dNoticesHeading')}</h4>
          {incident.notices.length === 0 ? (
            <p style={bnLineStyle}>{t('m11dNoticesNone')}</p>
          ) : (
            <ul style={bnClocksStyle}>
              {incident.notices.map((n) => (
                <li key={n.id} data-breach-notice={n.party}>
                  <p style={bnLineStyle}>
                    <strong>{t(NOTICE_PARTY_LABEL_KEY[n.party])}</strong>
                    {' — '}
                    {at(n.givenAt)}
                    {' — '}
                    <bdi>{n.channel}</bdi>
                  </p>
                  <p style={bnTextStyle} dir="auto">
                    {n.text}
                  </p>
                  <p style={bnTextStyle}>
                    {n.recordedByName
                      ? t('m11dNoticeRecordedBy', {
                          name: n.recordedByName,
                          at: at(n.recordedAt),
                        })
                      : t('m11dNoticeRecordedByUnknown', {
                          at: at(n.recordedAt),
                        })}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <div data-testid={`breach-regulators-${incident.id}`}>
            <p style={bnTextStyle}>
              {t(
                regulatorsTold.length === 0
                  ? 'm11dRegulatorsNone'
                  : 'm11dRegulatorsTold',
              )}
            </p>
            {regulatorsTold.length === 0 ? null : <ul>{regulatorsTold}</ul>}
          </div>
          {canRecord ? (
            <ActForm
              labels={{
                party: t('m11dNoticeParty'),
                givenAt: t('m11dNoticeGivenAt'),
                channel: t('m11dNoticeChannel'),
                noticeText: t('m11dNoticeText'),
              }}
              onValidSubmit={() => {
                if (draft.party === '') return;
                const { party } = draft;
                void save(
                  () =>
                    recordIncidentNotice(incident.id, {
                      party,
                      givenAt: new Date(draft.givenAt).toISOString(),
                      channel: draft.channel.trim(),
                      text: draft.text.trim(),
                    }),
                  { party: '', givenAt: '', channel: '', text: '' },
                );
              }}
              submitLabel={t('m11dNoticeSave')}
              busyLabel={t('commonWorking')}
              busy={busy}
              variant="primary"
              size="sm"
              style={bnStackStyle}
              submitTestId="breach-notice-save"
            >
              <p style={bnTextStyle}>{t('m11dNoticesOnlyRecorded')}</p>
              <Field label={t('m11dNoticeParty')} name="party" required>
                {(p) => (
                  <Select
                    {...p}
                    name="party"
                    required
                    value={draft.party}
                    onChange={(e) =>
                      onDraft({ party: e.target.value as BreachDraft['party'] })
                    }
                    data-testid="breach-notice-party"
                  >
                    <option value="">{t('m11dNoticePartyChoose')}</option>
                    {INCIDENT_NOTICE_PARTIES.map((party) => (
                      <option key={party} value={party}>
                        {t(NOTICE_PARTY_LABEL_KEY[party])}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={t('m11dNoticeGivenAt')} name="givenAt" required>
                {(p) => (
                  <TextInput
                    {...p}
                    name="givenAt"
                    type="datetime-local"
                    required
                    value={draft.givenAt}
                    onChange={(e) => onDraft({ givenAt: e.target.value })}
                    data-testid="breach-notice-at"
                  />
                )}
              </Field>
              <Field
                label={t('m11dNoticeChannel')}
                name="channel"
                hint={t('m11dNoticeChannelHint')}
                required
              >
                {(p) => (
                  <TextInput
                    {...p}
                    name="channel"
                    dir="auto"
                    required
                    maxLength={200}
                    value={draft.channel}
                    onChange={(e) => onDraft({ channel: e.target.value })}
                    data-testid="breach-notice-channel"
                  />
                )}
              </Field>
              <Field
                label={t('m11dNoticeText')}
                name="noticeText"
                hint={t('m11dNoticeTextHint')}
                required
              >
                {(p) => (
                  <TextArea
                    {...p}
                    name="noticeText"
                    dir="auto"
                    rows={4}
                    required
                    maxLength={8000}
                    value={draft.text}
                    onChange={(e) => onDraft({ text: e.target.value })}
                    data-testid="breach-notice-text"
                  />
                )}
              </Field>
            </ActForm>
          ) : null}
        </div>
      </div>
    </DetailSection>
  );
}
