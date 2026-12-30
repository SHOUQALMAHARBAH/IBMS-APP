'use client';

import { useState } from 'react';
import { officeReturnPolicy } from '../../lib/gate/gate-policy-office-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  contractQuietStyle,
  contractStackStyle,
} from '../policy/contract.styles';
import { ActForm, Field, SidePanel, TextArea } from '../ui';
import { GATE_REASON_MIN_LENGTH } from './use-gate-act';

/** Item 5 — the office does not edit what the company stated: a mistake goes back with its reason. */
export function OfficeReturnPanel({
  gatePolicyId,
  onClose,
  onReturned,
}: {
  gatePolicyId: string;
  onClose: () => void;
  onReturned: () => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function giveBack() {
    setBusy(true);
    setError(null);
    try {
      await officeReturnPolicy(gatePolicyId, reason.trim());
      await onReturned();
    } catch (err) {
      setError(actionErrorText(err, t, 'm19OiReturnError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('m19OiReturnHeading')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="gate-return-panel"
    >
      <ActForm
        labels={{ returnReason: t('m19OiReturnReason') }}
        style={contractStackStyle}
        onValidSubmit={giveBack}
        submitLabel={t('m19OiReturn')}
        busy={busy}
        variant="primary"
        submitTestId="gate-return-submit"
      >
        <p style={contractQuietStyle}>{t('m19OiReturnWhat')}</p>
        <Field
          label={t('m19OiReturnReason')}
          name="returnReason"
          hint={t('m19OiReturnHint')}
          required
        >
          {(props) => (
            <TextArea
              {...props}
              name="returnReason"
              dir="auto"
              rows={4}
              required
              minLength={GATE_REASON_MIN_LENGTH}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
        </Field>
      </ActForm>
    </SidePanel>
  );
}
