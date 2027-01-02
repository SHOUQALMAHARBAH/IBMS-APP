'use client';

import { policyStatusToday } from '../../lib/policy/policy-status';
import Link from 'next/link';
import { useState } from 'react';

import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName, lineDisplayName } from '../../lib/i18n/names';
import type {
  IssuanceCheck,
  ResemblingPolicy,
} from '../../lib/policy/policy-api';
import { ActForm, Button, Field, Ltr, Note, TextArea } from '../ui';
import { contentWord } from './ContractFields';
import {
  contractBlockStyle,
  contractCardStyle,
  contractHeadingStyle,
  contractListStyle,
  contractQuietStyle,
  contractStackStyle,
} from './contract.styles';

/** The api's own floor for a declared reason. */
const REASON_MIN_LENGTH = 10;

export interface IssuanceReasons {
  missingContentReason?: string;
  similarPolicyReason?: string;
}

export function needsAnAnswer(check: IssuanceCheck): boolean {
  return (
    check.exactDuplicate !== null ||
    check.missing.length > 0 ||
    check.similar.length > 0
  );
}

export function PolicyFacts({ row }: { row: ResemblingPolicy }) {
  const { t, language } = useLanguage();
  return (
    <div style={contractCardStyle} data-resembling-policy={row.id ?? ''}>
      <strong>
        {row.id ? (
          // A new tab: the form behind this step is half an hour's typing.
          <Link href={`/policies/${row.id}`} target="_blank" rel="noopener">
            <Ltr>{row.policyNumber ?? '—'}</Ltr>
          </Link>
        ) : (
          t('m7IssueCheckHidden')
        )}
      </strong>
      <span>
        <bdi>{lineDisplayName(row, language)}</bdi>
        {row.insurer ? (
          <>
            {' · '}
            <bdi>{insurerDisplayName(row.insurer, language)}</bdi>
          </>
        ) : null}
        {row.customerName ? (
          <>
            {' · '}
            <bdi>{row.customerName}</bdi>
          </>
        ) : null}
      </span>
      <span style={contractQuietStyle}>
        {row.inceptionDate ? formatDate(row.inceptionDate, language) : '—'}
        {' – '}
        {row.expiryDate ? formatDate(row.expiryDate, language) : '—'}
        {' · '}
        {t(ENUM_LABEL.PolicyStatus[policyStatusToday(row)])}
      </span>
    </div>
  );
}

/**
 * WHAT THE POLICY LACKS AND WHAT IT RESEMBLES, BEFORE IT IS ISSUED (module 7 items 9 and 13). What is
 * missing and what is similar are each answered with a reason; an exact copy has no way on.
 */
export function IssuanceCheckStep({
  check,
  busy,
  onBack,
  onContinue,
}: {
  check: IssuanceCheck;
  busy: boolean;
  onBack: () => void;
  onContinue: (reasons: IssuanceReasons) => void;
}) {
  const { t } = useLanguage();
  const [missingReason, setMissingReason] = useState('');
  const [similarReason, setSimilarReason] = useState('');

  const back = (
    <div>
      <Button variant="ghost" onClick={onBack} data-testid="issuance-check-back">
        {t('m7IssueCheckBack')}
      </Button>
    </div>
  );

  if (check.exactDuplicate) {
    return (
      <div style={contractStackStyle} data-testid="issuance-check">
        <Note tone="warning" role="alert" data-testid="issuance-exact-duplicate">
          <strong>{t('m7IssueCheckExact')}</strong>
          <p style={contractQuietStyle}>{t('m7IssueCheckExactWhat')}</p>
        </Note>
        <PolicyFacts row={check.exactDuplicate} />
        {back}
      </div>
    );
  }

  const reasonBox = (
    name: 'missingContentReason' | 'similarPolicyReason',
    label: string,
    value: string,
    set: (next: string) => void,
  ) => (
    <Field
      label={label}
      name={name}
      hint={t('m7IssueCheckReasonHint')}
      required
    >
      {(props) => (
        <TextArea
          {...props}
          name={name}
          dir="auto"
          rows={3}
          required
          minLength={REASON_MIN_LENGTH}
          maxLength={2000}
          value={value}
          onChange={(e) => set(e.target.value)}
          data-testid={`issuance-${name}`}
        />
      )}
    </Field>
  );

  return (
    <div style={contractStackStyle} data-testid="issuance-check">
      <ActForm
        labels={{
          missingContentReason: t('m7IssueCheckMissingReason'),
          similarPolicyReason: t('m7IssueCheckSimilarReason'),
        }}
        style={contractStackStyle}
        onValidSubmit={() =>
          onContinue({
            missingContentReason: missingReason.trim() || undefined,
            similarPolicyReason: similarReason.trim() || undefined,
          })
        }
        submitLabel={t('m7IssueCheckGoOn')}
        busyLabel={t('policyIssuingButton')}
        busy={busy}
        variant="primary"
        submitTestId="issuance-check-continue"
      >
        {check.missing.length > 0 ? (
          <section style={contractBlockStyle} data-testid="issuance-missing">
            <h3 style={contractHeadingStyle}>{t('m7IssueCheckMissing')}</h3>
            <ul style={contractListStyle}>
              {check.missing.map((key) => (
                <li key={key} data-missing-content={key}>
                  {contentWord(key, t)}
                </li>
              ))}
            </ul>
            {reasonBox(
              'missingContentReason',
              t('m7IssueCheckMissingReason'),
              missingReason,
              setMissingReason,
            )}
          </section>
        ) : null}
        {check.similar.length > 0 ? (
          <section style={contractBlockStyle} data-testid="issuance-similar">
            <h3 style={contractHeadingStyle}>{t('m7IssueCheckSimilar')}</h3>
            {check.similar.map((row, i) => (
              <PolicyFacts key={row.id ?? i} row={row} />
            ))}
            {reasonBox(
              'similarPolicyReason',
              t('m7IssueCheckSimilarReason'),
              similarReason,
              setSimilarReason,
            )}
          </section>
        ) : null}
      </ActForm>
      {back}
    </div>
  );
}
