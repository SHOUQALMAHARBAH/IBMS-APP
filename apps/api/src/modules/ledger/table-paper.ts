import {
  buildPlainWorkbook,
  XLSX_CONTENT_TYPE,
  type PlainCell,
} from '../../common/plain-workbook';
import { escapeHtml } from '../document-generation/document-html.util';
import type { PaperKind } from '../document-generation/paper-grades.config';
import type { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { officePaper } from '../finance/office-paper';

/** One statement as a table: the same rows in Excel and on paper. A `money` cell is a number in both. */
export type StatementCell = string | { money: string };
export interface StatementTable {
  name: string;
  header: readonly string[];
  rows: readonly {
    cells: readonly StatementCell[];
    /** A total, or an account that gathers others. */
    strong?: boolean;
    depth?: number;
  }[];
  widths?: readonly number[];
}
export interface StatementPaper {
  officeName: string;
  title: string;
  notes: readonly string[];
  tables: readonly StatementTable[];
}
export type FileFormat = 'xlsx' | 'pdf';

const CSS = `
  .lines { font-size: 10px; table-layout: auto; }
  .lines th, .lines td { padding: 4px 6px; }
  .lines tr { break-inside: avoid; }
  .lines .money { text-align: left; direction: ltr; white-space: nowrap; }
  .lines .strong { font-weight: 700; }
`;
/**
 * Beyond this many lines a statement is a book of an office's own accounts: the marks a screen reader follows
 * doubled the time it took and made it fourteen times larger. The Excel file carries the same rows.
 */
const LONG_STATEMENT = 1000;
const text = (c: StatementCell) => (typeof c === 'string' ? c : c.money);

export async function statementFile(
  paper: StatementPaper,
  format: FileFormat,
  pdf: PdfRendererService,
  kind: PaperKind,
): Promise<{ bytes: Buffer; contentType: string }> {
  if (format === 'xlsx') {
    const notes = [paper.officeName, paper.title, ...paper.notes];
    return {
      bytes: buildPlainWorkbook(
        paper.tables.map((t) => ({
          name: t.name,
          notes,
          header: t.header,
          widths: t.widths,
          rows: t.rows.map((r) =>
            r.cells.map((c): PlainCell =>
              typeof c === 'string' ? c : { number: c.money },
            ),
          ),
        })),
        kind,
      ),
      contentType: XLSX_CONTENT_TYPE,
    };
  }
  const section = () => `<section dir="rtl" lang="ar">
  <h1>${escapeHtml(paper.officeName)}</h1>
  <p class="meta">${escapeHtml(paper.title)}</p>
  ${paper.notes.map((n) => `<p class="meta">${escapeHtml(n)}</p>`).join('')}
  ${paper.tables
    .map(
      (t) => `<h2>${escapeHtml(t.name)}</h2>
  <table class="lines"><thead><tr>${t.header.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${t.rows
    .map(
      (r) =>
        `<tr>${r.cells
          .map(
            (c, i) =>
              `<td class="${[typeof c === 'string' ? '' : 'money', r.strong ? 'strong' : ''].join(' ').trim()}"${
                i === 1 && r.depth
                  ? ` style="padding-inline-start:${6 + r.depth * 12}px"`
                  : ''
              }>${escapeHtml(text(c))}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>`,
    )
    .join('')}
</section>`;
  return {
    bytes: await pdf.renderHtmlToPdf(officePaper(section, 'AR', CSS), kind, {
      tagged:
        paper.tables.reduce((n, t) => n + t.rows.length, 0) <= LONG_STATEMENT,
    }),
    contentType: 'application/pdf',
  };
}
