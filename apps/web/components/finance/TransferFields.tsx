'use client';

import { useState } from 'react';
import type { TransferInput } from '../../lib/finance/invoice-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import { MeansFields, useMeansFields } from './MeansFields';

/**
 * What an employee writes about one transfer to an insurer (module 8, owner decision 241/3): the real
 * day the money left, the bank's reference, and the means. One set of boxes for the transfer of one
 * instalment and for the transfer that covers several.
 */
export function useTransferFields() {
  const [transferredOn, setTransferredOn] = useState(() => todayForDateInput());
  const means = useMeansFields('out');
  return {
    transferredOn,
    setTransferredOn,
    means,
    input: (): TransferInput => ({
      transferredOn,
      reference: means.reference.trim(),
      means: means.chosen?.means,
    }),
    clear: () => {
      setTransferredOn(todayForDateInput());
      means.clear();
    },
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
      <MeansFields
        state={fields.means}
        testId="transfer-means"
        ownReference={{ label: 'm8RemReference', hint: 'm8RemReferenceHint' }}
      />
    </>
  );
}
