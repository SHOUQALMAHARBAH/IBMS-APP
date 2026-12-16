'use client';

/*
 * Define an SLA policy — `POST /sla/policies`, which had no web caller.
 *
 * An office could edit the duration of a seeded policy and could not state a target of its own.
 * `sla.policy.create` was split out of the `sla.policy.manage` umbrella deliberately and granted
 * to three roles, and nothing could exercise it.
 *
 * ## `sourceType` is the only field here that can make a false claim
 *
 * REGULATORY means this SLA has legal force. The DTO's own comment is explicit that "recording an
 * internal target as a legal requirement is the failure this field exists to prevent", and a
 * database CHECK refuses REGULATORY without naming the instrument.
 *
 * The SERVER enforces this, on BOTH paths, since the owner's decision of 2026-09-28: creating a
 * policy already marked REGULATORY requires `sla.policy.regulatory`, exactly as changing one to
 * REGULATORY does. `SlaPolicyService.create` refuses otherwise.
 *
 * **This form is not the guard.** It offers REGULATORY only to a holder so the reader is never
 * shown a choice the server will refuse — but the guard is the service, deliberately, because
 * every office defines its own roles and a screen-only check reopens the moment anything else
 * calls the route: another screen, an import, a script. § 1.72 has the re-derivation.
 *
 * ## 🔴 THE FORM SITS IN THE LIST'S SIDE PANEL, AND THIS PARAGRAPH USED TO SAY THE OPPOSITE
 *
 * It read: *«The form sits ABOVE the list. B.7 rule 1. A create form below the table it adds to
 * is a control the reader scrolls past.»* That was true of the choice it was defending — below
 * was worse — and **decision 195 ruling 2 settles the question a third way**: «المعلومات قبل
 * النموذج», the data first and the form in a side panel behind a button that names its object.
 *
 * ⟶ So the citation is CORRECTED rather than left standing beside the opposite behaviour, which
 * is the stale-comment class this repository keeps finding: a comment that justified a shape
 * nobody has any more sends the next reader looking for a rule that was replaced.
 *
 * ## ⚠️ AND IT HAS NO DISCLOSURE OF ITS OWN ANY MORE
 *
 * It used to keep an `open` flag and render a bare `<button>` reading «تعريف سياسة مدة جديدة»
 * until pressed. Inside a panel that is TWO disclosures nested — a button that opens a panel
 * containing a button that opens a form — so the flag is gone and the panel is the disclosure.
 * The word is not lost: it is the page's create button, which is where 195 ruling 2 puts it.
 */

import { useState } from 'react';
import { hasPermission } from '../../lib/auth/permissions';
import { useAuth } from '../../lib/auth/auth-context';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import { errorStyle } from '../auth/auth-form.styles';
import { Button } from '../ui/Button';
import { Field, Select, TextArea, TextInput } from '../ui/Field';
import { Form } from '../ui/Form';
import { slaFormActionsStyle, slaFormHintStyle } from './sla.styles';
import {
  createSlaPolicy,
  type SlaDurationUnit,
  type SlaSourceType,
} from '../../lib/sla/sla-policy-api';
import { reducedCapability } from '../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../lib/i18n/action-error';

const DURATION_UNITS: SlaDurationUnit[] = [
  'MINUTES',
  'HOURS',
  'BUSINESS_DAYS',
  'CALENDAR_DAYS',
  'MONTHS',
];

/**
 * Every source type EXCEPT `REGULATORY`, which is added only for a caller who may assert it.
 *
 * Ordered with `INTERNAL_POLICY` first because it is the honest default: the DTO says so in as
 * many words — "if no authoritative source exists, INTERNAL_POLICY is the honest classification".
 */
/**
 * `Form` keys its sentences on the control's `name`, so every field below must have one and this
 * map is what turns it into the reader's own word.
 *
 * ⚠️ IT IS A FUNCTION OF `t` RATHER THAN A CONSTANT, because the labels are language-dependent and
 * a module-level object would be frozen at whichever language loaded first — the bug this
 * codebase's own dictionary helpers exist to prevent.
 */
const FIELD_LABELS = (
  t: (key: Parameters<ReturnType<typeof useLanguage>['t']>[0]) => string,
): Record<string, string> => ({
  policyCode: t('slapCreateCode'),
  policyName: t('slapCreateName'),
  processType: t('slapCreateProcess'),
  workflowState: t('slapCreateWorkflowState'),
  description: t('slapCreateDescription'),
  durationValue: t('slapCreateDuration'),
  durationUnit: t('slapCreateUnit'),
  calendarType: t('slapCreateCalendar'),
  sourceType: t('slapCreateSourceType'),
  sourceReference: t('slapCreateSourceReference'),
  sourceDocument: t('slapCreateSourceDocument'),
  sourceSection: t('slapCreateSourceSection'),
});

const NON_REGULATORY_SOURCES: SlaSourceType[] = [
  'INTERNAL_POLICY',
  'CONTRACTUAL',
  'OPERATIONAL',
  'OTHER',
];

export function NewSlaPolicyForm({
  onCreated,
  onCancel,
}: {
  onCreated: () => void;
  /** Close the panel this form is rendered in. */
  onCancel: () => void;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();

  const canCreate = !!user && hasPermission(user, 'sla.policy.create');
  // A SEPARATE code, checked separately. Holding the create code does not mean this person may
  // state that an SLA is a legal requirement — see the header.
  const canAssertRegulatory =
    !!user && hasPermission(user, 'sla.policy.regulatory');

  const [policyCode, setPolicyCode] = useState('');
  const [policyName, setPolicyName] = useState('');
  const [processType, setProcessType] = useState('');
  const [workflowState, setWorkflowState] = useState('');
  const [description, setDescription] = useState('');
  const [durationValue, setDurationValue] = useState('');
  const [durationUnit, setDurationUnit] =
    useState<SlaDurationUnit>('BUSINESS_DAYS');
  const [calendarType, setCalendarType] = useState<
    'JORDAN_STANDARD' | 'CONTINUOUS_24_7'
  >('JORDAN_STANDARD');
  const [sourceType, setSourceType] =
    useState<SlaSourceType>('INTERNAL_POLICY');
  const [sourceReference, setSourceReference] = useState('');
  const [sourceDocument, setSourceDocument] = useState('');
  const [sourceSection, setSourceSection] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!canCreate) return null;

  // The server refuses REGULATORY without both citations, and a database CHECK refuses it behind
  // that. Blocking here means the reader is told what is missing instead of being handed a 422.
  const citationsMissing =
    sourceType === 'REGULATORY' &&
    (sourceReference.trim() === '' || sourceDocument.trim() === '');

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await createSlaPolicy({
        policyCode: policyCode.trim().toUpperCase(),
        policyName: policyName.trim(),
        processType: processType.trim(),
        // An untouched optional field must be ABSENT, never the empty string: '' would store a
        // workflow state of "" rather than meaning "the whole process".
        workflowState: workflowState.trim() || undefined,
        description: description.trim() || undefined,
        durationValue: Number(durationValue),
        durationUnit,
        calendarType,
        sourceType,
        sourceReference: sourceReference.trim() || undefined,
        sourceDocument: sourceDocument.trim() || undefined,
        sourceSection: sourceSection.trim() || undefined,
      });
      setPolicyCode('');
      setPolicyName('');
      setProcessType('');
      setWorkflowState('');
      setDescription('');
      setDurationValue('');
      setSourceType('INTERNAL_POLICY');
      setSourceReference('');
      setSourceDocument('');
      setSourceSection('');
      onCreated();
    } catch (err) {
      setError(actionErrorText(err, t, 'slapCreateFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Form
      /*
       * ⚠️ `Form` AND NOT A BARE `<form>`, which is what this was. Every required control below
       * carried `required` with nothing reading it, so an empty submit handed the reader the
       * browser's «Please fill out this field» — in English, on a compliance screen — which is
       * the exact string decision 172 #3 exists to replace.
       *
       * ⛔ The constraints stay in the markup. `Form` declares no rules of its own and writes no
       * Arabic; it reads the validity state the controls already publish.
       */
      labels={FIELD_LABELS(t)}
      onValidSubmit={() => void submit()}
      data-testid="new-sla-policy-form"
    >
      <fieldset>
        <legend>{t('slapCreateLegend')}</legend>

        <Field label={t('slapCreateCode')} name="policyCode">
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              name="policyCode"
              value={policyCode}
              onChange={(e) => setPolicyCode(e.target.value)}
              required
              data-testid="new-sla-code"
            />
          )}
        </Field>
        {/* The server's pattern, stated rather than discovered through a 422. */}
        <p style={slaFormHintStyle}>{t('slapCreateCodeHint')}</p>

        <Field label={t('slapCreateName')} name="policyName">
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              name="policyName"
              value={policyName}
              onChange={(e) => setPolicyName(e.target.value)}
              required
              data-testid="new-sla-name"
            />
          )}
        </Field>

        <Field label={t('slapCreateProcess')} name="processType">
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              name="processType"
              value={processType}
              onChange={(e) => setProcessType(e.target.value)}
              required
              data-testid="new-sla-process"
            />
          )}
        </Field>

        <Field label={t('slapCreateWorkflowState')} name="workflowState">
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              name="workflowState"
              value={workflowState}
              onChange={(e) => setWorkflowState(e.target.value)}
              data-testid="new-sla-state"
            />
          )}
        </Field>

        <Field label={t('slapCreateDescription')} name="description">
          {(fieldProps) => (
            <TextArea
              {...fieldProps}
              name="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              data-testid="new-sla-description"
            />
          )}
        </Field>

        <Field label={t('slapCreateDuration')} name="durationValue">
          {(fieldProps) => (
            <TextInput
              {...fieldProps}
              name="durationValue"
              type="number"
              /* 0 is valid and meaningful — an SLA whose deadline is the triggering event
                 itself. `min={1}` would refuse a real policy the registry already contains. */
              min={0}
              value={durationValue}
              onChange={(e) => setDurationValue(e.target.value)}
              required
              data-testid="new-sla-duration"
            />
          )}
        </Field>

        <Field label={t('slapCreateUnit')} name="durationUnit">
          {(fieldProps) => (
            <Select
              {...fieldProps}
              name="durationUnit"
              value={durationUnit}
              onChange={(e) =>
                setDurationUnit(e.target.value as SlaDurationUnit)
              }
              data-testid="new-sla-unit"
            >
              {DURATION_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {/* Decision 59. These five rendered `MINUTES`, `HOURS`… in a list whose
                    sibling `<select>` was already fully translated. */}
                  {t(ENUM_LABEL.SlaDurationUnit[unit])}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label={t('slapCreateCalendar')} name="calendarType">
          {(fieldProps) => (
            <Select
              {...fieldProps}
              name="calendarType"
              value={calendarType}
              onChange={(e) =>
                setCalendarType(
                  e.target.value as 'JORDAN_STANDARD' | 'CONTINUOUS_24_7',
                )
              }
              data-testid="new-sla-calendar"
            >
              {/* CUSTOM is absent on purpose: it needs `customWeekendDays`, and a calendar whose
                weekend nobody set would count deadlines against Jordan's by accident. */}
              <option value="JORDAN_STANDARD">
                {t('slapJordanWorkingDays')}
              </option>
              <option value="CONTINUOUS_24_7">{t('slap247')}</option>
            </Select>
          )}
        </Field>

        <Field label={t('slapCreateSourceType')} name="sourceType">
          {(fieldProps) => (
            <Select
              {...fieldProps}
              name="sourceType"
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as SlaSourceType)}
              data-testid="new-sla-source-type"
            >
              {NON_REGULATORY_SOURCES.map((type) => (
                <option key={type} value={type}>
                  {/* Decision 59, and this is the list where the defect was sharpest: the
                    REGULATORY option below was ALREADY «نظامي» while these four were raw
                    English — one Arabic option and four English in one list. */}
                  {t(ENUM_LABEL.SlaSourceType[type])}
                </option>
              ))}
              {/* REGULATORY only for somebody who may assert legal force — the same code that
                gates changing an existing policy's source type. */}
              {canAssertRegulatory && (
                <option value="REGULATORY">{t('slapSourceRegulatory')}</option>
              )}
            </Select>
          )}
        </Field>

        {!canAssertRegulatory && (
          <p style={slaFormHintStyle} data-testid="new-sla-regulatory-note">
            {reducedCapability(
              t,
              'slapRegulatoryCanAct',
              'slapRegulatoryCannotAct',
              'sla.policy.regulatory',
            )}
          </p>
        )}

        {sourceType === 'REGULATORY' && (
          <>
            <p style={errorStyle} data-testid="new-sla-regulatory-warning">
              {t('slapCreateRegulatoryWarning')}
            </p>
            <Field
              label={t('slapCreateSourceReference')}
              name="sourceReference"
            >
              {(fieldProps) => (
                <TextInput
                  {...fieldProps}
                  name="sourceReference"
                  value={sourceReference}
                  onChange={(e) => setSourceReference(e.target.value)}
                  data-testid="new-sla-source-reference"
                />
              )}
            </Field>
            <Field label={t('slapCreateSourceDocument')} name="sourceDocument">
              {(fieldProps) => (
                <TextInput
                  {...fieldProps}
                  name="sourceDocument"
                  value={sourceDocument}
                  onChange={(e) => setSourceDocument(e.target.value)}
                  data-testid="new-sla-source-document"
                />
              )}
            </Field>
            <Field label={t('slapCreateSourceSection')} name="sourceSection">
              {(fieldProps) => (
                <TextInput
                  {...fieldProps}
                  name="sourceSection"
                  value={sourceSection}
                  onChange={(e) => setSourceSection(e.target.value)}
                  data-testid="new-sla-source-section"
                />
              )}
            </Field>
          </>
        )}

        {error !== null && (
          <p role="alert" style={errorStyle}>
            {error}
          </p>
        )}

        {/* A new policy is born DRAFT — activation is its own audited decision — and the form
            says so, because somebody who creates one and sees no change in behaviour will
            otherwise assume it failed. */}
        <p style={slaFormHintStyle}>{t('slapCreateBornDraft')}</p>

        <div style={slaFormActionsStyle}>
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            disabled={citationsMissing}
            data-testid="new-sla-save"
          >
            {t('slapCreateSave')}
          </Button>
          {/*
           * ⚠️ THE CANCEL CLOSES THE PANEL, which is the caller's business now — this component
           * no longer owns a flag deciding whether it is visible. ⛔ And it is KEPT rather than
           * left to the panel's own close control: a reader who has typed into a form expects
           * the word «إلغاء» under it, and the panel's X is a different promise.
           */}
          <Button
            variant="secondary"
            onClick={() => {
              setError(null);
              onCancel();
            }}
          >
            {t('slapCreateCancel')}
          </Button>
        </div>
      </fieldset>
    </Form>
  );
}
