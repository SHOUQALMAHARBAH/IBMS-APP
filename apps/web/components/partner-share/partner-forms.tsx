'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import type {
  PartnerInvoiceInput,
  PartnerMoneyInput,
} from '../../lib/partner-share/partner-share-api';
import { cfFormStyle, cfQuietStyle } from '../claim/claim-follow.styles';
import { CheckRow, PanelSubmit, TextField } from '../employee/staff-form';
import {
  MeansFields,
  useMeansFields,
  useMeansLabels,
} from '../finance/MeansFields';
import { PaperUpload } from '../paper/PaperUpload';
import { Field, Form, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';

// MODULE 13 part 2 — the forms of one partner's account.

function AmountField({
  label,
  hint,
  name,
  required = false,
  value,
  onChange,
  testId,
}: {
  label: string;
  hint?: string;
  name: string;
  required?: boolean;
  value: string;
  onChange: (next: string) => void;
  testId: string;
}) {
  return (
    <Field label={label} hint={hint} name={name} required={required}>
      {(props) => (
        <TextInput
          {...props}
          name={name}
          required={required}
          inputMode="decimal"
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
        />
      )}
    </Field>
  );
}

/** The invoice a partner issued the office: its number, its day, and what is written on it. */
function useInvoiceFields() {
  const [number, setNumber] = useState('');
  const [issuedOn, setIssuedOn] = useState('');
  const [tax, setTax] = useState('');
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  return {
    number,
    setNumber,
    issuedOn,
    setIssuedOn,
    tax,
    setTax,
    paper,
    setPaper,
    input: (): PartnerInvoiceInput => ({
      invoiceNumber: number.trim(),
      invoiceIssuedOn: issuedOn,
      ...(tax.trim() ? { invoiceTaxAmount: tax.trim() } : {}),
      ...(paper ? { invoicePaperId: paper.id } : {}),
    }),
  };
}
const INVOICE_LABELS = {
  invoiceNumber: 'm13sInvoiceNumber',
  invoiceIssuedOn: 'm13sInvoiceDay',
  invoiceTaxAmount: 'm13sInvoiceTax',
  invoicePaperId: 'm13sInvoiceFile',
} satisfies Record<string, TranslationKey>;

function InvoiceFields({
  state,
  formAddress,
}: {
  state: ReturnType<typeof useInvoiceFields>;
  formAddress: string;
}) {
  const { t } = useLanguage();
  return (
    <>
      <TextField
        label={t('m13sInvoiceNumber')}
        name="invoiceNumber"
        required
        maxLength={120}
        value={state.number}
        onChange={state.setNumber}
        testId="partner-invoice-number"
      />
      <DateField
        label={t('m13sInvoiceDay')}
        name="invoiceIssuedOn"
        value={state.issuedOn}
        onChange={state.setIssuedOn}
        notFuture
        required
      />
      <AmountField
        label={t('m13sInvoiceTax')}
        hint={t('m13sInvoiceTaxHint')}
        name="invoiceTaxAmount"
        value={state.tax}
        onChange={state.setTax}
        testId="partner-invoice-tax"
      />
      <PaperUpload
        label={t('m13sInvoiceFile')}
        name="invoicePaperId"
        value={state.paper}
        onChange={state.setPaper}
        formAddress={formAddress}
        testId="partner-invoice-file"
      />
    </>
  );
}

/** A payment to him, or what he gave back: both are a numbered paper of the office's own money. */
export function PartnerMoneyForm({
  way,
  due,
  amount: startWith,
  formAddress,
  startWithInvoice = false,
  busy,
  onSend,
}: {
  way: 'pay' | 'given-back';
  /** What is left either way, as it reads. */
  due: string;
  amount: string;
  formAddress: string;
  startWithInvoice?: boolean;
  busy: boolean;
  onSend: (
    input: Omit<PartnerMoneyInput, 'series'> & Partial<PartnerInvoiceInput>,
  ) => void;
}) {
  const { t } = useLanguage();
  const paying = way === 'pay';
  const means = useMeansFields(paying ? 'out' : 'insurer');
  const meansLabels = useMeansLabels(means);
  const [amount, setAmount] = useState(startWith);
  const [occurredOn, setOccurredOn] = useState(() => todayForDateInput());
  const [withInvoice, setWithInvoice] = useState(startWithInvoice);
  const invoice = useInvoiceFields();
  const dayLabel = t(paying ? 'm13sPayDay' : 'm13sGaveBackDay');
  return (
    <Form
      labels={{
        ...meansLabels,
        amount: t('m13sAmount'),
        occurredOn: dayLabel,
        ...Object.fromEntries(
          Object.entries(INVOICE_LABELS).map(([k, v]) => [k, t(v)]),
        ),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          amount: amount.trim(),
          occurredOn,
          ...means.input(),
          ...(withInvoice ? invoice.input() : {}),
        })
      }
    >
      <p style={cfQuietStyle}>
        {t(paying ? 'm13sPayIntro' : 'm13sGaveBackIntro', { المبلغ: due })}
      </p>
      <AmountField
        label={t('m13sAmount')}
        name="amount"
        required
        value={amount}
        onChange={setAmount}
        testId="partner-amount"
      />
      <DateField
        label={dayLabel}
        name="occurredOn"
        value={occurredOn}
        onChange={setOccurredOn}
        notFuture
        required
      />
      <MeansFields state={means} testId="partner-means" />
      {paying ? (
        <CheckRow
          checked={withInvoice}
          onChange={setWithInvoice}
          testId="partner-has-invoice"
        >
          {t('m13sHasInvoice')}
        </CheckRow>
      ) : null}
      {withInvoice ? (
        <InvoiceFields state={invoice} formAddress={formAddress} />
      ) : null}
      <PanelSubmit
        label={t(paying ? 'm13sPay' : 'm13sGaveBack')}
        busy={busy}
        testId="partner-money-submit"
      />
    </Form>
  );
}

export function PartnerInvoiceForm({
  formAddress,
  busy,
  onSend,
}: {
  formAddress: string;
  busy: boolean;
  onSend: (input: PartnerInvoiceInput) => void;
}) {
  const { t } = useLanguage();
  const invoice = useInvoiceFields();
  return (
    <Form
      labels={Object.fromEntries(
        Object.entries(INVOICE_LABELS).map(([k, v]) => [k, t(v)]),
      )}
      style={cfFormStyle}
      onValidSubmit={() => onSend(invoice.input())}
    >
      <InvoiceFields state={invoice} formAddress={formAddress} />
      <PanelSubmit
        label={t('m13sInvoiceRecord')}
        busy={busy}
        testId="partner-invoice-submit"
      />
    </Form>
  );
}

export function PartnerTaxNumberForm({
  now,
  busy,
  onSend,
}: {
  now: string;
  busy: boolean;
  onSend: (taxNumber: string) => void;
}) {
  const { t } = useLanguage();
  const [taxNumber, setTaxNumber] = useState(now);
  return (
    <Form
      labels={{ taxNumber: t('m13sTaxNumber') }}
      style={cfFormStyle}
      onValidSubmit={() => onSend(taxNumber.trim())}
    >
      <Field
        label={t('m13sTaxNumber')}
        name="taxNumber"
        hint={t('m13sTaxNumberHint')}
        required
      >
        {(props) => (
          <TextInput
            {...props}
            name="taxNumber"
            required
            inputMode="numeric"
            dir="ltr"
            maxLength={20}
            value={taxNumber}
            onChange={(e) => setTaxNumber(e.target.value)}
            data-testid="partner-tax-number"
          />
        )}
      </Field>
      <PanelSubmit
        label={t('commonSave')}
        busy={busy}
        testId="partner-tax-number-submit"
      />
    </Form>
  );
}
