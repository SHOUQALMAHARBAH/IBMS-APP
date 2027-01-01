'use client';

import { useState } from 'react';

import type {
  EndorsementToInvoice,
  Invoice,
  PolicyToInvoice,
} from '../../lib/finance/invoice-api';
import { formatMoney } from '../../lib/i18n/format';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { useLanguage } from '../../lib/i18n/language-context';
import { endorsementChangeTypeWord } from '../../lib/i18n/stored-value-words';
import { insurerDisplayName, lineDisplayName } from '../../lib/i18n/names';
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  SidePanel,
  Skeleton,
} from '../ui';
import { PickList } from '../ui/PickList';
import { InvoiceIssueForm } from './InvoiceIssueForm';
import { StatedInvoiceForm } from './StatedInvoiceForm';
import { invoiceSectionStyle, quietLineStyle } from './invoice.styles';

/** Issuing an invoice from the invoices list: the policy or the endorsement that waits for it, then the
 * invoice. */
export function InvoiceIssuePanel({
  waiting,
  endorsements,
  failed,
  onRetry,
  onClose,
  onIssued,
}: {
  /** `null` until the api has answered. */
  waiting: readonly PolicyToInvoice[] | null;
  /** Endorsements that raised a premium nobody billed (owner decision 250). */
  endorsements: readonly EndorsementToInvoice[];
  /** Which of the two lists could not be read, in words; the other one stays usable. */
  failed: string | null;
  onRetry: () => void;
  onClose: () => void;
  onIssued: (invoice: Invoice) => Promise<void> | void;
}) {
  const { language, t } = useLanguage();
  const [policyId, setPolicyId] = useState('');
  const [refused, setRefused] = useState<string | null>(null);
  const policy = waiting?.find((row) => row.id === policyId) ?? null;
  const endorsement = endorsements.find((row) => row.id === policyId) ?? null;
  const nameOf = (row: PolicyToInvoice) =>
    `${row.customerLegalName} · ${row.policyNumber ? ltrIsolate(row.policyNumber) : t('m12cPolicyNoNumber')}`;
  const label = t(endorsements.length > 0 ? 'm14iChoose' : 'm7IipPolicy');

  return (
    <SidePanel
      open
      heading={t('m7IipHeading')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={refused}
      testId="invoice-issue-panel"
    >
      {failed ? (
        <ErrorState
          title={failed}
          action={
            <Button size="sm" onClick={onRetry}>
              {t('m12cRetry')}
            </Button>
          }
        />
      ) : null}
      {waiting === null ? (
        <Skeleton height="8rem" />
      ) : waiting.length + endorsements.length === 0 ? (
        failed ? null : (
          <EmptyState title={t('m7IipNone')} />
        )
      ) : (
        <div style={invoiceSectionStyle}>
          <Field label={label} required>
            {(fieldProps) => (
              <PickList
                {...fieldProps}
                label={label}
                noMatchesLabel={t('commonNoMatches')}
                options={[
                  ...endorsements.map((row) => ({
                    value: row.id,
                    label: nameOf(row.policy),
                    detail: t(
                      row.statedByCompany ? 'm14iOptionWhole' : 'm14iOption',
                      {
                        التغيير: endorsementChangeTypeWord(
                          row.changeType,
                          language,
                        ),
                        المبلغ: formatMoney(
                          row.added,
                          language,
                          row.policy.currency,
                        ),
                      },
                    ),
                  })),
                  ...waiting.map((row) => ({
                    value: row.id,
                    label: nameOf(row),
                    detail: `${lineDisplayName(row, language)} · ${insurerDisplayName(
                      {
                        name: row.insurerName ?? '',
                        nameAr: row.insurerNameAr,
                      },
                      language,
                    )}`,
                  })),
                ]}
                selected={policyId ? [policyId] : []}
                onChange={([next]) => {
                  setPolicyId(next ?? '');
                  setRefused(null);
                }}
                testId="invoice-issue-policy"
              />
            )}
          </Field>
          {endorsement ? (
            <>
              {endorsement.statedByCompany ? null : (
                <p style={quietLineStyle} data-testid="invoice-issue-premium">
                  {t('m14iPremium', {
                    المبلغ: formatMoney(
                      endorsement.premium,
                      language,
                      endorsement.policy.currency,
                    ),
                  })}
                </p>
              )}
              <InvoiceIssueForm
                key={endorsement.id}
                policy={{
                  id: endorsement.policy.id,
                  issuedPremium: endorsement.premium,
                  currency: endorsement.policy.currency,
                }}
                endorsementId={endorsement.id}
                stated={endorsement.statedByCompany}
                onIssued={onIssued}
                onRefused={setRefused}
              />
            </>
          ) : null}
          {policy ? (
            <>
              {policy.statedByCompany ? null : (
                <p style={quietLineStyle} data-testid="invoice-issue-premium">
                  {t('m7IipPremium', {
                    المبلغ: formatMoney(
                      policy.issuedPremium,
                      language,
                      policy.currency,
                    ),
                  })}
                </p>
              )}
              {policy.statedByCompany ? (
                <StatedInvoiceForm
                  key={policy.id}
                  policy={policy}
                  stated={policy.statedByCompany}
                  onIssued={onIssued}
                  onRefused={setRefused}
                />
              ) : (
                <InvoiceIssueForm
                  key={policy.id}
                  policy={policy}
                  onIssued={onIssued}
                  onRefused={setRefused}
                />
              )}
            </>
          ) : null}
        </div>
      )}
    </SidePanel>
  );
}
