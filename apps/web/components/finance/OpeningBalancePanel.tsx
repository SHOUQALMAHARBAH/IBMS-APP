'use client';

import { useState } from 'react';

import { recordOpeningBalance } from '../../lib/finance/opening-balance-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { ActForm, Field, SidePanel, TextArea, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { EntitySearch } from '../ui/EntitySearch';
import { financeFormStyle, quietLineStyle } from './invoice.styles';

/** Entering an old debt (module 7 item 16): who, how much, since when, and where it comes from. */
export function OpeningBalancePanel({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [insurerId, setInsurerId] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [oldReference, setOldReference] = useState('');
  const [reason, setReason] = useState('');
  const labels = {
    customerId: t('m7ObCustomer'),
    amount: t('m7ObAmount'),
    dueDate: t('m7ObDue'),
    insurerId: t('m7ObInsurer'),
    oldReference: t('m7ObOldRef'),
    reason: t('m7ObReason'),
  };
  const errors = useFieldErrors(labels);

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      await recordOpeningBalance({
        customerId,
        amount: amount.trim(),
        dueDate,
        insurerId: insurerId || undefined,
        oldReference: oldReference.trim() || undefined,
        reason: reason.trim(),
      });
      await onSaved();
    } catch (err) {
      errors.capture(err, 'm7ObFailed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('m7ObPanel')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="opening-balance-panel"
    >
      <p style={quietLineStyle}>{t('m7ObIntro')}</p>
      <ActForm
        labels={labels}
        serverError={errors.fieldError}
        onValidSubmit={save}
        submitLabel={t('m7ObSave')}
        busyLabel={t('m7ObSaving')}
        busy={busy}
        variant="primary"
        style={financeFormStyle}
        submitTestId="opening-balance-save"
      >
        <EntitySearch
          kind="customer"
          name="customerId"
          value={customerId}
          onChange={setCustomerId}
          label={t('m7ObCustomer')}
          required
        />
        <Field
          label={t('m7ObAmount')}
          name="amount"
          required
          error={errors.fieldError('amount')}
        >
          {(props) => (
            <TextInput
              {...props}
              name="amount"
              required
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              data-testid="opening-balance-amount"
            />
          )}
        </Field>
        <DateField
          label={t('m7ObDue')}
          name="dueDate"
          hint={t('m7ObDueHint')}
          required
          value={dueDate}
          onChange={setDueDate}
          error={errors.fieldError('dueDate')}
          testId="opening-balance-due"
        />
        <EntitySearch
          kind="insurer"
          name="insurerId"
          value={insurerId}
          onChange={setInsurerId}
          label={t('m7ObInsurer')}
        />
        <p style={quietLineStyle}>{t('m7ObInsurerHint')}</p>
        <Field
          label={t('m7ObOldRef')}
          name="oldReference"
          error={errors.fieldError('oldReference')}
        >
          {(props) => (
            <TextInput
              {...props}
              name="oldReference"
              dir="auto"
              maxLength={120}
              value={oldReference}
              onChange={(e) => setOldReference(e.target.value)}
              data-testid="opening-balance-old-reference"
            />
          )}
        </Field>
        <Field
          label={t('m7ObReason')}
          name="reason"
          hint={t('m7ObReasonHint')}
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
              minLength={10}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              data-testid="opening-balance-reason"
            />
          )}
        </Field>
      </ActForm>
    </SidePanel>
  );
}
