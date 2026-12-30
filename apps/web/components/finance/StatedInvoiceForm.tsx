'use client';

import { useState } from 'react';
import {
  createInvoice,
  type Invoice,
  type StatedByCompany,
} from '../../lib/finance/invoice-api';
import { fromFils, toFils } from '../../lib/finance/instalments';
import { refusalSentence } from '../../lib/i18n/field-error';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { CompanyFacts } from '../gate/CompanyFacts';
import { ActForm, Field, Note, TextArea } from '../ui';
import { financeFormStyle } from './invoice.styles';

/**
 * The invoice of a policy the company issued through the portal (module 19 part 2 item 5): its three figures
 * and its instalments are the company's, read here and typed nowhere.
 */
export function StatedInvoiceForm({
  policy,
  stated,
  onIssued,
  onRefused,
}: {
  policy: { id: string; issuedPremium: string; currency: string };
  stated: StatedByCompany;
  onIssued: (invoice: Invoice) => Promise<void> | void;
  onRefused: (sentence: string | null) => void;
}) {
  const { language, t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [splitReason, setSplitReason] = useState(stated.splitReason ?? '');
  const money = (value: string) =>
    formatMoney(value, language, policy.currency);
  const total = [policy.issuedPremium, stated.taxes, stated.fees].reduce(
    (sum, part) => sum + (toFils(part) ?? 0),
    0,
  );
  const inParts = stated.instalments.length > 1;

  async function issue() {
    setBusy(true);
    onRefused(null);
    try {
      await onIssued(
        await createInvoice({
          policyId: policy.id,
          taxAmount: stated.taxes,
          feesAmount: stated.fees,
          ...(inParts
            ? {
                instalments: stated.instalments,
                splitReason: splitReason.trim() || undefined,
              }
            : { dueDate: stated.instalments[0]?.dueDate ?? '' }),
        }),
      );
    } catch (err) {
      onRefused(refusalSentence(err, t) ?? t('financeCreateError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ActForm
      labels={{ splitReason: t('m19OiSplitReason') }}
      onValidSubmit={issue}
      submitLabel={t('financeIssueInvoiceButton')}
      busy={busy}
      variant="primary"
      style={financeFormStyle}
      submitTestId="finance-issue-invoice"
      data-testid="invoice-stated-by-company"
    >
      <Note tone="info">{t('m19OiInvoiceFigures')}</Note>
      <CompanyFacts
        rows={[
          { term: t('m19CoPrPremium'), value: money(policy.issuedPremium) },
          { term: t('m19CoPrTaxes'), value: money(stated.taxes) },
          { term: t('m19CoPrFees'), value: money(stated.fees) },
          {
            term: t('m19CoPrTotal'),
            value: <strong>{money(fromFils(total))}</strong>,
          },
        ]}
      />
      <ul>
        {stated.instalments.map((part, i) => (
          <li key={`${part.dueDate}-${String(i)}`}>
            {t('m19OiInstalmentLine', {
              المبلغ: money(part.amount),
              التاريخ: formatDate(part.dueDate, language),
            })}
          </li>
        ))}
      </ul>
      {inParts ? (
        <Field label={t('m19OiSplitReason')} name="splitReason">
          {(props) => (
            <TextArea
              {...props}
              name="splitReason"
              minLength={10}
              maxLength={1000}
              value={splitReason}
              onChange={(e) => setSplitReason(e.target.value)}
            />
          )}
        </Field>
      ) : null}
    </ActForm>
  );
}
