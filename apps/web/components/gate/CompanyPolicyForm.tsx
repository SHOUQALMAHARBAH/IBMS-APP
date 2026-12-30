'use client';

import { useState } from 'react';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { FieldLabels } from '../../lib/i18n/field-error';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import type {
  LossReportingUnit,
  PolicyPartyRole,
} from '../../lib/policy/policy-api';
import type {
  GateContractContent,
  GateInstalment,
  GateParty,
  PolicyForm,
} from '../../lib/gate/gate-policy-company-api';
import { PaperUpload } from '../paper/PaperUpload';
import {
  contractLabels,
  LOSS_UNIT_LABEL,
  PARTY_ROLE_LABEL,
} from '../policy/ContractFields';
import {
  Button,
  Field,
  Form,
  FormCell,
  FormSection,
  Note,
  Select,
  TextArea,
  TextInput,
} from '../ui';
import { DateField } from '../ui/DateField';
import {
  CompanyAmountField,
  CompanyCoverFields,
  coverLabels,
} from './CompanyCoverFields';
import {
  cgPairStyle,
  cgPanelFormStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  ciFormRowStyle,
} from './company-gate.styles';
import { fils, type CoverageLists } from './company-words';

/** The api's ceiling: a list longer than this is a mistaken entry. */
const MAX_INSTALMENTS = 24;
const ROLES: readonly PolicyPartyRole[] = [
  'INSURED',
  'LIFE_INSURED',
  'BENEFICIARY',
];

/** What leaves the form: an empty box is nothing, and a period and its unit come together or not. */
export function readyToSave(form: PolicyForm): PolicyForm {
  const c = form.content;
  const text = (v: string | null) =>
    (v ?? '').trim() === '' ? null : v!.trim();
  return {
    ...form,
    policyNumber: form.policyNumber.trim(),
    limits: form.limits.filter((l) => l.code.trim() !== '' || l.amount !== ''),
    content: {
      ...c,
      insurerAddress: text(c.insurerAddress),
      subjectMatter: text(c.subjectMatter),
      natureOfRisks: text(c.natureOfRisks),
      otherData: text(c.otherData),
      lossReportingUnit:
        c.lossReportingPeriod === null ? null : (c.lossReportingUnit ?? 'DAYS'),
    },
    parties: form.parties
      .filter((p) =>
        [p.fullName, p.address, p.sharePercent].some((v) => text(v)),
      )
      .map((p) => ({
        ...p,
        fullName: p.fullName.trim(),
        address: text(p.address),
        sharePercent: p.role === 'BENEFICIARY' ? text(p.sharePercent) : null,
      })),
    instalments: form.instalments.filter(
      (i) => i.amount.trim() !== '' || i.dueDate !== '',
    ),
  };
}

/**
 * 🔴 MODULE 19 PART 2 ITEM 1 — THE POLICY, AS THE COMPANY FILLS IT.
 *
 * It opens on the quotation the customer chose, already read into its boxes, and it is saved at any
 * point: no box here is required to SAVE, because a half-filled policy that cannot be kept is a policy
 * typed twice. What is still missing is listed beside the form, and issuing is what it stops.
 *
 * ⚠️ THE TOTAL IS SHOWN AND NEVER TYPED, in fils, and so is what the instalments come to.
 */
export function CompanyPolicyForm({
  formAddress,
  form,
  onForm,
  paper,
  onPaper,
  savedFileName,
  isCorrection,
  lists,
  mayHaveAnInsuredLife,
  busy,
  onSave,
}: {
  /** Where this form is opened, for a paper left behind in it. */
  formAddress: string;
  form: PolicyForm;
  onForm: (next: PolicyForm) => void;
  paper: UploadedPaper | null;
  onPaper: (next: UploadedPaper | null) => void;
  savedFileName: string | null;
  isCorrection: boolean;
  lists: CoverageLists;
  mayHaveAnInsuredLife: boolean;
  busy: boolean;
  onSave: () => void;
}) {
  const { t, language } = useLanguage();
  const [uploading, setUploading] = useState(false);
  const set = (patch: Partial<PolicyForm>) => onForm({ ...form, ...patch });
  const setContent = (patch: Partial<GateContractContent>) =>
    set({ content: { ...form.content, ...patch } });
  const setParty = (index: number, patch: Partial<GateParty>) =>
    set({
      parties: form.parties.map((p, i) =>
        i === index ? { ...p, ...patch } : p,
      ),
    });
  const setInstalment = (index: number, patch: Partial<GateInstalment>) =>
    set({
      instalments: form.instalments.map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    });
  const money = (value: number) =>
    formatMoney((value / 1000).toFixed(3), language);
  const total = fils(form.premium) + fils(form.taxes) + fils(form.fees);
  const instalments = form.instalments.reduce((n, i) => n + fils(i.amount), 0);

  const labels: FieldLabels = {
    policyNumber: t('m19CiPolicyNumber'),
    issuedOn: t('m19CiIssuedOn'),
    inceptionDate: t('m19CiFrom'),
    expiryDate: t('m19CiTo'),
    premium: t('m19CoPrPremium'),
    taxes: t('m19CoPrTaxes'),
    fees: t('m19CoPrFees'),
    splitReason: t('m19CiSplitReason'),
    correctionNote: t('m19CiCorrectionNote'),
    ...contractLabels(t),
    ...coverLabels(form, lists, language, t),
    ...Object.fromEntries(
      form.parties.flatMap((p, i) => {
        const person = { الشخص: t(PARTY_ROLE_LABEL[p.role]) };
        return [
          [`partyRole-${String(i)}`, t('m19CiPartyRole')],
          [`partyName-${String(i)}`, t('m7PartyName', person)],
          [`partyAddress-${String(i)}`, t('m7PartyAddress', person)],
          [`partyShare-${String(i)}`, t('m19CiShare')],
        ];
      }),
    ),
    ...Object.fromEntries(
      form.instalments.flatMap((_, i) => [
        [`instalmentAmount-${String(i)}`, t('m19CiInstalmentAmount')],
        [`instalmentDue-${String(i)}`, t('m19CiInstalmentDue')],
      ]),
    ),
  };
  const line = (
    key: 'insurerAddress' | 'subjectMatter' | 'natureOfRisks' | 'otherData',
    rows: number,
    hint?: string,
  ) => (
    <FormCell>
      <Field label={labels[key] ?? ''} name={key} hint={hint}>
        {(fp) => (
          <TextArea
            {...fp}
            name={key}
            rows={rows}
            dir="auto"
            maxLength={key === 'insurerAddress' ? 500 : 2000}
            value={form.content[key] ?? ''}
            onChange={(e) => setContent({ [key]: e.target.value })}
          />
        )}
      </Field>
    </FormCell>
  );
  const contentDay = (
    key: 'concludedOn' | 'insurerSignedOn' | 'insuredSignedOn',
  ) => (
    <FormCell span={6}>
      <DateField
        label={labels[key] ?? ''}
        name={key}
        notFuture={key !== 'concludedOn'}
        value={form.content[key] ?? ''}
        onChange={(next) => setContent({ [key]: next === '' ? null : next })}
        testId={`company-policy-${key}`}
      />
    </FormCell>
  );

  return (
    <Form
      labels={labels}
      onValidSubmit={onSave}
      style={cgPanelFormStyle}
      data-testid="company-policy-form"
    >
      {isCorrection ? (
        <Field
          label={t('m19CiCorrectionNote')}
          name="correctionNote"
          hint={t('m19CiCorrectionHint')}
        >
          {(fp) => (
            <TextArea
              {...fp}
              name="correctionNote"
              rows={3}
              dir="auto"
              maxLength={1000}
              value={form.correctionNote}
              onChange={(e) => set({ correctionNote: e.target.value })}
            />
          )}
        </Field>
      ) : null}

      <FormSection
        title={t('m19CiSectionPolicy')}
        data-company-section="policy"
      >
        <FormCell span={6}>
          <Field label={t('m19CiPolicyNumber')} name="policyNumber">
            {(fp) => (
              <TextInput
                {...fp}
                name="policyNumber"
                dir="ltr"
                maxLength={120}
                value={form.policyNumber}
                onChange={(e) => set({ policyNumber: e.target.value })}
              />
            )}
          </Field>
        </FormCell>
        <FormCell span={6}>
          <DateField
            label={t('m19CiIssuedOn')}
            name="issuedOn"
            notFuture
            value={form.issuedOn}
            onChange={(issuedOn) => set({ issuedOn })}
            testId="company-policy-issued-on"
          />
        </FormCell>
        <FormCell span={6}>
          <DateField
            label={t('m19CiFrom')}
            name="inceptionDate"
            value={form.inceptionDate}
            onChange={(inceptionDate) => set({ inceptionDate })}
            testId="company-policy-from"
          />
        </FormCell>
        <FormCell span={6}>
          <DateField
            label={t('m19CiTo')}
            name="expiryDate"
            value={form.expiryDate}
            onChange={(expiryDate) => set({ expiryDate })}
            testId="company-policy-to"
          />
        </FormCell>
        <FormCell>
          {savedFileName !== null && paper === null ? (
            <p style={cgPlainTextStyle} data-testid="company-policy-saved-file">
              <bdi>{t('m19CiSavedFile', { الملف: savedFileName })}</bdi>
            </p>
          ) : null}
          <PaperUpload
            label={t(
              savedFileName === null ? 'm19CiPaperPolicy' : 'm19CiFileReplace',
            )}
            name="policyFile"
            value={paper}
            onChange={onPaper}
            onBusyChange={setUploading}
            formAddress={formAddress}
            testId="company-policy-file"
          />
        </FormCell>
      </FormSection>

      <FormSection title={t('m19CiSectionMoney')} data-company-section="money">
        {(['premium', 'taxes', 'fees'] as const).map((key) => (
          <FormCell span={4} key={key}>
            <CompanyAmountField
              label={labels[key] ?? ''}
              name={key}
              value={form[key]}
              onChange={(next) => set({ [key]: next })}
            />
          </FormCell>
        ))}
        <FormCell>
          <p style={cgPlainTextStyle} data-testid="company-policy-total">
            {t('m19CoPrTotal')}:{' '}
            <strong>
              <bdi>{money(total)}</bdi>
            </strong>
          </p>
        </FormCell>
        <FormCell>
          <p style={cgQuietStyle}>{t('m19CiInstalmentsHint')}</p>
        </FormCell>
        {form.instalments.map((row, i) => (
          <FormCell key={i}>
            <div style={ciFormRowStyle} data-company-instalment={String(i)}>
              <div style={cgPairStyle}>
                <CompanyAmountField
                  label={t('m19CiInstalmentAmount')}
                  name={`instalmentAmount-${String(i)}`}
                  value={row.amount}
                  onChange={(amount) => setInstalment(i, { amount })}
                />
                <DateField
                  label={t('m19CiInstalmentDue')}
                  name={`instalmentDue-${String(i)}`}
                  value={row.dueDate}
                  onChange={(dueDate) => setInstalment(i, { dueDate })}
                  testId={`company-instalment-due-${String(i)}`}
                />
              </div>
              {form.instalments.length > 1 ? (
                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      set({
                        instalments: form.instalments.filter((_, j) => j !== i),
                      })
                    }
                    data-testid={`company-instalment-remove-${String(i)}`}
                  >
                    {t('m19CiInstalmentRemove')}
                  </Button>
                </div>
              ) : null}
            </div>
          </FormCell>
        ))}
        <FormCell>
          <p
            style={cgPlainTextStyle}
            data-testid="company-policy-instalments-total"
            data-adds-up={instalments === total ? 'true' : 'false'}
          >
            <bdi>
              {t(
                instalments === total
                  ? 'm19CiInstalmentsMatch'
                  : 'm19CiInstalmentsDiffer',
                { المجموع: money(instalments), الإجمالي: money(total) },
              )}
            </bdi>
          </p>
        </FormCell>
        {form.instalments.length < MAX_INSTALMENTS ? (
          <FormCell>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                set({
                  instalments: [
                    ...form.instalments,
                    {
                      // What is left of the total, so two instalments are one number and one day.
                      amount:
                        total > instalments
                          ? ((total - instalments) / 1000).toFixed(3)
                          : '',
                      dueDate: '',
                    },
                  ],
                })
              }
              data-testid="company-instalment-add"
            >
              {t('m19CiInstalmentAdd')}
            </Button>
          </FormCell>
        ) : null}
        {form.instalments.length > 1 ? (
          <FormCell>
            <Field label={t('m19CiSplitReason')} name="splitReason">
              {(fp) => (
                <TextInput
                  {...fp}
                  name="splitReason"
                  dir="auto"
                  maxLength={1000}
                  value={form.splitReason}
                  onChange={(e) => set({ splitReason: e.target.value })}
                />
              )}
            </Field>
          </FormCell>
        ) : null}
      </FormSection>

      <CompanyCoverFields value={form} onChange={set} lists={lists} />

      <FormSection
        title={t('m7ContentHeading')}
        description={t('m19CiContentHint')}
        data-company-section="content"
      >
        {line('insurerAddress', 2)}
        {line('subjectMatter', 2, t('m7ContentSubjectHint'))}
        {line('natureOfRisks', 2)}
        {contentDay('concludedOn')}
        <FormCell span={6}>
          <Field label={t('m7ContentTime')} name="inceptionTime">
            {(fp) => (
              <TextInput
                {...fp}
                type="time"
                name="inceptionTime"
                value={form.content.inceptionTime ?? ''}
                onChange={(e) =>
                  setContent({ inceptionTime: e.target.value || null })
                }
              />
            )}
          </Field>
        </FormCell>
        <FormCell span={6}>
          <Field label={t('m7ContentPeriod')} name="lossReportingPeriod">
            {(fp) => (
              <TextInput
                {...fp}
                type="number"
                name="lossReportingPeriod"
                min={1}
                max={3650}
                step={1}
                value={form.content.lossReportingPeriod ?? ''}
                onChange={(e) =>
                  setContent({
                    lossReportingPeriod:
                      e.target.value === '' ? null : Number(e.target.value),
                  })
                }
              />
            )}
          </Field>
        </FormCell>
        <FormCell span={6}>
          <Field label={t('m7ContentPeriodUnit')} name="lossReportingUnit">
            {(fp) => (
              <Select
                {...fp}
                name="lossReportingUnit"
                value={form.content.lossReportingUnit ?? 'DAYS'}
                onChange={(e) =>
                  setContent({
                    lossReportingUnit: e.target.value as LossReportingUnit,
                  })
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
        {contentDay('insurerSignedOn')}
        {contentDay('insuredSignedOn')}
        {line('otherData', 2)}
      </FormSection>

      <FormSection
        title={t('m19CiSectionParties')}
        description={t('m19CiPartiesHint')}
        data-company-section="parties"
      >
        {form.parties.map((party, i) => (
          <FormCell key={i}>
            <div style={ciFormRowStyle} data-company-party={party.role}>
              <Field
                label={t('m19CiPartyRole')}
                name={`partyRole-${String(i)}`}
              >
                {(fp) => (
                  <Select
                    {...fp}
                    name={`partyRole-${String(i)}`}
                    value={party.role}
                    onChange={(e) =>
                      setParty(i, { role: e.target.value as PolicyPartyRole })
                    }
                  >
                    {ROLES.filter(
                      (role) =>
                        role !== 'LIFE_INSURED' ||
                        mayHaveAnInsuredLife ||
                        role === party.role,
                    ).map((role) => (
                      <option key={role} value={role}>
                        {t(PARTY_ROLE_LABEL[role])}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field
                label={labels[`partyName-${String(i)}`] ?? ''}
                name={`partyName-${String(i)}`}
              >
                {(fp) => (
                  <TextInput
                    {...fp}
                    name={`partyName-${String(i)}`}
                    dir="auto"
                    maxLength={300}
                    value={party.fullName}
                    onChange={(e) => setParty(i, { fullName: e.target.value })}
                  />
                )}
              </Field>
              <Field
                label={labels[`partyAddress-${String(i)}`] ?? ''}
                name={`partyAddress-${String(i)}`}
              >
                {(fp) => (
                  <TextInput
                    {...fp}
                    name={`partyAddress-${String(i)}`}
                    dir="auto"
                    maxLength={500}
                    value={party.address ?? ''}
                    onChange={(e) => setParty(i, { address: e.target.value })}
                  />
                )}
              </Field>
              {party.role === 'BENEFICIARY' ? (
                <Field
                  label={t('m19CiShare')}
                  name={`partyShare-${String(i)}`}
                  hint={t('m19CiShareHint')}
                >
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name={`partyShare-${String(i)}`}
                      inputMode="decimal"
                      pattern="\d{1,3}(\.\d{1,2})?"
                      dir="ltr"
                      value={party.sharePercent ?? ''}
                      onChange={(e) =>
                        setParty(i, { sharePercent: e.target.value })
                      }
                    />
                  )}
                </Field>
              ) : null}
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    set({ parties: form.parties.filter((_, j) => j !== i) })
                  }
                  data-testid={`company-party-remove-${String(i)}`}
                >
                  {t('m7PartyRemove', {
                    الشخص: t(PARTY_ROLE_LABEL[party.role]),
                  })}
                </Button>
              </div>
            </div>
          </FormCell>
        ))}
        <FormCell>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              set({
                parties: [
                  ...form.parties,
                  {
                    role: form.parties.some((p) => p.role === 'INSURED')
                      ? 'BENEFICIARY'
                      : 'INSURED',
                    fullName: '',
                    address: null,
                    sharePercent: null,
                  },
                ],
              })
            }
            data-testid="company-party-add"
          >
            {t('m19CiPartyAdd')}
          </Button>
        </FormCell>
      </FormSection>

      {uploading ? <Note tone="info">{t('m19CiFileOnItsWay')}</Note> : null}
      <div data-act-submit="">
        <Button
          type="submit"
          variant="primary"
          disabled={busy || uploading}
          data-testid="company-policy-save"
        >
          {t('m19CiSaveDraft')}
        </Button>
      </div>
    </Form>
  );
}
