'use client';

import { useState } from 'react';
import { recordDirectPayment } from '../../lib/finance/money-api';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import { cfFormStyle, cfQuietStyle } from '../claim/claim-follow.styles';
import { PanelSubmit, TextField, useAct } from '../employee/staff-form';
import { PaperUpload } from '../paper/PaperUpload';
import { Field, Form, SidePanel, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';

/**
 * MODULE 8 item 2 — the customer paid the insurer himself, all that is left of the instalment or a part of
 * it (owner decision 244/4). A fact and not a movement: nothing enters the office's books, the commission
 * on it is still earned, and what he did not pay stays owed. The one form of
 * it: the invoice's page and the unpaid instalments both open this.
 */
export function DirectPaymentPanel({
  instalment,
  formAddress,
  onClose,
  onDone,
}: {
  /** Null while the panel is closed. */
  instalment: PaidInstalment | null;
  formAddress: string;
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) {
  const { t } = useLanguage();
  const act = useAct('m8DpFailed');
  return (
    <SidePanel
      open={instalment !== null}
      heading={t('m8DpHeading')}
      closeLabel={t('commonClose')}
      onClose={() => {
        act.setError(null);
        onClose();
      }}
      error={act.error}
      testId="direct-payment-panel"
    >
      {instalment === null ? null : (
        <DirectPaymentForm
          // What was typed for one instalment never stands on the next.
          key={instalment.id}
          instalment={instalment}
          formAddress={formAddress}
          busy={act.busy}
          onSend={(input) =>
            void act.run(async () => {
              await recordDirectPayment(instalment.id, input);
              await onDone();
            })
          }
        />
      )}
    </SidePanel>
  );
}

interface PaidInstalment {
  id: string;
  /** What he may still have paid: not received, not paid directly, on no waiting cheque. */
  left: string;
  currency: string;
}

function DirectPaymentForm({
  instalment,
  formAddress,
  busy,
  onSend,
}: {
  instalment: PaidInstalment;
  formAddress: string;
  busy: boolean;
  onSend: (input: Parameters<typeof recordDirectPayment>[1]) => void;
}) {
  const { t, language } = useLanguage();
  const [amount, setAmount] = useState(instalment.left);
  const [paidOn, setPaidOn] = useState(() => todayForDateInput());
  const [reference, setReference] = useState('');
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  return (
    <Form
      labels={{
        amount: t('m9mDirectAmount'),
        paidOn: t('m8DpDay'),
        reference: t('m8DpReference'),
        paper: t('m8DpPaper'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          amount: amount.trim(),
          paidOn,
          ...(reference.trim() ? { reference: reference.trim() } : {}),
          ...(paper ? { paperId: paper.id } : {}),
        })
      }
    >
      <p style={cfQuietStyle}>
        {t('m9mDirectIntro', {
          المبلغ: formatMoney(instalment.left, language, instalment.currency),
        })}
      </p>
      <Field label={t('m9mDirectAmount')} name="amount" required>
        {(props) => (
          <TextInput
            {...props}
            name="amount"
            required
            inputMode="decimal"
            dir="ltr"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            data-testid="direct-payment-amount"
          />
        )}
      </Field>
      <DateField
        label={t('m8DpDay')}
        name="paidOn"
        value={paidOn}
        onChange={setPaidOn}
        notFuture
        required
      />
      <TextField
        label={t('m8DpReference')}
        hint={t('m8DpReferenceHint')}
        name="reference"
        maxLength={120}
        value={reference}
        onChange={setReference}
        testId="direct-payment-reference"
      />
      <PaperUpload
        label={t('m8DpPaper')}
        name="paper"
        value={paper}
        onChange={setPaper}
        formAddress={formAddress}
        testId="direct-payment-paper"
      />
      <PanelSubmit
        label={t('m8DpSubmit')}
        busy={busy}
        testId="direct-payment-submit"
      />
    </Form>
  );
}
