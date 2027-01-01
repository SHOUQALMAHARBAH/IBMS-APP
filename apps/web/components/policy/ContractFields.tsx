'use client';

import { useEffect, useRef } from 'react';

import type { TranslationKey } from '../../lib/i18n/translations';
import type { PluralKey } from '../../lib/i18n/plurals';
import { useLanguage } from '../../lib/i18n/language-context';
import type { FieldLabels } from '../../lib/i18n/field-error';
import type {
  ContractContentKey,
  LossReportingUnit,
  PolicyPartyRole,
} from '../../lib/policy/policy-api';
import {
  beneficiaryShares,
  EMPTY_PERSON,
  SHARE_PERCENT_PATTERN,
  type ContractForm,
  type PeopleForm,
  type PersonRow,
} from '../../lib/policy/policy-issuance-form';
import {
  Button,
  Field,
  FormCell,
  FormSection,
  TextArea,
  TextInput,
} from '../ui';
import { DateField } from '../ui/DateField';
import { Select } from '../ui/Select';
import {
  contractBlockStyle,
  contractCardStyle,
  contractHeadingStyle,
  contractQuietStyle,
} from './contract.styles';

type Translate = ReturnType<typeof useLanguage>['t'];

export const PARTY_ROLE_LABEL: Record<PolicyPartyRole, TranslationKey> = {
  INSURED: 'm7PartyInsured',
  LIFE_INSURED: 'm7PartyLife',
  BENEFICIARY: 'm7PartyBeneficiary',
};

const PARTY_ROLE_MEANING: Record<PolicyPartyRole, TranslationKey> = {
  INSURED: 'm7PartyInsuredWhat',
  LIFE_INSURED: 'm7PartyLifeWhat',
  BENEFICIARY: 'm7PartyBeneficiaryWhat',
};

export const LOSS_UNIT_LABEL: Record<LossReportingUnit, TranslationKey> = {
  HOURS: 'm7UnitHours',
  DAYS: 'm7UnitDays',
  WORKING_DAYS: 'm7UnitWorkingDays',
};

/** The period in words: «7 أيام عمل», never «7 يوم عمل». */
export const LOSS_PERIOD: Record<LossReportingUnit, PluralKey> = {
  HOURS: 'm7PeriodHours',
  DAYS: 'm7PeriodDays',
  WORKING_DAYS: 'm7PeriodWorkingDays',
};

/** What art. 7 asks for, under the word its own box carries. */
export function contentWord(key: ContractContentKey, t: Translate): string {
  const person = (role: PolicyPartyRole) => ({
    الشخص: t(PARTY_ROLE_LABEL[role]),
  });
  switch (key) {
    case 'INSURER_ADDRESS':
      return t('m7ContentInsurerAddress');
    case 'INSURED_NAME':
      return t('m7PartyName', person('INSURED'));
    case 'INSURED_ADDRESS':
      return t('m7PartyAddress', person('INSURED'));
    case 'BENEFICIARY_ADDRESS':
      return t('m7PartyAddress', person('BENEFICIARY'));
    case 'SUBJECT_MATTER':
      return t('m7ContentSubject');
    case 'NATURE_OF_RISKS':
      return t('m7ContentRisks');
    case 'CONCLUDED_ON':
      return t('m7ContentConcluded');
    case 'INCEPTION_TIME':
      return t('m7ContentTime');
    case 'LOSS_REPORTING_PERIOD':
      return t('m7ContentPeriod');
    case 'INSURER_SIGNATURE':
      return t('m7ContentInsurerSigned');
    case 'INSURED_SIGNATURE':
      return t('m7ContentInsuredSigned');
  }
}

export function contractLabels(t: Translate): FieldLabels {
  return {
    insurerAddress: t('m7ContentInsurerAddress'),
    subjectMatter: t('m7ContentSubject'),
    natureOfRisks: t('m7ContentRisks'),
    concludedOn: t('m7ContentConcluded'),
    inceptionTime: t('m7ContentTime'),
    lossReportingPeriod: t('m7ContentPeriod'),
    lossReportingUnit: t('m7ContentPeriodUnit'),
    insurerSignedOn: t('m7ContentInsurerSigned'),
    insuredSignedOn: t('m7ContentInsuredSigned'),
    otherData: t('m7ContentOther'),
  };
}

/**
 * ART. 7 OF THE INSURANCE CONTRACTS LAW, EACH IN ITS OWN BOX (module 7 item 9). Nothing here is
 * required: what is left empty is listed before the policy is issued, and its reason written then.
 */
export function ContractContentFields({
  value,
  onChange,
}: {
  value: ContractForm;
  onChange: (next: ContractForm) => void;
}) {
  const { t } = useLanguage();
  const set = (patch: Partial<ContractForm>) =>
    onChange({ ...value, ...patch });
  return (
    <FormSection
      title={t('m7ContentHeading')}
      description={t('m7ContentHint')}
      data-issuance-section="content"
    >
      <FormCell>
        <Field label={t('m7ContentInsurerAddress')} name="insurerAddress">
          {(props) => (
            <TextInput
              {...props}
              name="insurerAddress"
              dir="auto"
              maxLength={500}
              value={value.insurerAddress}
              onChange={(e) => set({ insurerAddress: e.target.value })}
            />
          )}
        </Field>
      </FormCell>
      <FormCell>
        <Field
          label={t('m7ContentSubject')}
          name="subjectMatter"
          hint={t('m7ContentSubjectHint')}
        >
          {(props) => (
            <TextArea
              {...props}
              name="subjectMatter"
              dir="auto"
              rows={2}
              maxLength={2000}
              value={value.subjectMatter}
              onChange={(e) => set({ subjectMatter: e.target.value })}
            />
          )}
        </Field>
      </FormCell>
      <FormCell>
        <Field label={t('m7ContentRisks')} name="natureOfRisks">
          {(props) => (
            <TextArea
              {...props}
              name="natureOfRisks"
              dir="auto"
              rows={2}
              maxLength={2000}
              value={value.natureOfRisks}
              onChange={(e) => set({ natureOfRisks: e.target.value })}
            />
          )}
        </Field>
      </FormCell>
      <FormCell span={6}>
        <DateField
          label={t('m7ContentConcluded')}
          name="concludedOn"
          value={value.concludedOn}
          onChange={(concludedOn) => set({ concludedOn })}
          testId="issue-concluded-on"
        />
      </FormCell>
      <FormCell span={6}>
        <Field label={t('m7ContentTime')} name="inceptionTime">
          {(props) => (
            <TextInput
              {...props}
              type="time"
              name="inceptionTime"
              value={value.inceptionTime}
              onChange={(e) => set({ inceptionTime: e.target.value })}
            />
          )}
        </Field>
      </FormCell>
      <FormCell span={6}>
        <Field label={t('m7ContentPeriod')} name="lossReportingPeriod">
          {(props) => (
            <TextInput
              {...props}
              type="number"
              name="lossReportingPeriod"
              min={1}
              max={3650}
              step={1}
              value={value.lossReportingPeriod}
              onChange={(e) => set({ lossReportingPeriod: e.target.value })}
            />
          )}
        </Field>
      </FormCell>
      <FormCell span={6}>
        <Field label={t('m7ContentPeriodUnit')} name="lossReportingUnit">
          {(props) => (
            <Select
              {...props}
              name="lossReportingUnit"
              value={value.lossReportingUnit}
              onChange={(e) =>
                set({ lossReportingUnit: e.target.value as LossReportingUnit })
              }
            >
              {(Object.keys(LOSS_UNIT_LABEL) as LossReportingUnit[]).map(
                (unit) => (
                  <option key={unit} value={unit}>
                    {t(LOSS_UNIT_LABEL[unit])}
                  </option>
                ),
              )}
            </Select>
          )}
        </Field>
      </FormCell>
      <FormCell span={6}>
        <DateField
          label={t('m7ContentInsurerSigned')}
          name="insurerSignedOn"
          notFuture
          value={value.insurerSignedOn}
          onChange={(insurerSignedOn) => set({ insurerSignedOn })}
          testId="issue-insurer-signed"
        />
      </FormCell>
      <FormCell span={6}>
        <DateField
          label={t('m7ContentInsuredSigned')}
          name="insuredSignedOn"
          notFuture
          value={value.insuredSignedOn}
          onChange={(insuredSignedOn) => set({ insuredSignedOn })}
          testId="issue-insured-signed"
        />
      </FormCell>
      <FormCell>
        <Field label={t('m7ContentOther')} name="otherData">
          {(props) => (
            <TextArea
              {...props}
              name="otherData"
              dir="auto"
              rows={2}
              maxLength={2000}
              value={value.otherData}
              onChange={(e) => set({ otherData: e.target.value })}
            />
          )}
        </Field>
      </FormCell>
    </FormSection>
  );
}

/**
 * A beneficiary's share in per cent (owner decision 241/4). Optional until one beneficiary has it; then
 * every box is mandatory, and the last one says when they do not come to 100.
 */
function ShareBox({
  index,
  value,
  onChange,
  required,
  problem,
}: {
  index: number;
  value: string;
  onChange: (next: string) => void;
  required: boolean;
  /** The sentence about the sum, on the box that carries it. */
  problem: string | null;
}) {
  const { t } = useLanguage();
  const box = useRef<HTMLInputElement>(null);
  // The browser is told, so the form refuses and says this sentence under this box.
  useEffect(() => {
    box.current?.setCustomValidity(problem ?? '');
  }, [problem]);
  const name = `BENEFICIARY-share-${index}`;
  return (
    <Field
      label={t('m7PartyShare')}
      name={name}
      hint={t('m7PartyShareHint')}
      required={required}
    >
      {(props) => (
        <TextInput
          {...props}
          ref={box}
          name={name}
          required={required}
          dir="ltr"
          inputMode="decimal"
          pattern={SHARE_PERCENT_PATTERN}
          maxLength={6}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={`party-BENEFICIARY-share-${index}`}
        />
      )}
    </Field>
  );
}

function PersonBoxes({
  role,
  index,
  row,
  onChange,
  required = false,
  share,
}: {
  role: PolicyPartyRole;
  index: number;
  row: PersonRow;
  onChange: (next: PersonRow) => void;
  /** A person who was added has a name. The insured's own may stay empty: it is listed as missing. */
  required?: boolean;
  /** Given for a beneficiary only: whether his share is mandatory, and what is wrong with the sum. */
  share?: { required: boolean; problem: string | null };
}) {
  const { t } = useLanguage();
  const person = { الشخص: t(PARTY_ROLE_LABEL[role]) };
  const name = `${role}-name-${index}`;
  return (
    <>
      <Field label={t('m7PartyName', person)} name={name} required={required}>
        {(props) => (
          <TextInput
            {...props}
            name={name}
            required={required}
            dir="auto"
            maxLength={300}
            value={row.fullName}
            onChange={(e) => onChange({ ...row, fullName: e.target.value })}
            data-testid={`party-${role}-name-${index}`}
          />
        )}
      </Field>
      <Field label={t('m7PartyAddress', person)}>
        {(props) => (
          <TextInput
            {...props}
            dir="auto"
            maxLength={500}
            value={row.address}
            onChange={(e) => onChange({ ...row, address: e.target.value })}
            data-testid={`party-${role}-address-${index}`}
          />
        )}
      </Field>
      {share ? (
        <ShareBox
          index={index}
          value={row.sharePercent}
          onChange={(sharePercent) => onChange({ ...row, sharePercent })}
          required={share.required}
          problem={share.problem}
        />
      ) : null}
    </>
  );
}

/** The names a refusal uses for the boxes of the persons who were added. */
export function peopleLabels(
  value: Pick<PeopleForm, 'lifeInsured' | 'beneficiaries'>,
  t: Translate,
): FieldLabels {
  const of = (role: PolicyPartyRole, rows: readonly PersonRow[]) =>
    rows.map((_, i) => [
      `${role}-name-${i}`,
      t('m7PartyName', { الشخص: t(PARTY_ROLE_LABEL[role]) }),
    ]);
  return Object.fromEntries([
    ...of('LIFE_INSURED', value.lifeInsured),
    ...of('BENEFICIARY', value.beneficiaries),
    ...value.beneficiaries.map((_, i) => [
      `BENEFICIARY-share-${i}`,
      t('m7PartyShare'),
    ]),
  ]);
}

/** Any number of persons in one role, none until the reader adds one. */
export function PersonList({
  role,
  rows,
  onChange,
}: {
  role: PolicyPartyRole;
  rows: PersonRow[];
  onChange: (next: PersonRow[]) => void;
}) {
  const { t } = useLanguage();
  const person = { الشخص: t(PARTY_ROLE_LABEL[role]) };
  const shares = role === 'BENEFICIARY' ? beneficiaryShares(rows) : null;
  return (
    <div style={contractBlockStyle} data-party-role={role}>
      <div>
        <h4 style={contractHeadingStyle}>{t(PARTY_ROLE_LABEL[role])}</h4>
        <p style={contractQuietStyle}>{t(PARTY_ROLE_MEANING[role])}</p>
      </div>
      {rows.map((row, i) => (
        <div key={i} style={contractCardStyle}>
          <PersonBoxes
            role={role}
            index={i}
            row={row}
            required
            share={
              shares
                ? {
                    required: shares.anyWritten,
                    problem:
                      shares.wrongTotal !== null && i === rows.length - 1
                        ? t('m7PartySharesNotHundred', {
                            المجموع: shares.wrongTotal,
                          })
                        : null,
                  }
                : undefined
            }
            onChange={(next) =>
              onChange(rows.map((r, at) => (at === i ? next : r)))
            }
          />
          <div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChange(rows.filter((_, at) => at !== i))}
            >
              {t('m7PartyRemove', person)}
            </Button>
          </div>
        </div>
      ))}
      <div>
        <Button
          size="sm"
          onClick={() => onChange([...rows, { ...EMPTY_PERSON }])}
          data-testid={`party-${role}-add`}
        >
          {t('m7PartyAdd', person)}
        </Button>
      </div>
    </div>
  );
}

/**
 * THE THREE PERSONS OF A CONTRACT (module 7 item 10), told apart by what the law says of each. ⛔ Nothing
 * typed for one is copied to another; the one thing offered is the customer's name for the insured,
 * and it is a button somebody presses.
 */
export function PeopleFields({
  value,
  onChange,
  customerName,
  mayHaveAnInsuredLife,
}: {
  value: PeopleForm;
  onChange: (next: PeopleForm) => void;
  customerName: string | null;
  mayHaveAnInsuredLife: boolean;
}) {
  const { t } = useLanguage();
  return (
    <FormSection
      title={t('m7PartiesHeading')}
      description={t('m7PartiesHint')}
      data-issuance-section="people"
    >
      <FormCell>
        <div style={contractBlockStyle} data-party-role="INSURED">
          <div>
            <h4 style={contractHeadingStyle}>{t('m7PartyInsured')}</h4>
            <p style={contractQuietStyle}>{t('m7PartyInsuredWhat')}</p>
          </div>
          <PersonBoxes
            role="INSURED"
            index={0}
            row={value.insured}
            onChange={(insured) => onChange({ ...value, insured })}
          />
          {customerName && value.insured.fullName.trim() === '' ? (
            <div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  onChange({
                    ...value,
                    insured: { ...value.insured, fullName: customerName },
                  })
                }
                data-testid="party-use-customer"
              >
                {t('m7PartyUseCustomer')}
              </Button>
            </div>
          ) : null}
        </div>
      </FormCell>
      {mayHaveAnInsuredLife ? (
        <FormCell>
          <PersonList
            role="LIFE_INSURED"
            rows={value.lifeInsured}
            onChange={(lifeInsured) => onChange({ ...value, lifeInsured })}
          />
        </FormCell>
      ) : null}
      <FormCell>
        <PersonList
          role="BENEFICIARY"
          rows={value.beneficiaries}
          onChange={(beneficiaries) => onChange({ ...value, beneficiaries })}
        />
      </FormCell>
    </FormSection>
  );
}
