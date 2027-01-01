import {
  gradeLine,
  type PaperKind,
} from '../modules/document-generation/paper-grades.config';
import { writeZip } from '../modules/insurer/word-form/word-form-writer';

/**
 * A plain Excel file: named sheets of text and numbers, right to left, a bold first row.
 *
 * This repository's own writer, like the import template's — no spreadsheet library, no macro,
 * no formula, no outside link. A cell is either TEXT (written as an inline string, so a value
 * that starts with `=` or `+` is never read as a formula) or a NUMBER the reader can add up.
 */

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE_REL =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const SHEET_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

export const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export type PlainCell = string | { number: string };

export interface PlainSheet {
  /** At most 31 characters, none of `[]:*?/\` — Excel's own rule; trimmed here. */
  name: string;
  /** Lines written above the table, one per row, in bold. */
  notes?: readonly string[];
  header: readonly string[];
  rows: readonly (readonly PlainCell[])[];
  widths?: readonly number[];
}

const ESCAPED: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

function xmlText(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    const allowed =
      code === 9 ||
      code === 10 ||
      code === 13 ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd) ||
      code >= 0x10000;
    if (allowed) out += ESCAPED[ch] ?? ch;
  }
  return out;
}

function columnLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rest = (n - 1) % 26;
    out = String.fromCharCode(65 + rest) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

const NUMBER_SHAPE = /^-?\d+(\.\d+)?$/;

function rowXml(line: number, cells: readonly PlainCell[], style: number) {
  const body = cells
    .map((cell, i) => {
      const at = `${columnLetters(i)}${line}`;
      if (typeof cell !== 'string') {
        // A number that is not one is written as text rather than as a broken cell.
        return NUMBER_SHAPE.test(cell.number)
          ? `<c r="${at}" s="${style === 1 ? 1 : 2}"><v>${cell.number}</v></c>`
          : `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlText(cell.number)}</t></is></c>`;
      }
      return cell === ''
        ? `<c r="${at}" s="${style}"/>`
        : `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlText(cell)}</t></is></c>`;
    })
    .join('');
  return `<row r="${line}">${body}</row>`;
}

const STYLES = `${HEAD}<styleSheet xmlns="${MAIN}">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.000"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3">
<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function sheetName(name: string, taken: Set<string>): string {
  const clean =
    name
      .replace(/[[\]:*?/\\]/g, ' ')
      .trim()
      .slice(0, 31) || 'ورقة';
  let candidate = clean;
  let n = 2;
  while (taken.has(candidate)) {
    const suffix = ` ${n}`;
    candidate = clean.slice(0, 31 - suffix.length) + suffix;
    n += 1;
  }
  taken.add(candidate);
  return candidate;
}

/** The line under every printed page of a sheet. */
export const gradeFooterXml = (kind: PaperKind): string =>
  `<headerFooter><oddFooter>&amp;C${xmlText(gradeLine(kind))}</oddFooter></headerFooter>`;

/** Every sheet says its grade where it is printed, and above the table where it has lines there. */
export function buildPlainWorkbook(
  sheets: readonly PlainSheet[],
  kind: PaperKind,
): Buffer {
  const grade = gradeLine(kind);
  const taken = new Set<string>();
  const built = sheets.map((sheet) => {
    const lines: string[] = [];
    let line = 1;
    const notes = sheet.notes?.length ? [...sheet.notes, grade] : [];
    for (const note of notes) {
      lines.push(rowXml(line, [note], 1));
      line += 1;
    }
    if (notes.length > 0) line += 1;
    lines.push(rowXml(line, sheet.header, 1));
    for (const row of sheet.rows) {
      line += 1;
      lines.push(rowXml(line, row, 0));
    }
    const cols = sheet.header
      .map((heading, i) => {
        const width = sheet.widths?.[i] ?? Math.max(14, heading.length + 6);
        return `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`;
      })
      .join('');
    return {
      name: sheetName(sheet.name, taken),
      xml: `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${cols}</cols><sheetData>${lines.join('')}</sheetData>${gradeFooterXml(kind)}</worksheet>`,
    };
  });

  const parts = new Map<string, Buffer>();
  const put = (name: string, text: string) =>
    parts.set(name, Buffer.from(text, 'utf8'));
  put(
    '[Content_Types].xml',
    `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${SHEET_TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${SHEET_TYPE}.styles+xml"/>${built
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${SHEET_TYPE}.worksheet+xml"/>`,
      )
      .join('')}</Types>`,
  );
  put(
    '_rels/.rels',
    `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  put(
    'xl/workbook.xml',
    `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE_REL}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${built
      .map(
        (s, i) =>
          `<sheet name="${xmlText(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
      )
      .join('')}</sheets></workbook>`,
  );
  put(
    'xl/_rels/workbook.xml.rels',
    `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${built
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="${OFFICE_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
      )
      .join(
        '',
      )}<Relationship Id="rId${built.length + 1}" Type="${OFFICE_REL}/styles" Target="styles.xml"/></Relationships>`,
  );
  put('xl/styles.xml', STYLES);
  built.forEach((s, i) => put(`xl/worksheets/sheet${i + 1}.xml`, s.xml));
  return writeZip(parts);
}
