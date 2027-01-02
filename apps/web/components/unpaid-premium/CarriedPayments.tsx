'use client';

import { ApprovalStages } from '../approvals/ApprovalStages';
import { useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import type {
  CarriedPayment,
  payCarriedPremium,
  UnpaidPremium,
} from '../../lib/finance/money-api';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import {
  MeansFields,
  useMeansFields,
  useMeansLabels,
} from '../finance/MeansFields';
import { Button, Form, Note } from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import { About } from './About';

const openOf = (row: UnpaidPremium): CarriedPayment | null =>
  row.carried?.payments.find(
    (p) => p.paid === null && p.decision !== 'REFUSED',
  ) ?? null;

/**
 * OWNER DECISION 252/8 — what stands between the office and the insurer about a premium it carried: what is left to
 * pay, each request with its answer, and the one step that is next for whoever reads it.
 */
export function CarriedPaymentLines({
  row,
  onAsk,
  onPay,
  onDecide,
}: {
  row: UnpaidPremium;
  onAsk: () => void;
  onPay: () => void;
  onDecide: (payment: CarriedPayment, decision: 'APPROVED' | 'REFUSED') => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const { carried } = row;
  if (carried === null || carried.way !== 'OFFICE_DEBT') return null;
  const day = (iso: string) => formatDate(iso, language);
  const money = (amount: string) => formatMoney(amount, language, row.currency);
  const who = (name: string | null) => name ?? t('m7InvUnknownPerson');
  const open = openOf(row);
  const payable = Number(carried.payable) > 0;
  const mayAsk = hasPermission(user, 'carried-premium.pay.request');
  const mayDecide = hasPermission(user, 'carried-premium.pay.approve');
  const standing = carried.payments.filter((p) => p.paid?.cancelledOn === null);
  // Nothing of them stands at the insurer although their vouchers do: a cheque the bank returned.
  const cameBack = standing.length > 0 && Number(carried.paidToInsurer) === 0;
  return (
    <div style={cfStackStyle} data-carried-payment={row.instalmentId}>
      {carried.payments.map((p) => (
        <div key={p.id} data-carried-request={p.decision ?? 'WAITING'}>
          <p style={cfLineStyle}>
            {t('c1cpAsked', {
              الموظف: who(p.requestedByName),
              المبلغ: money(p.amount),
              التاريخ: day(p.requestedAt),
            })}{' '}
            <bdi>{p.reason}</bdi>
          </p>
          {p.decision === null ? null : (
            <p style={cfQuietStyle}>
              {t(
                p.decision === 'REFUSED'
                  ? 'm8UpClosureRefused'
                  : p.paid
                    ? 'm8UpClosureApproved'
                    : 'c1cpApprovedToPay',
                {
                  الموظف: who(p.decidedByName),
                  التاريخ: p.decidedAt ? day(p.decidedAt) : '—',
                },
              )}{' '}
              <bdi>{p.decisionReason ?? ''}</bdi>
            </p>
          )}
          <CombinedDutyOnRecord
            act={p.combinedDutyAct}
            testId={`carried-combined-${p.id}`}
          />
          <ApprovalStages entityId={p.id} />
          {p.paid ? (
            <p style={cfLineStyle} data-carried-paid={p.paid.voucherNumber}>
              {t('c1cpPaidLine', {
                المبلغ: money(p.paid.amount),
                التاريخ: day(p.paid.paidOn),
                الرقم: ltrIsolate(p.paid.voucherNumber),
              })}
              {p.paid.cancelledOn
                ? `. ${t('c1cpPaidCancelled', { التاريخ: day(p.paid.cancelledOn) })}`
                : cameBack
                  ? `. ${t('c1cpPaidReturned')}`
                  : ''}
            </p>
          ) : null}
        </div>
      ))}
      {Number(carried.paidTwice) > 0 ? (
        <Note tone="warning" data-carried-paid-twice={carried.paidTwice}>
          {t('c1cpPaidTwice', { المبلغ: money(carried.paidTwice) })}
        </Note>
      ) : null}
      {open?.decision === 'APPROVED' && !payable ? (
        <p style={cfLineStyle} data-carried-nothing-left={open.id}>
          {t('c1cpNothingLeft')}
        </p>
      ) : null}
      {payable && open === null ? (
        <p style={cfLineStyle} data-carried-payable={carried.payable}>
          <strong>
            {t('c1cpPayable', { المبلغ: money(carried.payable) })}
          </strong>
        </p>
      ) : null}
      {open === null ? (
        payable && mayAsk ? (
          <div style={cfRowStyle}>
            <Button
              variant="primary"
              size="sm"
              onClick={onAsk}
              data-carried-ask={row.instalmentId}
            >
              {t('c1cpAskHeading')}
            </Button>
          </div>
        ) : null
      ) : open.decision === null ? (
        mayDecide ? (
          <div style={cfRowStyle}>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onDecide(open, 'APPROVED')}
              data-carried-approve={open.id}
            >
              {t('c1cpApproveLabel')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onDecide(open, 'REFUSED')}
              data-carried-refuse={open.id}
            >
              {t('m8CloseRefuse')}
            </Button>
          </div>
        ) : (
          <p style={cfQuietStyle}>{t('m8UpClosureWaits')}</p>
        )
      ) : mayAsk && payable ? (
        <div style={cfRowStyle}>
          <Button
            variant="primary"
            size="sm"
            onClick={onPay}
            data-carried-pay={open.id}
          >
            {t('c1cpPaySave')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function AskToPayForm({
  row,
  busy,
  onSend,
}: {
  row: UnpaidPremium;
  busy: boolean;
  onSend: (reason: string) => void;
}) {
  const { t, language } = useLanguage();
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{ reason: t('m8Reason') }}
      style={cfFormStyle}
      onValidSubmit={() => onSend(reason.trim())}
    >
      <About row={row} />
      <p style={cfLineStyle}>
        <strong>
          {t('c1cpPayable', {
            المبلغ: formatMoney(
              row.carried?.payable ?? '0',
              language,
              row.currency,
            ),
          })}
        </strong>
      </p>
      <p style={cfQuietStyle}>{t('c1cpAskIntro')}</p>
      <NoteField
        label={t('m8Reason')}
        hint={t('c1cpReasonHint')}
        name="reason"
        required
        minLength={10}
        value={reason}
        onChange={setReason}
        testId="carried-ask-reason"
      />
      <PanelSubmit
        label={t('c1cpAskSend')}
        busy={busy}
        testId="carried-ask-submit"
      />
    </Form>
  );
}

export function PayCarriedForm({
  row,
  busy,
  onSend,
}: {
  row: UnpaidPremium;
  busy: boolean;
  onSend: (id: string, input: Parameters<typeof payCarriedPremium>[1]) => void;
}) {
  const { t, language } = useLanguage();
  const [occurredOn, setOccurredOn] = useState(() => todayForDateInput());
  const means = useMeansFields('out');
  const labels = useMeansLabels(means);
  const request = openOf(row);
  // He may have paid since it was approved: never more than is left, and never more than was approved.
  const amount =
    Number(row.carried?.payable ?? 0) < Number(request?.amount ?? 0)
      ? (row.carried?.payable ?? '0')
      : (request?.amount ?? '0');
  return (
    <Form
      labels={{
        occurredOn: t('c1cpPayDay'),
        ...labels,
        reference: t('m8RemReference'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (request === null || means.chosen === null) return;
        onSend(request.id, {
          occurredOn,
          ...means.input(),
          reference: means.reference.trim(),
        });
      }}
    >
      <About row={row} />
      <p style={cfLineStyle}>
        {t('c1cpPayIntro', {
          المبلغ: formatMoney(amount, language, row.currency),
        })}
      </p>
      <DateField
        label={t('c1cpPayDay')}
        name="occurredOn"
        value={occurredOn}
        onChange={setOccurredOn}
        min={row.carried?.occurredOn}
        notFuture
        required
      />
      <MeansFields
        state={means}
        testId="carried-means"
        ownReference={{ label: 'm8RemReference', hint: 'm8RemReferenceHint' }}
      />
      <PanelSubmit
        label={t('c1cpPaySave')}
        busy={busy}
        testId="carried-pay-submit"
      />
    </Form>
  );
}
