'use client';

import { useState } from 'react';
import {
  recordReceipt,
  RECEIPT_METHOD_OPTIONS,
  type Invoice,
  type InvoiceInstalment,
} from '../../lib/finance/invoice-api';
import { RECEIPT_METHOD_LABEL_KEY } from '../../lib/finance/invoice-status';
import { inDinars } from '../../lib/finance/instalments';
import {
  listCurrencies,
  type BankRow,
} from '../../lib/provider/office-registration-api';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { ActForm } from '../ui/ActForm';
import { Button } from '../ui/Button';
import { DateField } from '../ui/DateField';
import { Field, TextInput, todayForDateInput } from '../ui/Field';
import { Select } from '../ui/Select';
import { financeFormStyle, otherCurrencyStyle } from './invoice.styles';

/**
 * Money received from the customer, on ONE instalment. The one receipt form of the product: the invoice's
 * page, the invoice list's panel and the policy's finance pane all draw it.
 *
 * A payment in another currency keeps its currency, the rate, the rate's day and where the rate came from
 * (module 7 item 8). Those boxes stay folded away: nearly every payment here is in dinars.
 */
export function ReceiptForm({
  invoice,
  owed,
  busy,
  run,
  onDone,
  submitLabel,
}: {
  invoice: Invoice;
  /** The instalments still owed, the earliest first. Never empty. */
  owed: readonly InvoiceInstalment[];
  busy: boolean;
  run: (
    step: () => Promise<unknown>,
    failMsg: string,
    okMsg?: string,
  ) => Promise<void>;
  onDone: () => void | Promise<void>;
  submitLabel: string;
}) {
  const { t, language } = useLanguage();
  const [chosenId, setChosenId] = useState('');
  const [method, setMethod] = useState<string>(RECEIPT_METHOD_OPTIONS[0]);
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [receivedOn, setReceivedOn] = useState(() => todayForDateInput());
  const [currencies, setCurrencies] = useState<BankRow[] | null>(null);
  const [foreign, setForeign] = useState(false);
  const [currency, setCurrency] = useState('');
  const [rate, setRate] = useState('');
  const [rateDate, setRateDate] = useState('');
  const [rateSource, setRateSource] = useState('');

  const instalment = owed.find((n) => n.id === chosenId) ?? owed[0];
  const money = (value: string) =>
    formatMoney(value, language, invoice.currency);
  const equals = foreign ? inDinars(amount, rate) : null;

  async function openForeign() {
    setForeign(true);
    if (currencies !== null) return;
    await run(async () => {
      setCurrencies(
        (await listCurrencies()).filter((c) => c.code !== invoice.currency),
      );
    }, t('m7PayCurrenciesFailed'));
  }

  return (
    <ActForm
      labels={{
        amount: t('financeInstalmentAmountLabel'),
        reference: t('financePaymentReferenceLabel'),
        receivedOn: t('m7PayReceivedOn'),
        currency: t('m7PayCurrency'),
        exchangeRate: t('m7PayRate'),
        rateDate: t('m7PayRateDay'),
        rateSource: t('m7PayRateSource'),
      }}
      onValidSubmit={() =>
        void run(
          async () => {
            const result = await recordReceipt(invoice.id, {
              instalmentId: instalment.id,
              amount: amount.trim(),
              method,
              // Mandatory: it is the idempotency key. Without it a double-click books the client's payment
              // twice.
              reference: reference.trim(),
              // Today is left to the server, which knows the moment; an earlier day is sent as a day.
              ...(receivedOn === todayForDateInput()
                ? {}
                : { receivedAt: receivedOn }),
              ...(foreign
                ? {
                    currency,
                    exchangeRate: rate.trim(),
                    rateDate,
                    rateSource: rateSource.trim(),
                  }
                : {}),
            });
            setChosenId('');
            setAmount('');
            setReference('');
            await onDone();
            return result;
          },
          t('financeCreateError'),
          t('finReceiptRecordedToast'),
        )
      }
      submitLabel={submitLabel}
      busy={busy}
      variant="primary"
      style={financeFormStyle}
      data-collection-form={invoice.id}
      submitTestId={`record-receipt-${invoice.id}`}
      submitAttributes={{ 'data-record-receipt': invoice.id }}
    >
      {invoice.instalments.length > 1 ? (
        <Field label={t('m7InsWhich')}>
          {(fieldProps) => (
            <Select
              {...fieldProps}
              value={instalment.id}
              onChange={(e) => setChosenId(e.target.value)}
              data-receipt-instalment
            >
              {owed.map((n) => (
                <option key={n.id} value={n.id}>
                  {t('m7InsChoice', {
                    الرقم: String(n.sequence),
                    المبلغ: money(n.outstandingAmount),
                    التاريخ: formatDate(n.dueDate, language),
                  })}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      <Field label={t('financeReceivedViaLabel')}>
        {(fieldProps) => (
          <Select
            {...fieldProps}
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            {RECEIPT_METHOD_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {t(RECEIPT_METHOD_LABEL_KEY[m])}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {/* The balance stands beside the box and never inside it, where grey text reads as the value. */}
      <Field
        label={t('financeInstalmentAmountLabel')}
        name="amount"
        required
        hint={
          <span data-outstanding={invoice.id}>
            {t('financeOutstandingLabel')} {money(instalment.outstandingAmount)}
            {equals ? (
              <strong data-receipt-in-dinars>
                {' · '}
                {t('m7PayInDinars', { المبلغ: money(equals) })}
              </strong>
            ) : null}
          </span>
        }
      >
        {(fieldProps) => (
          <TextInput
            {...fieldProps}
            name="amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            required
          />
        )}
      </Field>
      {foreign ? (
        <>
          <Field label={t('m7PayCurrency')} name="currency" required>
            {(fieldProps) => (
              <Select
                {...fieldProps}
                name="currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                required
                data-receipt-currency
              >
                <option value="">{t('m10ChooseOne')}</option>
                {(currencies ?? []).map((c) => (
                  <option key={c.code} value={c.code}>
                    {language === 'AR' ? c.nameAr : c.nameEn}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('m7PayRate')} name="exchangeRate" required>
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                name="exchangeRate"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                inputMode="decimal"
                required
              />
            )}
          </Field>
          <DateField
            label={t('m7PayRateDay')}
            name="rateDate"
            value={rateDate}
            onChange={setRateDate}
            notFuture
            required
          />
          <Field label={t('m7PayRateSource')} name="rateSource" required>
            {(fieldProps) => (
              <TextInput
                {...fieldProps}
                name="rateSource"
                value={rateSource}
                onChange={(e) => setRateSource(e.target.value)}
                dir="auto"
                required
              />
            )}
          </Field>
        </>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        style={otherCurrencyStyle}
        disabled={busy}
        data-receipt-foreign={String(foreign)}
        onClick={() => (foreign ? setForeign(false) : void openForeign())}
      >
        {t(foreign ? 'm7PayDinar' : 'm7PayOther')}
      </Button>
      <DateField
        label={t('m7PayReceivedOn')}
        name="receivedOn"
        value={receivedOn}
        onChange={setReceivedOn}
        notFuture
        required
      />
      <Field
        label={t('financePaymentReferenceLabel')}
        name="reference"
        required
      >
        {(fieldProps) => (
          <TextInput
            {...fieldProps}
            name="reference"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            dir="auto"
            required
          />
        )}
      </Field>
    </ActForm>
  );
}
