'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  recordReceipt,
  type Invoice,
  type InvoiceInstalment,
} from '../../lib/finance/invoice-api';
import { fromFils, inDinars, toFils } from '../../lib/finance/instalments';
import {
  listCurrencies,
  type BankRow,
} from '../../lib/provider/office-registration-api';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { announceArrival } from '../../lib/navigation/arrival';
import { ActForm } from '../ui/ActForm';
import { Button } from '../ui/Button';
import { DateField } from '../ui/DateField';
import { Field, TextInput, todayForDateInput } from '../ui/Field';
import { Select } from '../ui/Select';
import { ApiError } from '../../lib/auth/api-client';
import { CheckRow } from '../employee/staff-form';
import { Note } from '../ui/Panels';
import { financeFormStyle, otherCurrencyStyle } from './invoice.styles';
import { MeansFields, useMeansFields, useMeansLabels } from './MeansFields';
import { REPEATED_RECEIPT } from './money-act';
import {
  asksBarredDeclaration,
  MoneyDeclaration,
  useMoneyDeclaration,
} from './MoneyDeclaration';

/** What a customer owes on it. A debt closed uncollected is still his: money that comes late lands here. */
const owedOn = (n: InvoiceInstalment): string =>
  n.closedUncollectedAt === null
    ? n.outstandingAmount
    : fromFils((toFils(n.amount) ?? 0) - (toFils(n.collectedAmount) ?? 0));

const looksRepeated = (err: unknown): boolean =>
  err instanceof ApiError && err.code === REPEATED_RECEIPT;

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
  const [amount, setAmount] = useState('');
  const [receivedOn, setReceivedOn] = useState(() => todayForDateInput());
  const [currencies, setCurrencies] = useState<BankRow[] | null>(null);
  const [foreign, setForeign] = useState(false);
  const [currency, setCurrency] = useState('');
  const [rate, setRate] = useState('');
  const [rateDate, setRateDate] = useState('');
  const [rateSource, setRateSource] = useState('');
  const means = useMeansFields('in');
  const meansLabels = useMeansLabels(means);
  const [repeated, setRepeated] = useState(false);
  const [another, setAnother] = useState(false);
  const [barred, setBarred] = useState(false);
  const declaration = useMoneyDeclaration();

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
        ...meansLabels,
        receivedOn: t('m7PayReceivedOn'),
        currency: t('m7PayCurrency'),
        exchangeRate: t('m7PayRate'),
        rateDate: t('m7PayRateDay'),
        rateSource: t('m7PayRateSource'),
      }}
      onValidSubmit={() =>
        void run(
          async () => {
            const { means: method, ...how } = means.input();
            let result: Awaited<ReturnType<typeof recordReceipt>>;
            try {
              result = await recordReceipt(invoice.id, {
                instalmentId: instalment.id,
                amount: amount.trim(),
                method,
                ...how,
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
                ...(repeated && another ? { anotherPayment: true } : {}),
                ...(barred ? declaration.input() : {}),
              });
            } catch (err) {
              if (asksBarredDeclaration(err)) setBarred(true);
              if (looksRepeated(err)) setRepeated(true);
              throw err;
            }
            setChosenId('');
            setAmount('');
            means.clear();
            setRepeated(false);
            setAnother(false);
            // The next receipt is asked for itself: one declaration covers one act.
            setBarred(false);
            declaration.clear();
            await onDone();
            return result;
          },
          t('financeCreateError'),
          t('finReceiptRecordedToast'),
        )
      }
      submitLabel={barred ? t('m8DecSubmit') : submitLabel}
      blockedReason={means.chosen?.cheque ? t('m8RcChequeBlocked') : undefined}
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
                    المبلغ: money(owedOn(n)),
                    التاريخ: formatDate(n.dueDate, language),
                  })}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      <MeansFields state={means} testId="receipt-means" />
      {means.chosen?.cheque ? (
        <Note tone="info" data-testid="receipt-is-a-cheque">
          {t('m8RcChequeNote')}{' '}
          <Link
            href={`/cheques?customer=${invoice.customerId}&instalment=${instalment.id}`}
          >
            {t('m8ChRecordIn')}
          </Link>
        </Note>
      ) : null}
      {/* The balance stands beside the box and never inside it, where grey text reads as the value. */}
      <Field
        label={t('financeInstalmentAmountLabel')}
        name="amount"
        required
        hint={
          <span data-outstanding={invoice.id}>
            {t('financeOutstandingLabel')} {money(owedOn(instalment))}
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
      {repeated ? (
        <CheckRow
          name="anotherPayment"
          required
          checked={another}
          onChange={setAnother}
          testId="receipt-another-payment"
        >
          {t('m8RcAnother')}
        </CheckRow>
      ) : null}
      {barred ? (
        <MoneyDeclaration
          name="barred-premium"
          state={declaration}
          lawfulWay={
            <>
              <span>{t('m8LawfulBarred')}</span>
              <Link
                href={`/invoices/${invoice.id}?direct=${instalment.id}`}
                onClick={announceArrival}
                data-testid="lawful-direct"
              >
                {t('m8DpHeading')}
              </Link>
            </>
          }
        />
      ) : null}
    </ActForm>
  );
}
