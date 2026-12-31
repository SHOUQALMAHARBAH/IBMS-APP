'use client';

import { useCallback, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import {
  listCustomerFees,
  recordCustomerFee,
} from '../../lib/commission/commission-ledger-api';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
} from '../claim/claim-follow.styles';
import { PanelSubmit, TextField } from '../employee/staff-form';
import {
  MoneyDeclaration,
  useMoneyDeclaration,
} from '../finance/MoneyDeclaration';
import { useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { moneyPartStyle } from '../finance/money.styles';
import { Button, Field, Form, SidePanel, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';

/**
 * MODULE 9 item 10 — a fee the customer pays the office beside the insurer's commission. Art. 16/ي/٧ forbids
 * the two together, so the form is the declared window: the article, the reason and the acknowledgement.
 */
export function CustomerFeeCard({ policyId }: { policyId: string }) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const act = useMoneyAct('m9cActFailed');
  const fetcher = useCallback(() => listCustomerFees(policyId), [policyId]);
  const { data, failed, reload } = useMoneyData(fetcher, 'm9cFeeLoadError');
  const canRecord = hasPermission(user, 'customer-fee.record');

  return (
    <section style={cfCardStyle} data-testid="customer-fees">
      <h3 style={cfHeadingStyle}>{t('m9cFeeTitle')}</h3>
      <p style={cfQuietStyle}>{t('m9cFeeIntro')}</p>
      {failed ? (
        <MoneyLoadFailed title={failed} onRetry={() => void reload()} />
      ) : null}
      {data && data.items.length === 0 ? (
        <p style={cfLineStyle}>{t('m9cFeeNone')}</p>
      ) : null}
      {data?.items.map((fee) => (
        <div key={fee.id} style={moneyPartStyle} data-customer-fee={fee.id}>
          <strong>{formatMoney(fee.amount, language)}</strong>
          <p style={cfLineStyle}>
            <bdi>{fee.forWhat}</bdi>
          </p>
          <p style={cfQuietStyle}>
            {t('m9cFeeLine', {
              التاريخ: formatDate(fee.agreedOn, language),
              الاسم: fee.declaredByName,
              السبب: fee.declarationReason,
            })}
          </p>
        </div>
      ))}
      {canRecord ? (
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              act.start();
              setOpen(true);
            }}
            data-testid="customer-fee-open"
          >
            {t('m9cFeeOpen')}
          </Button>
        </div>
      ) : null}
      <SidePanel
        open={open}
        heading={t('m9cFeeOpen')}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(false)}
        error={act.error}
        testId="customer-fee-panel"
      >
        {open ? (
          <FeeForm
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await recordCustomerFee({ policyId, ...input });
                setOpen(false);
                act.say(t('m9cFeeDone'));
                await reload();
              })
            }
          />
        ) : null}
      </SidePanel>
      {act.toast}
    </section>
  );
}

function FeeForm({
  busy,
  onSend,
}: {
  busy: boolean;
  onSend: (
    input: Omit<Parameters<typeof recordCustomerFee>[0], 'policyId'>,
  ) => void;
}) {
  const { t } = useLanguage();
  const [amount, setAmount] = useState('');
  const [forWhat, setForWhat] = useState('');
  const [agreedOn, setAgreedOn] = useState(() => todayForDateInput());
  const declaration = useMoneyDeclaration();
  return (
    <Form
      labels={{
        amount: t('m9cFeeAmount'),
        forWhat: t('m9cFeeFor'),
        agreedOn: t('m9cFeeDay'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          amount: amount.trim(),
          forWhat: forWhat.trim(),
          agreedOn,
          ...declaration.input(),
        })
      }
    >
      <Field label={t('m9cFeeAmount')} name="amount" required>
        {(props) => (
          <TextInput
            {...props}
            name="amount"
            required
            inputMode="decimal"
            dir="ltr"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            data-testid="customer-fee-amount"
          />
        )}
      </Field>
      <TextField
        label={t('m9cFeeFor')}
        hint={t('m9cFeeForHint')}
        name="forWhat"
        required
        maxLength={300}
        value={forWhat}
        onChange={setForWhat}
        testId="customer-fee-for"
      />
      <DateField
        label={t('m9cFeeDay')}
        name="agreedOn"
        value={agreedOn}
        onChange={setAgreedOn}
        notFuture
        required
      />
      <MoneyDeclaration
        name="fee-and-commission"
        state={declaration}
        lawfulWay={<p style={cfLineStyle}>{t('m9cFeeLawful')}</p>}
      />
      <PanelSubmit
        label={t('m9cFeeOpen')}
        busy={busy}
        testId="customer-fee-submit"
      />
    </Form>
  );
}
