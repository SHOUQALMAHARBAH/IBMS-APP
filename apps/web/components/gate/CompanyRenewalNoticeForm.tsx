'use client';

import { useState } from 'react';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type {
  CompanyIssuedPolicy,
  RenewalNoticeInput,
} from '../../lib/gate/gate-policy-company-api';
import { Button, Field, Form, FormCell, FormSection, Select } from '../ui';
import {
  CompanyAmountField,
  CompanyCoverFields,
  coverLabels,
  type CoverForm,
} from './CompanyCoverFields';
import {
  cgPanelFormStyle,
  cgPlainTextStyle,
  cgQuietStyle,
} from './company-gate.styles';
import { coverFigures, fils } from './company-words';

type Terms = CoverForm & { premium: string; taxes: string; fees: string };

/** What the notice starts from: the policy as it stands, or the terms the company offered last. */
function startingTerms(policy: CompanyIssuedPolicy): Terms {
  const last = policy.renewalNotices?.find((n) => n.wishesToRenew);
  const from = last ?? policy;
  return {
    premium: from.premium ?? '',
    taxes: from.taxes ?? '',
    fees: from.fees ?? '',
    sumsInsured: coverFigures(from.sumsInsured),
    limits: coverFigures(from.limits),
    namedPerils: [...(from.namedPerils ?? [])],
    extensions: [...(from.extensions ?? [])],
    deductible: from.deductible ?? '',
    exclusions: from.exclusions ?? '',
    conditions: from.conditions ?? '',
  };
}

/**
 * MODULE 19 PART 2 ITEM 12 — whether the company wishes to renew, and on what terms.
 *
 * It starts from what is in force, so a renewal on the same terms is one press and a changed one shows
 * what changed. The office reads it as the company's own notice, on the day it was sent.
 */
export function CompanyRenewalNoticeForm({
  policy,
  busy,
  onSend,
}: {
  policy: CompanyIssuedPolicy;
  busy: boolean;
  onSend: (body: RenewalNoticeInput) => void;
}) {
  const { t, language } = useLanguage();
  const [wishes, setWishes] = useState('');
  const [terms, setTerms] = useState<Terms>(() => startingTerms(policy));
  const lists = policy.coverage;

  const set = (patch: Partial<Terms>) =>
    setTerms((prev) => ({ ...prev, ...patch }));
  const total = fils(terms.premium) + fils(terms.taxes) + fils(terms.fees);
  const money = {
    premium: t('m19CoPrPremium'),
    taxes: t('m19CoPrTaxes'),
    fees: t('m19CoPrFees'),
  };

  function send() {
    if (wishes === 'no') {
      onSend({ wishesToRenew: false });
      return;
    }
    const text = (v: string) => v.trim() || undefined;
    onSend({
      wishesToRenew: true,
      premium: terms.premium.trim(),
      taxes: text(terms.taxes),
      fees: text(terms.fees),
      deductible: text(terms.deductible),
      sumsInsured: terms.sumsInsured,
      limits: terms.limits.map((l) => ({
        code: l.code.trim(),
        amount: l.amount.trim(),
      })),
      namedPerils: terms.namedPerils,
      extensions: terms.extensions,
      exclusions: text(terms.exclusions),
      conditions: text(terms.conditions),
    });
  }

  return (
    <Form
      labels={{
        wishes: t('m19CiWishes'),
        ...money,
        ...coverLabels(terms, lists, language, t),
      }}
      onValidSubmit={send}
      style={cgPanelFormStyle}
      data-testid="company-renewal-form"
    >
      <Field label={t('m19CiWishes')} name="wishes" required>
        {(fp) => (
          <Select
            {...fp}
            name="wishes"
            required
            value={wishes}
            onChange={(e) => setWishes(e.target.value)}
            data-testid="company-renewal-wishes"
          >
            <option value="">{t('m19CiChoose')}</option>
            <option value="yes">{t('m19CiWishesYes')}</option>
            <option value="no">{t('m19CiWishesNo')}</option>
          </Select>
        )}
      </Field>
      {wishes === 'yes' ? (
        <>
          <p style={cgQuietStyle}>{t('m19CiTermsHint')}</p>
          <FormSection title={t('m19CiSectionAmounts')}>
            {(['premium', 'taxes', 'fees'] as const).map((key) => (
              <FormCell span={4} key={key}>
                <CompanyAmountField
                  label={money[key]}
                  name={key}
                  required={key === 'premium'}
                  value={terms[key]}
                  onChange={(next) => set({ [key]: next })}
                />
              </FormCell>
            ))}
            <FormCell>
              <p style={cgPlainTextStyle} data-testid="company-renewal-total">
                {t('m19CoPrTotal')}:{' '}
                <strong>
                  <bdi>{formatMoney((total / 1000).toFixed(3), language)}</bdi>
                </strong>
              </p>
            </FormCell>
          </FormSection>
          <CompanyCoverFields
            value={terms}
            onChange={set}
            lists={lists}
            required
          />
        </>
      ) : null}
      <div data-act-submit="">
        <Button
          type="submit"
          variant="primary"
          disabled={busy}
          data-testid="company-renewal-send"
        >
          {t('m19CiNoticeSend')}
        </Button>
      </div>
    </Form>
  );
}
