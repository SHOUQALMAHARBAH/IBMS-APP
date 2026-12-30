'use client';

import { useState } from 'react';
import {
  officeReceivePolicy,
  type ArrivedPolicy,
  type OfficeIssuance,
} from '../../lib/gate/gate-policy-office-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import { MandateReasonField } from '../mandate/MandateReasonField';
import { useScreeningWarningGate } from '../module15/ScreeningWarningGate';
import { contentWord } from '../policy/ContractFields';
import {
  contractBlockStyle,
  contractHeadingStyle,
  contractListStyle,
  contractQuietStyle,
  contractStackStyle,
} from '../policy/contract.styles';
import { PolicyFacts } from '../policy/IssuanceCheckStep';
import { ActForm, Field, Note, SidePanel, TextArea } from '../ui';
import { GATE_REASON_MIN_LENGTH } from './use-gate-act';

/**
 * TAKING THE POLICY THE COMPANY SENT (module 19 part 2 item 5). Nothing of it is typed here: the panel
 * asks only for the reasons module 7 asks for — what the contract lacks, what it resembles, why it is paid
 * in parts, why there is no mandate — and each only where there is something to answer.
 *
 * What it resembles is known once the policy has its place in the office, so the first press may come back
 * with that question; `issuance` is then read again and the panel shows the policies.
 */
export function OfficeReceivePanel({
  policy,
  issuance,
  rfqId,
  onClose,
  onRefused,
  onReceived,
}: {
  policy: ArrivedPolicy;
  issuance: OfficeIssuance;
  rfqId: string;
  onClose: () => void;
  /** Read again: a refusal may have shown what the policy resembles. */
  onRefused: () => Promise<void>;
  onReceived: (invoiceWaitsFor: string | null) => Promise<void>;
}) {
  const { t } = useLanguage();
  const screening = useScreeningWarningGate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState('');
  const [similar, setSimilar] = useState('');
  const [split, setSplit] = useState(policy.splitReason ?? '');
  const [mandate, setMandate] = useState('');

  const lacking = policy.missingContent;
  const resembles = issuance.check?.similar ?? [];
  const copyOf = issuance.check?.exactDuplicate ?? null;
  const inParts = policy.instalments.length > 1;

  function receive() {
    void screening.ask(issuance.customerId, (screeningWarningReason) => {
      void (async () => {
        setBusy(true);
        setError(null);
        try {
          const { invoiceWaitsFor } = await officeReceivePolicy(policy.id, {
            missingContentReason: missing.trim() || undefined,
            similarPolicyReason: similar.trim() || undefined,
            splitReason: inParts ? split.trim() || undefined : undefined,
            mandateReason: mandate.trim() || undefined,
            screeningWarningReason,
          });
          await onReceived(invoiceWaitsFor);
        } catch (err) {
          setError(actionErrorText(err, t, 'm19OiReceiveError'));
          await onRefused();
        } finally {
          setBusy(false);
        }
      })();
    });
  }

  const reasonBox = (
    name: string,
    label: string,
    value: string,
    set: (next: string) => void,
    required: boolean,
  ) => (
    <Field
      label={label}
      name={name}
      hint={t('m7IssueCheckReasonHint')}
      required={required}
    >
      {(props) => (
        <TextArea
          {...props}
          name={name}
          dir="auto"
          rows={3}
          required={required}
          minLength={GATE_REASON_MIN_LENGTH}
          maxLength={1000}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </Field>
  );

  return (
    <>
      <SidePanel
        open
        heading={t('m19OiReceiveHeading')}
        closeLabel={t('commonClose')}
        onClose={onClose}
        error={error}
        testId="gate-receive-panel"
      >
        <ActForm
          labels={{
            missingContentReason: t('m19OiMissingReason'),
            similarPolicyReason: t('m19OiSimilarReason'),
            splitReason: t('m19OiSplitReason'),
            mandateReason: t('m4ReasonLabel'),
          }}
          style={contractStackStyle}
          onValidSubmit={receive}
          submitLabel={t('m19OiReceive')}
          busy={busy || screening.asking}
          blockedReason={copyOf ? t('m19OiExactCopy') : null}
          variant="primary"
          submitTestId="gate-receive-submit"
        >
          <p style={contractQuietStyle}>{t('m19OiReceiveWhat')}</p>
          {lacking.length > 0 ? (
            <section
              style={contractBlockStyle}
              data-testid="gate-receive-missing"
            >
              <h3 style={contractHeadingStyle}>{t('m7IssueCheckMissing')}</h3>
              <ul style={contractListStyle}>
                {lacking.map((key) => (
                  <li key={key} data-missing-content={key}>
                    {contentWord(key, t)}
                  </li>
                ))}
              </ul>
              {reasonBox(
                'missingContentReason',
                t('m19OiMissingReason'),
                missing,
                setMissing,
                true,
              )}
            </section>
          ) : (
            <Note tone="info">{t('m19OiNothingMissing')}</Note>
          )}
          {copyOf ? <PolicyFacts row={copyOf} /> : null}
          {resembles.length > 0 ? (
            <section
              style={contractBlockStyle}
              data-testid="gate-receive-similar"
            >
              <h3 style={contractHeadingStyle}>{t('m7IssueCheckSimilar')}</h3>
              {resembles.map((row, i) => (
                <PolicyFacts key={row.id ?? i} row={row} />
              ))}
              {reasonBox(
                'similarPolicyReason',
                t('m19OiSimilarReason'),
                similar,
                setSimilar,
                true,
              )}
            </section>
          ) : null}
          {inParts
            ? reasonBox(
                'splitReason',
                t('m19OiSplitReason'),
                split,
                setSplit,
                false,
              )
            : null}
          {/* The policy has no record of its own yet, so the same question is asked of its request. */}
          <MandateReasonField
            operation="RECORD_QUOTATION"
            subjectId={rfqId}
            value={mandate}
            onChange={setMandate}
          />
        </ActForm>
      </SidePanel>
      {screening.panel}
    </>
  );
}
