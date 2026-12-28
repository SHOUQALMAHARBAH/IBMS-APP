'use client';

import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type {
  IssuanceFigureGroup,
  PolicyIssuanceForm,
} from '../../lib/policy/policy-issuance-form';
import type {
  CoverageTerm,
  CoverageTermLists,
} from '../../lib/rfq/module-6-api';
import { Button, FormCell, PickList, TextInput } from '../ui';
import {
  checkGroupHeadingStyle,
  checkGroupStyle,
  checkRowStyle,
  checkRowValueStyle,
  issuanceRowNameStyle,
} from './policy-check.styles';

const GROUP_LABEL: Record<IssuanceFigureGroup, TranslationKey> = {
  limits: 'policyQcGroupLimits',
  sumsInsured: 'policyQcGroupSums',
};

/**
 * THE ISSUED SIDE OF A POLICY, CHOSEN FROM THE LISTS THE QUOTATION USED (module 7 item 14): the kinds of
 * sum, the perils and the extensions of the policy's own line. Only a limit's name is typed.
 *
 * A choice is held as the word the policy stores, so what an endorsement opens with is what is in force;
 * a word from before the lists stays offered beside them, or opening the form would drop it.
 */
export function CoverageRows({
  value,
  onChange,
  terms,
}: {
  value: PolicyIssuanceForm;
  onChange: (next: PolicyIssuanceForm) => void;
  terms: CoverageTermLists;
}) {
  const { t, language } = useLanguage();

  const options = (list: readonly CoverageTerm[], held: readonly string[]) => {
    const known = new Set(list.map((term) => term.nameAr));
    return [
      ...list.map((term) => ({
        value: term.nameAr,
        label: language === 'AR' ? term.nameAr : term.nameEn,
      })),
      ...held
        .filter((word) => word !== '' && !known.has(word))
        .map((word) => ({ value: word, label: word })),
    ];
  };

  const figureGroup = (group: IssuanceFigureGroup) => {
    const rows = value[group];
    const set = (next: PolicyIssuanceForm[IssuanceFigureGroup]) =>
      onChange({ ...value, [group]: next });
    const patch = (index: number, change: { name?: string; value?: string }) =>
      set(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
    return (
      <div style={checkGroupStyle} data-issuance-group={group}>
        <p style={checkGroupHeadingStyle}>{t(GROUP_LABEL[group])}</p>
        {rows.map((row, index) => (
          <div key={index} style={checkRowStyle}>
            {group === 'sumsInsured' ? (
              <div style={issuanceRowNameStyle}>
                <PickList
                  label={t('m7IssueSumKind')}
                  searchLabel={t('m6CovSearch')}
                  noMatchesLabel={t('commonNoMatches')}
                  options={options(terms.sumInsuredKinds, [row.name])}
                  selected={row.name ? [row.name] : []}
                  onChange={([name]) => patch(index, { name })}
                  testId={`iss-sum-kind-${index}`}
                />
              </div>
            ) : (
              <TextInput
                id={`iss-${group}-name-${index}`}
                aria-label={t(GROUP_LABEL[group])}
                style={issuanceRowNameStyle}
                value={row.name}
                onChange={(e) => patch(index, { name: e.target.value })}
              />
            )}
            <TextInput
              id={`iss-${group}-value-${index}`}
              aria-label={t('policyQcColIssued')}
              inputMode="decimal"
              style={checkRowValueStyle}
              value={row.value}
              onChange={(e) => patch(index, { value: e.target.value })}
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => set(rows.filter((_, i) => i !== index))}
            >
              {t('policyQcRemoveItem')}
            </Button>
          </div>
        ))}
        <Button
          variant="ghost"
          size="sm"
          data-issuance-add={group}
          onClick={() => set([...rows, { name: '', value: '' }])}
        >
          {t('policyQcAddItem')}
        </Button>
      </div>
    );
  };

  const picks = (
    group: 'namedPerils' | 'extensions',
    label: TranslationKey,
    testId: string,
  ) => (
    <FormCell>
      <p style={checkGroupHeadingStyle}>{t(label)}</p>
      <PickList
        multiple
        label={t(label)}
        searchLabel={t('m6CovSearch')}
        noMatchesLabel={t('commonNoMatches')}
        options={options(terms[group], value[group])}
        selected={value[group]}
        onChange={(next) => onChange({ ...value, [group]: next })}
        testId={testId}
      />
    </FormCell>
  );

  return (
    <>
      <FormCell>{figureGroup('limits')}</FormCell>
      <FormCell>{figureGroup('sumsInsured')}</FormCell>
      {picks('namedPerils', 'policyQcGroupPerils', 'iss-perils')}
      {picks('extensions', 'policyQcGroupExtensions', 'iss-extensions')}
    </>
  );
}
