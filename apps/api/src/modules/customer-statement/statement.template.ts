import {
  documentPage,
  escapeHtml,
} from '../document-generation/document-html.util';
import { renderMechanismBlock } from '../customer-service/complaint-acknowledgement.template';
import type { SheetTable, StatementSheet } from './statement-sheet';

const CSS = `
  h2, h3 { break-after: avoid; }
  .summary, .one, .short { break-inside: avoid; }
  h2 { font-size: 1rem; margin: 1.5rem 0 0.5rem; }
  h3 { font-size: 0.875rem; margin: 1rem 0 0.125rem; }
  .office { margin: 0 0 1.25rem; }
  .office p, .who p { margin: 0 0 0.125rem; }
  .office-name { font-size: 1rem; }
  table { margin: 0.5rem 0 1rem; break-inside: auto; }
  tr { break-inside: avoid; }
  thead { display: table-header-group; }
  caption { text-align: start; font-size: 0.875rem; padding: 0.375rem 0; }
  td, th { font-size: 0.8125rem; padding: 0.375rem 0.3rem; }
  .figure { font-variant-numeric: tabular-nums; }
  .summary td, .one td { width: 40%; }
  .strong th, .strong td { background: #eef2f6; font-weight: 700; }
  .note { margin: 0 0 0.5rem; }
`;

/**
 * Nine columns do not fit a page in large type, so each line is a small table of its own: what the
 * figure is, and the figure. Nothing is left out and nothing is made smaller.
 */
function lineByLine(of: SheetTable): string {
  return of.rows
    .map(
      ([first, ...values]) => `<table class="one">
      <caption>${escapeHtml(`${of.heads[0]}: ${first}`)}</caption>
      <tbody>${values
        .map(
          (value, i) =>
            `<tr><th scope="row">${escapeHtml(of.heads[i + 1])}</th><td>${escapeHtml(value)}</td></tr>`,
        )
        .join('')}</tbody>
    </table>`,
    )
    .join('');
}

function table(of: SheetTable, large: boolean): string {
  const notes = of.notes
    .map((note) => `<p class="note">${escapeHtml(note)}</p>`)
    .join('');
  if (of.rows.length === 0) {
    return `<h3>${escapeHtml(of.caption)}</h3>${notes}`;
  }
  if (large)
    return `<h3>${escapeHtml(of.caption)}</h3>${lineByLine(of)}${notes}`;
  const cell = (value: string, i: number) =>
    i === 0
      ? `<th scope="row">${escapeHtml(value)}</th>`
      : `<td${of.figures[i] ? ' class="figure"' : ''}>${escapeHtml(value)}</td>`;
  // A short table is not parted from its caption by the end of a page.
  return `<table${of.rows.length <= 12 ? ' class="short"' : ''}>
      <caption>${escapeHtml(of.caption)}</caption>
      <thead><tr>${of.heads.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('')}</tr></thead>
      <tbody>${of.rows.map((row) => `<tr>${row.map(cell).join('')}</tr>`).join('')}</tbody>
    </table>${notes}`;
}

/** The paper, from the same sheet the customer's page draws. */
export function buildStatementHtml(sheet: StatementSheet): string {
  const body = `
    <div class="office">
      <p class="office-name">${escapeHtml(sheet.office.name)}</p>
      ${sheet.office.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
    </div>
    <h1>${escapeHtml(sheet.title)}</h1>
    <div class="who">
      ${[...sheet.customer, sheet.period, sheet.preparedOn]
        .map((line) => `<p>${escapeHtml(line)}</p>`)
        .join('')}
    </div>
    <h2>${escapeHtml(sheet.summary.heading)}</h2>
    ${sheet.summary.groups
      .map(
        (group) => `<table class="summary">
      <caption>${escapeHtml(group.caption)}</caption>
      <tbody>${group.lines
        .map(
          (line) =>
            `<tr${line.strong ? ' class="strong"' : ''}><th scope="row">${escapeHtml(line.label)}</th><td class="figure">${escapeHtml(line.value)}</td></tr>`,
        )
        .join('')}</tbody>
    </table>`,
      )
      .join('')}
    ${sheet.sections
      .map(
        (section) => `<h2>${escapeHtml(section.heading)}</h2>
    ${section.tables.length === 0 ? `<p>${escapeHtml(section.empty)}</p>` : section.tables.map((of) => table(of, sheet.largeType)).join('')}`,
      )
      .join('')}
    ${renderMechanismBlock(sheet.complaints)}`;
  return documentPage({
    language: sheet.language === 'ar' ? 'AR' : 'EN',
    title: `${sheet.title}: ${sheet.office.name}`,
    body,
    css: CSS,
    largeType: sheet.largeType,
  });
}
