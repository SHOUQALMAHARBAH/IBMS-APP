'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate } from '../../lib/i18n/format';
import type {
  CoverageTerm,
  CoverageTermLists,
} from '../../lib/rfq/module-6-api';
import { Field, PickList, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import {
  m6HeadingStyle,
  m6ListStyle,
  m6QuietStyle,
  m6StackStyle,
} from './module6.styles';

/** What the capture form holds for the coverage side of a quotation. */
export interface CoverageDraft {
  /** kind code → the amount as typed. A kind with an empty amount is not sent. */
  sums: Record<string, string>;
  namedPerils: string[];
  extensions: string[];
  /** YYYY-MM-DD, or '' when the company gave no date. */
  validUntil: string;
}

export const EMPTY_COVERAGE: CoverageDraft = {
  sums: {},
  namedPerils: [],
  extensions: [],
  validUntil: '',
};

/** The stored coverage of one quotation version, as the wire carries it (all optional). */
export interface StoredCoverage {
  sumsInsured?: { code: string; amount: string }[] | null;
  namedPerils?: string[] | null;
  extensions?: string[] | null;
  validUntil?: string | null;
}

export function coverageDraftFrom(version: StoredCoverage): CoverageDraft {
  return {
    sums: Object.fromEntries(
      (version.sumsInsured ?? []).map((sum) => [sum.code, sum.amount]),
    ),
    namedPerils: [...(version.namedPerils ?? [])],
    extensions: [...(version.extensions ?? [])],
    /*
     * The column is a DATE (no time, no zone), which Prisma serialises as that day at UTC
     * midnight. The date BOX wants the stored day back, so it is the part before the `T` —
     * ⛔ not a display (those go through `formatDate`, decision 156) and not a local-calendar
     * conversion, which in Amman would be the same day but in a zone west of UTC the day before.
     */
    validUntil: (version.validUntil ?? '').split('T')[0],
  };
}

export function coverageInput(draft: CoverageDraft): {
  sumsInsured: { code: string; amount: string }[];
  namedPerils: string[];
  extensions: string[];
  validUntil?: string;
} {
  return {
    sumsInsured: Object.entries(draft.sums)
      .filter(([, amount]) => amount.trim().length > 0)
      .map(([code, amount]) => ({ code, amount: amount.trim() })),
    namedPerils: draft.namedPerils,
    extensions: draft.extensions,
    validUntil: draft.validUntil || undefined,
  };
}

function useTermName() {
  const { language } = useLanguage();
  return (term: CoverageTerm) =>
    language === 'AR' ? term.nameAr : term.nameEn;
}

/**
 * 🔴 OWNER DECISION 175 — sums insured, named perils and extensions BESIDE the limits, picked
 * from lists that belong to the request's line of insurance. Nothing is typed as prose: the
 * policy check later fills its agreed side from exactly these picks, and a pick can be compared
 * where a paragraph cannot.
 */
export function QuotationCoverageFields({
  terms,
  value,
  onChange,
}: {
  terms: CoverageTermLists | null;
  value: CoverageDraft;
  onChange: (next: CoverageDraft) => void;
}) {
  const { t } = useLanguage();
  const name = useTermName();
  const lists = terms ?? {
    family: null,
    sumInsuredKinds: [],
    namedPerils: [],
    extensions: [],
  };
  const hasLists =
    lists.sumInsuredKinds.length +
      lists.namedPerils.length +
      lists.extensions.length >
    0;

  return (
    <div style={m6StackStyle} data-testid="quote-coverage">
      <h4 style={m6HeadingStyle}>{t('m6CovHeading')}</h4>
      {!hasLists ? <p style={m6QuietStyle}>{t('m6CovNoTerms')}</p> : null}
      {lists.sumInsuredKinds.map((kind) => (
        <Field
          key={kind.code}
          label={t('m6CovSumAmountFor', { النوع: name(kind) })}
        >
          {(props) => (
            <TextInput
              {...props}
              inputMode="decimal"
              value={value.sums[kind.code] ?? ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  sums: { ...value.sums, [kind.code]: e.target.value },
                })
              }
              data-testid={`quote-sum-${kind.code}`}
            />
          )}
        </Field>
      ))}
      {lists.namedPerils.length > 0 ? (
        <PickList
          multiple
          label={t('m6CovPerils')}
          searchLabel={t('m6CovSearch')}
          noMatchesLabel={t('commonNoMatches')}
          options={lists.namedPerils.map((term) => ({
            value: term.code,
            label: name(term),
          }))}
          selected={value.namedPerils}
          onChange={(next) => onChange({ ...value, namedPerils: next })}
          testId="quote-perils"
        />
      ) : null}
      {lists.extensions.length > 0 ? (
        <PickList
          multiple
          label={t('m6CovExtensions')}
          searchLabel={t('m6CovSearch')}
          noMatchesLabel={t('commonNoMatches')}
          options={lists.extensions.map((term) => ({
            value: term.code,
            label: name(term),
          }))}
          selected={value.extensions}
          onChange={(next) => onChange({ ...value, extensions: next })}
          testId="quote-extensions"
        />
      ) : null}
      <DateField
        label={t('m6ValidUntil')}
        hint={t('m6ValidUntilHint')}
        value={value.validUntil}
        onChange={(next) => onChange({ ...value, validUntil: next })}
        testId="quote-valid-until"
      />
    </div>
  );
}

/** The same picks, read back in words on the quotation's card. */
export function QuotationCoverageSummary({
  terms,
  version,
}: {
  terms: CoverageTermLists | null;
  version: StoredCoverage;
}) {
  const { t, language } = useLanguage();
  const name = useTermName();
  const sums = version.sumsInsured ?? [];
  const perils = version.namedPerils ?? [];
  const extensions = version.extensions ?? [];
  if (
    sums.length + perils.length + extensions.length === 0 &&
    !version.validUntil
  )
    return null;
  const word = (list: CoverageTerm[], code: string) => {
    const term = list.find((candidate) => candidate.code === code);
    return term ? name(term) : code;
  };
  return (
    <div style={m6StackStyle} data-testid="quote-coverage-summary">
      {sums.length > 0 ? (
        <div>
          <span style={m6QuietStyle}>{t('m6CovSums')}</span>
          <ul style={m6ListStyle}>
            {sums.map((sum) => (
              <li key={sum.code}>
                {word(terms?.sumInsuredKinds ?? [], sum.code)}
                {': '}
                <bdi>{sum.amount}</bdi>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {perils.length > 0 ? (
        <p style={m6QuietStyle}>
          {t('m6CovPerils')}
          {': '}
          {perils
            .map((code) => word(terms?.namedPerils ?? [], code))
            .join('، ')}
        </p>
      ) : null}
      {extensions.length > 0 ? (
        <p style={m6QuietStyle}>
          {t('m6CovExtensions')}
          {': '}
          {extensions
            .map((code) => word(terms?.extensions ?? [], code))
            .join('، ')}
        </p>
      ) : null}
      {version.validUntil ? (
        <p style={m6QuietStyle} data-testid="quote-valid-until-shown">
          {t('m6ValidityInsurer', {
            التاريخ: formatDate(version.validUntil, language),
          })}
        </p>
      ) : null}
    </div>
  );
}
