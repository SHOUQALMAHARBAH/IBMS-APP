'use client';

import { useState } from 'react';

import { ApiError } from '../../lib/auth/api-client';
import { createInvoice, type Invoice } from '../../lib/finance/invoice-api';
import {
  equalSchedule,
  fromFils,
  MAX_INSTALMENTS,
  toFils,
  type ScheduleRow,
} from '../../lib/finance/instalments';
import { refusalSentence } from '../../lib/i18n/field-error';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { CompanyFacts } from '../gate/CompanyFacts';
import { ActForm, DateField, Field, Note, TextArea, TextInput } from '../ui';
import { Select } from '../ui/Select';
import {
  InstalmentSchedule,
  scheduleLabels,
  scheduleProblem,
} from './InstalmentSchedule';
import { correctedBannerStyle, financeFormStyle } from './invoice.styles';

/** Issuing the invoice of an issued policy: its tax, its fees, and when each part of it is due. */
export function InvoiceIssueForm({
  policy,
  endorsementId,
  stated,
  onIssued,
  onRefused,
}: {
  /** What is billed: the policy's own premium, or what an endorsement added to it. */
  policy: { id: string; issuedPremium: string; currency: string };
  endorsementId?: string;
  /** The tax and the fees the company stated on the change it confirmed: read here and typed nowhere. */
  stated?: { taxes: string; fees: string } | null;
  onIssued: (invoice: Invoice) => Promise<void> | void;
  /** The refusal in words, or null when a new attempt begins. */
  onRefused: (sentence: string | null) => void;
}) {
  const { language, t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [taxAmount, setTaxAmount] = useState(stated?.taxes ?? '0.000');
  const [feesAmount, setFeesAmount] = useState(stated?.fees ?? '0.000');
  const [dueDate, setDueDate] = useState('');
  /* Module 7 items 5 and 6 — paid at once, or in parts whose amounts and days the office sets. */
  const [parts, setParts] = useState(1);
  const [edited, setEdited] = useState<Record<number, Partial<ScheduleRow>>>(
    {},
  );
  const [askSplitReason, setAskSplitReason] = useState(false);
  const [splitReason, setSplitReason] = useState('');

  const billed = [
    policy.issuedPremium,
    taxAmount,
    feesAmount.trim() || '0',
  ].map(toFils);
  const totalFils = billed.every((fils) => fils !== null)
    ? billed.reduce((sum: number, fils) => sum + (fils ?? 0), 0)
    : null;
  const schedule = equalSchedule(totalFils, parts, dueDate).map((row, i) => ({
    ...row,
    ...edited[i],
  }));

  async function issue() {
    setBusy(true);
    onRefused(null);
    try {
      const invoice = await createInvoice({
        policyId: policy.id,
        ...(endorsementId ? { endorsementId } : {}),
        // Sent as typed: a cleared tax box is refused by the server, never read as zero here.
        taxAmount: taxAmount.trim(),
        feesAmount: feesAmount.trim() || '0',
        ...(parts === 1
          ? { dueDate }
          : {
              instalments: schedule.map((row) => ({
                amount: row.amount.trim(),
                dueDate: row.dueDate,
              })),
              ...(askSplitReason ? { splitReason: splitReason.trim() } : {}),
            }),
      });
      await onIssued(invoice);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'COMPULSORY_MOTOR_SPLIT_NEEDS_A_REASON'
      ) {
        setAskSplitReason(true);
      } else {
        onRefused(refusalSentence(err, t) ?? t('financeCreateError'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <ActForm
      labels={{
        dueDate: t('financeDueDateLabel'),
        splitReason: t('m7InsSplitReason'),
        ...scheduleLabels(parts, t),
      }}
      onValidSubmit={() => void issue()}
      submitLabel={t('financeIssueInvoiceButton')}
      busy={busy}
      variant="primary"
      blockedReason={
        parts === 1
          ? null
          : scheduleProblem(
              schedule,
              totalFils,
              (fils) => formatMoney(fromFils(fils), language, policy.currency),
              t,
            )
      }
      style={financeFormStyle}
      submitTestId="finance-issue-invoice"
    >
      {/* Owner decision 241/1: the employee copies both from the insurer's own invoice. No rate is computed. */}
      {stated ? (
        <>
          <Note tone="info">{t('m19OiInvoiceFigures')}</Note>
          <CompanyFacts
            rows={[
              {
                term: t('m19CoPrPremium'),
                value: formatMoney(
                  policy.issuedPremium,
                  language,
                  policy.currency,
                ),
              },
              {
                term: t('m19CoPrTaxes'),
                value: formatMoney(stated.taxes, language, policy.currency),
              },
              {
                term: t('m19CoPrFees'),
                value: formatMoney(stated.fees, language, policy.currency),
              },
            ]}
          />
        </>
      ) : (
        <>
          <Field label={t('financeTaxAmountLabel')} hint={t('m8TaxFeesHint')}>
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value)}
                inputMode="decimal"
              />
            )}
          </Field>
          <Field label={t('financeFeesAmountLabel')} hint={t('m8TaxFeesHint')}>
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                value={feesAmount}
                onChange={(e) => setFeesAmount(e.target.value)}
                inputMode="decimal"
              />
            )}
          </Field>
        </>
      )}
      <Field label={t('m7InsCount')}>
        {(fieldProps) => (
          <Select
            {...fieldProps}
            value={String(parts)}
            onChange={(e) => {
              setParts(Number(e.target.value));
              setEdited({});
            }}
            data-instalment-count
          >
            {Array.from({ length: MAX_INSTALMENTS }, (_, i) => i + 1).map(
              (n) => (
                <option key={n} value={String(n)}>
                  {n === 1
                    ? t('m7InsCountOne')
                    : t(
                        n > 10 ? 'm7InsCountManyFromEleven' : 'm7InsCountMany',
                        {
                          العدد: String(n),
                        },
                      )}
                </option>
              ),
            )}
          </Select>
        )}
      </Field>
      {parts === 1 ? (
        <DateField
          label={t('financeDueDateLabel')}
          name="dueDate"
          required
          value={dueDate}
          onChange={setDueDate}
        />
      ) : (
        <InstalmentSchedule
          rows={schedule}
          totalFils={totalFils}
          currency={policy.currency}
          onFirstDue={setDueDate}
          onEdit={(index, change) =>
            setEdited((was) => ({
              ...was,
              [index]: { ...was[index], ...change },
            }))
          }
        />
      )}
      {askSplitReason && parts > 1 ? (
        <>
          <p role="alert" style={correctedBannerStyle} data-split-warning>
            {t('m7InsSplitWarning')}
          </p>
          <Field label={t('m7InsSplitReason')} name="splitReason" required>
            {(fieldProps) => (
              <TextArea
                {...fieldProps}
                name="splitReason"
                required
                minLength={10}
                value={splitReason}
                onChange={(e) => setSplitReason(e.target.value)}
              />
            )}
          </Field>
        </>
      ) : null}
    </ActForm>
  );
}
