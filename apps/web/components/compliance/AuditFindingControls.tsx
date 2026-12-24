'use client';

/**
 * `/internal-audit-findings`' FORM AND ITS ROW ACTS — lifted out of the page when it moved onto
 * `ListPage` in message 70 §5, because `Pipeline` takes a row's action as a VALUE and a cell
 * holding a text box, a save button and a close button behind three permission branches is forty
 * lines of markup inside an object literal.
 *
 * ⛔ THE STATE STAYS IN THE PAGE. Both halves read drafts the page owns: the form's four fields
 * and the per-row remediation text. The page needs them to decide whether a save is enabled, and
 * lifting them here would mean lifting them straight back out.
 */

import { Button } from '../ui/Button';
import { Field, TextInput } from '../ui/Field';
import { Form } from '../ui/Form';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  closeInternalAuditFinding,
  recordInternalAuditFindingRemediation,
  type InternalAuditFinding,
} from '../../lib/compliance-risk/internal-audit-finding-api';
import { auditActionStackStyle, auditActionRowStyle } from './audit-finding.styles';
import { ActForm, DateInput } from '../../components/ui';

/**
 * Recording a finding.
 *
 * ⚠️ `Form` AND NOT A BARE `<form>`, which is what this was: all four controls carried `required`
 * with nothing reading it, so an empty submit handed an auditor «Please fill out this field» in
 * English — the exact string decision 172 #3 exists to replace.
 */
export function NewAuditFindingForm({
  auditPeriodLabel,
  onAuditPeriodLabel,
  auditPeriodStart,
  onAuditPeriodStart,
  auditPeriodEnd,
  onAuditPeriodEnd,
  finding,
  onFinding,
  busy,
  onSubmit,
}: {
  auditPeriodLabel: string;
  onAuditPeriodLabel: (value: string) => void;
  auditPeriodStart: string;
  onAuditPeriodStart: (value: string) => void;
  auditPeriodEnd: string;
  onAuditPeriodEnd: (value: string) => void;
  finding: string;
  onFinding: (value: string) => void;
  busy: boolean;
  onSubmit: () => void;
}) {
  const { t } = useLanguage();
  return (
    <Form
      labels={{
        auditPeriodLabel: t('iafAuditPeriodFieldLabel'),
        auditPeriodStart: t('iafAuditPeriodStartLabel'),
        auditPeriodEnd: t('iafAuditPeriodEndLabel'),
        finding: t('iafFindingLabel'),
      }}
      onValidSubmit={onSubmit}
      data-testid="iaf-form"
    >
      <Field label={t('iafAuditPeriodFieldLabel')} name="auditPeriodLabel">
        {(fieldProps) => (
          <TextInput
            {...fieldProps}
            name="auditPeriodLabel"
            value={auditPeriodLabel}
            onChange={(e) => onAuditPeriodLabel(e.target.value)}
            required
          />
        )}
      </Field>
      {/*
        * 🔴 §3 FINDING 8 — THE TWO DATES, which answer the second half of her sentence: *«مش مفهوم
        * بالزبط شو يسجل الموظف»*. A box labelled «period» accepts anything and tells a reader
        * nothing; two date controls say exactly what is wanted.
        *
        * ⚠️ BOTH REQUIRED HERE AND OPTIONAL ON THE DTO, which is not a contradiction: the eight
        * rows already recorded have a label and no dates, so the api must still accept what they
        * have. The SCREEN is where a new finding is written, and a new one gets a real period.
        */}
      <Field label={t('iafAuditPeriodStartLabel')} name="auditPeriodStart">
        {(fieldProps) => (
          <>
            <DateInput
              {...fieldProps}
              name="auditPeriodStart"
              value={auditPeriodStart}
              onChange={(e) => onAuditPeriodStart(e.target.value)}
              required
            />
          </>
        )}
      </Field>
      <Field label={t('iafAuditPeriodEndLabel')} name="auditPeriodEnd">
        {(fieldProps) => (
          <>
            <DateInput
              {...fieldProps}
              name="auditPeriodEnd"
              value={auditPeriodEnd}
              onChange={(e) => onAuditPeriodEnd(e.target.value)}
              required
            />
          </>
        )}
      </Field>
      <Field label={t('iafFindingLabel')} name="finding">
        {(fieldProps) => (
          <TextInput
            {...fieldProps}
            name="finding"
            value={finding}
            onChange={(e) => onFinding(e.target.value)}
            required
          />
        )}
      </Field>
      <Button type="submit" variant="primary" loading={busy}>
        {busy ? t('iafSavingButton') : t('iafRecordButton')}
      </Button>
    </Form>
  );
}

/**
 * The row's two acts: write what was done about the finding, and close it.
 *
 * ⚠️ A CLOSED FINDING GETS THE ABSENCE WORD RATHER THAN AN EMPTY CELL, which is what shipped and
 * is right: a blank action cell reads as a control that failed to draw, where the em dash says
 * there is nothing left to do here.
 */
export function AuditFindingActions({
  finding,
  draft,
  onDraft,
  busy,
  canRecord,
  canClose,
  run,
}: {
  finding: InternalAuditFinding;
  draft: string | undefined;
  onDraft: (value: string) => void;
  busy: boolean;
  canRecord: boolean;
  canClose: boolean;
  run: (fn: () => Promise<unknown>) => void;
}) {
  const { t } = useLanguage();
  const text = (draft ?? '').trim();

  if (finding.status === 'closed') return <>{t('commonEmptyField')}</>;

  return (
    <span style={auditActionStackStyle}>
      {canRecord ? (
        /*
         * 🔴 WALK 2 ROW 14 — «زرّ معطَّل … تُضغَط ولا يحدث شيء ولا جملة».
         *
         * ⚠️ THE OLD GUARD'S REASONING WAS RIGHT AND ITS PLACE WAS WRONG: «the route records a
         * remediation ACTION, so an empty one would write a row saying something was done and
         * naming nothing» — true, and `required` on the box says it where the browser can act on
         * it, which is what turns the refusal into a sentence under the right control.
         */
        <ActForm
          labels={{ remediationAction: t('iafRemediationActionLabel') }}
          onValidSubmit={() =>
            void run(() =>
              recordInternalAuditFindingRemediation(finding.id, text),
            )
          }
          submitLabel={t('iafSaveRemediationButton')}
          busy={busy}
          variant="secondary"
          size="sm"
          style={auditActionRowStyle}
          submitTestId={`iaf-save-remediation-${finding.id}`}
        >
          {/*
            * ⚠️ `aria-label` AND NOT `Field` — this sits inside a table cell under a column
            * heading that already names it, so a visible label would be the same word twice in one
            * row (decision 153 ruling 1). The placeholder keeps the hint it shipped with.
            */}
          <TextInput
            aria-label={t('iafRemediationActionAria')}
            name="remediationAction"
            required
            placeholder={t('iafRemediationActionLabel')}
            value={draft ?? ''}
            onChange={(e) => onDraft(e.target.value)}
            data-iaf-remediation={finding.id}
          />
        </ActForm>
      ) : null}
      {canClose ? (
        <Button
          variant="secondary"
          size="sm"
          loading={busy}
          onClick={() => void run(() => closeInternalAuditFinding(finding.id))}
        >
          {t('iafCloseButton')}
        </Button>
      ) : null}
    </span>
  );
}
