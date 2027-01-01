import type { ImportSheet } from '@ibms/db';
import { gradeFooterXml } from '../../../common/plain-workbook';
import { writeZip } from '../../insurer/word-form/word-form-writer';
import {
  EXAMPLE_PREFIX,
  headingOf,
  IMPORT_MAX_ROWS,
  IMPORT_SHEETS,
  INSTRUCTIONS,
  INSTRUCTIONS_SHEET,
  LISTS_SHEET,
  NEED_WORDS,
  REASON_HEADING,
  REFERENCE_HEADING,
  type ImportColumn,
  type ImportListName,
  type ImportLists,
} from './import-template.config';

/**
 * Writes the template, and the file of refused rows, as an `.xlsx` — by hand, over this repository's
 * own zip writer. No spreadsheet library: the file is a handful of plain sheets, and a dependency on
 * the path customer records travel is a bigger thing to own than this page of XML.
 *
 * ⛔ EVERY VALUE IS WRITTEN AS TEXT, NEVER AS A FORMULA: a refused cell holding `=…` goes back to the
 * office as the characters it was, and Excel does not run it.
 */
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE_REL =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const SHEET_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Indexes into `cellXfs` below. */
const PLAIN = 0;
const HEADER = 1;
const TEXT = 2;
const DATE = 3;
const EXAMPLE = 4;
const WRAP = 5;
const TITLE = 6;
const REASON = 7;

const ESCAPED: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

/** What XML 1.0 cannot carry at all is dropped rather than written as a broken file. */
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

export function columnLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rest = (n - 1) % 26;
    out = String.fromCharCode(65 + rest) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

interface Cell {
  value: string;
  style: number;
}

function rowXml(line: number, cells: readonly Cell[], height?: number): string {
  const body = cells
    .map(({ value, style }, i) => {
      const at = `${columnLetters(i)}${line}`;
      return value === ''
        ? `<c r="${at}" s="${style}"/>`
        : `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
    })
    .join('');
  const size = height ? ` ht="${height}" customHeight="1"` : '';
  return `<row r="${line}"${size}>${body}</row>`;
}

const FONT = '<name val="Arial"/></font>';
const XF = 'borderId="0" xfId="0"';
const TOP_WRAP = '<alignment vertical="top" wrapText="1"/></xf>';
const STYLES = `${HEAD}<styleSheet xmlns="${MAIN}">
<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts>
<fonts count="4"><font><sz val="11"/>${FONT}<font><b/><sz val="11"/><color rgb="FFFFFFFF"/>${FONT}<font><i/><sz val="11"/><color rgb="FF5B6B7E"/>${FONT}<font><b/><sz val="13"/><color rgb="FF1A3E66"/>${FONT}</fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1A3E66"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8F1F9"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" ${XF}/>
<xf numFmtId="0" fontId="1" fillId="2" ${XF} applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" ${XF} applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" ${XF} applyNumberFormat="1"/>
<xf numFmtId="49" fontId="2" fillId="3" ${XF} applyNumberFormat="1" applyFont="1" applyFill="1"/>
<xf numFmtId="49" fontId="0" fillId="0" ${XF} applyNumberFormat="1" applyAlignment="1">${TOP_WRAP}
<xf numFmtId="0" fontId="3" fillId="0" ${XF} applyFont="1"/>
<xf numFmtId="49" fontId="0" fillId="3" ${XF} applyNumberFormat="1" applyFill="1" applyAlignment="1">${TOP_WRAP}
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function colXml(index: number, width: number, style = PLAIN): string {
  return `<col min="${index + 1}" max="${index + 1}" width="${width}" style="${style}" customWidth="1"/>`;
}

function widthOf(column: ImportColumn): number {
  const longest = Math.max(headingOf(column).length, column.example.length);
  return Math.min(38, Math.max(14, longest + 4));
}

function listName(list: ImportListName): string {
  return `list_${list}`;
}

/** A pick-list under every list column, and the column's own explanation when a cell is chosen. */
function validations(columns: readonly ImportColumn[]): string {
  const rules = columns.map((column, i) => {
    const at = columnLetters(i);
    const range = `${at}2:${at}${IMPORT_MAX_ROWS + 1}`;
    // Excel takes at most 32 characters in a title and 255 in the text.
    const title = xmlText(column.ar.slice(0, 32));
    const prompt = `allowBlank="1" showInputMessage="1" promptTitle="${title}" prompt="${xmlText(column.help.slice(0, 250))}" sqref="${range}"`;
    if (!column.list) return `<dataValidation ${prompt}/>`;
    // The employee may also be named by e-mail, so that list offers and does not refuse.
    const refuse =
      column.list === 'employees'
        ? ''
        : ` showErrorMessage="1" errorTitle="${title}" error="اختر قيمة من القائمة."`;
    return `<dataValidation type="list"${refuse} ${prompt}><formula1>${listName(column.list)}</formula1></dataValidation>`;
  });
  return `<dataValidations count="${rules.length}">${rules.join('')}</dataValidations>`;
}

function sheetXml(input: {
  cols: readonly string[];
  rows: readonly string[];
  frozen?: boolean;
  tail?: string;
}): string {
  const pane = input.frozen
    ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
    : '';
  return `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${input.cols.join('')}</cols><sheetData>${input.rows.join('')}</sheetData>${input.tail ?? ''}</worksheet>`;
}

export interface RowForFile {
  sheet: ImportSheet;
  values: Readonly<Record<string, string>>;
  /** Why it was refused and which refused row it is: only on the file that goes back to be corrected. */
  refused?: { reason: string; reference: string };
}

/** A list column with no fixed example shows the office's own first choice. */
function exampleOf(column: ImportColumn, lists: ImportLists): string {
  if (column.example !== '' || !column.list) return column.example;
  return lists[column.list][0]?.ar ?? '';
}

/**
 * The template when `rows` is absent; the same template holding those rows, each refused one with
 * its reason, when they are given.
 */
export function buildImportWorkbook(
  lists: ImportLists,
  rows?: readonly RowForFile[],
): Buffer {
  const withReasons = rows?.some((r) => r.refused) ?? false;
  const sheets: { name: string; hidden?: boolean; xml: string }[] = [];

  for (const { sheet, ar, columns } of IMPORT_SHEETS) {
    const header: Cell[] = columns.map((c) => ({
      value: headingOf(c),
      style: HEADER,
    }));
    const cols = columns.map((c, i) =>
      colXml(i, widthOf(c), c.kind === 'date' ? DATE : TEXT),
    );
    let body: string[];
    if (withReasons) {
      header.push(
        { value: REASON_HEADING, style: HEADER },
        { value: REFERENCE_HEADING, style: HEADER },
      );
      const hidden = columns.length + 2;
      cols.push(
        colXml(columns.length, 60, REASON),
        `<col min="${hidden}" max="${hidden}" width="14" hidden="1" customWidth="1"/>`,
      );
    }
    if (rows) {
      body = rows
        .filter((r) => r.sheet === sheet)
        .map((r, i) =>
          rowXml(i + 2, [
            ...columns.map((c) => ({
              value: r.values[c.field] ?? '',
              style: TEXT,
            })),
            ...(withReasons
              ? [
                  { value: r.refused?.reason ?? '', style: REASON },
                  { value: r.refused?.reference ?? '', style: TEXT },
                ]
              : []),
          ]),
        );
    } else {
      body = [
        rowXml(
          2,
          columns.map((c, i) => ({
            value:
              i === 0 ? `${EXAMPLE_PREFIX} ${c.example}` : exampleOf(c, lists),
            style: EXAMPLE,
          })),
        ),
      ];
    }
    sheets.push({
      name: ar,
      xml: sheetXml({
        cols,
        rows: [rowXml(1, header, 34), ...body],
        frozen: true,
        tail: validations(columns),
      }),
    });
  }

  sheets.push({ name: INSTRUCTIONS_SHEET, xml: instructionsXml() });

  const names = Object.keys(lists) as ImportListName[];
  const tallest = Math.max(1, ...names.map((n) => lists[n].length));
  sheets.push({
    name: LISTS_SHEET,
    hidden: true,
    xml: sheetXml({
      cols: names.map((_, i) => colXml(i, 30, TEXT)),
      rows: Array.from({ length: tallest }, (_, line) =>
        rowXml(
          line + 1,
          names.map((n) => ({ value: lists[n][line]?.ar ?? '', style: TEXT })),
        ),
      ),
    }),
  });
  const definedNames = names
    .map((n, i) => {
      const at = `$${columnLetters(i)}$`;
      return `<definedName name="${listName(n)}">'${LISTS_SHEET}'!${at}1:${at}${Math.max(1, lists[n].length)}</definedName>`;
    })
    .join('');

  const parts = new Map<string, Buffer>();
  const put = (name: string, text: string) =>
    parts.set(name, Buffer.from(text, 'utf8'));

  put(
    '[Content_Types].xml',
    `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${SHEET_TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${SHEET_TYPE}.styles+xml"/>${sheets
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
    `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE_REL}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets
      .map(
        (s, i) =>
          `<sheet name="${xmlText(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`,
      )
      .join(
        '',
      )}</sheets><definedNames>${definedNames}</definedNames></workbook>`,
  );
  put(
    'xl/_rels/workbook.xml.rels',
    `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${sheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="${OFFICE_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
      )
      .join(
        '',
      )}<Relationship Id="rId${sheets.length + 1}" Type="${OFFICE_REL}/styles" Target="styles.xml"/></Relationships>`,
  );
  put('xl/styles.xml', STYLES);
  const footer = gradeFooterXml(
    rows ? 'IMPORT_ROWS_REFUSED' : 'IMPORT_TEMPLATE',
  );
  sheets.forEach((s, i) =>
    put(
      `xl/worksheets/sheet${i + 1}.xml`,
      s.xml.replace('</worksheet>', `${footer}</worksheet>`),
    ),
  );
  return writeZip(parts);
}

function instructionsXml(): string {
  const rows = [
    rowXml(1, [{ value: 'كيف تملأ هذا الملف', style: TITLE }], 24),
    ...INSTRUCTIONS.map((value, i) => rowXml(i + 2, [{ value, style: PLAIN }])),
  ];
  let line = INSTRUCTIONS.length + 3;
  rows.push(
    rowXml(
      line,
      ['الورقة', 'العمود', 'ما هو', 'مثال', 'هل يلزم'].map((value) => ({
        value,
        style: HEADER,
      })),
      28,
    ),
  );
  for (const { ar, columns } of IMPORT_SHEETS) {
    for (const column of columns) {
      line += 1;
      const example =
        column.example === '' && column.list ? 'من القائمة' : column.example;
      rows.push(
        rowXml(
          line,
          [ar, column.ar, column.help, example, NEED_WORDS[column.need]].map(
            (value) => ({ value, style: WRAP }),
          ),
        ),
      );
    }
  }
  return sheetXml({
    cols: [18, 28, 52, 34, 46].map((w, i) => colXml(i, w)),
    rows,
  });
}
