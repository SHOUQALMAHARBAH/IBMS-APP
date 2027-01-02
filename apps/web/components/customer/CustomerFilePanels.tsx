'use client';

/**
 * MODULE 3 — completing a customer's file after it was saved or imported.
 *
 * Owner decision 213: the fields never block a save, and the file says what it still lacks before
 * KYC approval. The list is the api's own (`missingFields`), the same one the approval refuses on.
 */
import { useState } from 'react';
import { useNationalNumber } from './use-national-number';

import {
  updateCustomerFileDetails,
  updateUbo,
  type Customer,
  type CustomerFileDetailsInput,
  type Ubo,
} from '../../lib/customer/customer-api';
import {
  CUSTOMER_ENTITY_KINDS,
  ENTITY_PAPERS,
  fileKindOf,
  kindHoldsField,
  type CustomerFileKind,
} from '@ibms/db/customer-entity-kind';
import {
  fieldLabelOfKind,
  fileKindLabel,
} from '../../lib/customer/customer-kind';
import type { TranslationKey } from '../../lib/i18n/translations';
import { missingFieldsInWords } from '../../lib/customer/file-fields';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { dateBoxValue } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  ActForm,
  Button,
  DateField,
  Field,
  FormCell,
  FormGrid,
  Note,
  Select,
  SidePanel,
  TextInput,
} from '../ui';
import {
  asksForPassport,
  CountryField,
  EMPTY_FILE_DETAILS,
  FileDetailsFields,
  fileDetailsForKind,
  namesFromLines,
  useCustomerFormLists,
  type FileDetailsValues,
} from './CustomerFileInputs';
import { fileActionRowStyle, fileNoteStyle } from './customer.styles';

function valuesOf(customer: Customer): FileDetailsValues {
  return {
    ...EMPTY_FILE_DETAILS,
    placeOfBirth: customer.placeOfBirth ?? '',
    currentAddress: customer.currentAddress ?? '',
    permanentAddress: customer.permanentAddress ?? '',
    relationshipPurpose: customer.relationshipPurpose ?? '',
    country: customer.country ?? '',
    legalFormCode: customer.legalFormCode ?? '',
    capitalAmount: customer.capitalAmount ?? '',
    registrationDate: dateBoxValue(customer.registrationDate),
    establishmentNationalNumber: customer.establishmentNationalNumber ?? '',
    seniorManagementNames: (customer.seniorManagementNames ?? []).join('\n'),
    foundingInstrument: customer.foundingInstrument ?? '',
    registrationAuthority: customer.registrationAuthority ?? '',
    fundingSources: customer.fundingSources ?? '',
    authorizedSignatory: customer.authorizedSignatory ?? '',
    entityDescription: customer.entityDescription ?? '',
  };
}

/** What the file lacks, and the one button that fills it. */
export function CustomerFileCompleteness({
  customer,
  onSaved,
}: {
  customer: Customer;
  onSaved: () => void | Promise<void>;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const canEdit = hasPermission(user, 'customer.update');
  const missing = customer.missingFields ?? [];
  const lacksAPaper = missing.some((m) =>
    ENTITY_PAPERS.some((paper) => paper === m.field),
  );

  return (
    <>
      <Note
        tone={missing.length > 0 ? 'warning' : 'neutral'}
        style={fileNoteStyle}
        data-testid="customer-file-completeness"
        data-missing={missing.map((m) => m.field).join(' ')}
      >
        <strong>
          {missing.length > 0 ? t('m3MissingHeading') : t('m3FileComplete')}
        </strong>
        {missing.length > 0 ? (
          <p>
            {t('m3MissingBody', {
              fields: missingFieldsInWords(missing, t, fileKindOf(customer)),
            })}
          </p>
        ) : null}
        {lacksAPaper ? <p>{t('c2KindPapersWhere')}</p> : null}
        {saved ? <p role="status">{t('m3FileSaved')}</p> : null}
        {canEdit ? (
          <div style={fileActionRowStyle}>
            <Button
              variant={missing.length > 0 ? 'primary' : 'secondary'}
              size="sm"
              data-testid="customer-file-edit"
              onClick={() => {
                setSaved(false);
                setOpen(true);
              }}
            >
              {t(missing.length > 0 ? 'm3EditFile' : 'm3EditFileComplete')}
            </Button>
          </div>
        ) : null}
      </Note>
      {open ? (
        <CustomerFileEditPanel
          customer={customer}
          onClose={() => setOpen(false)}
          onSaved={async () => {
            setOpen(false);
            setSaved(true);
            await onSaved();
          }}
        />
      ) : null}
    </>
  );
}

function CustomerFileEditPanel({
  customer,
  onClose,
  onSaved,
}: {
  customer: Customer;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { t } = useLanguage();
  const lists = useCustomerFormLists();
  const [values, setValues] = useState(() => valuesOf(customer));
  const [nationalId, setNationalId] = useState('');
  const number = useNationalNumber(nationalId);
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [natureOfBusiness, setNatureOfBusiness] = useState(
    customer.natureOfBusiness ?? '',
  );
  const [busy, setBusy] = useState(false);
  // What was chosen in the list; the file's own kind until somebody corrects it.
  const before = fileKindOf(customer);
  const [kind, setKind] = useState<CustomerFileKind>(before);
  const named = (field: string, usual: TranslationKey) =>
    t(fieldLabelOfKind(kind, field, usual));
  const holds = (field: string) =>
    kind !== 'INDIVIDUAL' && kindHoldsField(kind, field);
  const labels = {
    placeOfBirth: t('m3PlaceOfBirth'),
    currentAddress: t('m3CurrentAddress'),
    permanentAddress: t('m3PermanentAddress'),
    relationshipPurpose: t('m3RelationshipPurpose'),
    country: t('m3Country'),
    legalFormCode: t('m3LegalForm'),
    capitalAmount: t('m3CapitalAmount'),
    registrationDate: named('registrationDate', 'm3RegistrationDate'),
    establishmentNationalNumber: t('m3EstablishmentNumber'),
    seniorManagementNames: named('seniorManagementNames', 'm3SeniorManagement'),
    natureOfBusiness: named(
      'natureOfBusiness',
      'customerFieldNatureOfBusiness',
    ),
    foundingInstrument: named('foundingInstrument', 'c2KindProof'),
    registrationAuthority: t('c2KindRegisteredBy'),
    fundingSources: t('c2KindFunding'),
    authorizedSignatory: t('c2KindSignatory'),
    entityDescription: t('c2KindWhatIsIt'),
    entityKind: t('c2KindLabel'),
    nationalId: t('customerFieldNationalId'),
    registrationNumber: named(
      'registrationNumber',
      'customerFieldRegistrationNumber',
    ),
  };
  const errors = useFieldErrors(labels);
  // An identity number is filled in here only where the file has none; a wrong one is corrected
  // with its reason through the identifiers' own act.
  const needsNationalId =
    kind === 'INDIVIDUAL' &&
    !customer.nationalId &&
    !asksForPassport(customer.nationality);
  const needsRegistration =
    holds('registrationNumber') && !customer.registrationNumber;

  async function save() {
    setBusy(true);
    errors.clear();
    const input: CustomerFileDetailsInput = {
      ...fileDetailsForKind(kind, values),
      ...(holds('seniorManagementNames')
        ? {
            seniorManagementNames: namesFromLines(values.seniorManagementNames),
          }
        : {}),
      ...(kind !== 'INDIVIDUAL'
        ? { natureOfBusiness: natureOfBusiness.trim() }
        : {}),
      ...(kind !== before && kind !== 'INDIVIDUAL' ? { entityKind: kind } : {}),
      ...(needsNationalId && nationalId.trim()
        ? { nationalId: nationalId.trim() }
        : {}),
      ...(needsRegistration && registrationNumber.trim()
        ? { registrationNumber: registrationNumber.trim() }
        : {}),
      openedAt: customer.updatedAt,
    };
    try {
      await updateCustomerFileDetails(customer.id, input);
      await onSaved();
    } catch (err) {
      errors.capture(err, 'm3FileSaveError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('m3EditFileHeading')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="customer-file-panel"
    >
      <ActForm
        labels={labels}
        onValidSubmit={save}
        submitLabel={t('m3SaveFile')}
        busyLabel={t('commonWorking')}
        busy={busy}
        serverError={errors.fieldError}
        variant="primary"
        submitTestId="customer-file-save"
      >
        <FileDetailsFields
          kind={kind}
          values={values}
          onChange={(field, value) =>
            setValues((prev) => ({ ...prev, [field]: value }))
          }
          lists={lists}
          fieldError={errors.fieldError}
        >
          {kind !== 'INDIVIDUAL' ? (
            <FormCell span={6}>
              <Field
                label={t('c2KindLabel')}
                name="entityKind"
                error={errors.fieldError('entityKind')}
                hint={kind === before ? undefined : t('c2KindChangeHint')}
              >
                {(fp) => (
                  <Select
                    {...fp}
                    name="entityKind"
                    data-testid="file-entityKind"
                    value={kind}
                    onChange={(e) => {
                      const next = CUSTOMER_ENTITY_KINDS.find(
                        (k) => k === e.target.value,
                      );
                      if (next) setKind(next);
                    }}
                  >
                    {CUSTOMER_ENTITY_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t(fileKindLabel(k))}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </FormCell>
          ) : null}
          {needsNationalId ? (
            <FormCell span={6}>
              <Field
                label={t('customerFieldNationalId')}
                name="nationalId"
                error={errors.fieldError('nationalId') ?? number.error}
              >
                {(fp) => (
                  <TextInput
                    {...fp}
                    {...number.inputProps}
                    name="nationalId"
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                  />
                )}
              </Field>
            </FormCell>
          ) : null}
          {needsRegistration ? (
            <FormCell span={6}>
              <Field
                label={labels.registrationNumber}
                name="registrationNumber"
                error={errors.fieldError('registrationNumber')}
              >
                {(fp) => (
                  <TextInput
                    {...fp}
                    name="registrationNumber"
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value)}
                  />
                )}
              </Field>
            </FormCell>
          ) : null}
          {kind !== 'INDIVIDUAL' ? (
            <FormCell span={6}>
              <Field
                label={labels.natureOfBusiness}
                name="natureOfBusiness"
                error={errors.fieldError('natureOfBusiness')}
              >
                {(fp) => (
                  <TextInput
                    {...fp}
                    name="natureOfBusiness"
                    dir="auto"
                    value={natureOfBusiness}
                    onChange={(e) => setNatureOfBusiness(e.target.value)}
                  />
                )}
              </Field>
            </FormCell>
          ) : null}
        </FileDetailsFields>
      </ActForm>
    </SidePanel>
  );
}

/** One owner's missing details. A value already on record is shown nowhere here and not editable. */
export function OwnerDetailsButton({
  customerId,
  ubo,
  onSaved,
}: {
  customerId: string;
  ubo: Ubo;
  onSaved: () => void | Promise<void>;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  if (!hasPermission(user, 'ubo.record')) return null;
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        data-testid={`owner-edit-${ubo.id}`}
        onClick={() => setOpen(true)}
      >
        {t('m3EditOwner')}
      </Button>
      {open ? (
        <OwnerPanel
          customerId={customerId}
          ubo={ubo}
          onClose={() => setOpen(false)}
          onSaved={async () => {
            setOpen(false);
            await onSaved();
          }}
        />
      ) : null}
    </>
  );
}

function OwnerPanel({
  customerId,
  ubo,
  onClose,
  onSaved,
}: {
  customerId: string;
  ubo: Ubo;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { t } = useLanguage();
  const lists = useCustomerFormLists();
  const [address, setAddress] = useState(ubo.address ?? '');
  const [nationality, setNationality] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [nationalId, setNationalId] = useState('');
  const number = useNationalNumber(nationalId);
  const [passportNumber, setPassportNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const labels = {
    address: t('m3OwnerAddress'),
    nationality: t('impFieldNationality'),
    dateOfBirth: t('customerFieldDateOfBirth'),
    nationalId: t('customerFieldNationalId'),
    passportNumber: t('m3PassportNumber'),
  };
  const errors = useFieldErrors(labels);
  const known = ubo.nationality ?? nationality;
  const passport = asksForPassport(known);
  const asksNationalId = !passport && !ubo.nationalId;
  const asksPassport = passport && !ubo.passportNumber;

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      await updateUbo(customerId, ubo.id, {
        address: address.trim(),
        nationality: nationality || undefined,
        dateOfBirth: dateOfBirth || undefined,
        nationalId: (asksNationalId && nationalId.trim()) || undefined,
        passportNumber: (asksPassport && passportNumber.trim()) || undefined,
      });
      await onSaved();
    } catch (err) {
      errors.capture(err, 'm3OwnerSaveError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('m3EditOwnerHeading', { name: ubo.fullName })}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="owner-panel"
    >
      <ActForm
        labels={labels}
        onValidSubmit={save}
        submitLabel={t('m3SaveOwner')}
        busyLabel={t('commonWorking')}
        busy={busy}
        serverError={errors.fieldError}
        variant="primary"
        submitTestId="owner-save"
      >
        <FormGrid>
          <FormCell span={6}>
            <Field
              label={labels.address}
              name="address"
              error={errors.fieldError('address')}
            >
              {(fp) => (
                <TextInput
                  {...fp}
                  name="address"
                  dir="auto"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              )}
            </Field>
          </FormCell>
          {ubo.nationality ? null : (
            <FormCell span={6}>
              <CountryField
                label={labels.nationality}
                lists={lists}
                value={nationality}
                onChange={setNationality}
                error={errors.fieldError('nationality')}
                testId="owner-nationality"
              />
            </FormCell>
          )}
          {ubo.dateOfBirth ? null : (
            <FormCell span={6}>
              <DateField
                label={labels.dateOfBirth}
                name="dateOfBirth"
                notFuture
                value={dateOfBirth}
                onChange={setDateOfBirth}
                error={errors.fieldError('dateOfBirth')}
                testId="owner-date-of-birth"
              />
            </FormCell>
          )}
          {asksNationalId ? (
            <FormCell span={6}>
              <Field
                label={labels.nationalId}
                name="nationalId"
                error={errors.fieldError('nationalId') ?? number.error}
              >
                {(fp) => (
                  <TextInput
                    {...fp}
                    {...number.inputProps}
                    name="nationalId"
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                  />
                )}
              </Field>
            </FormCell>
          ) : null}
          {asksPassport ? (
            <FormCell span={6}>
              <Field
                label={labels.passportNumber}
                name="passportNumber"
                error={errors.fieldError('passportNumber')}
              >
                {(fp) => (
                  <TextInput
                    {...fp}
                    name="passportNumber"
                    value={passportNumber}
                    onChange={(e) => setPassportNumber(e.target.value)}
                  />
                )}
              </Field>
            </FormCell>
          ) : null}
        </FormGrid>
      </ActForm>
    </SidePanel>
  );
}
