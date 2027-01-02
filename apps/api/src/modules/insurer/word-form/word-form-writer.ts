/*
 * MODULE 6 ITEM 5 (owner decision 204 ruling 2) — «the answers are written into the insurer's own
 * Word file when one was uploaded».
 *
 * ## WHAT THIS CAN AND CANNOT DO, STATED RATHER THAN IMPLIED
 *
 * The reader proposes fields; it never stored WHERE each one sits, and the forms uploaded in
 * module 5 have no position on record. So an answer is placed by finding its field's LABEL in
 * the document again, in the three shapes the reader recognises:
 *
 *   a table  — the cell that holds the label, and the EMPTY cell after it;
 *   a blank  — the label, and the run of underscores or dots after it in the same paragraph;
 *   a box    — the label, and the box glyph that stands before the chosen option.
 *
 * ⛔ An answer whose place is not found is NEVER dropped. It goes into a table at the end of the
 * document, headed in Arabic, and the caller is told how many went where — the screen says so.
 * A label the reviewer renamed in the builder no longer matches the file and lands there.
 *
 * Nothing here fetches, runs or follows anything: the file is re-inspected by the same function
 * that accepted it at upload, the tree is edited in memory, and the other parts are copied as
 * they are.
 */
import { crc32, deflateRawSync } from 'node:zlib';
import {
  asLabel,
  BLANK_RUN,
  CHECKBOX_GLYPHS,
  inspectWordForm,
} from './word-form-reader';
import { localName, parseXml, type XmlElement, type XmlNode } from './word-xml';

// --------------------------------------------------------------------------------------------
// A zip writer: local headers, deflate, one central directory. No zip64, no encryption — a form
// is at most 2 MiB and a few dozen parts.
// --------------------------------------------------------------------------------------------
export function writeZip(parts: ReadonlyMap<string, Buffer>): Buffer {
  const chunks: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, bytes] of parts) {
    const nameBytes = Buffer.from(name, 'utf8');
    const packed = deflateRawSync(bytes);
    const sum = crc32(bytes) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // names are UTF-8
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt32LE(0x00210000, 10); // 1980-01-01 00:00 — a fixed stamp, so output is stable
    local.writeUInt32LE(sum, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    chunks.push(local, nameBytes, packed);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(0x00210000, 12);
    central.writeUInt32LE(sum, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(bytes.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    directory.push(central, nameBytes);
    offset += local.length + nameBytes.length + packed.length;
  }
  const directoryBytes = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(parts.size, 8);
  end.writeUInt16LE(parts.size, 10);
  end.writeUInt32LE(directoryBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directoryBytes, end]);
}

// --------------------------------------------------------------------------------------------
// XML out. Iterative, because a hostile depth must not become a stack overflow here either.
// --------------------------------------------------------------------------------------------
function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttribute(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;');
}

export function serializeXml(root: XmlElement): string {
  const out: string[] = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',
  ];
  const stack: (XmlNode | { close: string })[] = [root];
  while (stack.length > 0) {
    const node = stack.pop() as XmlNode | { close: string };
    if (typeof node === 'string') {
      out.push(escapeText(node));
    } else if ('close' in node) {
      out.push(`</${node.close}>`);
    } else {
      let open = `<${node.name}`;
      for (const [key, value] of Object.entries(node.attributes)) {
        open += ` ${key}="${escapeAttribute(value)}"`;
      }
      if (node.children.length === 0) {
        out.push(`${open}/>`);
      } else {
        out.push(`${open}>`);
        stack.push({ close: node.name });
        for (let i = node.children.length - 1; i >= 0; i -= 1) {
          stack.push(node.children[i]);
        }
      }
    }
  }
  return out.join('');
}

// --------------------------------------------------------------------------------------------
// Finding the place of an answer.
// --------------------------------------------------------------------------------------------
function descendants(parent: XmlElement, wanted: string): XmlElement[] {
  const found: XmlElement[] = [];
  const stack: XmlElement[] = [parent];
  while (stack.length > 0) {
    const element = stack.pop() as XmlElement;
    for (let i = element.children.length - 1; i >= 0; i -= 1) {
      const child = element.children[i];
      if (typeof child !== 'string') stack.push(child);
    }
    if (element !== parent && localName(element.name) === wanted) {
      found.push(element);
    }
  }
  return found;
}

export function textNodes(parent: XmlElement): XmlElement[] {
  return descendants(parent, 't');
}

export function textOfNode(node: XmlElement): string {
  return node.children
    .filter((c): c is string => typeof c === 'string')
    .join('');
}

function setText(node: XmlElement, value: string): void {
  node.children = [value];
  node.attributes['xml:space'] = 'preserve';
}

function textOf(parent: XmlElement): string {
  return textNodes(parent).map(textOfNode).join('');
}

function run(value: string): XmlElement {
  return {
    name: 'w:r',
    attributes: {},
    children: [
      {
        name: 'w:t',
        attributes: { 'xml:space': 'preserve' },
        children: [value],
      },
    ],
  };
}

export function paragraph(value: string, rightToLeft = true): XmlElement {
  const properties: XmlElement = {
    name: 'w:pPr',
    attributes: {},
    children: rightToLeft
      ? [{ name: 'w:bidi', attributes: {}, children: [] }]
      : [],
  };
  return { name: 'w:p', attributes: {}, children: [properties, run(value)] };
}

export function childElements(
  parent: XmlElement,
  wanted: string,
): XmlElement[] {
  return parent.children.filter(
    (c): c is XmlElement =>
      typeof c !== 'string' && localName(c.name) === wanted,
  );
}

function placeInTable(body: XmlElement, label: string, value: string): boolean {
  for (const row of descendants(body, 'tr')) {
    const cells = childElements(row, 'tc');
    for (let i = 0; i + 1 < cells.length; i += 1) {
      if (asLabel(textOf(cells[i])) !== label) continue;
      const target = cells[i + 1];
      if (textOf(target).trim() !== '') continue;
      const first = childElements(target, 'p')[0];
      if (first) first.children.push(run(value));
      else target.children.push(paragraph(value));
      return true;
    }
  }
  return false;
}

/** A heading row: the label is a column's title, and the first empty cell UNDER it takes the answer. */
function placeUnderHeading(
  body: XmlElement,
  label: string,
  value: string,
): boolean {
  for (const table of descendants(body, 'tbl')) {
    const rows = childElements(table, 'tr');
    for (let r = 0; r + 1 < rows.length; r += 1) {
      const heads = childElements(rows[r], 'tc');
      const column = heads.findIndex((c) => asLabel(textOf(c)) === label);
      if (column < 0) continue;
      for (let below = r + 1; below < rows.length; below += 1) {
        const target = childElements(rows[below], 'tc')[column];
        if (!target || textOf(target).trim() !== '') continue;
        const first = childElements(target, 'p')[0];
        if (first) first.children.push(run(value));
        else target.children.push(paragraph(value));
        return true;
      }
    }
  }
  return false;
}

/** A blank drawn as an UNDERLINED run of spaces: the first such run after the label, same paragraph. */
function placeInUnderlinedRun(
  body: XmlElement,
  label: string,
  value: string,
): boolean {
  for (const p of descendants(body, 'p')) {
    let seen = '';
    let passed = false;
    for (const r of descendants(p, 'r')) {
      const nodes = textNodes(r);
      const text = nodes.map(textOfNode).join('');
      if (passed && nodes.length > 0 && text.trim() === '') {
        const properties = childElements(r, 'rPr')[0];
        const underlined =
          properties !== undefined &&
          childElements(properties, 'u').some(
            (u) => (u.attributes['w:val'] ?? 'single') !== 'none',
          );
        if (underlined) {
          setText(nodes[0], ` ${value} `);
          for (const extra of nodes.slice(1)) setText(extra, '');
          return true;
        }
      }
      seen += text;
      if (!passed && seen.includes(label)) passed = true;
    }
  }
  return false;
}

/** Replace `[from, to)` of a paragraph's joined text, across however many `w:t` it spans. */
function replaceRange(
  nodes: XmlElement[],
  from: number,
  to: number,
  value: string,
): void {
  let at = 0;
  let written = false;
  for (const node of nodes) {
    const text = textOfNode(node);
    const start = at;
    const end = at + text.length;
    at = end;
    if (end <= from || start >= to) continue;
    const head = text.slice(0, Math.max(0, from - start));
    const tail = text.slice(Math.min(text.length, to - start));
    setText(node, written ? head + tail : head + value + tail);
    written = true;
  }
}

function placeInBlank(body: XmlElement, label: string, value: string): boolean {
  const paragraphs = descendants(body, 'p');
  for (let index = 0; index < paragraphs.length; index += 1) {
    const nodes = textNodes(paragraphs[index]);
    if (nodes.length === 0) continue;
    const text = nodes.map(textOfNode).join('');
    const at = text.indexOf(label);
    if (at < 0) continue;
    const rest = text.slice(at + label.length);
    const blank = BLANK_RUN.exec(rest);
    if (blank) {
      const from = at + label.length + blank.index;
      replaceRange(nodes, from, from + blank[0].length, ` ${value} `);
      return true;
    }
    // «طبيعة الأعمال:» on one line and the blank alone on the NEXT line.
    const next = paragraphs[index + 1];
    if (next === undefined) continue;
    const nextNodes = textNodes(next);
    const nextText = nextNodes.map(textOfNode).join('');
    const whole = BLANK_RUN.exec(nextText);
    if (whole && nextText.replace(BLANK_RUN, '').trim() === '') {
      replaceRange(
        nextNodes,
        whole.index,
        whole.index + whole[0].length,
        value,
      );
      return true;
    }
  }
  return false;
}

const BOX = new RegExp(`[${CHECKBOX_GLYPHS}]`, 'u');
const TICKED = '☒';
/** How many paragraphs after a question its choices may sit in. */
const CHOICES_WITHIN = 12;

function tickBefore(nodes: XmlElement[], option: string): boolean {
  const text = nodes.map(textOfNode).join('');
  let search = 0;
  while (search <= text.length) {
    const at = text.indexOf(option, search);
    if (at < 0) return false;
    // The box is the last glyph before the option, with only spaces between them.
    let back = at - 1;
    while (back >= 0 && (text[back] === ' ' || text[back] === '\u00a0'))
      back -= 1;
    if (back >= 0 && BOX.test(text[back])) {
      replaceRange(nodes, back, back + 1, TICKED);
      return true;
    }
    search = at + option.length;
  }
  return false;
}

function placeInBoxes(
  body: XmlElement,
  label: string,
  options: readonly string[],
): boolean {
  const paragraphs = descendants(body, 'p');
  for (let i = 0; i < paragraphs.length; i += 1) {
    if (!textOf(paragraphs[i]).includes(label)) continue;
    let placed = false;
    for (const option of options) {
      for (
        let j = i;
        j < paragraphs.length && j <= i + CHOICES_WITHIN;
        j += 1
      ) {
        if (tickBefore(textNodes(paragraphs[j]), option)) {
          placed = true;
          break;
        }
      }
    }
    if (placed) return true;
  }
  return false;
}

function placeText(body: XmlElement, label: string, value: string): boolean {
  return (
    placeInTable(body, label, value) ||
    placeInBlank(body, label, value) ||
    placeInUnderlinedRun(body, label, value) ||
    placeUnderHeading(body, label, value)
  );
}

export interface FormAnswerToWrite {
  label: string;
  dataType: 'TEXT' | 'NUMBER' | 'DATE' | 'ENUM' | 'BOOLEAN';
  /** As typed. For BOOLEAN: 'true' or 'false'. */
  value: string;
}

export interface FilledWordForm {
  file: Buffer;
  /** Answers written at their own place in the form. */
  placed: number;
  /** Answers whose place was not found, written in the table at the end. */
  appended: number;
}

export const UNPLACED_ANSWERS_HEADING =
  'إجابات لم نجد موضعها في النموذج، فكُتبت هنا';

function cell(value: string): XmlElement {
  return { name: 'w:tc', attributes: {}, children: [paragraph(value)] };
}

/** Titles over the columns, where the table has them: they read as titles and are repeated on every page. */
const titleRow = (titles: readonly string[]): XmlElement => ({
  name: 'w:tr',
  attributes: {},
  children: [
    {
      name: 'w:trPr',
      attributes: {},
      children: [{ name: 'w:tblHeader', attributes: {}, children: [] }],
    },
    ...titles.map((title) => {
      const made = cell(title);
      made.children.unshift({
        name: 'w:tcPr',
        attributes: {},
        children: [
          {
            name: 'w:shd',
            attributes: { 'w:val': 'clear', 'w:fill': 'F3F5F8' },
            children: [],
          },
        ],
      });
      return made;
    }),
  ],
});

export function answersTable(
  rows: readonly (readonly string[])[],
  titles: readonly string[] = [],
): XmlElement {
  const border = (name: string): XmlElement => ({
    name,
    attributes: {
      'w:val': 'single',
      'w:sz': '4',
      'w:space': '0',
      'w:color': '000000',
    },
    children: [],
  });
  return {
    name: 'w:tbl',
    attributes: {},
    children: [
      {
        name: 'w:tblPr',
        attributes: {},
        children: [
          { name: 'w:bidiVisual', attributes: {}, children: [] },
          {
            name: 'w:tblW',
            attributes: { 'w:w': '5000', 'w:type': 'pct' },
            children: [],
          },
          {
            name: 'w:tblBorders',
            attributes: {},
            children: [
              'w:top',
              'w:left',
              'w:bottom',
              'w:right',
              'w:insideH',
              'w:insideV',
            ].map(border),
          },
        ],
      },
      ...(titles.length > 0 ? [titleRow(titles)] : []),
      ...rows.map((values): XmlElement => ({
        name: 'w:tr',
        attributes: {},
        children: values.map(cell),
      })),
    ],
  };
}

export function appendToBody(body: XmlElement, blocks: XmlElement[]): void {
  // The section properties, when present, must stay the body's last child.
  const last = body.children[body.children.length - 1];
  const hasSection =
    last !== undefined &&
    typeof last !== 'string' &&
    localName(last.name) === 'sectPr';
  if (hasSection) body.children.splice(body.children.length - 1, 0, ...blocks);
  else body.children.push(...blocks);
}

const YES_WORDS = ['نعم', 'Yes', 'yes', 'يوجد'];
const NO_WORDS = ['لا', 'No', 'no', 'لا يوجد'];

export function fillWordForm(
  file: Buffer,
  answers: readonly FormAnswerToWrite[],
): FilledWordForm {
  const parts = inspectWordForm(file);
  const source = parts.get('word/document.xml') as Buffer;
  const document = parseXml(source.toString('utf8'));
  const body = childElements(document, 'body')[0];
  let placed = 0;
  const unplaced: [string, string][] = [];
  for (const answer of answers) {
    const label = asLabel(answer.label);
    const value = answer.value.trim();
    if (label === '' || value === '') continue;
    let done = false;
    if (answer.dataType === 'BOOLEAN') {
      const yes = value === 'true';
      // A single box («☐ أوافق على …») is ticked only for yes; a yes/no pair ticks its word.
      done =
        placeInBoxes(body, label, yes ? YES_WORDS : NO_WORDS) ||
        (yes && tickBefore(textNodes(body), label));
      if (!done) {
        const word = yes ? 'نعم' : 'لا';
        done = placeText(body, label, word);
        if (!done) unplaced.push([answer.label, word]);
      }
    } else if (answer.dataType === 'ENUM') {
      done =
        placeInBoxes(body, label, [value]) || placeText(body, label, value);
      if (!done) unplaced.push([answer.label, value]);
    } else {
      done = placeText(body, label, value);
      if (!done) unplaced.push([answer.label, value]);
    }
    if (done) placed += 1;
  }
  if (unplaced.length > 0) {
    appendToBody(body, [
      paragraph(UNPLACED_ANSWERS_HEADING),
      answersTable(unplaced),
    ]);
  }
  const out = new Map(parts);
  out.set('word/document.xml', Buffer.from(serializeXml(document), 'utf8'));
  return { file: writeZip(out), placed, appended: unplaced.length };
}

// --------------------------------------------------------------------------------------------
// A plain document built here: the office's own form, and the two letters of decision 212.
// --------------------------------------------------------------------------------------------
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

export interface PlainDocument {
  title: string;
  /** Paragraphs printed under the title, in order. */
  paragraphs?: readonly string[];
  /** A two-column table: label, value. */
  rows?: readonly (readonly [string, string])[];
}

export function buildPlainDocx(input: PlainDocument): Buffer {
  const title = paragraph(input.title);
  (title.children[0] as XmlElement).children.push({
    name: 'w:jc',
    attributes: { 'w:val': 'center' },
    children: [],
  });
  (title.children[1] as XmlElement).children.unshift({
    name: 'w:rPr',
    attributes: {},
    children: [
      { name: 'w:b', attributes: {}, children: [] },
      { name: 'w:bCs', attributes: {}, children: [] },
      { name: 'w:sz', attributes: { 'w:val': '32' }, children: [] },
      { name: 'w:szCs', attributes: { 'w:val': '32' }, children: [] },
    ],
  });
  const blocks: XmlElement[] = [title, paragraph('')];
  for (const line of input.paragraphs ?? []) blocks.push(paragraph(line));
  if (input.rows && input.rows.length > 0) {
    blocks.push(paragraph(''));
    blocks.push(answersTable(input.rows.map(([a, b]) => [a, b])));
  }
  const document: XmlElement = {
    name: 'w:document',
    attributes: { 'xmlns:w': W_NS },
    children: [{ name: 'w:body', attributes: {}, children: blocks }],
  };
  const types =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '</Types>';
  const rels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';
  return writeZip(
    new Map([
      ['[Content_Types].xml', Buffer.from(types, 'utf8')],
      ['_rels/.rels', Buffer.from(rels, 'utf8')],
      ['word/document.xml', Buffer.from(serializeXml(document), 'utf8')],
    ]),
  );
}
