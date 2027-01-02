'use client';

import { useState } from 'react';

import {
  CANCELLATION_BASIS_OPTIONS,
  requestCancellation,
  type CancellationBasis,
} from '../../lib/endorsement/endorsement-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import type { Policy } from '../../lib/policy/policy-api';
import { MandateReasonField } from '../mandate/MandateReasonField';
import { ActForm, Field, SidePanel, TextArea } from '../ui';
import { DateField } from '../ui/DateField';
import { Select } from '../ui/Select';
import { contractStackStyle } from './contract.styles';

/**
 * ASKING FOR A CANCELLATION. ⚠️ The date is the FIRST day not covered — `claim.config.ts` reads
 * `effectiveFrom <= lossDate < effectiveTo` and the return premium counts from it — and the hint says so.
 */
export function CancellationRequestPanel({
  policy,
  onClose,
  onDone,
}: {
  policy: Policy;
  onClose: () => void;
  onDone: () => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [basis, setBasis] = useState<CancellationBasis>('pro_rata');
  const [ceasesOn, setCeasesOn] = useState('');
  const [mandateReason, setMandateReason] = useState('');
  const labels = {
    reason: t('endorsementCancellationReasonLabel'),
    basis: t('endorsementCancellationBasisLabel'),
    effectiveFrom: t('endorsementCoverCeases'),
    mandateReason: t('m4ReasonLabel'),
  };
  const errors = useFieldErrors(labels);

  async function submit() {
    setBusy(true);
    errors.clear();
    try {
      await requestCancellation(policy.id, {
        reason: reason.trim(),
        basis,
        effectiveFrom: ceasesOn,
        mandateReason: mandateReason.trim() || undefined,
      });
      await onDone();
    } catch (err) {
      errors.capture(err, 'endorsementActionError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('endorsementRequestCancellation')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="cancellation-panel"
    >
      <ActForm
        labels={labels}
        serverError={errors.fieldError}
        onValidSubmit={submit}
        submitLabel={t('endorsementCancelButton')}
        busyLabel={t('endorsementRequesting')}
        busy={busy}
        variant="primary"
        style={contractStackStyle}
        submitTestId="endorsement-cancel"
      >
        <Field
          label={t('endorsementCancellationReasonLabel')}
          hint={t('c1ReasonNoNames')}
          name="reason"
          required
          error={errors.fieldError('reason')}
        >
          {(props) => (
            <TextArea
              {...props}
              name="reason"
              dir="auto"
              rows={3}
              required
              minLength={3}
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              data-testid="cancellation-reason"
            />
          )}
        </Field>
        <Field
          label={t('endorsementCancellationBasisLabel')}
          name="basis"
          error={errors.fieldError('basis')}
        >
          {(props) => (
            <Select
              {...props}
              name="basis"
              value={basis}
              onChange={(e) => setBasis(e.target.value as CancellationBasis)}
              data-testid="cancellation-basis"
            >
              {CANCELLATION_BASIS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.labelKey)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <DateField
          label={t('endorsementCoverCeases')}
          name="effectiveFrom"
          hint={t('endorsementCoverCeasesHint')}
          required
          value={ceasesOn}
          onChange={setCeasesOn}
          error={errors.fieldError('effectiveFrom')}
          testId="cancellation-date"
        />
        <MandateReasonField
          operation="REQUEST_ENDORSEMENT"
          subjectId={policy.id}
          value={mandateReason}
          onChange={setMandateReason}
        />
      </ActForm>
    </SidePanel>
  );
}
