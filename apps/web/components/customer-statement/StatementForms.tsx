'use client';

import { useEffect, useState } from 'react';

import {
  getStatementSchedule,
  prepareStatement,
  recordEmailConsent,
  recordHandOver,
  saveStatementSchedule,
  withdrawEmailConsent,
  type ConsentTakenBy,
  type HandOverChannel,
  type StatementEvery,
  type StatementSchedule,
} from '../../lib/customer-statement/statement-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { CheckRow } from '../employee/staff-form';
import { financeFormStyle } from '../finance/invoice.styles';
import { ActForm, DateField, Field, Note, Select, SkeletonList } from '../ui';
import { EntitySearch } from '../ui/EntitySearch';
import { todayForDateInput } from '../ui/Field';

/** Items 2 and 6 — whose, over which days, and whether he asked for large type. */
export function NewStatementForm({
  customerId,
  onPrepared,
}: {
  customerId?: string;
  onPrepared: (id: string) => void;
}) {
  const { t } = useLanguage();
  const today = todayForDateInput();
  const [customer, setCustomer] = useState(customerId ?? '');
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`);
  const [to, setTo] = useState(today);
  const [large, setLarge] = useState(false);
  const [busy, setBusy] = useState(false);
  const labels = {
    customerId: t('m17StColCustomer'),
    from: t('m17StFrom'),
    to: t('m17StTo'),
  };
  const errors = useFieldErrors(labels);

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      const { id } = await prepareStatement({
        customerId: customer,
        from,
        to,
        largeType: large,
      });
      onPrepared(id);
    } catch (err) {
      errors.capture(err, 'm17StPrepareError');
      setBusy(false);
    }
  }

  return (
    <ActForm
      labels={labels}
      serverError={errors.fieldError}
      onValidSubmit={save}
      submitLabel={t('m17StPrepare')}
      busyLabel={t('commonWorking')}
      busy={busy}
      variant="primary"
      style={financeFormStyle}
      submitTestId="statement-prepare"
    >
      <Refused>{errors.banner}</Refused>
      <EntitySearch
        kind="customer"
        name="customerId"
        value={customer}
        onChange={setCustomer}
        label={labels.customerId}
        required
      />
      <DateField
        label={labels.from}
        name="from"
        required
        notFuture
        value={from}
        onChange={setFrom}
        error={errors.fieldError('from')}
        testId="statement-from"
      />
      <DateField
        label={labels.to}
        name="to"
        required
        notFuture
        value={to}
        onChange={setTo}
        error={errors.fieldError('to')}
        testId="statement-to"
      />
      <CheckRow
        checked={large}
        onChange={setLarge}
        name="largeType"
        testId="statement-large-type"
      >
        {t('m17StLargeType')}
      </CheckRow>
    </ActForm>
  );
}

function Refused({ children }: { children: string | null }) {
  return children ? (
    <Note tone="warning" role="alert" data-testid="statement-refusal">
      {children}
    </Note>
  ) : null;
}

const HAND_OVER: readonly (readonly [HandOverChannel, TranslationKey])[] = [
  ['IN_PERSON', 'm17MsChInPerson'],
  ['LETTER', 'm17MsChLetter'],
  ['EMAIL', 'm17StHandedByEmail'],
];
export const CONSENT_TAKEN: Readonly<Record<ConsentTakenBy, TranslationKey>> = {
  IN_PERSON: 'm17EmInPerson',
  PHONE: 'm17EmPhone',
  SIGNED_FORM: 'm17EmSignedForm',
};

/** Item 4 — how and when the paper reached him, where the system did not send it. */
export function HandOverForm({
  statementId,
  preparedOn,
  onDone,
}: {
  statementId: string;
  preparedOn: string;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [handedOn, setHandedOn] = useState(todayForDateInput());
  const [channel, setChannel] = useState<HandOverChannel | ''>('');
  const [busy, setBusy] = useState(false);
  const labels = { handedOn: t('m17StHandedOn'), channel: t('m17StHandedHow') };
  const errors = useFieldErrors(labels);

  async function save() {
    if (channel === '') return;
    setBusy(true);
    errors.clear();
    try {
      await recordHandOver(statementId, { handedOn, channel });
      await onDone();
    } catch (err) {
      errors.capture(err, 'm17StSaveError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ActForm
      labels={labels}
      serverError={errors.fieldError}
      onValidSubmit={save}
      submitLabel={t('m17StHandOverSave')}
      busyLabel={t('commonWorking')}
      busy={busy}
      variant="primary"
      style={financeFormStyle}
      submitTestId="statement-hand-over-save"
    >
      <Refused>{errors.banner}</Refused>
      <Field label={labels.channel} name="channel" required>
        {(fp) => (
          <Select
            {...fp}
            name="channel"
            required
            value={channel}
            onChange={(e) => setChannel(e.target.value as HandOverChannel)}
            data-testid="statement-hand-over-channel"
          >
            <option value="">{t('m10ChooseOne')}</option>
            {HAND_OVER.map(([value, label]) => (
              <option key={value} value={value}>
                {t(label)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <DateField
        label={labels.handedOn}
        name="handedOn"
        required
        notFuture
        min={preparedOn}
        value={handedOn}
        onChange={setHandedOn}
        error={errors.fieldError('handedOn')}
        testId="statement-hand-over-day"
      />
    </ActForm>
  );
}

/** Item 4 — his consent to receive e-mail, or the day he took it back. */
export function ConsentForm({
  customerId,
  inForce,
  onDone,
}: {
  customerId: string;
  /** He agreed already: the form records that he took it back. */
  inForce: boolean;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [day, setDay] = useState(todayForDateInput());
  const [takenBy, setTakenBy] = useState<ConsentTakenBy | ''>('');
  const [busy, setBusy] = useState(false);
  const field = inForce ? 'withdrawnOn' : 'givenOn';
  const labels = {
    [field]: t(inForce ? 'm17EmWithdrawnOn' : 'm17EmGivenOn'),
    takenBy: t('m17EmHow'),
  };
  const errors = useFieldErrors(labels);

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      if (inForce) await withdrawEmailConsent(customerId, day);
      else if (takenBy !== '')
        await recordEmailConsent(customerId, { givenOn: day, takenBy });
      await onDone();
    } catch (err) {
      errors.capture(err, 'm17StSaveError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ActForm
      labels={labels}
      serverError={errors.fieldError}
      onValidSubmit={save}
      submitLabel={t(inForce ? 'm17EmWithdrawSave' : 'm17EmSave')}
      busyLabel={t('commonWorking')}
      busy={busy}
      variant="primary"
      style={financeFormStyle}
      submitTestId="consent-save"
    >
      <Refused>{errors.banner}</Refused>
      {inForce ? null : (
        <Field label={labels.takenBy} name="takenBy" required>
          {(fp) => (
            <Select
              {...fp}
              name="takenBy"
              required
              value={takenBy}
              onChange={(e) => setTakenBy(e.target.value as ConsentTakenBy)}
              data-testid="consent-taken-by"
            >
              <option value="">{t('m10ChooseOne')}</option>
              {Object.entries(CONSENT_TAKEN).map(([value, label]) => (
                <option key={value} value={value}>
                  {t(label)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <DateField
        label={labels[field]}
        name={field}
        required
        notFuture
        value={day}
        onChange={setDay}
        error={errors.fieldError(field)}
        testId="consent-day"
      />
    </ActForm>
  );
}

const EVERY: readonly (readonly [StatementEvery, TranslationKey])[] = [
  ['OFF', 'm17ScOff'],
  ['MONTHLY', 'm17ScMonthly'],
  ['QUARTERLY', 'm17ScQuarterly'],
];

/** Item 4 — whether the office sends by itself. It is the office's choice, and off until it is made. */
export function StatementScheduleForm() {
  const { t, tPlural } = useLanguage();
  const [now, setNow] = useState<StatementSchedule | null>(null);
  const [every, setEvery] = useState<StatementEvery>('OFF');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const labels = { every: t('m17ScEvery') };
  const errors = useFieldErrors(labels);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const answer = await getStatementSchedule();
        if (cancelled) return;
        setNow(answer);
        setEvery(answer.every);
      } catch (err) {
        if (!cancelled) setLoadError(actionErrorText(err, t, 'm17StLoadError'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  async function save() {
    setBusy(true);
    setSaved(false);
    errors.clear();
    try {
      setNow(await saveStatementSchedule(every));
      setSaved(true);
    } catch (err) {
      errors.capture(err, 'm17StSaveError');
    } finally {
      setBusy(false);
    }
  }

  if (loadError)
    return (
      <Note tone="warning" role="alert">
        {loadError}
      </Note>
    );
  if (now === null) return <SkeletonList rows={3} label={t('commonLoading')} />;

  return (
    <ActForm
      labels={labels}
      serverError={errors.fieldError}
      onValidSubmit={save}
      submitLabel={t('m17ScSave')}
      busyLabel={t('commonWorking')}
      busy={busy}
      variant="primary"
      style={financeFormStyle}
      submitTestId="schedule-save"
    >
      <Refused>{errors.banner}</Refused>
      {saved ? (
        <Note role="status" data-testid="schedule-saved">
          {t(now.every === 'OFF' ? 'm17ScSavedOff' : 'm17ScSavedOn')}
        </Note>
      ) : null}
      <Field label={labels.every} name="every" required>
        {(fp) => (
          <Select
            {...fp}
            name="every"
            required
            value={every}
            onChange={(e) => {
              setEvery(e.target.value as StatementEvery);
              setSaved(false);
            }}
            data-testid="schedule-every"
          >
            {EVERY.map(([value, label]) => (
              <option key={value} value={value}>
                {t(label)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Note data-testid="schedule-agreed">
        {tPlural('m17ScAgreed', now.customersWhoAgreed)}
      </Note>
      {now.mailboxConnected ? null : (
        <Note tone="warning" data-testid="schedule-mailbox-off">
          {t('m4PnMailboxOff')}
        </Note>
      )}
    </ActForm>
  );
}
