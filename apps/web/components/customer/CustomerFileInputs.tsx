'use client';

/**
 * MODULE 3 — the customer file's fields, drawn once and used by the onboarding wizard, the file's
 * own edit panel, the owners' panel and the insured-person panel (owner decision 213/1).
 *
 * ⛔ None of the fields here is `required`: owner decision 213 lets the file be saved without them
 * and asks for them before KYC approval. The api refuses the approval and names what is missing.
 */
import { useEffect, useId, useState, type ReactNode } from 'react';

import {
  kindHoldsField,
  type CustomerFileKind,
} from '@ibms/db/customer-entity-kind';
import {
  getCustomerFormLists,
  type NamedCode,
} from '../../lib/customer/customer-api';
import { fieldLabelOfKind } from '../../lib/customer/customer-kind';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  DateField,
  Field,
  FormCell,
  FormGrid,
  PickList,
  Select,
  TextArea,
  TextInput,
} from '../ui';
import { useFieldError } from '../ui/form-errors';
import { FieldError, Hint, RequiredMark } from '../ui/Field';
import { countryFieldLabelStyle, countryFieldStyle } from './customer.styles';
import { offeredRows } from '../../lib/reference/stopped';

export const HOME_NATIONALITY = 'JO';

/** A nationality is known and it is not Jordanian, so the passport replaces the national number. */
export function asksForPassport(
  nationality: string | null | undefined,
): boolean {
  return Boolean(nationality) && nationality !== HOME_NATIONALITY;
}

export interface CustomerFormLists {
  countries: NamedCode[] | null;
  legalForms: NamedCode[] | null;
  failed: boolean;
}

export function useCustomerFormLists(enabled = true): CustomerFormLists {
  const [lists, setLists] = useState<CustomerFormLists>({
    countries: null,
    legalForms: null,
    failed: false,
  });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      try {
        const answer = await getCustomerFormLists();
        if (!cancelled)
          setLists({
            countries: answer.countries ?? [],
            legalForms: answer.legalForms ?? [],
            failed: false,
          });
      } catch {
        if (!cancelled) {
          setLists({ countries: null, legalForms: null, failed: true });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return lists;
}

/** A stored country in the reader's language: by its code, or by a name typed before the list. */
export function countryInWords(
  lists: CustomerFormLists,
  stored: string,
  language: 'AR' | 'EN',
): string {
  const found = lists.countries?.find(
    (c) => c.code === stored || c.nameEn === stored || c.nameAr === stored,
  );
  if (!found) return stored;
  return language === 'AR' ? found.nameAr : found.nameEn;
}

/** A country, picked by name from a closed list that opens with a search box. */
export function CountryField({
  label,
  lists,
  value,
  onChange,
  error: refused,
  name,
  hint,
  required = false,
  emptyLabel,
  testId,
}: {
  label: string;
  lists: CustomerFormLists;
  value: string;
  onChange: (code: string) => void;
  error?: string;
  /** The field's own name in its form: the form's check then answers an empty required box. */
  name?: string;
  hint?: string;
  required?: boolean;
  /** For a country that may be left unchosen: the word for «none», offered in the list too. */
  emptyLabel?: string;
  testId: string;
}) {
  const { t, language } = useLanguage();
  const id = useId();
  const formError = useFieldError(name);
  const error = refused ?? formError;
  const errorId = `${testId.replace(/-picker$/, '')}-error`;
  // What the file already holds stays in its own list, stopped by the provider or not.
  const [first] = useState(value);
  const nameOf = (c: NamedCode) => (language === 'AR' ? c.nameAr : c.nameEn);

  return (
    <div style={countryFieldStyle} data-country-field={testId}>
      <span style={countryFieldLabelStyle}>
        {label}
        {required ? <RequiredMark /> : null}
      </span>
      {lists.failed ? (
        <FieldError id={`${id}-lists`}>{t('m3ListsFailed')}</FieldError>
      ) : lists.countries === null ? (
        <Hint id={`${id}-loading`}>{t('commonLoading')}</Hint>
      ) : (
        <PickList
          label={label}
          searchLabel={t('commonSearch')}
          noMatchesLabel={t('commonNoMatches')}
          options={[
            ...(emptyLabel !== undefined
              ? [{ value: '', label: emptyLabel }]
              : []),
            ...offeredRows(
              lists.countries,
              (c) => c.code === value || c.code === first,
            ).map((c) => ({
              value: c.code,
              label: nameOf(c),
            })),
          ]}
          selected={value || emptyLabel !== undefined ? [value] : []}
          onChange={(next) => onChange(next[0] ?? '')}
          name={name}
          required={required}
          testId={testId}
          invalid={Boolean(error)}
          describedBy={error ? errorId : undefined}
        />
      )}
      {hint ? <Hint id={`${id}-hint`}>{hint}</Hint> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}

/** What was typed. Senior management is one box, a name a line. */
export interface FileDetailsValues {
  placeOfBirth: string;
  currentAddress: string;
  permanentAddress: string;
  relationshipPurpose: string;
  country: string;
  legalFormCode: string;
  capitalAmount: string;
  registrationDate: string;
  establishmentNationalNumber: string;
  seniorManagementNames: string;
  foundingInstrument: string;
  registrationAuthority: string;
  fundingSources: string;
  authorizedSignatory: string;
  entityDescription: string;
}

export const EMPTY_FILE_DETAILS: FileDetailsValues = {
  placeOfBirth: '',
  currentAddress: '',
  permanentAddress: '',
  relationshipPurpose: '',
  country: '',
  legalFormCode: '',
  capitalAmount: '',
  registrationDate: '',
  establishmentNationalNumber: '',
  seniorManagementNames: '',
  foundingInstrument: '',
  registrationAuthority: '',
  fundingSources: '',
  authorizedSignatory: '',
  entityDescription: '',
};

export function namesFromLines(typed: string): string[] {
  return typed
    .split('\n')
    .map((name) => name.trim())
    .filter((name) => name !== '');
}

const BOTH_KEYS = ['relationshipPurpose', 'country'] as const;
const PERSON_KEYS = [
  'placeOfBirth',
  'currentAddress',
  'permanentAddress',
  ...BOTH_KEYS,
] as const;
const ENTITY_KEYS = [
  'entityDescription',
  'legalFormCode',
  'capitalAmount',
  'registrationAuthority',
  'registrationDate',
  'foundingInstrument',
  'establishmentNationalNumber',
  'fundingSources',
  'authorizedSignatory',
] as const;

/** Only this kind's own fields travel: the api refuses a field that belongs to another kind. */
export function fileDetailsForKind(
  kind: CustomerFileKind,
  values: FileDetailsValues,
): Partial<
  Record<Exclude<keyof FileDetailsValues, 'seniorManagementNames'>, string>
> {
  const keys =
    kind === 'INDIVIDUAL'
      ? PERSON_KEYS
      : [
          ...ENTITY_KEYS.filter((key) => kindHoldsField(kind, key)),
          ...BOTH_KEYS,
        ];
  return Object.fromEntries(keys.map((key) => [key, values[key].trim()]));
}

export function FileDetailsFields({
  kind,
  values,
  onChange,
  lists,
  fieldError,
  asksWhatItIs = true,
  children,
}: {
  kind: CustomerFileKind;
  values: FileDetailsValues;
  onChange: (field: keyof FileDetailsValues, value: string) => void;
  lists: CustomerFormLists;
  fieldError: (field: string) => string | undefined;
  /** Off where the caller asks «what is it» itself, among what stops the save. */
  asksWhatItIs?: boolean;
  /** Cells the caller puts first, in the same grid. */
  children?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const holds = (field: string) =>
    kind !== 'INDIVIDUAL' && kindHoldsField(kind, field);
  const nameOf = (field: string, usual: TranslationKey) =>
    fieldLabelOfKind(kind, field, usual);
  const [heldLegalForm] = useState(values.legalFormCode);
  const text = (
    field: keyof FileDetailsValues,
    label: string,
    options: {
      hint?: string;
      inputMode?: 'decimal' | 'numeric';
      required?: boolean;
    } = {},
  ) => (
    <Field
      label={label}
      hint={options.hint}
      error={fieldError(field)}
      name={field}
      required={options.required}
    >
      {(fp) => (
        <TextInput
          {...fp}
          name={field}
          dir="auto"
          inputMode={options.inputMode}
          data-testid={`file-${field}`}
          value={values[field]}
          onChange={(e) => onChange(field, e.target.value)}
        />
      )}
    </Field>
  );

  return (
    <FormGrid data-testid="file-details-fields">
      {children}
      {kind === 'INDIVIDUAL' ? (
        <>
          <FormCell span={6}>
            {text('placeOfBirth', t('m3PlaceOfBirth'))}
          </FormCell>
          <FormCell span={6}>
            {text('currentAddress', t('m3CurrentAddress'))}
          </FormCell>
          <FormCell span={6}>
            {text('permanentAddress', t('m3PermanentAddress'))}
          </FormCell>
        </>
      ) : (
        <>
          {asksWhatItIs && holds('entityDescription') ? (
            <FormCell span={6}>
              {text('entityDescription', t('c2KindWhatIsIt'), {
                hint: t('c2KindWhatIsItHint'),
                required: true,
              })}
            </FormCell>
          ) : null}
          {holds('legalFormCode') ? (
            <FormCell span={6}>
              <Field
                label={t('m3LegalForm')}
                error={fieldError('legalFormCode')}
                name="legalFormCode"
              >
                {(fp) => (
                  <Select
                    {...fp}
                    name="legalFormCode"
                    data-testid="file-legalFormCode"
                    value={values.legalFormCode}
                    onChange={(e) => onChange('legalFormCode', e.target.value)}
                  >
                    <option value="">{t('m3NoChoice')}</option>
                    {offeredRows(
                      lists.legalForms ?? [],
                      (form) =>
                        form.code === values.legalFormCode ||
                        form.code === heldLegalForm,
                    ).map((form) => (
                      <option key={form.code} value={form.code}>
                        {language === 'AR' ? form.nameAr : form.nameEn}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </FormCell>
          ) : null}
          {holds('capitalAmount') ? (
            <FormCell span={6}>
              {text('capitalAmount', t('m3CapitalAmount'), {
                inputMode: 'decimal',
              })}
            </FormCell>
          ) : null}
          {holds('registrationAuthority') ? (
            <FormCell span={6}>
              {text('registrationAuthority', t('c2KindRegisteredBy'))}
            </FormCell>
          ) : null}
          {holds('registrationDate') ? (
            <FormCell span={6}>
              <DateField
                label={t(nameOf('registrationDate', 'm3RegistrationDate'))}
                name="registrationDate"
                notFuture
                value={values.registrationDate}
                onChange={(next) => onChange('registrationDate', next)}
                error={fieldError('registrationDate')}
                testId="file-registrationDate"
              />
            </FormCell>
          ) : null}
          {holds('foundingInstrument') ? (
            <FormCell span={6}>
              {text(
                'foundingInstrument',
                t(nameOf('foundingInstrument', 'c2KindProof')),
                { hint: t('c2KindFoundingHint') },
              )}
            </FormCell>
          ) : null}
          {holds('establishmentNationalNumber') ? (
            <FormCell span={6}>
              {text('establishmentNationalNumber', t('m3EstablishmentNumber'))}
            </FormCell>
          ) : null}
          {holds('seniorManagementNames') ? (
            <FormCell span={6}>
              <Field
                label={t(nameOf('seniorManagementNames', 'm3SeniorManagement'))}
                hint={t('m3SeniorManagementHint')}
                error={fieldError('seniorManagementNames')}
                name="seniorManagementNames"
              >
                {(fp) => (
                  <TextArea
                    {...fp}
                    name="seniorManagementNames"
                    dir="auto"
                    rows={3}
                    data-testid="file-seniorManagementNames"
                    value={values.seniorManagementNames}
                    onChange={(e) =>
                      onChange('seniorManagementNames', e.target.value)
                    }
                  />
                )}
              </Field>
            </FormCell>
          ) : null}
          {holds('fundingSources') ? (
            <FormCell span={6}>
              {text('fundingSources', t('c2KindFunding'))}
            </FormCell>
          ) : null}
          {holds('authorizedSignatory') ? (
            <FormCell span={6}>
              {text('authorizedSignatory', t('c2KindSignatory'), {
                hint: t('c2KindSignatoryHint'),
              })}
            </FormCell>
          ) : null}
        </>
      )}
      <FormCell span={6}>
        {text('relationshipPurpose', t('m3RelationshipPurpose'), {
          hint: t('m3RelationshipPurposeHint'),
        })}
      </FormCell>
      <FormCell span={6}>
        <CountryField
          label={t('m3Country')}
          lists={lists}
          value={values.country}
          onChange={(code) => onChange('country', code)}
          error={fieldError('country')}
          emptyLabel={t('m3NoChoice')}
          testId="file-country"
        />
      </FormCell>
    </FormGrid>
  );
}
