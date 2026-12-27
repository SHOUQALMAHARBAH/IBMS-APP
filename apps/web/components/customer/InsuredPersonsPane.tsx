'use client';

/**
 * MODULE 3, item 4 — the people a customer insures, each with a nationality and each screened as the
 * customer is.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  addInsuredPerson,
  listInsuredPersons,
  type InsuredPerson,
  type InsuredPersonRole,
} from '../../lib/customer/customer-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  ActForm,
  Button,
  Card,
  DateField,
  EmptyState,
  ErrorState,
  Field,
  FormCell,
  FormGrid,
  Select,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  TextInput,
  Th,
} from '../ui';
import {
  asksForPassport,
  CountryField,
  useCustomerFormLists,
} from './CustomerFileInputs';
import { Ltr } from '../ui/Ltr';
import { useNationalNumber } from './use-national-number';
import { paneActionsStyle } from './customer.styles';

const ROLE_LABEL: Readonly<Record<InsuredPersonRole, TranslationKey>> = {
  employee_group_medical: 'm3InsuredRoleEmployee',
  driver_motor_fleet: 'm3InsuredRoleDriver',
  beneficiary_life: 'm3InsuredRoleBeneficiary',
  other: 'm3InsuredRoleOther',
};
const ROLES = Object.keys(ROLE_LABEL) as InsuredPersonRole[];

function roleKey(role: string): TranslationKey {
  return ROLE_LABEL[role as InsuredPersonRole] ?? 'm3InsuredRoleOther';
}

export function InsuredPersonsPane({
  customerId,
  canAdd,
}: {
  customerId: string;
  canAdd: boolean;
}) {
  const { t, language } = useLanguage();
  const [people, setPeople] = useState<InsuredPerson[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPeople(await listInsuredPersons(customerId));
      setLoadError(null);
    } catch (err) {
      setPeople([]);
      setLoadError(actionErrorText(err, t, 'm3InsuredLoadError'));
    }
  }, [customerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  return (
    <div data-testid="customer-pane-insured">
      <Card title={t('m3InsuredTab')}>
        <p>{t('m3InsuredIntro')}</p>
        {canAdd ? (
          <div style={paneActionsStyle}>
            <Button
              data-testid="insured-new"
              onClick={() => {
                setOutcome(null);
                setOpen(true);
              }}
            >
              {t('m3InsuredNew')}
            </Button>
          </div>
        ) : null}
        {outcome ? (
          <p role="status" data-testid="insured-outcome">
            {outcome}
          </p>
        ) : null}
        {people === null ? (
          <SkeletonList rows={3} label={t('commonLoading')} />
        ) : loadError ? (
          <ErrorState title={loadError} />
        ) : people.length === 0 ? (
          <EmptyState title={t('m3InsuredNone')} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t('m3FullName')}</Th>
                <Th>{t('m3InsuredRole')}</Th>
                <Th>{t('impFieldNationality')}</Th>
                <Th>{t('customerFieldDateOfBirth')}</Th>
                <Th>{t('m3IdentityNumber')}</Th>
              </tr>
            </thead>
            <tbody>
              {people.map((person) => (
                <tr key={person.id} data-insured-person={person.id}>
                  <Td>
                    <bdi>{person.fullName}</bdi>
                  </Td>
                  <Td>{t(roleKey(person.role))}</Td>
                  <Td>
                    {(language === 'AR' ? person.nationalityNameAr : null) ??
                      person.nationality ??
                      '—'}
                  </Td>
                  <Td>
                    {person.dateOfBirth
                      ? formatDate(person.dateOfBirth, language)
                      : '—'}
                  </Td>
                  <Td>
                    {/* A number has no direction of its own: a bare `<bdi>` takes its
                        direction from the first strong character and a number has none
                        (`check:ltr-identifiers`, which met this screen at the rebase). */}
                    {person.passportNumber || person.nationalId ? (
                      <Ltr>{person.passportNumber ?? person.nationalId}</Ltr>
                    ) : (
                      '—'
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {open ? (
        <NewInsuredPersonPanel
          customerId={customerId}
          onClose={() => setOpen(false)}
          onSaved={async (name, rescreened) => {
            setOpen(false);
            setOutcome(
              t(rescreened ? 'm3InsuredSaved' : 'm3InsuredSavedNoScreen', {
                name,
              }),
            );
            await load();
          }}
        />
      ) : null}
    </div>
  );
}

function NewInsuredPersonPanel({
  customerId,
  onClose,
  onSaved,
}: {
  customerId: string;
  onClose: () => void;
  onSaved: (name: string, rescreened: boolean) => void | Promise<void>;
}) {
  const { t } = useLanguage();
  const lists = useCustomerFormLists();
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('');
  const [nationality, setNationality] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [passportNumber, setPassportNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const labels = {
    fullName: t('m3FullName'),
    role: t('m3InsuredRole'),
    nationality: t('impFieldNationality'),
    dateOfBirth: t('customerFieldDateOfBirth'),
    nationalId: t('customerFieldNationalId'),
    passportNumber: t('m3PassportNumber'),
  };
  const errors = useFieldErrors(labels);
  const passport = asksForPassport(nationality);
  const numberField = passport ? 'passportNumber' : 'nationalId';
  const number = useNationalNumber(nationalId, !passport);

  async function save() {
    setBusy(true);
    errors.clear();
    try {
      const saved = await addInsuredPerson(customerId, {
        fullName: fullName.trim(),
        role: role as InsuredPersonRole,
        dateOfBirth,
        nationality,
        nationalId: passport ? undefined : nationalId.trim(),
        passportNumber: (passport && passportNumber.trim()) || undefined,
      });
      await onSaved(saved.fullName, saved.rescreened);
    } catch (err) {
      errors.capture(err, 'm3InsuredSaveError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t('m3InsuredNewHeading')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="insured-panel"
    >
      <ActForm
        labels={labels}
        onValidSubmit={save}
        submitLabel={t('m3InsuredSave')}
        busyLabel={t('commonWorking')}
        busy={busy}
        serverError={errors.fieldError}
        variant="primary"
        submitTestId="insured-save"
      >
        <FormGrid>
          <FormCell span={6}>
            <Field
              label={labels.fullName}
              name="fullName"
              required
              error={errors.fieldError('fullName')}
            >
              {(fp) => (
                <TextInput
                  {...fp}
                  name="fullName"
                  required
                  dir="auto"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              )}
            </Field>
          </FormCell>
          <FormCell span={6}>
            <Field
              label={labels.role}
              name="role"
              required
              error={errors.fieldError('role')}
            >
              {(fp) => (
                <Select
                  {...fp}
                  name="role"
                  required
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  <option value="">{t('m3NoChoice')}</option>
                  {ROLES.map((code) => (
                    <option key={code} value={code}>
                      {t(ROLE_LABEL[code])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </FormCell>
          <FormCell span={6}>
            <CountryField
              label={labels.nationality}
              lists={lists}
              value={nationality}
              onChange={setNationality}
              name="nationality"
              error={errors.fieldError('nationality')}
              required
              testId="insured-nationality"
            />
          </FormCell>
          <FormCell span={6}>
            <DateField
              label={labels.dateOfBirth}
              name="dateOfBirth"
              required
              notFuture
              value={dateOfBirth}
              onChange={setDateOfBirth}
              error={errors.fieldError('dateOfBirth')}
              testId="insured-date-of-birth"
            />
          </FormCell>
          <FormCell span={6}>
            <Field
              label={labels[numberField]}
              name={numberField}
              required={!passport}
              hint={passport ? t('m3PassportHint') : undefined}
              error={errors.fieldError(numberField) ?? number.error}
            >
              {(fp) => (
                <TextInput
                  {...fp}
                  {...number.inputProps}
                  name={numberField}
                  required={!passport}
                  value={passport ? passportNumber : nationalId}
                  onChange={(e) =>
                    passport
                      ? setPassportNumber(e.target.value)
                      : setNationalId(e.target.value)
                  }
                />
              )}
            </Field>
          </FormCell>
        </FormGrid>
      </ActForm>
    </SidePanel>
  );
}
