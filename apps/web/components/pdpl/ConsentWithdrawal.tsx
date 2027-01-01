'use client';

import { useState } from 'react';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate, formatWholeDay } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  confirmConsentWithdrawal,
  recordConsentWithdrawalTold,
  requestConsentWithdrawal,
  withdrawNotForContract,
  type ConsentChannel,
  type ConsentRecord,
} from '../../lib/pdpl/consent-api';
import {
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  CheckRow,
  ChoiceField,
  NoteField,
  PanelSubmit,
  useAct,
} from '../employee/staff-form';
import { Badge, Button, DateField, Form, Note, SidePanel } from '../ui';
import { todayForDateInput } from '../ui/Field';

// CLOSING STAGE 1 — PRIV-SOP-04 steps 6 to 10 and PRIV-FRM-05: a consent taken back, and the customer told.

const TOLD_BY = {
  IN_PERSON: 'consentChannelInPerson',
  PHONE: 'consentChannelPhone',
  SIGNED_FORM: 'c1pInWriting',
} satisfies Record<ConsentChannel, TranslationKey>;
const TOLD_WAYS = ['PHONE', 'IN_PERSON', 'SIGNED_FORM'] as const;

/** Where a consent stands: in force, asked back, or withdrawn with why, by whom and when he was told. */
export function ConsentStanding({ record }: { record: ConsentRecord }) {
  const { t, language } = useLanguage();
  if (record.withdrawnAt === null)
    return (
      <span style={cfTightStackStyle}>
        <span>
          {record.isActive
            ? t('consStatusActive')
            : t('consStatusNeverGranted')}
        </span>
        {record.isActive && record.withdrawalRequestedAt ? (
          <span style={cfQuietStyle}>
            {t('c1pConsentAsked', {
              التاريخ: formatDate(record.withdrawalRequestedAt, language),
            })}
          </span>
        ) : null}
      </span>
    );
  return (
    <span
      style={cfTightStackStyle}
      data-testid={`consent-standing-${record.id}`}
    >
      <span>
        {t('consPreviouslyWithdrawn', {
          التاريخ: formatDate(record.withdrawnAt, language),
        })}
      </span>
      {record.withdrawalReason ? (
        <span style={cfQuietStyle} dir="auto">
          {t('c1pConsentReason', { السبب: record.withdrawalReason })}
        </span>
      ) : null}
      {record.withdrawnByName ? (
        <span style={cfQuietStyle}>
          {t('c1pConsentBy', { الاسم: record.withdrawnByName })}
        </span>
      ) : null}
      {record.withdrawalToldOn && record.withdrawalToldChannel ? (
        <span style={cfQuietStyle}>
          {t('c1pConsentTold', {
            التاريخ: formatWholeDay(record.withdrawalToldOn, language),
            الطريقة: t(TOLD_BY[record.withdrawalToldChannel]),
          })}
        </span>
      ) : (
        <span>
          <Badge tone="warning">{t('c1pConsentNotTold')}</Badge>
        </span>
      )}
    </span>
  );
}

export type ConsentAct =
  | { kind: 'withdraw' | 'told'; record: ConsentRecord }
  | { kind: 'all'; customerId: string };

/** Shown where one customer's consents are, and only while the contract does without some of them. */
export function WithdrawAllAct({
  customerId,
  records,
  onAct,
}: {
  customerId: string;
  records: readonly ConsentRecord[];
  onAct: (act: ConsentAct) => void;
}) {
  const { t } = useLanguage();
  if (notForTheContract(records).length === 0) return null;
  return (
    <div style={cfRowStyle}>
      <Button
        variant="secondary"
        onClick={() => onAct({ kind: 'all', customerId })}
        data-testid="consent-withdraw-all"
      >
        {t('c1pConsentAll')}
      </Button>
      <span style={cfQuietStyle}>{t('c1pConsentAllHint')}</span>
    </div>
  );
}

/** One panel for the three acts: take one back, take back all the contract does not need, and he was told. */
export function ConsentWithdrawalPanel({
  act,
  records = [],
  onClose,
  onSaved,
}: {
  act: ConsentAct | null;
  /** The list it stands over, for the act that is about all of them. */
  records?: readonly ConsentRecord[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const saving = useAct('consWithdrawError');
  return (
    <SidePanel
      open={act !== null}
      heading={t(
        act?.kind === 'told'
          ? 'c1pConsentToldOpen'
          : act?.kind === 'all'
            ? 'c1pConsentAll'
            : 'consWithdrawButton',
      )}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={saving.error}
      testId="consent-withdrawal-panel"
    >
      {act ? (
        <WithdrawalForm
          act={act}
          records={records}
          busy={saving.busy}
          onSubmit={(save) =>
            void saving.run(async () => {
              try {
                await save();
              } catch (err) {
                // Refused because the list moved: he is shown it as it stands now.
                if (act.kind === 'all') await onSaved();
                throw err;
              }
              onClose();
              await onSaved();
            })
          }
        />
      ) : null}
    </SidePanel>
  );
}

function WithdrawalForm({
  act,
  records,
  busy,
  onSubmit,
}: {
  act: ConsentAct;
  records: readonly ConsentRecord[];
  busy: boolean;
  onSubmit: (save: () => Promise<unknown>) => void;
}) {
  const { t, language } = useLanguage();
  const [reason, setReason] = useState('');
  const [toldNow, setToldNow] = useState(false);
  const [toldOn, setToldOn] = useState(todayForDateInput());
  const [way, setWay] = useState<ConsentChannel | ''>('');
  const told = act.kind === 'told';
  const purposes = (of: readonly ConsentRecord[]) => (
    <ul style={cfListStyle}>
      {of.map((r) => (
        <li key={r.id}>{t(ENUM_LABEL.ConsentPurpose[r.purpose])}</li>
      ))}
    </ul>
  );

  async function save() {
    if (act.kind === 'told') {
      if (way === '') return;
      await recordConsentWithdrawalTold(act.record.id, {
        toldOn,
        toldChannel: way,
      });
      return;
    }
    const facts = {
      reason: reason.trim() || undefined,
      toldChannel: toldNow && way !== '' ? way : undefined,
    };
    if (act.kind === 'all') {
      await withdrawNotForContract({
        customerId: act.customerId,
        consentIds: notForTheContract(records).map((r) => r.id),
        ...facts,
      });
      return;
    }
    if (act.record.withdrawalRequestedAt === null)
      await requestConsentWithdrawal(act.record.id);
    await confirmConsentWithdrawal(act.record.id, facts);
  }

  return (
    <Form
      labels={{
        withdrawalReason: t('c1pConsentWhy'),
        toldOn: t('c1pConsentToldDayLabel'),
        toldChannel: t('c1pConsentToldWay'),
      }}
      onValidSubmit={() => onSubmit(save)}
      style={cfStackStyle}
      data-testid="consent-withdrawal-form"
    >
      {act.kind === 'all' ? (
        <>
          <div style={cfTightStackStyle} data-testid="consent-all-goes">
            <p style={cfLineStyle}>{t('c1pConsentAllGoes')}</p>
            {purposes(notForTheContract(records))}
          </div>
          {records.some(staysWithTheContract) ? (
            <div style={cfTightStackStyle} data-testid="consent-all-stays">
              <p style={cfLineStyle}>{t('c1pConsentAllStays')}</p>
              {purposes(records.filter(staysWithTheContract))}
            </div>
          ) : null}
        </>
      ) : (
        <p style={cfLineStyle}>
          {act.record.subjectName ? (
            <>
              <bdi>{act.record.subjectName}</bdi>
              {' — '}
            </>
          ) : null}
          {t(ENUM_LABEL.ConsentPurpose[act.record.purpose])}
        </p>
      )}
      {act.kind === 'told' ? (
        <>
          <Note>{t('c1pConsentTellHim')}</Note>
          <DateField
            label={t('c1pConsentToldDayLabel')}
            name="toldOn"
            value={toldOn}
            onChange={setToldOn}
            notFuture
            required
            hint={
              act.record.withdrawnAt
                ? t('consPreviouslyWithdrawn', {
                    التاريخ: formatDate(act.record.withdrawnAt, language),
                  })
                : undefined
            }
            testId="consent-told-on"
          />
        </>
      ) : (
        <>
          <NoteField
            label={t('c1pConsentWhy')}
            hint={t('c1pConsentWhyHint')}
            name="withdrawalReason"
            value={reason}
            onChange={setReason}
            testId="consent-withdrawal-reason"
          />
          <CheckRow
            name="toldNow"
            checked={toldNow}
            onChange={setToldNow}
            testId="consent-told-now"
          >
            {t('c1pConsentToldNow')}
          </CheckRow>
        </>
      )}
      {told || toldNow ? (
        <ChoiceField
          label={t('c1pConsentToldWay')}
          name="toldChannel"
          required
          value={way}
          onChange={setWay}
          options={TOLD_WAYS.map((value) => ({
            value,
            label: t(TOLD_BY[value]),
          }))}
          emptyLabel={t('c1pChoose')}
          testId="consent-told-channel"
        />
      ) : null}
      <PanelSubmit
        label={t(
          told
            ? 'c1pConsentToldOpen'
            : act.kind === 'all'
              ? 'c1pConsentAll'
              : 'consWithdrawButton',
        )}
        busy={busy}
        testId="consent-withdrawal-save"
      />
    </Form>
  );
}

const notForTheContract = (records: readonly ConsentRecord[]) =>
  records.filter((r) => r.isActive && !r.isForTheContract);
const staysWithTheContract = (r: ConsentRecord) =>
  r.isActive && r.isForTheContract;
