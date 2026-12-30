import type { DpiaSignatureRow } from '@ibms/db';
import {
  DOCUMENT_BASE_CSS,
  escapeHtml,
  formatDocumentDate,
} from '../document-generation/document-html.util';
import type { DpiaAssessmentRow } from './dpia-assessment.config';
import {
  DPIA_OFFICIAL_FORM as FORM,
  DPIA_ROWS_WITH_NOTES,
  DPIA_SIGNATURE_ROWS,
  printedChoices,
} from './dpia-official-form.config';

/**
 * MODULE 11 item 9 — the form as the directorate prints it: its headings, its order, its words, and
 * what the office wrote in the boxes. An empty box prints empty.
 *
 * ONE line is the office's and not the form's: who signed two rows. It stands BELOW the frame.
 */
const CSS = `${DOCUMENT_BASE_CSS}
  body { padding: 0 24px; }
  table.sheet, table.sheet > tbody > tr > td, table.sheet > thead > tr > td, table.sheet > tfoot > tr > td { border: 0; padding: 0; margin: 0; }
  .running { color: #333; font-size: 12px; line-height: 1.5; padding: 18px 0 14px; }
  .foot { height: 20px; }
  h1 { font-size: 18px; text-align: center; margin: 4px 0 14px; }
  h2 { font-size: 15px; margin: 20px 0 6px; break-after: avoid; }
  h3 { font-size: 14px; margin: 12px 0 2px; break-after: avoid; }
  p { margin: 4px 0; font-size: 13px; }
  .guide { color: #333; font-size: 12px; break-after: avoid; }
  .box { border: 1px solid #777; min-height: 56px; padding: 8px; font-size: 13px; line-height: 1.6; white-space: pre-wrap; break-inside: avoid; }
  .sheet table { margin: 6px 0; }
  .sheet table td, .sheet table th { font-size: 12.5px; vertical-align: top; }
  .sheet table tr { break-inside: avoid; }
  .label { width: 34%; font-weight: 600; }
  .choice { font-weight: 400; font-size: 11px; display: block; }
  .written { white-space: pre-wrap; }
  .office { margin-top: 26px; border-top: 1px dashed #999; padding-top: 8px; font-size: 12px; }
`;

const text = (value: string | null) =>
  `<bdi class="written">${escapeHtml(value ?? '')}</bdi>`;
/** A phone or an address keeps its own order inside an Arabic line. */
const ltr = (value: string | null) =>
  `<bdi dir="ltr">${escapeHtml(value ?? '')}</bdi>`;
const box = (value: string | null) =>
  `<div class="box">${escapeHtml(value ?? '')}</div>`;
const line = (label: string, value: string) =>
  `<tr><td class="label">${escapeHtml(label)}</td><td>${value}</td></tr>`;
const head = (label: string, choices?: string) =>
  `<th>${escapeHtml(label)}${choices ? `<span class="choice">${escapeHtml(choices)}</span>` : ''}</th>`;

function described(
  section: { label?: string; guidance: string },
  value: string | null,
): string {
  return `${section.label ? `<h3>${escapeHtml(section.label)}</h3>` : ''}
    <p class="guide">${escapeHtml(section.guidance)}</p>${box(value)}`;
}

function signatureRows(a: DpiaAssessmentRow): string {
  const doc = FORM.documentation;
  return DPIA_SIGNATURE_ROWS.map((row) => {
    const signed = a.signatures.find((s) => s.row === row);
    const cells = signed
      ? `<td>${text(signed.nameShown)}</td><td>${text(signed.jobShown)}</td><td>${formatDocumentDate(signed.signedAt, 'ar')}</td>`
      : '<td></td><td></td><td></td>';
    const notes = DPIA_ROWS_WITH_NOTES.includes(row)
      ? `<tr><td colspan="4">${escapeHtml(doc.notes)} ${text(signed?.notes ?? null)}</td></tr>`
      : '';
    const summary =
      row === 'OFFICER_RECOMMENDATION'
        ? `<tr><td colspan="4">${escapeHtml(doc.summary)} ${text(signed?.summary ?? null)}</td></tr>`
        : '';
    return `<tr><td class="label">${escapeHtml(doc.rows[row])}</td>${cells}</tr>${notes}${summary}`;
  }).join('');
}

/** «وقّع … أكثر من بند» — the office's own statement, one line per person and act. */
export function secondRowLines(a: DpiaAssessmentRow): string[] {
  return a.signatures
    .filter((s) => s.combinedDutyAct !== null)
    .map((s) => {
      const rows = a.signatures
        // A paper he uploaded for the officer is the officer's row, not one of his.
        .filter((o) => o.paperDocumentId === null)
        .filter((o) => o.signedByUserId === s.signedByUserId)
        .filter((o) => o.signedAt <= s.signedAt)
        .map((o) => `«${rowName(o.row)}»`)
        .join(' و');
      return `ملاحظة من المكتب: وقّع ${s.nameShown} أكثر من بند في هذا التقييم: ${rows}. أعلن المكتب أنّ شخصاً واحداً قد يجمع مهمتين. السبب المكتوب: ${s.combinedDutyAct?.reason ?? ''}`;
    });
}

/**
 * OWNER DECISION 242/5 — the officer signed on paper: who uploaded the paper and when. The
 * office's own statement, so it stands below the frame with the other one.
 */
export function paperRowLines(
  a: DpiaAssessmentRow,
  names: ReadonlyMap<string, string> = new Map(),
): string[] {
  return a.signatures
    .filter((s) => s.paperDocumentId !== null)
    .map((s) => {
      const uploader = names.get(s.signedByUserId);
      return `ملاحظة من المكتب: وقّع ${s.nameShown} بند «${rowName(s.row)}» على ورقة محفوظة في النظام، رفعها ${uploader ?? 'موظف في المكتب'} في ${formatDocumentDate(s.signedAt, 'ar')}.`;
    });
}

function rowName(row: DpiaSignatureRow): string {
  return FORM.documentation.rows[row].replace(/\s*من قبل:$/u, '');
}

export function renderDpiaForm(
  a: DpiaAssessmentRow,
  names: ReadonlyMap<string, string> = new Map(),
): string {
  const { controller, officer, need, processing, consultation, compliance } =
    FORM;
  const r = FORM.risks;
  const m = FORM.measures;
  const likelihoods = Object.values(r.likelihood.values)
    .map((v) => `<span class="choice">- ${escapeHtml(v)}</span>`)
    .join('');
  const risks = a.risks
    .map(
      (x) =>
        `<tr><td>${text(x.description)}</td><td>${escapeHtml(r.likelihood.values[x.likelihood])}</td><td>${escapeHtml(r.severity.values[x.severity])}</td><td>${escapeHtml(r.result.values[x.result])}</td></tr>`,
    )
    .join('');
  const measures = a.measures
    .map(
      (x) =>
        `<tr><td>${text(x.riskNature)}</td><td>${text(x.measures)}</td><td>${escapeHtml(m.effect.values[x.effect])}</td><td>${escapeHtml(m.residualRisk.values[x.residualRisk])}</td><td>${escapeHtml(m.approved.values[x.approved ? 'YES' : 'NO'])}</td></tr>`,
    )
    .join('');
  const blank = (cells: number) =>
    `<tr>${'<td>&nbsp;</td>'.repeat(cells)}</tr>`;
  const c = FORM.documentation.columns;

  return `<!doctype html>
<html dir="rtl" lang="ar">
<head><meta charset="utf-8"><title>${escapeHtml(FORM.title)}</title><style>${CSS}</style></head>
<body>
<table class="sheet">
<thead><tr><td><div class="running">${escapeHtml(FORM.issuer)}<br>${escapeHtml(FORM.documentName)}</div></td></tr></thead>
<tbody><tr><td>
  <h1>${escapeHtml(FORM.title)}</h1>
  ${FORM.intro.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n  ')}

  <h2>${escapeHtml(controller.heading)}</h2>
  <table>
    ${line(controller.controllerName, text(a.controllerName))}
    ${line(controller.subject, text(a.subject))}
    ${line(controller.controllerPhones, ltr(a.controllerPhones))}
    ${line(controller.controllerEmail, ltr(a.controllerEmail))}
  </table>

  <h2>${escapeHtml(officer.heading)}</h2>
  <table>
    ${line(officer.officerName, text(a.officerName))}
    ${line(officer.officerPhones, ltr(a.officerPhones))}
    ${line(officer.officerEmail, ltr(a.officerEmail))}
  </table>

  <h2>${escapeHtml(need.heading)}</h2>
  ${described(need, a.need)}

  <h2>${escapeHtml(processing.heading)}</h2>
  ${described(processing.processingNature, a.processingNature)}
  ${described(processing.processingScope, a.processingScope)}
  ${described(processing.processingContext, a.processingContext)}
  ${described(processing.processingPurposes, a.processingPurposes)}

  <h2>${escapeHtml(consultation.heading)}</h2>
  ${described(consultation, a.consultation)}

  <h2>${escapeHtml(compliance.heading)}</h2>
  ${described(compliance, a.complianceProcedures)}

  <h2>${escapeHtml(r.heading)}</h2>
  <p class="guide">${escapeHtml(r.guidance)}</p>
  <table>
    <thead><tr>${head(r.description)}<th>${escapeHtml(r.likelihood.label)}${likelihoods}</th>${head(r.severity.label, printedChoices(r.severity.values))}${head(r.result.label, printedChoices(r.result.values))}</tr></thead>
    ${risks || blank(4)}
  </table>

  <h2>${escapeHtml(m.heading)}</h2>
  <p class="guide">${escapeHtml(m.guidance)}</p>
  <table>
    <thead><tr>${head(m.riskNature)}${head(m.measures)}${head(m.effect.label, printedChoices(m.effect.values))}${head(m.residualRisk.label, printedChoices(m.residualRisk.values))}${head(m.approved.label, printedChoices(m.approved.values))}</tr></thead>
    ${measures || blank(5)}
  </table>

  <h2>${escapeHtml(FORM.documentation.heading)}</h2>
  <table>
    <thead><tr>${head(c.item)}${head(c.name)}${head(c.job)}${head(c.date)}</tr></thead>
    ${signatureRows(a)}
  </table>
</td></tr></tbody>
<tfoot><tr><td><div class="foot"></div></td></tr></tfoot>
</table>
${[...secondRowLines(a), ...paperRowLines(a, names)]
  .map((l) => `<p class="office">${escapeHtml(l)}</p>`)
  .join('\n')}
</body>
</html>`;
}
