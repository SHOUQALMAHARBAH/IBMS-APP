'use client';

import { useState } from 'react';
import {
  recordExchange,
  type HeldCurrency,
  type NumberSeries,
} from '../../lib/finance/money-api';
import { SERIES_LABEL } from '../../lib/finance/money-words';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfFormStyle,
  cfGridStyle,
  cfHeadingStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, PanelSubmit, TextField } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import { Button, Field, Form, SidePanel, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';

/**
 * Owner decision 252/3 — the trust account shows each currency apart, and the day the bank turns one into dinars is
 * recorded here: what it gave above or below what that currency was received for is a difference on its own.
 */
export function HeldCurrencies({
  currencies,
  canManage,
  onChanged,
}: {
  currencies: readonly HeldCurrency[];
  canManage: boolean;
  onChanged: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const act = useMoneyAct('c1CurExchangeFailed');
  const [exchanging, setExchanging] = useState<HeldCurrency | null>(null);
  return (
    <>
      {currencies.length === 0 ? null : (
        <section data-testid="held-currencies">
          <h2 style={cfHeadingStyle}>{t('c1CurHeading')}</h2>
          <p style={cfQuietStyle}>{t('c1CurLead')}</p>
          <div style={cfGridStyle}>
            {currencies.map((c) => (
              <div
                key={c.currency}
                style={cfCardStyle}
                data-held-currency={c.currency}
              >
                <strong>{formatMoney(c.amount, language, c.currency)}</strong>
                {c.currency === 'JOD' ? null : (
                  <p style={cfQuietStyle}>
                    {t('c1CurHeldDinars', {
                      المبلغ: formatMoney(c.dinars, language),
                    })}
                  </p>
                )}
                {canManage && c.currency !== 'JOD' ? (
                  <div style={cfRowStyle}>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        act.start();
                        setExchanging(c);
                      }}
                      data-exchange-currency={c.currency}
                    >
                      {t('c1CurExchange')}
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      )}
      <SidePanel
        open={exchanging !== null}
        heading={t('c1CurExchange')}
        closeLabel={t('commonClose')}
        onClose={() => setExchanging(null)}
        error={act.error}
        testId="currency-exchange-panel"
      >
        {exchanging === null ? null : (
          <ExchangeForm
            key={exchanging.currency}
            held={exchanging}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                const done = await recordExchange({
                  ...input,
                  currency: exchanging.currency,
                });
                setExchanging(null);
                act.say(
                  t('c1CurExchangeDone', {
                    الرقم: ltrIsolate(done.voucherNumber),
                  }),
                );
                await onChanged();
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </>
  );
}

function ExchangeForm({
  held,
  busy,
  onSend,
}: {
  held: HeldCurrency;
  busy: boolean;
  onSend: (
    input: Omit<Parameters<typeof recordExchange>[0], 'currency'>,
  ) => void;
}) {
  const { t, language } = useLanguage();
  const [series, setSeries] = useState<NumberSeries | ''>('GENERAL');
  const [amount, setAmount] = useState('');
  const [dinars, setDinars] = useState('');
  const [occurredOn, setOccurredOn] = useState(() => todayForDateInput());
  const [reference, setReference] = useState('');
  const sums = [
    {
      name: 'currencyAmount',
      label: t('c1CurExchangeAmount'),
      value: amount,
      set: setAmount,
    },
    {
      name: 'dinars',
      label: t('c1CurExchangeDinars'),
      value: dinars,
      set: setDinars,
    },
  ];
  return (
    <Form
      labels={{
        ...Object.fromEntries(sums.map((s) => [s.name, s.label])),
        occurredOn: t('m8ColDay'),
        reference: t('m8RemReference'),
        series: t('m8TaServes'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (series !== '') {
          onSend({
            series,
            currencyAmount: amount.trim(),
            dinars: dinars.trim(),
            occurredOn,
            reference: reference.trim(),
          });
        }
      }}
    >
      <p style={cfQuietStyle}>
        {t('c1CurExchangeIntro', {
          الموجود: formatMoney(held.amount, language, held.currency),
        })}
      </p>
      {sums.map((s) => (
        <Field key={s.name} label={s.label} name={s.name} required>
          {(props) => (
            <TextInput
              {...props}
              name={s.name}
              required
              inputMode="decimal"
              dir="ltr"
              value={s.value}
              onChange={(e) => s.set(e.target.value)}
              data-testid={`exchange-${s.name}`}
            />
          )}
        </Field>
      ))}
      <DateField
        label={t('m8ColDay')}
        name="occurredOn"
        value={occurredOn}
        onChange={setOccurredOn}
        notFuture
        required
      />
      <TextField
        label={t('m8RemReference')}
        name="reference"
        required
        maxLength={120}
        value={reference}
        onChange={setReference}
        testId="exchange-reference"
      />
      <ChoiceField
        label={t('m8TaServes')}
        name="series"
        required
        value={series}
        onChange={setSeries}
        options={(['GENERAL', 'LIFE'] as const).map((value) => ({
          value,
          label: t(SERIES_LABEL[value]),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="exchange-series"
      />
      <PanelSubmit
        label={t('c1CurExchange')}
        busy={busy}
        testId="exchange-submit"
      />
    </Form>
  );
}
