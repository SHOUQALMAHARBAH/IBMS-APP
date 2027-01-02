import {
  BLANK_RUN,
  CHECKBOX_GLYPHS,
  controlOf,
  inspectWordForm,
  isUnderlined,
  WINGDINGS_BOXES,
} from './word-form-reader';
import {
  INLINE_HOLDERS,
  insideOldFields,
  oldFieldsOf,
  removeOldField,
  writeInOldField,
  type OldField,
} from './word-old-fields';
import {
  answersTable,
  appendToBody,
  childElements,
  paragraph,
  serializeXml,
  textNodes,
  textOfNode,
  writeZip,
} from './word-form-writer';
import type { PaperAnchor, PaperPath } from './word-paper-reader';
import {
  allElements,
  elementsOf,
  firstChild,
  localName,
  parseXml,
  type XmlElement,
} from './word-xml';

/**
 * OWNER DECISION 249 — THE ANSWER GOES BACK TO ITS OWN PLACE ON THE OFFICE'S OWN PAPER.
 *
 * `word-form-writer` looks for a label again, because module 5 stored no place. A version read by
 * `word-paper-reader` stored each place, and its file never changes, so nothing is looked for here:
 * every path is resolved to its element BEFORE the first change, and then written.
 */

export type PaperValue = string | string[];

export interface PaperEntry {
  anchor: PaperAnchor;
  options: readonly string[];
  /** As the paper reads it. For boxes: the chosen options, or «true» for a single box. */
  value: PaperValue;
}

export interface PaperTableRows {
  anchor: PaperAnchor;
  /** One list of cells for each line, in the order of the columns on the paper. */
  rows: string[][];
}

export interface PaperChange {
  anchor: PaperAnchor;
  from: string;
  to: string;
}

export interface PaperFill {
  entries: readonly PaperEntry[];
  tables?: readonly PaperTableRows[];
  /** Labels the office reworded on its own version. */
  reworded?: readonly PaperChange[];
  /** What the office hid on its own version: its words and its place leave the print. */
  hidden?: readonly PaperAnchor[];
  /** What it kept: a row or a line that holds one of these is not taken away with what it hid. */
  shown?: readonly PaperAnchor[];
  /** Fields the office added: no place on the file, so they follow the one named here. */
  added?: readonly {
    after: PaperAnchor | null;
    label: string;
    value: string;
    /** A whole table the office added: its columns and its lines stand under its name. */
    table?: { titles: readonly string[]; rows: readonly string[][] };
  }[];
  /** The office's own lines, where the paper leaves a place for its name and logo. */
  letterhead?: readonly string[];
  /** One of the owner's papers: where it leaves no place for the office's name, its header carries it. */
  letterheadAlways?: boolean;
}

const TICKED = '☒';
const LETTERHEAD_PLACE = /^\[[^\]]*(شعار|logo)[^\]]*\]$/iu;
const ARABIC = /[\u0600-\u06FF]/u;

export function at(body: XmlElement, path: PaperPath): XmlElement | null {
  let here: XmlElement | undefined = body;
  for (const index of path) {
    here = here === undefined ? undefined : elementsOf(here)[index];
  }
  return here ?? null;
}

/**
 * A number that holds more than its digits — «+962 79 …», «06 500 0000» — is turned round on an Arabic line:
 * its sign goes to the other end and its groups change places. A mark nobody sees keeps it as it was typed.
 */
export const inItsOwnOrder = (value: string): string =>
  /^(?=.*\d)(?=.*[+* ])[\d+* ()./-]+$/u.test(value) ? `\u200E${value}` : value;

const clone = (element: XmlElement): XmlElement => ({
  name: element.name,
  attributes: { ...element.attributes },
  children: element.children.map((c) => (typeof c === 'string' ? c : clone(c))),
});

/** A run that looks like its neighbour. Digits alone are not written right to left. */
function runLike(model: XmlElement | undefined, value: string): XmlElement {
  const children: XmlElement[] = [];
  const properties = model ? firstChild(model, 'w:rPr') : undefined;
  if (properties) {
    const own = clone(properties);
    if (!ARABIC.test(value)) {
      own.children = own.children.filter(
        (c) => typeof c === 'string' || c.name !== 'w:rtl',
      );
    }
    children.push(own);
  }
  value.split('\n').forEach((line, i) => {
    if (i > 0) children.push({ name: 'w:br', attributes: {}, children: [] });
    children.push({
      name: 'w:t',
      attributes: { 'xml:space': 'preserve' },
      children: [line],
    });
  });
  return { name: 'w:r', attributes: {}, children };
}

function writeInCell(cell: XmlElement, value: string): void {
  const p = childElements(cell, 'p')[0];
  if (!p) {
    cell.children.push(paragraph(value));
    return;
  }
  const model = childElements(p, 'r')[0];
  p.children = [
    ...p.children.filter((c) => typeof c !== 'string' && c.name === 'w:pPr'),
    runLike(model, value),
  ];
}

type Spot =
  | { kind: 'text'; node: XmlElement; from: number; to: number }
  | { kind: 'control'; element: XmlElement }
  | { kind: 'old'; field: OldField };

/** The places to write on one line. ⛔ Walked as `readInline` walks it: the two count alike or an answer moves. */
function spotsOf(p: XmlElement, wanted: 'blank' | 'box'): Spot[] {
  const spots: Spot[] = [];
  const pattern =
    wanted === 'blank'
      ? new RegExp(BLANK_RUN.source, 'gu')
      : new RegExp(`[${CHECKBOX_GLYPHS}]`, 'gu');
  const fields = oldFieldsOf(p);
  const inside = insideOldFields(fields);
  const byMark = new Map(fields.map((f) => [f.mark, f]));
  const inRun = (run: XmlElement): void => {
    const underlined = isUnderlined(run);
    for (const child of elementsOf(run)) {
      if (inside.has(child)) continue;
      if (child.name === 'w:t') {
        const text = textOfNode(child);
        if (underlined && text.trim() === '' && text.length >= 3) {
          if (wanted === 'blank')
            spots.push({ kind: 'text', node: child, from: 0, to: text.length });
          continue;
        }
        for (const match of text.matchAll(pattern)) {
          spots.push({
            kind: 'text',
            node: child,
            from: match.index,
            to: match.index + match[0].length,
          });
        }
      } else if (child.name === 'w:sym') {
        const code = (child.attributes['w:char'] ?? '').toUpperCase();
        if (wanted === 'box' && WINGDINGS_BOXES.has(code))
          spots.push({ kind: 'control', element: child });
      } else if (child.name === 'w:tab') {
        if (wanted === 'blank' && underlined)
          spots.push({ kind: 'control', element: child });
      } else if (child.name === 'w:fldChar') {
        const field = byMark.get(child);
        if (field && (field.kind === 'tick') === (wanted === 'box'))
          spots.push({ kind: 'old', field });
      }
    }
  };
  const walk = (parent: XmlElement): void => {
    for (const child of elementsOf(parent)) {
      if (child.name === 'w:r') inRun(child);
      else if (INLINE_HOLDERS.has(child.name)) walk(child);
      else if (child.name === 'w:sdt') {
        const control = controlOf(child);
        const content = firstChild(child, 'w:sdtContent');
        if (control === null) {
          if (content) walk(content);
        } else if ((control.kind === 'checkbox') === (wanted === 'box'))
          spots.push({ kind: 'control', element: child });
      }
    }
  };
  walk(p);
  return spots;
}

function writeInSpot(spot: Spot, value: string): void {
  if (spot.kind === 'old') {
    writeInOldField(spot.field, value);
    return;
  }
  if (spot.kind === 'text') {
    const text = textOfNode(spot.node);
    spot.node.children = [
      text.slice(0, spot.from) + value + text.slice(spot.to),
    ];
    spot.node.attributes['xml:space'] = 'preserve';
    return;
  }
  const { element } = spot;
  if (localName(element.name) === 'sdt') {
    const content = firstChild(element, 'w:sdtContent');
    if (!content) return;
    const nodes = textNodes(content);
    if (nodes.length === 0) {
      content.children.push(runLike(undefined, value));
      return;
    }
    nodes.forEach((node, i) => (node.children = [i === 0 ? value : '']));
    return;
  }
  // A symbol or an underlined tab becomes the words themselves.
  element.name = 'w:t';
  element.attributes = { 'xml:space': 'preserve' };
  element.children = [value];
}

/** Right to left across a line, so an earlier place keeps its position. */
function writeLine(
  p: XmlElement,
  wanted: 'blank' | 'box',
  values: Map<number, string>,
): void {
  const spots = spotsOf(p, wanted);
  for (const nth of [...values.keys()].sort((a, b) => b - a)) {
    const spot = spots[nth];
    if (spot) writeInSpot(spot, values.get(nth) as string);
  }
}

function tableRows(table: XmlElement): XmlElement[] {
  return elementsOf(table).flatMap((child) =>
    child.name === 'w:tr'
      ? [child]
      : child.name === 'w:sdt'
        ? elementsOf(child, 'w:sdtContent').flatMap((c) =>
            elementsOf(c, 'w:tr'),
          )
        : [],
  );
}

function rowCells(row: XmlElement): XmlElement[] {
  return elementsOf(row).flatMap((child) =>
    child.name === 'w:tc'
      ? [child]
      : child.name === 'w:sdt'
        ? elementsOf(child, 'w:sdtContent').flatMap((c) =>
            elementsOf(c, 'w:tc'),
          )
        : [],
  );
}

function fillTable(
  table: XmlElement,
  firstRow: number,
  rows: string[][],
): void {
  const found = tableRows(table);
  const model = found[found.length - 1];
  if (!model) return;
  const empty = clone(model);
  const lines = found.slice(firstRow);
  while (lines.length < rows.length) {
    const extra = clone(empty);
    const last = lines[lines.length - 1] ?? model;
    table.children.splice(table.children.indexOf(last) + 1, 0, extra);
    lines.push(extra);
  }
  rows.forEach((values, r) => {
    const cells = rowCells(lines[r]);
    values.forEach((value, c) => {
      if (value !== '' && cells[c]) writeInCell(cells[c], value);
    });
  });
}

function parentOf(root: XmlElement, wanted: XmlElement): XmlElement | null {
  for (const element of allElements(root)) {
    if (element.children.includes(wanted)) return element;
  }
  return null;
}

/** The row that holds a cell, and the table that holds the row. */
function rowAround(
  body: XmlElement,
  path: PaperPath,
): { row: XmlElement; table: XmlElement; index: number } | null {
  for (let depth = path.length - 1; depth > 0; depth -= 1) {
    const row = at(body, path.slice(0, depth));
    if (row?.name !== 'w:tr') continue;
    const table = parentOf(body, row);
    return table ? { row, table, index: table.children.indexOf(row) } : null;
  }
  return null;
}

function removeWords(element: XmlElement): void {
  for (const part of allElements(element)) {
    if (part.name === 'w:p') oldFieldsOf(part).forEach(removeOldField);
    // A box drawn as a symbol leaves with the words beside it.
    if (part.name === 'w:sym') {
      part.name = 'w:t';
      part.attributes = {};
      part.children = [''];
    }
  }
  for (const node of textNodes(element)) node.children = [''];
}

function reword(element: XmlElement, from: string, to: string): void {
  const nodes = textNodes(element);
  const text = nodes.map(textOfNode).join('');
  // The stored label had its spaces tidied; the paper's own may be doubled.
  const pattern = new RegExp(
    from
      .split(/\s+/u)
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'))
      .join('\\s+'),
    'u',
  );
  const match = pattern.exec(text);
  if (!match) return;
  const start = match.index;
  const end = start + match[0].length;
  let position = 0;
  let written = false;
  for (const node of nodes) {
    const own = textOfNode(node);
    const a = position;
    const b = a + own.length;
    position = b;
    if (b <= start || a >= end) continue;
    node.children = [
      own.slice(0, Math.max(0, start - a)) +
        (written ? '' : to) +
        own.slice(Math.min(own.length, end - a)),
    ];
    node.attributes['xml:space'] = 'preserve';
    written = true;
  }
}

const pathsOf = (anchor: PaperAnchor): PaperPath[] =>
  [
    anchor.label,
    anchor.cell,
    anchor.blank?.at,
    anchor.table?.at,
    ...(anchor.boxes ?? []).map((b) => b.at),
  ].filter((path) => path !== undefined);

function hide(
  body: XmlElement,
  anchor: PaperAnchor,
  kept: ReadonlySet<XmlElement>,
): (() => void) | null {
  if (anchor.table) {
    const table = at(body, anchor.table.at);
    const parent = table ? parentOf(body, table) : null;
    if (!table || !parent) return null;
    return () => {
      parent.children = parent.children.filter((c) => c !== table);
    };
  }
  const free = (path: PaperPath | undefined) => {
    const element = path ? at(body, path) : null;
    return element !== null && !kept.has(element) ? element : null;
  };
  const label = free(anchor.label);
  const cell = free(anchor.cell);
  const around = anchor.label ? rowAround(body, anchor.label) : null;
  if (around && anchor.column === undefined) {
    const cells = rowCells(around.row);
    return () => {
      // Two cells to a row: the whole row leaves. Four, or something else kept in it: the others stand.
      if (cells.length <= 2 && !kept.has(around.row)) {
        around.table.children = around.table.children.filter(
          (c) => c !== around.row,
        );
      } else {
        if (label) removeWords(label);
        if (cell) removeWords(cell);
      }
    };
  }
  if (!label) return null;
  return () => removeWords(label);
}

/** Every path is read first: a row added or taken away moves the ones after it. */
export function fillPaperParts(
  parts: Map<string, Buffer>,
  input: PaperFill,
): Map<string, Buffer> {
  const document = parseXml(
    (parts.get('word/document.xml') as Buffer).toString('utf8'),
  );
  const body = firstChild(document, 'w:body') as XmlElement;
  const work: (() => void)[] = [];
  const lines = new Map<
    XmlElement,
    { blank: Map<number, string>; box: Map<number, string> }
  >();
  const onLine = (path: PaperPath) => {
    const p = at(body, path);
    if (!p) return null;
    const known = lines.get(p) ?? { blank: new Map(), box: new Map() };
    lines.set(p, known);
    return known;
  };

  for (const { anchor, options, value } of input.entries) {
    if (anchor.boxes) {
      const chosen = Array.isArray(value) ? value : [value];
      anchor.boxes.forEach((box, i) => {
        const ticked =
          anchor.boxes?.length === 1 && options.length <= 1
            ? chosen[0] === 'true'
            : chosen.includes(options[i]);
        if (ticked) onLine(box.at)?.box.set(box.nth, TICKED);
      });
      continue;
    }
    const text = Array.isArray(value) ? value.join('، ') : inItsOwnOrder(value);
    if (text === '') continue;
    if (anchor.cell) {
      const cell = at(body, anchor.cell);
      if (cell) work.push(() => writeInCell(cell, text));
    } else if (anchor.blank) {
      onLine(anchor.blank.at)?.blank.set(anchor.blank.nth, ` ${text} `);
    }
  }
  for (const [p, values] of lines) {
    work.push(() => {
      writeLine(p, 'box', values.box);
      writeLine(p, 'blank', values.blank);
    });
  }
  for (const { anchor, rows } of input.tables ?? []) {
    const table = anchor.table ? at(body, anchor.table.at) : null;
    const firstRow = anchor.table?.firstRow ?? 1;
    const cells = rows.map((row) => row.map(inItsOwnOrder));
    if (table) work.push(() => fillTable(table, firstRow, cells));
  }
  for (const { anchor, from, to } of input.reworded ?? []) {
    const label = anchor.label ? at(body, anchor.label) : null;
    if (label) work.push(() => reword(label, from, to));
  }
  const inserted = new Map<XmlElement, XmlElement>();
  for (const { after, label, value, table: own } of input.added ?? []) {
    const path = after?.label ?? after?.cell ?? after?.table?.at;
    const around = path ? rowAround(body, path) : null;
    if (
      around &&
      own === undefined &&
      rowCells(around.row).length === 2 &&
      after?.column === undefined
    ) {
      const row = clone(around.row);
      work.push(() => {
        const [name, place] = rowCells(row);
        writeInCell(name, `${label}:`);
        writeInCell(place, inItsOwnOrder(value));
        const last = inserted.get(around.row) ?? around.row;
        around.table.children.splice(
          around.table.children.indexOf(last) + 1,
          0,
          row,
        );
        inserted.set(around.row, row);
      });
      continue;
    }
    const block = path ? at(body, path.slice(0, 1)) : null;
    work.push(() => {
      const made =
        own === undefined
          ? [answersTable([[label, inItsOwnOrder(value)]])]
          : [
              paragraph(label),
              answersTable(
                own.rows.map((row) => row.map(inItsOwnOrder)),
                own.titles,
              ),
              // Two tables with nothing between them are one table to Word.
              paragraph(''),
            ];
      if (!block) {
        appendToBody(body, made);
        return;
      }
      const last = inserted.get(block) ?? block;
      body.children.splice(body.children.indexOf(last) + 1, 0, ...made);
      inserted.set(block, made[made.length - 1]);
    });
  }
  // Every place that stays, and all that it stands in.
  const kept = new Set(
    (input.shown ?? [])
      .flatMap(pathsOf)
      .flatMap((path) =>
        path.flatMap((_, i) => at(body, path.slice(0, i + 1)) ?? []),
      ),
  );
  for (const anchor of input.hidden ?? []) {
    const act = hide(body, anchor, kept);
    if (act) work.push(act);
  }
  for (const act of work) act();

  const out = new Map(parts);
  out.set('word/document.xml', Buffer.from(serializeXml(document), 'utf8'));
  if (input.letterhead && input.letterhead.length > 0) {
    let placed = false;
    for (const [name, bytes] of parts) {
      if (!/^word\/(header\d*|document)\.xml$/.test(name)) continue;
      const root =
        name === 'word/document.xml'
          ? document
          : parseXml(bytes.toString('utf8'));
      if (putLetterhead(root, input.letterhead)) {
        placed = true;
        out.set(name, Buffer.from(serializeXml(root), 'utf8'));
      }
    }
    if (!placed && input.letterheadAlways)
      for (const [name, bytes] of parts) {
        if (!/^word\/header\d*\.xml$/.test(name)) continue;
        const root = parseXml(bytes.toString('utf8'));
        const first = childElements(root, 'p')[0];
        if (first === undefined) continue;
        root.children.splice(root.children.indexOf(first), 0, {
          ...first,
          children: [
            ...childElements(first, 'pPr').map(clone),
            runLike(childElements(first, 'r')[0], input.letterhead.join('\n')),
          ],
        });
        out.set(name, Buffer.from(serializeXml(root), 'utf8'));
      }
  }
  return out;
}

function putLetterhead(root: XmlElement, lines: readonly string[]): boolean {
  for (const p of allElements(root).filter((e) => e.name === 'w:p')) {
    const nodes = textNodes(p);
    if (!LETTERHEAD_PLACE.test(nodes.map(textOfNode).join('').trim())) continue;
    const model = childElements(p, 'r')[0];
    p.children = [
      ...p.children.filter((c) => typeof c !== 'string' && c.name === 'w:pPr'),
      runLike(model, lines.join('\n')),
    ];
    return true;
  }
  return false;
}

export function fillPaper(file: Buffer, input: PaperFill): Buffer {
  return writeZip(fillPaperParts(inspectWordForm(file), input));
}
