'use client';

import { useState } from 'react';

import type { Invoice, PolicyToInvoice } from '../../lib/finance/invoice-api';
import { formatMoney } from '../../lib/i18n/format';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { useLanguage } from '../../lib/i18n/language-context';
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

/** Issuing an invoice from the invoices list: the policy that waits for it, then the invoice. */
export function InvoiceIssuePanel({
  waiting,
  failed,
  onRetry,
  onClose,
  onIssued,
}: {
  /** `null` until the api has answered. */
  waiting: readonly PolicyToInvoice[] | null;
  failed: boolean;
  onRetry: () => void;
  onClose: () => void;
  onIssued: (invoice: Invoice) => Promise<void> | void;
}) {
  const { language, t } = useLanguage();
  const [policyId, setPolicyId] = useState('');
  const [refused, setRefused] = useState<string | null>(null);
  const policy = waiting?.find((row) => row.id === policyId) ?? null;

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
          title={t('m7IipFailed')}
          action={
            <Button size="sm" onClick={onRetry}>
              {t('m12cRetry')}
            </Button>
          }
        />
      ) : waiting === null ? (
        <Skeleton height="8rem" />
      ) : waiting.length === 0 ? (
        <EmptyState title={t('m7IipNone')} />
      ) : (
        <div style={invoiceSectionStyle}>
          <Field label={t('m7IipPolicy')} required>
            {(fieldProps) => (
              <PickList
                {...fieldProps}
                label={t('m7IipPolicy')}
                noMatchesLabel={t('commonNoMatches')}
                options={waiting.map((row) => ({
                  value: row.id,
                  label: `${row.customerLegalName} · ${row.policyNumber ? ltrIsolate(row.policyNumber) : t('m12cPolicyNoNumber')}`,
                  detail: `${lineDisplayName(row, language)} · ${insurerDisplayName(
                    { name: row.insurerName ?? '', nameAr: row.insurerNameAr },
                    language,
                  )}`,
                }))}
                selected={policyId ? [policyId] : []}
                onChange={([next]) => {
                  setPolicyId(next ?? '');
                  setRefused(null);
                }}
                testId="invoice-issue-policy"
              />
            )}
          </Field>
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
