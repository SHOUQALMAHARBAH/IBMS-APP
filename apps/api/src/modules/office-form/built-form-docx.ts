import { writeZip } from '../insurer/word-form/word-form-writer';
import type { OfficeFormItemKind, OfficeFormFieldType } from '@ibms/db';

/** A form written by hand on the screen has no paper of its own: this is the one it prints on. */
export interface BuiltForm {
  title: string;
  subtitle: string | null;
  headerText: string | null;
  footerText: string | null;
  letterhead: readonly string[];
  items: readonly {
    key: string;
    kind: OfficeFormItemKind;
    label: string;
    hint: string | null;
    dataType: OfficeFormFieldType | null;
    options: readonly string[];
    groupKey: string | null;
  }[];
  /** key → what is written in it. For boxes, the chosen ones. */
  values: ReadonlyMap<string, string | string[]>;
  /** key of a table → its lines, in the order of its columns. */
  rows: ReadonlyMap<string, string[][]>;
}

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
/** Lines left to write on by hand in a table nobody filled. */
export const EMPTY_LINES = 4;

const escape = (s: string) =>
  s
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;');

const run = (text: string, look = '') =>
  text
    .split('\n')
    .map(
      (line, i) =>
        `<w:r><w:rPr>${look}${/[\u0600-\u06FF]/u.test(line) ? '<w:rtl/>' : ''}</w:rPr>${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${escape(line)}</w:t></w:r>`,
    )
    .join('');

const para = (text: string, look = '', block = '') =>
  `<w:p><w:pPr><w:bidi/>${block}</w:pPr>${run(text, look)}</w:p>`;

const cell = (content: string, width: number, shade = '') =>
  `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${shade}"/>` : ''}</w:tcPr>${content}</w:tc>`;

const BORDERS = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
  .map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="B8C0CC"/>`)
  .join('');
const WIDTH = 9600;

const table = (rows: string[], columns: number[]) =>
  `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="${WIDTH}" w:type="dxa"/><w:tblBorders>${BORDERS}</w:tblBorders></w:tblPr><w:tblGrid>${columns.map((c) => `<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>${rows.map((r) => `<w:tr>${r}</w:tr>`).join('')}</w:tbl>`;

const boxed = (options: readonly string[], chosen: string | string[]) =>
  options
    .map((o) => `${[chosen].flat().includes(o) ? '☒' : '☐'} ${o}`)
    .join('    ');

export function builtFormDocx(form: BuiltForm): Buffer {
  const body: string[] = [
    para(
      form.title,
      '<w:b/><w:bCs/><w:sz w:val="32"/><w:szCs w:val="32"/>',
      '<w:jc w:val="center"/>',
    ),
    ...(form.subtitle
      ? [para(form.subtitle, '', '<w:jc w:val="center"/>')]
      : []),
  ];
  let pairs: string[] = [];
  const close = () => {
    if (pairs.length > 0) body.push(table(pairs, [3600, 6000]), para(''));
    pairs = [];
  };
  for (const item of form.items) {
    if (item.kind === 'FIELD') {
      if (item.groupKey !== null) continue;
      const value = form.values.get(item.key) ?? '';
      const text =
        item.dataType === 'TICK'
          ? value === 'true'
            ? '☒'
            : '☐'
          : item.options.length > 0
            ? boxed(item.options, value)
            : [value].flat().join('، ');
      pairs.push(
        cell(
          para(item.label) +
            (item.hint
              ? para(item.hint, '<w:sz w:val="18"/><w:szCs w:val="18"/>')
              : ''),
          3600,
          'F3F5F8',
        ) + cell(para(text), 6000),
      );
      continue;
    }
    if (item.kind === 'SIGNATURE') {
      pairs.push(
        cell(para(item.label), 3600, 'F3F5F8') + cell(para('\n'), 6000),
      );
      continue;
    }
    close();
    if (item.kind === 'SECTION')
      body.push(
        para(
          item.label,
          '<w:b/><w:bCs/>',
          '<w:keepNext/><w:shd w:val="clear" w:color="auto" w:fill="E3E9F2"/><w:outlineLvl w:val="0"/>',
        ),
      );
    else if (item.kind === 'GROUP') {
      const columns = form.items.filter((c) => c.groupKey === item.key);
      if (columns.length === 0) continue;
      const width = Math.floor(WIDTH / columns.length);
      const lines = form.rows.get(item.key) ?? [];
      body.push(
        table(
          [
            columns
              .map((c) =>
                cell(para(c.label, '<w:b/><w:bCs/>'), width, 'F3F5F8'),
              )
              .join(''),
            ...Array.from(
              { length: Math.max(EMPTY_LINES, lines.length) },
              (_, i) =>
                columns
                  .map((_c, at) => cell(para(lines[i]?.[at] ?? ''), width))
                  .join(''),
            ),
          ],
          columns.map(() => width),
        ),
        para(''),
      );
    } else if (item.kind === 'ATTACHMENT') body.push(para(`☐ ${item.label}`));
    else body.push(para(item.label));
  }
  close();
  const margin = (kind: 'hdr' | 'ftr', lines: string[]) =>
    `${HEAD}<w:${kind} ${NS}>${lines.map((l) => para(l)).join('') || para('')}</w:${kind}>`;
  const files: [string, string][] = [
    [
      '[Content_Types].xml',
      `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`,
    ],
    [
      '_rels/.rels',
      `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    ],
    [
      'word/_rels/document.xml.rels',
      `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`,
    ],
    [
      'word/document.xml',
      `${HEAD}<w:document ${NS}><w:body>${body.join('')}<w:sectPr><w:headerReference w:type="default" r:id="rId1"/><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`,
    ],
    [
      'word/header1.xml',
      margin('hdr', [
        ...form.letterhead,
        ...(form.headerText ? [form.headerText] : []),
      ]),
    ],
    [
      'word/footer1.xml',
      margin('ftr', form.footerText ? [form.footerText] : []),
    ],
  ];
  return writeZip(
    new Map(files.map(([name, xml]) => [name, Buffer.from(xml, 'utf8')])),
  );
}
