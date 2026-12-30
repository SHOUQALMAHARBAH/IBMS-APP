'use client';

import { useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  withdrawRenewalStatement,
  type RenewalCaseRecord,
  type RenewalStatementKind,
} from '../../lib/renewal/renewal-api';
import { STATEMENT_WORD } from '../../lib/renewal/renewal-words';
import { ActForm, Field, SidePanel, TextArea } from '../ui';
import {
  rrFormStyle,
  rrLineStyle,
  rrQuietStyle,
} from './renewal-record.styles';

/**
 * OWNER DECISION 243/3 — a statement recorded by mistake is withdrawn with a written reason. The
 * statement and its withdrawal both stay on the record.
 */
export function RenewalWithdrawPanel({
  record,
  statement,
  onClose,
  onSaved,
}: {
  record: RenewalCaseRecord;
  statement: RenewalStatementKind;
  onClose: () => void;
  onSaved: (record: RenewalCaseRecord) => void;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const labels = { reason: t('m18kWithdrawReason') };
  const errors = useFieldErrors(labels);

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      onSaved(
        await withdrawRenewalStatement(record.id, {
          kind: statement,
          reason: reason.trim(),
        }),
      );
    } catch (err) {
      errors.capture(err, 'm18kActionError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('m18kWithdraw')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="renewal-withdraw-panel"
    >
      <ActForm
        labels={labels}
        serverError={errors.fieldError}
        onValidSubmit={save}
        submitLabel={t('m18kWithdraw')}
        busyLabel={t('commonWorking')}
        busy={busy}
        variant="primary"
        style={rrFormStyle}
        submitTestId="renewal-withdraw-save"
      >
        <p style={rrLineStyle}>
          <strong>{t(STATEMENT_WORD[statement])}</strong>
        </p>
        <p style={rrQuietStyle}>{t('m18kWithdrawIntro')}</p>
        <Field
          label={t('m18kWithdrawReason')}
          name="reason"
          required
          error={errors.fieldError('reason')}
        >
          {(props) => (
            <TextArea
              {...props}
              name="reason"
              required
              dir="auto"
              minLength={10}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              data-testid="renewal-withdraw-reason"
            />
          )}
        </Field>
      </ActForm>
    </SidePanel>
  );
}
