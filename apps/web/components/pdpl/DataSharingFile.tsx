'use client';

import { useCallback, useState } from 'react';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  getDataSharingApproval,
  SECURE_CHANNELS,
  type DataSharingApproval,
  type DataSharingApprovalFile,
  type DataSharingChannel,
} from '../../lib/pdpl/data-sharing-approval-api';
import {
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, NoteField, PanelSubmit } from '../employee/staff-form';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import { OperationFormAnswers } from '../operation-form/OperationFormFields';
import { Badge, Form, SkeletonList, type BadgeTone } from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import { CombinedDutyReasonField } from '../ui/CombinedDutyReasonField';

export type SharingDecision = 'APPROVE' | 'REFUSE' | 'ASK';
export interface SharingDecided {
  decision: SharingDecision;
  note: string;
  channel: DataSharingChannel | '';
  combinedDutyReason: string;
}

export function sharingState(row: DataSharingApproval): {
  key: TranslationKey;
  tone: BadgeTone;
} {
  if (row.isApproved) return { key: 'dsaStatusApproved', tone: 'success' };
  if (row.isDeclined) return { key: 'dsaStatusDeclined', tone: 'danger' };
  return row.waitsForInformation
    ? { key: 'c1vShMore', tone: 'warning' }
    : { key: 'dsaStatusPending', tone: 'warning' };
}

/** Said above the answers in words of its own. */
const SAID_ABOVE = [
  'sharing.decision',
  'sharing.notes',
  'sharing.channel',
  'sharing.channelOther',
  'sharing.requester.name',
  'sharing.requester.date',
  'officer.name',
  'officer.date',
];

/** One request as it was filled, what was decided, and the decision for whoever takes it. */
export function DataSharingFile({
  id,
  mayDecide,
  combined,
  busy,
  onDecide,
}: {
  id: string;
  mayDecide: boolean;
  /** One person may make and decide, where the office declared it. */
  combined: boolean;
  busy: boolean;
  onDecide: (decided: SharingDecided) => void;
}) {
  const { t, language } = useLanguage();
  const file = useMoneyData<DataSharingApprovalFile>(
    useCallback(() => getDataSharingApproval(id), [id]),
    'c1vShOpenFailed',
  );
  if (file.failed)
    return (
      <MoneyLoadFailed title={file.failed} onRetry={() => void file.reload()} />
    );
  const row = file.data;
  if (!row) return <SkeletonList rows={4} label={t('commonLoading')} />;

  const state = sharingState(row);
  const waits = row.isPending && !row.waitsForInformation;
  return (
    <div style={cfStackStyle} data-testid="dsa-file">
      <div style={cfRowStyle}>
        {row.serialNumber === null ? null : (
          <strong>
            {t('c1vShSerial', {
              الرقم: ltrIsolate(
                `${row.serialYear}/${formatNumber(row.serialNumber, language)}`,
              ),
            })}
          </strong>
        )}
        <Badge tone={state.tone}>{t(state.key)}</Badge>
      </div>
      {row.note ? (
        <p style={cfLineStyle}>{t('c1vShNote', { النص: row.note })}</p>
      ) : null}
      {row.noSecureChannelReason ? (
        <p style={cfLineStyle}>
          {t('c1vShNoSafe', { السبب: row.noSecureChannelReason })}
        </p>
      ) : null}
      {row.isRegulatoryChannel ? (
        <p style={cfLineStyle}>
          {row.regulatorVerifiedHow
            ? t('c1vShVerifiedNow', { الطريقة: row.regulatorVerifiedHow })
            : t('c1vShRegulatorPortal')}
        </p>
      ) : null}
      <MoneyFacts
        facts={[
          {
            term: t('dsaClassificationLabel'),
            value: t(ENUM_LABEL.DataClassification[row.classification]),
            key: 'classification',
          },
          row.isPending && row.noSecureChannelReason !== null
            ? null
            : {
                term: t('dsaChannelLabel'),
                value: t(ENUM_LABEL.DataSharingChannel[row.channel]),
                key: 'channel',
              },
          row.isPending
            ? {
                term: t('c1vShDue'),
                value: formatDate(row.slaDueAt, language),
                key: 'due',
              }
            : null,
          // A request from before the form holds one line and no answers.
          row.answers.length === 0
            ? {
                term: t('dsaDescriptionLabel'),
                value: row.description,
                key: 'description',
              }
            : null,
        ]}
      />
      <OperationFormAnswers answers={row.answers} leaveOut={SAID_ABOVE} />
      <p style={cfQuietStyle}>
        {t('c1vShAskedBy', {
          الاسم: row.requestedByName ?? '—',
          التاريخ: formatDate(row.createdAt, language),
        })}
      </p>
      {row.decidedAt && row.decidedByName ? (
        <p style={cfQuietStyle}>
          {t('c1vShDecidedBy', {
            الاسم: row.decidedByName,
            التاريخ: formatDate(row.decidedAt, language),
          })}
        </p>
      ) : null}
      <CombinedDutyOnRecord
        act={row.combinedDutyAct}
        testId={`combined-duty-file-${row.id}`}
      />
      {mayDecide && waits ? (
        row.requestedByMe && !combined ? (
          <p style={cfQuietStyle}>{t('c1vShOther')}</p>
        ) : (
          <DecisionForm row={row} busy={busy} onDecide={onDecide} />
        )
      ) : null}
    </div>
  );
}

const DECISION: Record<
  SharingDecision,
  { label: TranslationKey; note: TranslationKey }
> = {
  APPROVE: { label: 'c1vShApprove', note: 'c1vShConditions' },
  REFUSE: { label: 'c1vShRefuse', note: 'c1vShWhy' },
  ASK: { label: 'c1vShAsk', note: 'c1vShAskWhat' },
};

function DecisionForm({
  row,
  busy,
  onDecide,
}: {
  row: DataSharingApprovalFile;
  busy: boolean;
  onDecide: (decided: SharingDecided) => void;
}) {
  const { t } = useLanguage();
  const [decision, setDecision] = useState<SharingDecision | ''>('');
  const [channel, setChannel] = useState<DataSharingChannel | ''>('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const approves = decision === 'APPROVE';
  const needsSafeWay = approves && row.noSecureChannelReason !== null;
  const asksReason = approves && row.requestedByMe;
  const noteLabel = decision === '' ? '' : t(DECISION[decision].note);
  return (
    <Form
      labels={{
        decision: t('c1vShDecision'),
        channel: t('c1vShSafeWay'),
        note: noteLabel,
      }}
      onValidSubmit={() =>
        decision !== '' &&
        onDecide({
          decision,
          note: note.trim(),
          channel: needsSafeWay ? channel : '',
          combinedDutyReason: asksReason ? reason.trim() : '',
        })
      }
      style={cfFormStyle}
      data-testid="dsa-decision"
    >
      <ChoiceField
        label={t('c1vShDecision')}
        name="decision"
        required
        value={decision}
        onChange={setDecision}
        options={(Object.keys(DECISION) as SharingDecision[])
          // There is no paper to complete on a request from before the form.
          .filter((d) => d !== 'ASK' || row.answers.length > 0)
          .map((d) => ({ value: d, label: t(DECISION[d].label) }))}
        emptyLabel={t('m10ChooseOne')}
        testId="dsa-decision-choice"
      />
      {needsSafeWay ? (
        <ChoiceField
          label={t('c1vShSafeWay')}
          hint={t('c1vShSafeWayHint')}
          name="channel"
          required
          value={channel}
          onChange={setChannel}
          options={SECURE_CHANNELS.map((c) => ({
            value: c,
            label: t(ENUM_LABEL.DataSharingChannel[c]),
          }))}
          emptyLabel={t('m10ChooseOne')}
          testId="dsa-safe-way"
        />
      ) : null}
      {decision === '' ? null : (
        <NoteField
          label={noteLabel}
          name="note"
          required={!approves}
          minLength={approves ? undefined : 10}
          value={note}
          onChange={setNote}
          testId="dsa-note"
        />
      )}
      {asksReason ? (
        <CombinedDutyReasonField
          id={row.id}
          value={reason}
          onChange={setReason}
        />
      ) : null}
      <PanelSubmit
        label={t('c1vShSave')}
        busy={busy}
        testId="dsa-decision-save"
      />
    </Form>
  );
}
