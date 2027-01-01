'use client';

import { useState } from 'react';
import type {
  OtherCurrency,
  OtherCurrencyInput,
} from '../../lib/finance/money-api';
import { fromFils, inDinars, toFils } from '../../lib/finance/instalments';
import {
  listCurrencies,
  type BankRow,
} from '../../lib/provider/office-registration-api';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { CheckRow } from '../employee/staff-form';
import { Note } from '../ui/Panels';
import { Button } from '../ui/Button';
import { DateField } from '../ui/DateField';
import { Field, TextInput } from '../ui/Field';
import { Select } from '../ui/Select';
import { otherCurrencyStyle } from './invoice.styles';

/**
 * Money in another currency (module 7 item 8; owner decision 252/3): the amount in it, the rate, the rate's day and
 * where the rate came from. One set of boxes for a receipt, a cheque, a transfer and a refund. They stay folded away:
 * nearly every payment here is in dinars.
 */
export function useOtherCurrency() {
  const { t } = useLanguage();
  const [currencies, setCurrencies] = useState<BankRow[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [currency, setCurrency] = useState('');
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('');
  const [rateDate, setRateDate] = useState('');
  const [rateSource, setRateSource] = useState('');
  const [seen, setSeen] = useState(false);

  async function unfold() {
    setOpen(true);
    if (currencies !== null) return;
    try {
      setCurrencies((await listCurrencies()).filter((c) => c.code !== 'JOD'));
      setFailed(null);
    } catch (err) {
      setFailed(actionErrorText(err, t, 'm7PayCurrenciesFailed'));
    }
  }
  const rateInput = () => ({
    exchangeRate: rate.trim(),
    rateDate,
    rateSource: rateSource.trim(),
    ...(seen ? { exchangeDifferenceSeen: true } : {}),
  });
  return {
    currencies,
    failed,
    open,
    unfold,
    fold: () => setOpen(false),
    currency,
    setCurrency,
    amount,
    setAmount,
    rate,
    setRate,
    rateDate,
    setRateDate,
    rateSource,
    setRateSource,
    seen,
    setSeen,
    /** The rate alone: a cheque in another currency that the bank has just collected. */
    rateInput,
    /** What goes with the act: nothing at all for dinars. */
    input: (paid: string = amount): OtherCurrencyInput =>
      open ? { currency, currencyAmount: paid.trim(), ...rateInput() } : {},
    labels: {
      currency: t('m7PayCurrency'),
      currencyAmount: t('c1CurAmount'),
      exchangeRate: t('m7PayRate'),
      rateDate: t('m7PayRateDay'),
      rateSource: t('m7PayRateSource'),
      exchangeDifferenceSeen: t('c1CurSeen'),
    },
    clear: () => {
      setOpen(false);
      setCurrency('');
      setAmount('');
      setRate('');
      setRateDate('');
      setRateSource('');
      setSeen(false);
    },
  };
}
export type OtherCurrencyState = ReturnType<typeof useOtherCurrency>;

/** What the paid amount comes to above or below what it settles; null where nothing can be said yet. */
function differenceOf(
  settles: string | null,
  amount: string,
  rate: string,
): { equals: string; fils: number } | null {
  const equals = inDinars(amount, rate);
  const owed = settles === null ? null : toFils(settles);
  if (equals === null || owed === null) return null;
  return { equals, fils: (toFils(equals) ?? 0) - owed };
}

/** What it comes to in dinars beside what it settles, and the tick where the two differ. */
export function ExchangeDifference({
  state,
  amount,
  settles,
  incoming,
}: {
  state: OtherCurrencyState;
  amount: string;
  settles: string | null;
  incoming: boolean;
}) {
  const { t, language } = useLanguage();
  const found = differenceOf(settles, amount, state.rate);
  if (found === null || settles === null) return null;
  const money = (value: string) => formatMoney(value, language);
  if (found.fils === 0) {
    return (
      <Note tone="info" data-exchange-difference="0.000">
        {t('c1CurEqual', { المبلغ: money(found.equals) })}
      </Note>
    );
  }
  const gained = incoming ? found.fils > 0 : found.fils < 0;
  const size = fromFils(Math.abs(found.fils));
  return (
    <>
      <Note tone="warning" data-exchange-difference={fromFils(found.fils)}>
        {t(gained ? 'c1CurGain' : 'c1CurLoss', {
          المقابل: money(found.equals),
          المستحق: money(settles),
          الفرق: money(size),
        })}
      </Note>
      <CheckRow
        name="exchangeDifferenceSeen"
        required
        checked={state.seen}
        onChange={state.setSeen}
        testId="exchange-difference-seen"
      >
        {t('c1CurSeen')}
      </CheckRow>
    </>
  );
}

/** The rate, its day and where it came from. */
export function RateFields({ state }: { state: OtherCurrencyState }) {
  const { t } = useLanguage();
  return (
    <>
      <Field label={t('m7PayRate')} name="exchangeRate" required>
        {(props) => (
          <TextInput
            {...props}
            name="exchangeRate"
            value={state.rate}
            onChange={(e) => state.setRate(e.target.value)}
            inputMode="decimal"
            dir="ltr"
            required
          />
        )}
      </Field>
      <DateField
        label={t('m7PayRateDay')}
        name="rateDate"
        value={state.rateDate}
        onChange={state.setRateDate}
        notFuture
        required
      />
      <Field label={t('m7PayRateSource')} name="rateSource" required>
        {(props) => (
          <TextInput
            {...props}
            name="rateSource"
            value={state.rateSource}
            onChange={(e) => state.setRateSource(e.target.value)}
            maxLength={120}
            dir="auto"
            required
          />
        )}
      </Field>
    </>
  );
}

/** The whole set, behind one quiet link. */
export function OtherCurrencyFields({
  state,
  settles = null,
  incoming = false,
  ownAmount = true,
  busy = false,
}: {
  state: OtherCurrencyState;
  /** The dinars this act pays, where it pays a stated amount: the difference is measured from it. */
  settles?: string | null;
  incoming?: boolean;
  /** False where the form's own amount box already holds the amount in that currency. */
  ownAmount?: boolean;
  busy?: boolean;
}) {
  const { t, language } = useLanguage();
  return (
    <>
      {state.open ? (
        <>
          {state.failed ? (
            <Note tone="warning" role="alert">
              {state.failed}
            </Note>
          ) : null}
          <Field label={t('m7PayCurrency')} name="currency" required>
            {(props) => (
              <Select
                {...props}
                name="currency"
                value={state.currency}
                onChange={(e) => state.setCurrency(e.target.value)}
                required
                data-receipt-currency
              >
                <option value="">{t('m10ChooseOne')}</option>
                {(state.currencies ?? []).map((c) => (
                  <option key={c.code} value={c.code}>
                    {language === 'AR' ? c.nameAr : c.nameEn}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {ownAmount ? (
            <Field label={t('c1CurAmount')} name="currencyAmount" required>
              {(props) => (
                <TextInput
                  {...props}
                  name="currencyAmount"
                  value={state.amount}
                  onChange={(e) => state.setAmount(e.target.value)}
                  inputMode="decimal"
                  dir="ltr"
                  required
                />
              )}
            </Field>
          ) : null}
          <RateFields state={state} />
          {ownAmount ? (
            <ExchangeDifference
              state={state}
              amount={state.amount}
              settles={settles}
              incoming={incoming}
            />
          ) : null}
        </>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        style={otherCurrencyStyle}
        disabled={busy}
        data-receipt-foreign={String(state.open)}
        onClick={() => (state.open ? state.fold() : void state.unfold())}
      >
        {t(state.open ? 'm7PayDinar' : 'm7PayOther')}
      </Button>
    </>
  );
}

/** Under an amount in dinars: what really moved, and at which rate. */
export function InOtherCurrency({
  of,
}: {
  of:
    | (Pick<OtherCurrency, 'currency' | 'amount'> & {
        exchangeRate: string | null;
      })
    | null;
}) {
  const { t, language } = useLanguage();
  if (of === null) return null;
  return (
    <p style={cfQuietStyle} data-other-currency={of.currency}>
      {t('c1CurAtRate', {
        المبلغ: formatMoney(of.amount, language, of.currency),
        السعر: ltrIsolate(of.exchangeRate ?? '—'),
      })}
    </p>
  );
}
