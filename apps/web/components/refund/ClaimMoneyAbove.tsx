'use client';

import { ApprovalStages } from '../approvals/ApprovalStages';
import { useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import type {
  ClaimMoneyAbove,
  ClaimMoneyRow,
} from '../../lib/finance/money-api';
import { meansText } from '../../lib/finance/payment-means';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { MoneyFacts } from '../finance/money-list';
import { moneyPartStyle } from '../finance/money.styles';
import { Button, Form, Note } from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';

type Answer = 'APPROVED' | 'REFUSED';

/** ط٢٣٥ — said while he types it, before the recording stops. */
export function AboveDecisionNote({
  row,
  amount,
}: {
  row: ClaimMoneyRow;
  amount: string;
}) {
  const { t, language } = useLanguage();
  const thousandths = (text: string) => Math.round(Number(text) * 1000);
  const total = thousandths(row.movedAmount) + thousandths(amount);
  const above = total - thousandths(row.decidedAmount ?? '0');
  if (!(above > 0)) return null;
  const money = (n: number) => formatMoney((n / 1000).toFixed(3), language);
  return (
    <Note tone="warning" data-claim-above={(above / 1000).toFixed(3)}>
      {t('c2AboveWarn', {
        المقرر: formatMoney(row.decidedAmount ?? '0', language),
        المجموع: money(total),
        الزيادة: money(above),
      })}
    </Note>
  );
}

function BothFigures({ asked }: { asked: ClaimMoneyAbove }) {
  const { t, language } = useLanguage();
  const money = (amount: string) => formatMoney(amount, language);
  return (
    <MoneyFacts
      facts={[
        {
          term: t('c2AboveDecided'),
          key: 'above-decided',
          value: money(asked.decidedAmount),
        },
        Number(asked.cameBefore) > 0
          ? { term: t('c2AboveBefore'), value: money(asked.cameBefore) }
          : null,
        {
          term: t('c2AboveNow'),
          key: 'above-amount',
          value: money(asked.amount),
        },
        {
          term: t('c2AboveMore'),
          key: 'above-more',
          value: <strong>{money(asked.above)}</strong>,
        },
      ]}
    />
  );
}

/** One amount that stopped: both figures, who entered it, and its answer or the two buttons of the answer. */
export function MoneyAboveLines({
  asked,
  onAnswer,
}: {
  asked: ClaimMoneyAbove;
  onAnswer: (decision: Answer) => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const who = (name: string | null) => name ?? t('m7InvUnknownPerson');
  const mayAnswer = hasPermission(user, 'claim-money.excess.approve');
  return (
    <section
      style={moneyPartStyle}
      data-claim-above-request={asked.decision ?? 'WAITING'}
    >
      <p style={cfLineStyle}>
        {t(asked.throughOffice ? 'c2AboveAskedOffice' : 'c2AboveAskedDirect', {
          الموظف: who(asked.requestedByName),
          المبلغ: formatMoney(asked.amount, language),
          التاريخ: formatDate(asked.movedOn, language),
        })}
        {asked.means === null ? '' : ` ${meansText(t, asked.means)}`}
        {asked.reference === null ? '' : ` · ${ltrIsolate(asked.reference)}`}
      </p>
      <BothFigures asked={asked} />
      {asked.decision === null ? (
        <>
          <p style={cfQuietStyle}>{t('c2AboveWaits')}</p>
          {mayAnswer ? (
            <div style={cfRowStyle}>
              <Button
                variant="primary"
                size="sm"
                onClick={() => onAnswer('APPROVED')}
                data-claim-above-approve={asked.id}
              >
                {t('c2AboveApprove')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onAnswer('REFUSED')}
                data-claim-above-refuse={asked.id}
              >
                {t('m8CloseRefuse')}
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <p style={cfQuietStyle}>
          {t(
            asked.decision === 'REFUSED'
              ? 'm8UpClosureRefused'
              : 'm8UpClosureApproved',
            {
              الموظف: who(asked.decidedByName),
              التاريخ: formatDate(asked.decidedAt ?? '', language),
            },
          )}
          {': '}
          <bdi>{asked.decisionReason}</bdi>
        </p>
      )}
      <CombinedDutyOnRecord
        act={asked.combinedDutyAct}
        testId={`claim-above-combined-${asked.id}`}
      />
      <ApprovalStages entityId={asked.id} />
    </section>
  );
}

export function AnswerAboveForm({
  row,
  asked,
  decision,
  busy,
  onSend,
}: {
  row: ClaimMoneyRow;
  asked: ClaimMoneyAbove;
  decision: Answer;
  busy: boolean;
  onSend: (input: {
    decisionReason: string;
    combinedDutyReason?: string;
  }) => void;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [reason, setReason] = useState('');
  const [declared, setDeclared] = useState('');
  const refused = decision === 'REFUSED';
  const declares = needsCombinedDutyDeclaration({
    mode: user?.dutySegregationMode,
    makerUserId: asked.requestedByUserId,
    currentUserId: user?.id ?? '',
    alreadyDecided: false,
  });
  return (
    <Form
      labels={{ decisionReason: t('m8Reason') }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          decisionReason: reason.trim(),
          ...(declares ? { combinedDutyReason: declared.trim() } : {}),
        })
      }
    >
      <p style={cfLineStyle}>
        <bdi>{row.customerName}</bdi>
      </p>
      <BothFigures asked={asked} />
      <p style={cfQuietStyle}>
        {t(refused ? 'c2AboveRefuseNote' : 'c2AboveApproveNote')}
      </p>
      {asked.requestedByUserId === user?.id && !declares ? (
        <Note tone="warning" data-testid="claim-above-second-person">
          {t('c2AboveSecondPerson')}
        </Note>
      ) : (
        <>
          <NoteField
            label={t('m8Reason')}
            hint={t('c2AboveWhy')}
            name="decisionReason"
            required
            minLength={10}
            value={reason}
            onChange={setReason}
            testId="claim-above-reason"
          />
          {declares ? (
            <CombinedDutyReasonField
              id={asked.id}
              value={declared}
              onChange={setDeclared}
            />
          ) : null}
          {declares && combinedDutyTooShort(declared) ? null : (
            <PanelSubmit
              label={t(refused ? 'm8CloseRefuse' : 'c2AboveApprove')}
              busy={busy}
              testId="claim-above-submit"
            />
          )}
        </>
      )}
    </Form>
  );
}
