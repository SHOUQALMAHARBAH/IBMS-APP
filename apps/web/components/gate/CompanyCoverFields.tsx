'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import type { FieldLabels } from '../../lib/i18n/field-error';
import type { Language } from '../../lib/i18n/translations';
import type {
  CoverageTermOption,
  GateSumInsured,
} from '../../lib/gate/gate-api';
import {
  Button,
  Field,
  FormCell,
  FormSection,
  PickList,
  TextArea,
  TextInput,
} from '../ui';
import {
  cgPairStyle,
  cgQuietStyle,
  cgTightStackStyle,
  ciFormRowStyle,
} from './company-gate.styles';
import { coverWord, optionWord, type CoverageLists } from './company-words';

type Translate = ReturnType<typeof useLanguage>['t'];

/** A JOD amount as it is typed: digits, and at most three decimals (fils). */
export const AMOUNT_PATTERN = '\\d+(\\.\\d{1,3})?';

export interface CoverForm {
  sumsInsured: GateSumInsured[];
  /** `code` is the limit's own name. */
  limits: GateSumInsured[];
  namedPerils: string[];
  extensions: string[];
  deductible: string;
  exclusions: string;
  conditions: string;
}

export function coverLabels(
  value: CoverForm,
  lists: CoverageLists,
  language: Language,
  t: Translate,
): FieldLabels {
  return {
    deductible: t('m19CoPrDeductible'),
    exclusions: t('m19CoPrExclusions'),
    conditions: t('m19CoPrConditions'),
    ...Object.fromEntries(
      value.sumsInsured.map((sum) => [
        `sum-${sum.code}`,
        t('m19CoPrSumAmount', {
          النوع: coverWord(sum.code, lists, language, t),
        }),
      ]),
    ),
    ...Object.fromEntries(
      value.limits.flatMap((_, i) => [
        [`limitName-${String(i)}`, t('m19CiLimitName')],
        [`limitAmount-${String(i)}`, t('m19CiLimitAmount')],
      ]),
    ),
  };
}

export function CompanyAmountField({
  label,
  name,
  value,
  onChange,
  required = false,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
}) {
  return (
    <Field label={label} name={name} required={required}>
      {(fp) => (
        <TextInput
          {...fp}
          name={name}
          inputMode="decimal"
          pattern={AMOUNT_PATTERN}
          required={required}
          maxLength={24}
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

/** The limits of cover, each a name the company writes and its amount: the price and the policy alike. */
export function CompanyLimits({
  limits,
  onChange,
  required = false,
}: {
  limits: GateSumInsured[];
  onChange: (next: GateSumInsured[]) => void;
  required?: boolean;
}) {
  const { t } = useLanguage();
  const setLimit = (index: number, patch: Partial<GateSumInsured>) =>
    onChange(limits.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  return (
    <div style={cgTightStackStyle} data-company-limits="">
      <span>{t('m19CiLimits')}</span>
      <p style={cgQuietStyle}>{t('m19CiLimitsHint')}</p>
      {limits.map((limit, i) => (
        <div key={i} style={ciFormRowStyle}>
          <div style={cgPairStyle}>
            <Field
              label={t('m19CiLimitName')}
              name={`limitName-${String(i)}`}
              required={required}
            >
              {(fp) => (
                <TextInput
                  {...fp}
                  name={`limitName-${String(i)}`}
                  dir="auto"
                  maxLength={200}
                  required={required}
                  value={limit.code}
                  onChange={(e) => setLimit(i, { code: e.target.value })}
                />
              )}
            </Field>
            <CompanyAmountField
              label={t('m19CiLimitAmount')}
              name={`limitAmount-${String(i)}`}
              required={required}
              value={limit.amount}
              onChange={(amount) => setLimit(i, { amount })}
            />
          </div>
          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChange(limits.filter((_, j) => j !== i))}
              data-testid={`company-limit-remove-${String(i)}`}
            >
              {t('m19CiLimitRemove')}
            </Button>
          </div>
        </div>
      ))}
      <div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => onChange([...limits, { code: '', amount: '' }])}
          data-testid="company-limit-add"
        >
          {t('m19CiLimitAdd')}
        </Button>
      </div>
    </div>
  );
}

/**
 * THE COVER, FOR A POLICY AND FOR A RENEWAL'S TERMS — the same boxes, the same lists.
 *
 * Sums, perils and extensions are picked from this line's own lists, because the api refuses a code
 * that is on none of them; a limit is a name the company writes and its amount.
 */
export function CompanyCoverFields({
  value,
  onChange,
  lists,
  required = false,
  coverOnly = false,
}: {
  value: CoverForm;
  onChange: (patch: Partial<CoverForm>) => void;
  lists: CoverageLists;
  required?: boolean;
  /** What is covered and for how much, without the deductible, exclusions and conditions. */
  coverOnly?: boolean;
}) {
  const { t, language } = useLanguage();
  const sumKinds = lists.sumInsuredKinds ?? [];
  const labels = coverLabels(value, lists, language, t);
  const options = (list: readonly CoverageTermOption[]) =>
    list.map((o) => ({ value: o.code, label: optionWord(o, language) }));
  const picker = (
    key: 'namedPerils' | 'extensions',
    label: string,
    list: readonly CoverageTermOption[],
  ) =>
    list.length === 0 ? null : (
      <FormCell>
        <div style={cgTightStackStyle}>
          <span>{label}</span>
          <PickList
            multiple
            label={label}
            searchLabel={t('m19CoPrListSearch')}
            noMatchesLabel={t('commonNoMatches')}
            options={options(list)}
            selected={value[key]}
            onChange={(next) => onChange({ [key]: next })}
            testId={`company-cover-${key}`}
          />
        </div>
      </FormCell>
    );
  return (
    <FormSection title={t('m19CiCover')} data-company-section="cover">
      {sumKinds.length > 0 ? (
        <FormCell>
          <div style={cgTightStackStyle}>
            <span>{t('m19CoPrSums')}</span>
            <PickList
              multiple
              label={t('m19CoPrSums')}
              searchLabel={t('m19CoPrListSearch')}
              noMatchesLabel={t('commonNoMatches')}
              options={options(sumKinds)}
              selected={value.sumsInsured.map((s) => s.code)}
              onChange={(next) =>
                onChange({
                  sumsInsured: next.map((code) => ({
                    code,
                    amount:
                      value.sumsInsured.find((s) => s.code === code)?.amount ??
                      '',
                  })),
                })
              }
              testId="company-cover-sums"
            />
          </div>
        </FormCell>
      ) : null}
      {value.sumsInsured.length > 0 ? (
        <FormCell>
          <div style={cgPairStyle}>
            {value.sumsInsured.map((sum) => (
              <CompanyAmountField
                key={sum.code}
                label={labels[`sum-${sum.code}`] ?? ''}
                name={`sum-${sum.code}`}
                required={required}
                value={sum.amount}
                onChange={(amount) =>
                  onChange({
                    sumsInsured: value.sumsInsured.map((s) =>
                      s.code === sum.code ? { ...s, amount } : s,
                    ),
                  })
                }
              />
            ))}
          </div>
        </FormCell>
      ) : null}
      <FormCell>
        <CompanyLimits
          limits={value.limits}
          required={required}
          onChange={(limits) => onChange({ limits })}
        />
      </FormCell>
      {picker('namedPerils', t('m19CoPrPerils'), lists.namedPerils ?? [])}
      {picker('extensions', t('m19CoPrExtensions'), lists.extensions ?? [])}
      {coverOnly ? null : (
        <FormCell>
          <CompanyAmountField
            label={t('m19CoPrDeductible')}
            name="deductible"
            value={value.deductible}
            onChange={(deductible) => onChange({ deductible })}
          />
        </FormCell>
      )}
      {(coverOnly ? [] : (['exclusions', 'conditions'] as const)).map((key) => (
        <FormCell key={key}>
          <Field label={labels[key] ?? ''} name={key}>
            {(fp) => (
              <TextArea
                {...fp}
                name={key}
                rows={3}
                dir="auto"
                maxLength={4000}
                value={value[key]}
                onChange={(e) => onChange({ [key]: e.target.value })}
              />
            )}
          </Field>
        </FormCell>
      ))}
    </FormSection>
  );
}
