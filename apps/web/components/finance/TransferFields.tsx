'use client';

import { useState } from 'react';
import {
  OUTGOING_MEANS_OPTIONS,
  type OutgoingMeans,
  type TransferInput,
} from '../../lib/finance/invoice-api';
import { OUTGOING_MEANS_LABEL } from '../../lib/finance/instalments';
import { useLanguage } from '../../lib/i18n/language-context';
import { DateField } from '../ui/DateField';
import { Field, TextInput, todayForDateInput } from '../ui/Field';
import { Select } from '../ui/Select';

/**
 * What an employee writes about one transfer to an insurer (module 8, owner decision 241/3): the real
 * day the money left, the bank's reference, and the means. One set of boxes for the transfer of one
 * instalment and for the transfer that covers several.
 */
export function useTransferFields() {
  const [transferredOn, setTransferredOn] = useState(() => todayForDateInput());
  const [reference, setReference] = useState('');
  const [means, setMeans] = useState<OutgoingMeans>(OUTGOING_MEANS_OPTIONS[0]);
  return {
    transferredOn,
    setTransferredOn,
    reference,
    setReference,
    means,
    setMeans,
    input: (): TransferInput => ({
      transferredOn,
      reference: reference.trim(),
      means,
    }),
    clear: () => setReference(''),
  };
}

/** The labels an `ActForm` needs for the three boxes, by `name`. */
export function useTransferLabels() {
  const { t } = useLanguage();
  return {
    transferredOn: t('m8RemDay'),
    reference: t('m8RemReference'),
    means: t('m8RemMeans'),
  };
}

export function TransferFields({
  fields,
  notBefore,
}: {
  fields: ReturnType<typeof useTransferFields>;
  /** The day the money was collected: a transfer cannot be dated before it. YYYY-MM-DD. */
  notBefore?: string;
}) {
  const { t } = useLanguage();
  return (
    <>
      <DateField
        label={t('m8RemDay')}
        name="transferredOn"
        value={fields.transferredOn}
        onChange={fields.setTransferredOn}
        notFuture
        min={notBefore}
        hint={t('m8RemDayHint')}
        required
      />
      <Field
        label={t('m8RemReference')}
        name="reference"
        hint={t('m8RemReferenceHint')}
        required
      >
        {(fieldProps) => (
          <TextInput
            {...fieldProps}
            name="reference"
            value={fields.reference}
            onChange={(e) => fields.setReference(e.target.value)}
            maxLength={120}
            dir="auto"
            required
          />
        )}
      </Field>
      <Field label={t('m8RemMeans')} name="means">
        {(fieldProps) => (
          <Select
            {...fieldProps}
            name="means"
            value={fields.means}
            onChange={(e) => fields.setMeans(e.target.value as OutgoingMeans)}
            data-transfer-means
          >
            {OUTGOING_MEANS_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {t(OUTGOING_MEANS_LABEL[m])}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </>
  );
}
