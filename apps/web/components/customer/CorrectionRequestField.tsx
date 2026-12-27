'use client';

import { useEffect, useState } from 'react';

import {
  listCorrectionRequests,
  type OpenCorrectionRequest,
} from '../../lib/customer/customer-api';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { Field, Hint, Select } from '../ui';

const STATUS_LABEL: Readonly<
  Record<OpenCorrectionRequest['status'], TranslationKey>
> = {
  RECEIVED: 'dsrStatusReceived',
  IDENTITY_VERIFIED: 'dsrStatusIdentityVerified',
  IN_PROGRESS: 'dsrStatusInProgress',
};

/**
 * Which data-subject request a correction answers — chosen from the customer's own open correction
 * requests, never typed (owner decision 234, question 24).
 */
export function CorrectionRequestField({
  customerId,
  value,
  onChange,
  testId,
}: {
  customerId: string;
  value: string;
  onChange: (id: string) => void;
  testId: string;
}) {
  const { t, language } = useLanguage();
  const [requests, setRequests] = useState<OpenCorrectionRequest[] | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const rows = await listCorrectionRequests(customerId);
        if (!cancelled) setRequests(rows);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  if (failed)
    return (
      <Hint id={`${testId}-failed`}>{t('m4CorrectionRequestsFailed')}</Hint>
    );
  if (requests === null)
    return <Hint id={`${testId}-loading`}>{t('commonLoading')}</Hint>;
  if (requests.length === 0)
    return <Hint id={`${testId}-none`}>{t('m4CorrectionRequestsNone')}</Hint>;
  return (
    <Field label={t('m4CorrectionRequest')} hint={t('m4CorrectionRequestHint')}>
      {(fp) => (
        <Select
          {...fp}
          data-testid={testId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{t('m4CorrectionRequestNo')}</option>
          {requests.map((r) => (
            <option key={r.id} value={r.id}>
              {t('m4CorrectionRequestRow', {
                date: formatDate(r.receivedAt, language),
                status: t(STATUS_LABEL[r.status]),
              })}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
