'use client';

import { useId, type ReactNode } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import type {
  CoverageTerm,
  CoverageTermLists,
} from '../../lib/rfq/module-6-api';
import { Button, Field, PickList, TextInput } from '../ui';
import { FieldError, RequiredMark } from '../ui/Field';
import { useFieldError } from '../ui/form-errors';
import { rrFieldsetStyle, rrLegendStyle } from './renewal-record.styles';

export interface NewAmount {
  name: string;
  amount: string;
}

/** What the offer carries and the policy did not have. */
export interface NoticeAdditions {
  sums: NewAmount[];
  limits: NewAmount[];
  perils: string[];
  extensions: string[];
}

export const NO_ADDITIONS: NoticeAdditions = {
  sums: [],
  limits: [],
  perils: [],
  extensions: [],
};

/** One name whatever its spaces and letter case: the offer holds each once. */
const sameName = (a: string, b: string) =>
  a.trim().replace(/\s+/g, ' ').toLowerCase() ===
  b.trim().replace(/\s+/g, ' ').toLowerCase();

/** The boxes' names in words, for the form that holds them. */
export function additionLabels(
  additions: NoticeAdditions,
  t: ReturnType<typeof useLanguage>['t'],
): Record<string, string> {
  const labels: Record<string, string> = {};
  additions.sums.forEach((_, i) => {
    labels[`newSum-${i}`] = t('m18kNewSumKind');
    labels[`newSum-amount-${i}`] = t('m18kNewAmount');
  });
  additions.limits.forEach((_, i) => {
    labels[`newLimit-${i}`] = t('m18kNewLimitName');
    labels[`newLimit-amount-${i}`] = t('m18kNewAmount');
  });
  return labels;
}

/**
 * OWNER DECISION 243/4 — the insurer's notice may carry a sum, a limit, a peril or an extension
 * the old policy did not have.
 *
 * The kinds of sum, the perils and the extensions are the policy's own line's lists; only a
 * limit's name is typed. ⛔ A choice is held as the Arabic word the policy stores, never a code.
 */
export function NoticeNewTerms({
  value,
  onChange,
  terms,
  held,
  amountPattern,
}: {
  value: NoticeAdditions;
  onChange: (next: NoticeAdditions) => void;
  terms: CoverageTermLists;
  /** The words the panel already asks about above. */
  held: {
    sums: string[];
    limits: string[];
    perils: string[];
    extensions: string[];
  };
  amountPattern: string;
}) {
  const { language, t } = useLanguage();

  const fresh = (list: readonly CoverageTerm[], used: readonly string[]) =>
    list
      .filter((term) => !used.some((word) => sameName(word, term.nameAr)))
      .map((term) => ({
        value: term.nameAr,
        label: language === 'AR' ? term.nameAr : term.nameEn,
      }));

  const patch = (
    group: 'sums' | 'limits',
    index: number,
    change: Partial<NewAmount>,
  ) =>
    onChange({
      ...value,
      [group]: value[group].map((row, i) =>
        i === index ? { ...row, ...change } : row,
      ),
    });
  const remove = (group: 'sums' | 'limits', index: number) =>
    onChange({
      ...value,
      [group]: value[group].filter((_, i) => i !== index),
    });
  const add = (group: 'sums' | 'limits') =>
    onChange({
      ...value,
      [group]: [...value[group], { name: '', amount: '' }],
    });

  const amountBox = (
    group: 'sums' | 'limits',
    index: number,
    name: string,
    testId: string,
  ) => (
    <Field label={t('m18kNewAmount')} name={name} required>
      {(props) => (
        <TextInput
          {...props}
          name={name}
          required
          inputMode="decimal"
          pattern={amountPattern}
          dir="ltr"
          value={value[group][index]?.amount ?? ''}
          onChange={(e) => patch(group, index, { amount: e.target.value })}
          data-testid={testId}
        />
      )}
    </Field>
  );
  const removeButton = (group: 'sums' | 'limits', index: number) => (
    <div>
      <Button variant="ghost" size="sm" onClick={() => remove(group, index)}>
        {t('policyQcRemoveItem')}
      </Button>
    </div>
  );

  const sumsLeft = fresh(terms.sumInsuredKinds, [
    ...held.sums,
    ...value.sums.map((row) => row.name),
  ]);
  const picks = (
    group: 'perils' | 'extensions',
    list: readonly CoverageTerm[],
    label: string,
  ) => {
    const options = fresh(list, held[group]);
    return options.length === 0 ? null : (
      <PickedField label={label}>
        <PickList
          multiple
          label={label}
          searchLabel={t('m6CovSearch')}
          noMatchesLabel={t('commonNoMatches')}
          options={options}
          selected={value[group]}
          onChange={(next) => onChange({ ...value, [group]: next })}
          testId={`renewal-insurer-notice-new-${group}`}
        />
      </PickedField>
    );
  };

  return (
    <>
      {value.sums.map((row, i) => (
        <fieldset
          key={i}
          style={rrFieldsetStyle}
          data-testid={`renewal-insurer-notice-new-sum-${i}`}
        >
          <SumKind
            index={i}
            chosen={row.name}
            options={fresh(terms.sumInsuredKinds, [
              ...held.sums,
              ...value.sums.filter((_, j) => j !== i).map((r) => r.name),
            ])}
            onPick={(name) => patch('sums', i, { name })}
          />
          {amountBox(
            'sums',
            i,
            `newSum-amount-${i}`,
            `renewal-insurer-notice-new-sum-amount-${i}`,
          )}
          {removeButton('sums', i)}
        </fieldset>
      ))}
      {sumsLeft.length > 0 ? (
        <div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => add('sums')}
            data-testid="renewal-insurer-notice-add-sum"
          >
            {t('m18kAddSum')}
          </Button>
        </div>
      ) : null}

      {value.limits.map((row, i) => {
        const twice =
          row.name.trim() !== '' &&
          [
            ...held.limits,
            ...value.limits.filter((_, j) => j !== i).map((r) => r.name),
          ].some((name) => sameName(name, row.name));
        return (
          <fieldset
            key={i}
            style={rrFieldsetStyle}
            data-testid={`renewal-insurer-notice-new-limit-${i}`}
          >
            <Field
              label={t('m18kNewLimitName')}
              name={`newLimit-${i}`}
              required
            >
              {(props) => (
                <TextInput
                  {...props}
                  // The form refuses it like any other box, and says this sentence under it.
                  ref={(box) =>
                    box?.setCustomValidity(twice ? t('m18kNewNameTwice') : '')
                  }
                  name={`newLimit-${i}`}
                  required
                  maxLength={120}
                  dir="auto"
                  value={row.name}
                  onChange={(e) => patch('limits', i, { name: e.target.value })}
                  data-testid={`renewal-insurer-notice-new-limit-name-${i}`}
                />
              )}
            </Field>
            {amountBox(
              'limits',
              i,
              `newLimit-amount-${i}`,
              `renewal-insurer-notice-new-limit-amount-${i}`,
            )}
            {removeButton('limits', i)}
          </fieldset>
        );
      })}
      <div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => add('limits')}
          data-testid="renewal-insurer-notice-add-limit"
        >
          {t('m18kAddLimit')}
        </Button>
      </div>

      {picks('perils', terms.namedPerils, t('m18kNewPerils'))}
      {picks('extensions', terms.extensions, t('m18kNewExtensions'))}
    </>
  );
}

/** A pick-list says its own name to a screen reader; this is the same name for the eye. */
function PickedField({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <span style={rrLegendStyle}>
        {label}
        {required ? <RequiredMark /> : null}
      </span>
      {children}
    </div>
  );
}

function SumKind({
  index,
  chosen,
  options,
  onPick,
}: {
  index: number;
  chosen: string;
  options: { value: string; label: string }[];
  onPick: (name: string) => void;
}) {
  const { t } = useLanguage();
  const id = useId();
  const name = `newSum-${index}`;
  const error = useFieldError(name);
  return (
    <PickedField label={t('m18kNewSumKind')} required>
      <PickList
        label={t('m18kNewSumKind')}
        name={name}
        required
        searchLabel={t('m6CovSearch')}
        noMatchesLabel={t('commonNoMatches')}
        options={options}
        selected={chosen ? [chosen] : []}
        onChange={([picked]) => onPick(picked)}
        invalid={Boolean(error)}
        describedBy={error ? id : undefined}
        testId={`renewal-insurer-notice-new-sum-kind-${index}`}
      />
      {error ? <FieldError id={id}>{error}</FieldError> : null}
    </PickedField>
  );
}
