'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import {
  endPrivacyOfficer,
  recordOfficerCondition,
  savePrivacyOfficer,
  type OfficerCondition,
  type OfficerInput,
  type OfficerPlacement,
  type PrivacyOfficer,
  type PrivacyOfficerView,
} from '../../lib/staff/office-staff-api';
import {
  DateField,
  Field,
  Form,
  Note,
  Select,
  SidePanel,
  TextArea,
  TextInput,
} from '../ui';
import { cfFormStyle, cfLineStyle } from '../claim/claim-follow.styles';
import { PaperField } from '../broker-relations/shared';
import { SaveButton } from './form-pieces';
import { CONDITION_LABEL } from './office-staff-words';

/*
 * MODULE 16 items 12 and 13 — the three forms of the data-protection officer's record.
 *
 * The edit sends the `updatedAt` it was opened with: a colleague's change in between is refused
 * by the api in words, and nothing typed here is lost with it.
 */

export type OfficerPanelKind =
  | { kind: 'new' }
  | { kind: 'edit' | 'end'; officer: PrivacyOfficer }
  | { kind: 'condition'; officer: PrivacyOfficer; condition: OfficerCondition };

function draftOf(officer: PrivacyOfficer | null): OfficerInput {
  return {
    placement: officer?.placement ?? 'INSIDE',
    fullName: officer?.fullName ?? '',
    phone: officer?.phone ?? '',
    email: officer?.email ?? '',
    address: officer?.address ?? '',
    startedOn: officer?.startedOn ?? '',
    contractSignedOn: officer?.contract.signedOn ?? '',
    contractEndsOn: officer?.contract.endsOn ?? '',
    unitNotifiedOn: officer?.unitNotice.on ?? '',
  };
}

export function OfficerPanel({
  panel,
  onClose,
  onSaved,
}: {
  panel: OfficerPanelKind;
  onClose: () => void;
  onSaved: (view: PrivacyOfficerView) => void;
}) {
  const { t } = useLanguage();
  const existing = panel.kind === 'edit' ? panel.officer : null;
  const [draft, setDraft] = useState<OfficerInput>(() => draftOf(existing));
  const [contract, setContract] = useState<File | null>(null);
  const [unitNotice, setUnitNotice] = useState<File | null>(null);
  const [met, setMet] = useState<'' | 'yes' | 'no'>('');
  const [evidence, setEvidence] = useState('');
  const [endedOn, setEndedOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (part: Partial<OfficerInput>) =>
    setDraft((d) => ({ ...d, ...part }));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (panel.kind === 'condition') {
        onSaved(
          await recordOfficerCondition(
            panel.officer.id,
            {
              condition: panel.condition,
              met: met === 'yes',
              evidence: evidence.trim(),
            },
            contract,
          ),
        );
      } else if (panel.kind === 'end') {
        onSaved(await endPrivacyOfficer(panel.officer.id, endedOn));
      } else {
        onSaved(await savePrivacyOfficer(draft, { contract, unitNotice }, existing));
      }
    } catch (err) {
      setError(actionErrorText(err, t, 'm16oActionError'));
    } finally {
      setBusy(false);
    }
  }

  const labels: Record<string, string> = {
    placement: t('m16oPlacement'),
    fullName: t('m16oOfficerName'),
    phone: t('m16oOfficerPhone'),
    email: t('m16oOfficerEmail'),
    address: t('m16oOfficerAddress'),
    startedOn: t('m16oStartedOn'),
    contractSignedOn: t('m16oContractSigned'),
    contractEndsOn: t('m16oContractEnds'),
    unitNotifiedOn: t('m16oUnitNoticeOn'),
    met: t('m16oCondIsMet'),
    evidence: t('m16oCondEvidence'),
    endedOn: t('m16oEndedOn'),
  };

  const text = (
    name: 'fullName' | 'phone' | 'address',
    options: { required?: boolean; max: number; min?: number },
  ) => (
    <Field label={labels[name]} name={name} required={options.required}>
      {(props) => (
        <TextInput
          {...props}
          name={name}
          inputMode={name === 'phone' ? 'tel' : undefined}
          dir={name === 'phone' ? 'ltr' : 'auto'}
          required={options.required}
          minLength={options.min}
          maxLength={options.max}
          value={draft[name]}
          onChange={(e) => set({ [name]: e.target.value })}
          data-testid={`os-officer-${name}`}
        />
      )}
    </Field>
  );

  const date = (
    name: 'startedOn' | 'contractSignedOn' | 'contractEndsOn' | 'unitNotifiedOn',
    options: { required?: boolean; future?: boolean } = {},
  ) => (
    <DateField
      label={labels[name]}
      name={name}
      value={draft[name]}
      onChange={(next) => set({ [name]: next })}
      notFuture={!options.future}
      min={
        name === 'contractEndsOn' ? draft.contractSignedOn || undefined : undefined
      }
      required={options.required}
      testId={`os-officer-${name}`}
    />
  );

  function heading(): string {
    switch (panel.kind) {
      case 'new':
        return t('m16oOfficerNew').replace(/^\+\s*/u, '');
      case 'edit':
        return t('m16oOfficerEdit');
      case 'end':
        return t('m16oOfficerEnd');
      case 'condition':
        return t('m16oCondPanel', { الشرط: t(CONDITION_LABEL[panel.condition]) });
    }
  }

  function fields() {
    if (panel.kind === 'condition') {
      return (
        <>
          <Field label={labels.met} name="met" required>
            {(props) => (
              <Select
                {...props}
                name="met"
                required
                value={met}
                onChange={(e) => setMet(e.target.value as '' | 'yes' | 'no')}
                data-testid="os-condition-met"
              >
                <option value="">{t('m16oChoose')}</option>
                <option value="yes">{t('m16oCondMet')}</option>
                <option value="no">{t('m16oCondNotMet')}</option>
              </Select>
            )}
          </Field>
          <Field
            label={labels.evidence}
            name="evidence"
            required
            hint={t('m16oCondEvidenceHint')}
          >
            {(props) => (
              <TextArea
                {...props}
                name="evidence"
                dir="auto"
                rows={3}
                required
                minLength={3}
                maxLength={1000}
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
                data-testid="os-condition-evidence"
              />
            )}
          </Field>
          <PaperField
            label={t('m16oCondPaper')}
            hint={t('m16oFieldOptional')}
            name="conditionPaper"
            file={contract}
            onChoose={setContract}
            testId="os-condition-paper"
          />
          <Note tone="neutral">{t('m16oCondNewRow')}</Note>
        </>
      );
    }
    if (panel.kind === 'end') {
      return (
        <>
          <p style={cfLineStyle}>
            <bdi>{panel.officer.fullName}</bdi>
          </p>
          <Note tone="info">{t('m16oEndNote')}</Note>
          <DateField
            label={labels.endedOn}
            name="endedOn"
            value={endedOn}
            onChange={setEndedOn}
            notFuture
            min={panel.officer.startedOn}
            required
            testId="os-officer-endedOn"
          />
        </>
      );
    }
    return (
      <>
        <Note tone="info">{t('m16oOfficerNoAccount')}</Note>
        <Field label={labels.placement} name="placement" required>
          {(props) => (
            <Select
              {...props}
              name="placement"
              required
              value={draft.placement}
              onChange={(e) =>
                set({ placement: e.target.value as OfficerPlacement })
              }
              data-testid="os-officer-placement"
            >
              <option value="INSIDE">{t('m16oInside')}</option>
              <option value="OUTSIDE">{t('m16oOutside')}</option>
            </Select>
          )}
        </Field>
        {text('fullName', { required: true, min: 2, max: 200 })}
        {text('phone', { max: 40 })}
        <Field label={labels.email} name="email">
          {(props) => (
            <TextInput
              {...props}
              name="email"
              type="email"
              dir="ltr"
              maxLength={200}
              value={draft.email}
              onChange={(e) => set({ email: e.target.value })}
              data-testid="os-officer-email"
            />
          )}
        </Field>
        {text('address', { max: 500 })}
        {date('startedOn', { required: true })}
        {draft.placement === 'OUTSIDE' ? (
          <>
            {date('contractSignedOn')}
            {date('contractEndsOn', { future: true })}
            <PaperField
              label={t('m16oContractPaper')}
              hint={
                existing?.contract.documentId ? t('m16oKeptPaper') : undefined
              }
              name="contractPaper"
              file={contract}
              onChoose={setContract}
              testId="os-officer-contract"
            />
          </>
        ) : null}
        {date('unitNotifiedOn')}
        <PaperField
          label={t('m16oUnitNoticePaper')}
          hint={
            existing?.unitNotice.documentId ? t('m16oKeptPaper') : undefined
          }
          name="unitNoticePaper"
          file={unitNotice}
          onChoose={setUnitNotice}
          testId="os-officer-unit-notice"
        />
      </>
    );
  }

  return (
    <SidePanel
      open
      heading={heading()}
      closeLabel={t('commonClose')}
      onClose={onClose}
      testId="os-officer-panel"
      error={error}
    >
      <Form
        labels={labels}
        style={cfFormStyle}
        onValidSubmit={() => void save()}
      >
        {fields()}
        <SaveButton
          label={t(panel.kind === 'end' ? 'm16oEndAct' : 'commonSave')}
          busy={busy}
          testId="os-officer-save"
        />
      </Form>
    </SidePanel>
  );
}
