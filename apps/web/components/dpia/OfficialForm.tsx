'use client';

import type { ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate } from '../../lib/i18n/format';
import {
  shownMeasures,
  shownRisks,
  shownText,
  type DpiaEdits,
  type DpiaSectionId,
  type MeasureDraft,
  type RiskDraft,
} from '../../lib/pdpl/dpia-draft';
import type {
  DpiaAssessment,
  DpiaBox,
  DpiaOfficialForm,
} from '../../lib/pdpl/dpia-assessment-api';
import { Field, Select, TextArea, TextInput } from '../ui';
import {
  dfAnswerStyle,
  dfFrameStyle,
  dfGroupStyle,
  dfGuidanceStyle,
  dfHeadingStyle,
  dfLegendStyle,
  dfPairsStyle,
  dfProseStyle,
  dfRowCellsStyle,
  dfRowStyle,
  dfTermStyle,
  dfUnfilledStyle,
} from './dpia.styles';

/**
 * MODULE 11 item 9 — the directorate's form on the screen, one of its sections at a time.
 *
 * ⛔ EVERY WORD INSIDE THIS FRAME IS THE FORM'S, read from the api. A sentence, a button or a state of
 * ours stands outside it, because a reader has to be able to tell the official text from us. The two
 * exceptions are what an empty box needs to be read at all: «لم تُعبَّأ» and «اختر».
 */

export type EditDpia = {
  text: (box: DpiaBox, value: string) => void;
  risks: (rows: RiskDraft[]) => void;
  measures: (rows: MeasureDraft[]) => void;
};

interface SectionProps {
  form: DpiaOfficialForm;
  record: DpiaAssessment;
  edits: DpiaEdits;
  /** Null for a reader who may not write it, and for everybody once it is closed. */
  edit: EditDpia | null;
}

const CONTROLLER_BOXES = [
  'controllerName',
  'subject',
  'controllerPhones',
  'controllerEmail',
] as const;
const OFFICER_BOXES = ['officerName', 'officerPhones', 'officerEmail'] as const;

const SHORT = 300;
const LONG = 8000;

function Frame({
  heading,
  children,
}: {
  heading?: string;
  children: ReactNode;
}) {
  return (
    <section style={dfFrameStyle} lang="ar" dir="rtl" data-official-form="">
      {heading ? <h2 style={dfHeadingStyle}>{heading}</h2> : null}
      {children}
    </section>
  );
}

function Answer({ value }: { value: string }) {
  const { t } = useLanguage();
  return value === '' ? (
    <p style={dfUnfilledStyle}>{t('m11dDpiaEmptyBox')}</p>
  ) : (
    <p style={dfAnswerStyle} dir="auto">
      {value}
    </p>
  );
}

function Box({
  box,
  label,
  guidance,
  long = false,
  kind = 'text',
  required = false,
  ...section
}: SectionProps & {
  box: DpiaBox;
  label: string;
  guidance?: string;
  long?: boolean;
  kind?: 'text' | 'email';
  required?: boolean;
}) {
  const value = shownText(section.record, section.edits, box);
  const { edit } = section;
  if (edit === null)
    return (
      <div data-form-box={box}>
        <p style={dfTermStyle}>{label}</p>
        {guidance ? <p style={dfGuidanceStyle}>{guidance}</p> : null}
        <Answer value={value} />
      </div>
    );
  return (
    <Field label={label} hint={guidance} name={box} required={required}>
      {(p) =>
        long ? (
          <TextArea
            {...p}
            name={box}
            dir="auto"
            rows={7}
            maxLength={LONG}
            value={value}
            onChange={(e) => edit.text(box, e.target.value)}
            data-testid={`dpia-box-${box}`}
          />
        ) : (
          <TextInput
            {...p}
            name={box}
            {...(kind === 'email'
              ? { type: 'email', dir: 'ltr' }
              : { type: 'text', dir: 'auto' })}
            required={required}
            maxLength={SHORT}
            value={value}
            onChange={(e) => edit.text(box, e.target.value)}
            data-testid={`dpia-box-${box}`}
          />
        )
      }
    </Field>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p style={dfTermStyle}>{label}</p>
      <Answer value={value} />
    </div>
  );
}

/** A closed list of the form. Its values are the form's own words. */
function Closed({
  name,
  choice,
  value,
  onChange,
}: {
  name: string;
  choice: { label: string; values: Record<string, string> };
  value: string;
  onChange: ((next: string) => void) | null;
}) {
  const { t } = useLanguage();
  if (onChange === null)
    return <Cell label={choice.label} value={choice.values[value] ?? ''} />;
  return (
    <Field label={choice.label} name={name} required>
      {(p) => (
        <Select
          {...p}
          name={name}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={`dpia-${name}`}
        >
          <option value="">{t('m11dDpiaChoose')}</option>
          {Object.entries(choice.values).map(([stored, printed]) => (
            <option key={stored} value={stored}>
              {printed}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

function Written({
  name,
  label,
  value,
  onChange,
}: {
  name: string;
  label: string;
  value: string;
  onChange: ((next: string) => void) | null;
}) {
  if (onChange === null) return <Cell label={label} value={value} />;
  return (
    <Field label={label} name={name} required>
      {(p) => (
        <TextArea
          {...p}
          name={name}
          dir="auto"
          rows={3}
          required
          maxLength={2000}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={`dpia-${name}`}
        />
      )}
    </Field>
  );
}

/** One row of the table with one of its cells changed. */
function changed<T>(rows: readonly T[], at: number, next: Partial<T>): T[] {
  return rows.map((row, i) => (i === at ? { ...row, ...next } : row));
}

function Risks({ form, record, edits, edit }: SectionProps) {
  const f = form.risks;
  const rows = shownRisks(record, edits);
  const set = (at: number, next: Partial<RiskDraft>) =>
    edit?.risks(changed(rows, at, next));
  return (
    <Frame heading={f.heading}>
      <p style={dfGuidanceStyle}>{f.guidance}</p>
      {rows.length === 0 ? <Answer value="" /> : null}
      {rows.map((r, i) => (
        <div key={i} style={dfRowStyle} data-form-row={`risk-${i}`}>
          <Written
            name={`risk-${i}-description`}
            label={f.description}
            value={r.description}
            onChange={edit ? (v) => set(i, { description: v }) : null}
          />
          <div style={dfRowCellsStyle}>
            <Closed
              name={`risk-${i}-likelihood`}
              choice={f.likelihood}
              value={r.likelihood}
              onChange={
                edit
                  ? (v) => set(i, { likelihood: v as RiskDraft['likelihood'] })
                  : null
              }
            />
            <Closed
              name={`risk-${i}-severity`}
              choice={f.severity}
              value={r.severity}
              onChange={
                edit
                  ? (v) => set(i, { severity: v as RiskDraft['severity'] })
                  : null
              }
            />
            <Closed
              name={`risk-${i}-result`}
              choice={f.result}
              value={r.result}
              onChange={
                edit
                  ? (v) => set(i, { result: v as RiskDraft['result'] })
                  : null
              }
            />
          </div>
        </div>
      ))}
    </Frame>
  );
}

function Measures({ form, record, edits, edit }: SectionProps) {
  const f = form.measures;
  const rows = shownMeasures(record, edits);
  const set = (at: number, next: Partial<MeasureDraft>) =>
    edit?.measures(changed(rows, at, next));
  return (
    <Frame heading={f.heading}>
      <p style={dfGuidanceStyle}>{f.guidance}</p>
      {rows.length === 0 ? <Answer value="" /> : null}
      {rows.map((m, i) => (
        <div key={i} style={dfRowStyle} data-form-row={`measure-${i}`}>
          <Written
            name={`measure-${i}-riskNature`}
            label={f.riskNature}
            value={m.riskNature}
            onChange={edit ? (v) => set(i, { riskNature: v }) : null}
          />
          <Written
            name={`measure-${i}-measures`}
            label={f.measures}
            value={m.measures}
            onChange={edit ? (v) => set(i, { measures: v }) : null}
          />
          <div style={dfRowCellsStyle}>
            <Closed
              name={`measure-${i}-effect`}
              choice={f.effect}
              value={m.effect}
              onChange={
                edit
                  ? (v) => set(i, { effect: v as MeasureDraft['effect'] })
                  : null
              }
            />
            <Closed
              name={`measure-${i}-residualRisk`}
              choice={f.residualRisk}
              value={m.residualRisk}
              onChange={
                edit
                  ? (v) =>
                      set(i, {
                        residualRisk: v as MeasureDraft['residualRisk'],
                      })
                  : null
              }
            />
            <Closed
              name={`measure-${i}-approved`}
              choice={f.approved}
              value={m.approved}
              onChange={
                edit
                  ? (v) => set(i, { approved: v as MeasureDraft['approved'] })
                  : null
              }
            />
          </div>
        </div>
      ))}
    </Frame>
  );
}

/** The last table: read here whoever reads it, and signed from the button outside the frame. */
function Documentation({ form, record }: SectionProps) {
  const { language } = useLanguage();
  const f = form.documentation;
  return (
    <Frame heading={f.heading}>
      {form.signatureRows.map((row) => {
        const signed = record.signatures.find((s) => s.row === row);
        return (
          <div key={row} style={dfRowStyle} data-form-row={row}>
            <p style={dfTermStyle}>{f.columns.item}</p>
            <h3 style={dfLegendStyle}>{f.rows[row]}</h3>
            <div style={dfRowCellsStyle}>
              <Cell label={f.columns.name} value={signed?.nameShown ?? ''} />
              <Cell label={f.columns.job} value={signed?.jobShown ?? ''} />
              <Cell
                label={f.columns.date}
                value={signed ? formatDate(signed.signedAt, language) : ''}
              />
            </div>
            {signed?.summary ? (
              <Cell label={f.summary} value={signed.summary} />
            ) : null}
            {signed?.notes ? (
              <Cell label={f.notes} value={signed.notes} />
            ) : null}
          </div>
        );
      })}
    </Frame>
  );
}

export function OfficialFormSection({
  section,
  ...props
}: SectionProps & { section: DpiaSectionId }) {
  const { form } = props;
  switch (section) {
    case 'intro':
      return (
        <Frame>
          <p style={dfGuidanceStyle}>{form.issuer}</p>
          <p style={dfGuidanceStyle}>{form.documentName}</p>
          <h2 style={dfHeadingStyle}>{form.title}</h2>
          {form.intro.map((paragraph) => (
            <p key={paragraph} style={dfProseStyle}>
              {paragraph}
            </p>
          ))}
        </Frame>
      );
    case 'parties':
      return (
        <Frame>
          <fieldset style={dfGroupStyle}>
            <legend style={dfLegendStyle}>{form.controller.heading}</legend>
            <div style={dfPairsStyle}>
              {CONTROLLER_BOXES.map((box) => (
                <Box
                  key={box}
                  {...props}
                  box={box}
                  label={form.controller[box]}
                  kind={box === 'controllerEmail' ? 'email' : 'text'}
                  required={box === 'controllerName' || box === 'subject'}
                />
              ))}
            </div>
          </fieldset>
          <fieldset style={dfGroupStyle}>
            <legend style={dfLegendStyle}>{form.officer.heading}</legend>
            <div style={dfPairsStyle}>
              {OFFICER_BOXES.map((box) => (
                <Box
                  key={box}
                  {...props}
                  box={box}
                  label={form.officer[box]}
                  kind={box === 'officerEmail' ? 'email' : 'text'}
                />
              ))}
            </div>
          </fieldset>
        </Frame>
      );
    case 'need':
      return (
        <Frame heading={form.need.heading}>
          <Box {...props} box="need" label={form.need.guidance} long />
        </Frame>
      );
    case 'processing':
      return (
        <Frame heading={form.processing.heading}>
          {(
            [
              'processingNature',
              'processingScope',
              'processingContext',
              'processingPurposes',
            ] as const
          ).map((box) => (
            <Box
              key={box}
              {...props}
              box={box}
              label={form.processing[box].label}
              guidance={form.processing[box].guidance}
              long
            />
          ))}
        </Frame>
      );
    case 'consultation':
      return (
        <Frame heading={form.consultation.heading}>
          <Box
            {...props}
            box="consultation"
            label={form.consultation.label}
            guidance={form.consultation.guidance}
            long
          />
        </Frame>
      );
    case 'compliance':
      return (
        <Frame heading={form.compliance.heading}>
          <Box
            {...props}
            box="complianceProcedures"
            label={form.compliance.guidance}
            long
          />
        </Frame>
      );
    case 'risks':
      return <Risks {...props} />;
    case 'measures':
      return <Measures {...props} />;
    case 'signatures':
      return <Documentation {...props} />;
  }
}

/** The labels a refusal of the browser is worded with, per box of the section on screen. */
export function officialLabels(
  form: DpiaOfficialForm,
  record: DpiaAssessment,
  edits: DpiaEdits,
): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const box of CONTROLLER_BOXES) labels[box] = form.controller[box];
  for (const box of OFFICER_BOXES) labels[box] = form.officer[box];
  shownRisks(record, edits).forEach((_, i) => {
    labels[`risk-${i}-description`] = form.risks.description;
    labels[`risk-${i}-likelihood`] = form.risks.likelihood.label;
    labels[`risk-${i}-severity`] = form.risks.severity.label;
    labels[`risk-${i}-result`] = form.risks.result.label;
  });
  shownMeasures(record, edits).forEach((_, i) => {
    labels[`measure-${i}-riskNature`] = form.measures.riskNature;
    labels[`measure-${i}-measures`] = form.measures.measures;
    labels[`measure-${i}-effect`] = form.measures.effect.label;
    labels[`measure-${i}-residualRisk`] = form.measures.residualRisk.label;
    labels[`measure-${i}-approved`] = form.measures.approved.label;
  });
  return labels;
}
