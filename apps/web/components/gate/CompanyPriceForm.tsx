'use client';

import { useState } from 'react';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type {
  CompanyGateDetail,
  CoverageTermOption,
  DraftQuotationInput,
} from '../../lib/gate/gate-api';
import { Button, Field, Form, Note, PickList, TextArea, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import {
  cgPairStyle,
  cgPanelFormStyle,
  cgPlainTextStyle,
  cgQuietStyle,
} from './company-gate.styles';
import { GATE_REASON_MIN_LENGTH } from './use-gate-act';

/** A JOD amount as it is typed: digits, and at most three decimals (fils). */
const AMOUNT_PATTERN = '\\d+(\\.\\d{1,3})?';

export interface PriceFormSeed {
  quotationNumber: string;
  premium: string;
  fees: string;
  taxes: string;
  sumsInsured: { code: string; amount: string }[];
  namedPerils: string[];
  extensions: string[];
  /** Not edited on any screen — carried from the version a change starts from. */
  limits: Record<string, unknown> | null;
  deductible: string;
  exclusions: string;
  conditions: string;
  validUntil: string;
  amendmentReason: string;
}

export const EMPTY_PRICE: PriceFormSeed = {
  quotationNumber: '',
  premium: '',
  fees: '',
  taxes: '',
  sumsInsured: [],
  namedPerils: [],
  extensions: [],
  limits: null,
  deductible: '',
  exclusions: '',
  conditions: '',
  validUntil: '',
  amendmentReason: '',
};

/** Fils, as an integer — a total shown beside three typed amounts must not be a float's guess. */
function fils(value: string): number {
  const n = Number(value.trim() === '' ? '0' : value);
  return Number.isFinite(n) ? Math.round(n * 1000) : 0;
}

/**
 * 🔴 MODULE 19 ITEM 13 — the quotation's own fields: number, premium, fees, taxes, total, sums
 * insured, named perils, extensions, deductible, exclusions, conditions, valid until.
 *
 * ⚠️ THE TOTAL IS SHOWN AND NEVER TYPED. The api computes it from the three amounts and stores
 * its own sum; the figure here is the same arithmetic in fils so the preparer sees it before
 * sending, and it is not a field of the request.
 *
 * ⛔ SUMS INSURED, PERILS AND EXTENSIONS ARE PICKED FROM THIS LINE'S OWN LISTS (`detail.coverage`,
 * the lists module 6's comparison reads) — the api refuses a code that is not on them, which is
 * what lets the quotation enter the office's comparison with no retyping. A list the line does
 * not have is not drawn: a multi-select with nothing in it is an empty box that says nothing.
 *
 * ⚠️ «سبب التعديل» EXISTS ONLY WHEN THE CUSTOMER HAS ALREADY SELECTED THE QUOTATION (owner
 * decision 221: «after selection, no change without a recorded amendment and a new approval»).
 */
export function CompanyPriceForm({
  seed,
  coverage,
  needsAmendmentReason,
  busy,
  error,
  onSubmit,
}: {
  seed: PriceFormSeed;
  coverage: CompanyGateDetail['coverage'] | undefined;
  needsAmendmentReason: boolean;
  busy: boolean;
  error: string | null;
  onSubmit: (input: DraftQuotationInput) => void;
}) {
  const { t, language } = useLanguage();
  const [form, setForm] = useState<PriceFormSeed>(seed);
  const set = <K extends keyof PriceFormSeed>(key: K, value: PriceFormSeed[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const sumKinds = coverage?.sumInsuredKinds ?? [];
  const perils = coverage?.namedPerils ?? [];
  const extensions = coverage?.extensions ?? [];
  const word = (option: CoverageTermOption): string =>
    language === 'AR'
      ? option.nameAr || option.nameEn
      : option.nameEn || option.nameAr;
  const options = (list: readonly CoverageTermOption[]) =>
    list.map((option) => ({ value: option.code, label: word(option) }));
  const amountOf = (code: string): string =>
    form.sumsInsured.find((sum) => sum.code === code)?.amount ?? '';

  const total = fils(form.premium) + fils(form.fees) + fils(form.taxes);

  const labels: Record<string, string> = {
    quotationNumber: t('m19CoPrNumber'),
    premium: t('m19CoPrPremium'),
    fees: t('m19CoPrFees'),
    taxes: t('m19CoPrTaxes'),
    deductible: t('m19CoPrDeductible'),
    exclusions: t('m19CoPrExclusions'),
    conditions: t('m19CoPrConditions'),
    validUntil: t('m19CoPrValidUntil'),
    amendmentReason: t('m19CoPrAmendReason'),
  };
  for (const sum of form.sumsInsured) {
    const kind = sumKinds.find((k) => k.code === sum.code);
    labels[`sum-${sum.code}`] = t('m19CoPrSumAmount', {
      النوع: kind ? word(kind) : sum.code,
    });
  }

  function submit() {
    onSubmit({
      quotationNumber: form.quotationNumber.trim(),
      premium: form.premium.trim(),
      fees: form.fees.trim() || undefined,
      taxes: form.taxes.trim() || undefined,
      sumsInsured: form.sumsInsured
        .filter((sum) => sum.amount.trim() !== '')
        .map((sum) => ({ code: sum.code, amount: sum.amount.trim() })),
      namedPerils: form.namedPerils,
      extensions: form.extensions,
      limits: form.limits ?? undefined,
      deductible: form.deductible.trim() || undefined,
      exclusions: form.exclusions.trim() || undefined,
      conditions: form.conditions.trim() || undefined,
      validUntil: form.validUntil,
      amendmentReason: needsAmendmentReason
        ? form.amendmentReason.trim()
        : undefined,
    });
  }

  const amount = (name: 'premium' | 'fees' | 'taxes' | 'deductible') => (
    <Field label={labels[name]} name={name} required={name === 'premium'}>
      {(fp) => (
        <TextInput
          {...fp}
          name={name}
          inputMode="decimal"
          pattern={AMOUNT_PATTERN}
          required={name === 'premium'}
          dir="ltr"
          value={form[name]}
          onChange={(e) => set(name, e.target.value)}
        />
      )}
    </Field>
  );

  return (
    <Form
      labels={labels}
      onValidSubmit={submit}
      style={cgPanelFormStyle}
      data-testid="company-gate-price-form"
    >
      <Field label={labels.quotationNumber} name="quotationNumber" required>
        {(fp) => (
          <TextInput
            {...fp}
            name="quotationNumber"
            required
            maxLength={60}
            dir="ltr"
            value={form.quotationNumber}
            onChange={(e) => set('quotationNumber', e.target.value)}
          />
        )}
      </Field>
      <div style={cgPairStyle}>
        {amount('premium')}
        {amount('fees')}
        {amount('taxes')}
      </div>
      <p style={cgPlainTextStyle} data-testid="company-gate-price-total">
        {t('m19CoPrTotal')}:{' '}
        <strong>
          <bdi>{formatMoney((total / 1000).toFixed(3), language)}</bdi>
        </strong>
      </p>

      {sumKinds.length > 0 ? (
        <>
          <span id="company-gate-sums">{t('m19CoPrSums')}</span>
          <PickList
            multiple
            label={t('m19CoPrSums')}
            searchLabel={t('m19CoPrListSearch')}
            noMatchesLabel={t('commonNoMatches')}
            options={options(sumKinds)}
            selected={form.sumsInsured.map((sum) => sum.code)}
            onChange={(next) =>
              set(
                'sumsInsured',
                next.map((code) => ({ code, amount: amountOf(code) })),
              )
            }
            visibleRows={4}
            testId="company-gate-sums-picker"
          />
          {form.sumsInsured.length > 0 ? (
            <div style={cgPairStyle}>
              {form.sumsInsured.map((sum) => (
                <Field
                  key={sum.code}
                  label={labels[`sum-${sum.code}`]}
                  name={`sum-${sum.code}`}
                  required
                >
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name={`sum-${sum.code}`}
                      inputMode="decimal"
                      pattern={AMOUNT_PATTERN}
                      required
                      dir="ltr"
                      value={sum.amount}
                      onChange={(e) =>
                        set(
                          'sumsInsured',
                          form.sumsInsured.map((other) =>
                            other.code === sum.code
                              ? { ...other, amount: e.target.value }
                              : other,
                          ),
                        )
                      }
                    />
                  )}
                </Field>
              ))}
            </div>
          ) : null}
        </>
      ) : null}

      {perils.length > 0 ? (
        <>
          <span id="company-gate-perils">{t('m19CoPrPerils')}</span>
          <PickList
            multiple
            label={t('m19CoPrPerils')}
            searchLabel={t('m19CoPrListSearch')}
            noMatchesLabel={t('commonNoMatches')}
            options={options(perils)}
            selected={form.namedPerils}
            onChange={(next) => set('namedPerils', next)}
            visibleRows={4}
            testId="company-gate-perils-picker"
          />
        </>
      ) : null}

      {extensions.length > 0 ? (
        <>
          <span id="company-gate-extensions">{t('m19CoPrExtensions')}</span>
          <PickList
            multiple
            label={t('m19CoPrExtensions')}
            searchLabel={t('m19CoPrListSearch')}
            noMatchesLabel={t('commonNoMatches')}
            options={options(extensions)}
            selected={form.extensions}
            onChange={(next) => set('extensions', next)}
            visibleRows={4}
            testId="company-gate-extensions-picker"
          />
        </>
      ) : null}

      {amount('deductible')}
      <Field label={labels.exclusions} name="exclusions">
        {(fp) => (
          <TextArea
            {...fp}
            name="exclusions"
            rows={3}
            maxLength={4000}
            value={form.exclusions}
            onChange={(e) => set('exclusions', e.target.value)}
          />
        )}
      </Field>
      <Field label={labels.conditions} name="conditions">
        {(fp) => (
          <TextArea
            {...fp}
            name="conditions"
            rows={3}
            maxLength={4000}
            value={form.conditions}
            onChange={(e) => set('conditions', e.target.value)}
          />
        )}
      </Field>
      <DateField
        label={labels.validUntil}
        name="validUntil"
        value={form.validUntil}
        onChange={(next) => set('validUntil', next)}
        min={todayForDateInput()}
        required
        testId="company-gate-price-valid-until"
      />
      {needsAmendmentReason ? (
        <Field
          label={labels.amendmentReason}
          name="amendmentReason"
          hint={t('m19CoPrAmendHint')}
          required
        >
          {(fp) => (
            <TextArea
              {...fp}
              name="amendmentReason"
              rows={3}
              required
              minLength={GATE_REASON_MIN_LENGTH}
              maxLength={1000}
              value={form.amendmentReason}
              onChange={(e) => set('amendmentReason', e.target.value)}
            />
          )}
        </Field>
      ) : null}

      <p style={cgQuietStyle}>{t('m19CoPrOfficeSeesNothing')}</p>
      {error ? (
        <Note tone="warning" role="alert">
          {error}
        </Note>
      ) : null}
      <div>
        <Button
          type="submit"
          variant="primary"
          disabled={busy}
          data-testid="company-gate-price-save"
        >
          {t('m19CoPrSave')}
        </Button>
      </div>
    </Form>
  );
}
