'use client';

import { useState } from 'react';
import {
  recordRemittance,
  type Invoice,
  type InvoiceInstalment,
} from '../../lib/finance/invoice-api';
import { jordanDayOf } from '../../lib/finance/instalments';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { ActForm } from '../ui/ActForm';
import { Field } from '../ui/Field';
import { Select } from '../ui/Select';
import { financeFormStyle, quietLineStyle } from './invoice.styles';
import {
  TransferFields,
  useTransferFields,
  useTransferLabels,
} from './TransferFields';

/**
 * One instalment's share goes to the insurer: its premium, its tax and its fees (owner decision 241/1),
 * on the real day of the transfer and under the bank's reference (241/3). The one remittance form of
 * the product: the invoice's page, the invoice list's panel and the policy's finance pane draw it.
 *
 * What is sent is what the api says is left of the instalment. For an invoice whose premium went before
 * the tax and the fees counted, that is the tax and the fees alone, by this same act.
 */
export function RemittanceForm({
  invoice,
  waiting,
  busy,
  run,
  onDone,
  submitLabelKey,
}: {
  invoice: Invoice;
  /** The instalments that wait to go to the insurer, the earliest first. Never empty. */
  waiting: readonly InvoiceInstalment[];
  busy: boolean;
  run: (
    step: () => Promise<unknown>,
    failMsg: string,
    okMsg?: string,
  ) => Promise<void>;
  onDone: () => void | Promise<void>;
  /** The caller's own word for the act; one that carries `{amount}` is given what goes. */
  submitLabelKey: TranslationKey;
}) {
  const { t, language } = useLanguage();
  const [chosenId, setChosenId] = useState('');
  const fields = useTransferFields();
  const labels = useTransferLabels(fields);
  const instalment = waiting.find((n) => n.id === chosenId) ?? waiting[0];
  const money = (value: string) =>
    formatMoney(value, language, invoice.currency);
  const share = instalment.insurerShare;

  return (
    <ActForm
      labels={labels}
      onValidSubmit={() =>
        void run(
          async () => {
            const result = await recordRemittance(invoice.id, {
              instalmentId: instalment.id,
              ...fields.input(),
            });
            setChosenId('');
            fields.clear();
            await onDone();
            return result;
          },
          t('financeCreateError'),
          t('m8RemRecorded'),
        )
      }
      submitLabel={t(submitLabelKey, { amount: money(share.left) })}
      busy={busy}
      variant="primary"
      style={financeFormStyle}
      data-remittance-form={invoice.id}
      submitTestId={`record-remittance-${invoice.id}`}
      submitAttributes={{
        'data-record-remittance': invoice.id,
        'data-instalment': String(instalment.sequence),
      }}
    >
      {waiting.length > 1 ? (
        <Field label={t('m7InsWhich')}>
          {(fieldProps) => (
            <Select
              {...fieldProps}
              value={instalment.id}
              onChange={(e) => setChosenId(e.target.value)}
              data-remittance-instalment
            >
              {waiting.map((n) => (
                <option key={n.id} value={n.id}>
                  {t('m8RemChoice', {
                    الرقم: String(n.sequence),
                    المبلغ: money(n.insurerShare.left),
                  })}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      {/* The figures stand before the boxes: what goes, and of what it is made. */}
      <p style={quietLineStyle} data-remittance-goes={share.left}>
        {instalment.partlyRemitted ? (
          <strong>{t('m8ShareLeft')} </strong>
        ) : null}
        {t('m8RemGoes', {
          المبلغ: money(share.left),
          القسط: money(share.leftPremium),
          الضريبة: money(share.leftTax),
          الرسوم: money(share.leftFees),
        })}
      </p>
      <TransferFields
        fields={fields}
        settles={share.left}
        notBefore={
          instalment.collectedAt
            ? jordanDayOf(instalment.collectedAt)
            : undefined
        }
      />
    </ActForm>
  );
}
