import {
  asLabel,
  CHECKBOX_GLYPHS,
  inspectWordForm,
  readInline,
  tidy,
  WordFormRefused,
  type Token,
} from './word-form-reader';
import {
  allElements,
  elementsOf,
  firstChild,
  localName,
  looseAttribute,
  parseXml,
  XmlUnreadable,
  type XmlElement,
} from './word-xml';

/**
 * OWNER DECISION 249 — THE WHOLE PAPER, not only its boxes.
 *
 * `word-form-reader` proposes a flat list of fields, which is what an insurer's form needed. An
 * office's own form becomes an electronic one «with every section the paper has»: its titles and
 * their order, choices, tables with as many rows as needed, long texts, attachments and places for a
 * signature. This reads the same file through the same inspection and the same tokens, and keeps
 * WHERE each thing stood, so the answer is written back at its own place.
 *
 * ⛔ NOTHING ON THE PAPER IS DROPPED IN SILENCE. What is not a title, a box, a table, an attachment
 * or a signature is kept as a text; a picture or a text box is counted; and what the reader was not
 * sure of carries a doubt, which a person answers before the form can be used.
 */

export type PaperItemKind =
  | 'SECTION'
  | 'TEXT'
  | 'DECLARATION'
  | 'FIELD'
  | 'GROUP'
  | 'ATTACHMENT'
  | 'SIGNATURE'
  /** A picture or a text box: on the paper, and not something a person fills. */
  | 'NOT_READ';

export type PaperFieldType =
  | 'TEXT'
  | 'LONG_TEXT'
  | 'NUMBER'
  | 'DATE'
  | 'CHOICE'
  | 'CHOICES'
  | 'YES_NO'
  | 'TICK';

/** Why the reader asks a person. One sentence each on the review screen. */
export type PaperDoubt =
  /** Three choices or more and nothing says whether one or several may be ticked. */
  | 'ONE_OR_MANY'
  /** A line that ends like a question and has nowhere to write the answer. */
  | 'NO_PLACE_FOR_ANSWER'
  /** An empty cell or an answer line with no words that name it. */
  | 'NO_LABEL'
  /** A table whose shape is not «label and box» nor «one line per item». */
  | 'TABLE_SHAPE'
  /** A picture or a text box. */
  | 'NOT_READ';

/** The way down from the body: the index of each child ELEMENT. */
export type PaperPath = number[];

export interface PaperAnchor {
  /** The paragraph or cell whose words name the item. */
  label?: PaperPath;
  /** The empty cell the answer goes into. */
  cell?: PaperPath;
  /** The paragraph that holds an answer line, and which of its lines it is. */
  blank?: { at: PaperPath; nth: number };
  /** One box per choice, in the order of `options`. */
  boxes?: { at: PaperPath; nth: number }[];
  /** A table of lines: the table, its first empty row, and how many there are. */
  table?: { at: PaperPath; firstRow: number; rows: number };
  /** A column of that table. */
  column?: number;
}

export interface PaperItem {
  kind: PaperItemKind;
  /** The words of the paper, as they stand on it. */
  label: string;
  /** What the paper says under the label, for whoever fills it. */
  hint: string | null;
  dataType: PaperFieldType | null;
  options: string[];
  doubt: PaperDoubt | null;
  /** For a column: the position of its GROUP in the list. */
  groupIndex: number | null;
  anchor: PaperAnchor;
}

export interface PaperReading {
  title: string;
  /** Lines under the title, before the first section. */
  subtitle: string | null;
  headerText: string | null;
  footerText: string | null;
  items: PaperItem[];
}

/** More than any form holds; a longer one is refused by name rather than cut. */
export const PAPER_MAX_ITEMS = 400;

const SECTION_ORDINAL =
  /^(أولاً?|ثانياً?|ثالثاً?|رابعاً?|خامساً?|سادساً?|سابعاً?|ثامناً?|تاسعاً?|عاشراً?|القسم|الجزء|section|part)(?=[\s:：–—-])/iu;
const ATTACHMENTS_TITLE = /المرفقات|الوثائق المطلوبة|attachments|enclosures/iu;
/** «- صورة عن عقد العمل»: a paper asked for, with no box beside it to tick. */
const ATTACHMENT_LINE =
  /^\s*([-•*]|[\d٠-٩]{1,2}\s*[.)\-–])\s*(صور[ةه]|نسخ[ةه]|copy of)(?=\s)/iu;
/** «قيمة المعدة بالدينار» with nowhere to write it: a box somebody forgot to draw. */
const NAMES_AN_ANSWER =
  /^(ال)?(اسم|رقم|تاريخ|قيمة|مبلغ|عدد|عنوان|هاتف)(?=\s|$)/u;
const DECLARATION_TITLE =
  /إقرار|اقرار|تعهد|موافقة|تفويض|declaration|consent|undertaking/iu;
/** «اسم المفوّض بالتوقيع» names a person: only what opens with the word is a place to sign. */
const SIGNATURE_WORD = /^(ال)?توقيع(?=\s|$|[:：])|(^|\s)signature|^signed by/iu;
const MANY_WORDS =
  /تغطيات|أنواع|اختيار أكثر|أكثر من|جميع ما|كل ما|all that apply|select all/iu;
const LONG_ANSWER =
  /تفاصيل|التفصيل|التوضيح|وصف|(^|\s)بيان(\s|$)|ملاحظات|سبب|يرجى ذكر|details|describe|remarks|notes|explain/iu;
const DATE_LABEL = /(^|\s)(تاريخ|التاريخ)|\bdate\b/iu;
// «القيمة الحالية» of a request to correct a name is no sum; «القيمة التأمينية» is.
const NUMBER_LABEL =
  /(^|\s)(مبلغ|قيمة|عدد|(ال)?(كمية|سعر)|القسط|الدخل|القيمة التأمينية)(?=\s|$)|^القيمة$|\bamount\b|\bsum insured\b|\bnumber of\b/iu;
const YES = new Set(['نعم', 'yes', 'يوجد']);
const NO = new Set(['لا', 'no', 'لا يوجد']);
const QUESTION_END = /[:：؟?]\s*$/u;
/** Longer than this is a text a person reads, not the name of a box. */
const LABEL_MAX = 200;
const CLAUSE_START = /^\s*[\d٠-٩]{1,2}\s*[.)\-–]/u;

interface Line {
  path: PaperPath;
  tokens: Token[];
  text: string;
  heading: boolean;
  /** Written in a style of headings, which a title over the whole paper is not. */
  section: boolean;
  bold: boolean;
}

interface Cell {
  path: PaperPath;
  /** The rest of a cell drawn over several rows: nothing is written in it. */
  merged: boolean;
  lines: Line[];
  text: string;
  empty: boolean;
  boxes: number;
  blanks: number;
  tables: { element: XmlElement; path: PaperPath }[];
}

export function typeOfLabel(label: string): PaperFieldType {
  // «هل تم التمديد؟ (نعم/لا وتاريخه)» asks for words, whatever it names on the way.
  if (/\(.*نعم\s*\/\s*لا.*\)/u.test(label)) return 'TEXT';
  if (/تاريخ ووقت|date and time/iu.test(label)) return 'TEXT';
  if (/^(اسم|الاسم|رقم|الرقم)(?=\s|$)/u.test(label)) return 'TEXT';
  if (LONG_ANSWER.test(label)) return 'LONG_TEXT';
  // «السبب/التاريخ» names two things; a date box would hold only one of them.
  const twoThings = /[/]|\sورقم\s|تقريب/u.test(label);
  if (DATE_LABEL.test(label) && !twoThings) return 'DATE';
  if (NUMBER_LABEL.test(label) && !twoThings) return 'NUMBER';
  return 'TEXT';
}

const isYesNo = (options: string[]): boolean => {
  if (options.length !== 2) return false;
  // «نعم (يُفصَّل أدناه)» is still a yes.
  const [a, b] = options.map((o) =>
    o.replace(/\(.*$/u, '').trim().toLowerCase(),
  );
  return (YES.has(a) && NO.has(b)) || (NO.has(a) && YES.has(b));
};

const answers = (tokens: Token[]): number =>
  tokens.filter((t) => t.kind === 'blank' || t.kind === 'control').length;
const boxesIn = (tokens: Token[]): number =>
  tokens.filter((t) => t.kind === 'checkbox').length;

function textOfTokens(tokens: Token[]): string {
  return tidy(tokens.map((t) => (t.kind === 'text' ? t.value : ' ')).join(''));
}

function hasTitleStyle(
  p: XmlElement,
  which = /heading|title|عنوان/iu,
): boolean {
  const properties = firstChild(p, 'w:pPr');
  const style = properties ? firstChild(properties, 'w:pStyle') : undefined;
  return style !== undefined && which.test(looseAttribute(style, 'val'));
}

/** Bold across the whole line: how a paper with no styles marks a title. */
function isBold(p: XmlElement): boolean {
  const runs = allElements(p).filter((e) => localName(e.name) === 'r');
  const written = runs.filter((r) =>
    allElements(r).some(
      (e) =>
        localName(e.name) === 't' &&
        e.children.some((c) => typeof c === 'string' && c.trim() !== ''),
    ),
  );
  return (
    written.length > 0 &&
    written.every((r) => {
      const rPr = firstChild(r, 'w:rPr');
      const bold = rPr ? firstChild(rPr, 'w:b') : undefined;
      return bold !== undefined && looseAttribute(bold, 'val') !== '0';
    })
  );
}

class Paper {
  readonly items: PaperItem[] = [];
  readonly opening: string[] = [];
  private inAttachments = false;
  private inDeclaration = false;
  private question: Line | null = null;
  readonly tally = { pictures: 0, textBoxes: 0, words: [] as string[] };

  push(item: Partial<PaperItem> & Pick<PaperItem, 'kind' | 'label'>): number {
    this.items.push({
      hint: null,
      dataType: null,
      options: [],
      doubt: null,
      groupIndex: null,
      anchor: {},
      ...item,
    });
    return this.items.length - 1;
  }

  /** A line that ended like a question and never got its answer stays on the form, marked. */
  settle(): void {
    if (this.question === null) return;
    const { text, path } = this.question;
    this.question = null;
    this.push({
      kind: 'TEXT',
      label: text,
      doubt: 'NO_PLACE_FOR_ANSWER',
      anchor: { label: path },
    });
  }

  section(label: string, path: PaperPath): void {
    this.settle();
    this.inAttachments = ATTACHMENTS_TITLE.test(label);
    this.inDeclaration = DECLARATION_TITLE.test(label);
    this.push({ kind: 'SECTION', label, anchor: { label: path } });
  }

  field(
    label: string,
    anchor: PaperAnchor,
    more: Partial<PaperItem> = {},
  ): number {
    const name = asLabel(label);
    return this.push({
      kind: 'FIELD',
      label: name,
      dataType: typeOfLabel(name),
      doubt: name === '' ? 'NO_LABEL' : null,
      anchor,
      ...more,
    });
  }

  choice(
    label: string,
    options: string[],
    boxes: { at: PaperPath; nth: number }[],
    labelPath: PaperPath,
  ): number {
    const many = MANY_WORDS.test(label);
    return this.field(
      label,
      { label: labelPath, boxes },
      isYesNo(options)
        ? { dataType: 'YES_NO', options }
        : {
            dataType: many ? 'CHOICES' : 'CHOICE',
            options,
            doubt:
              asLabel(label) === ''
                ? 'NO_LABEL'
                : options.length > 2 && !many
                  ? 'ONE_OR_MANY'
                  : null,
          },
    );
  }

  /** One box that the words of another cell name. */
  tick(
    label: string,
    box: { at: PaperPath; nth: number },
    at: PaperPath,
  ): void {
    this.push({
      ...(this.inAttachments
        ? { kind: 'ATTACHMENT' }
        : { kind: 'FIELD', dataType: 'TICK' }),
      label: asLabel(label),
      anchor: { label: at, boxes: [box] },
    });
  }

  /** A paragraph outside any table. */
  line(line: Line): void {
    const { tokens, text, path } = line;
    if (boxesIn(tokens) > 0) {
      const from = this.items.length;
      this.boxes(line);
      // «☐ أخرى (حدّد): ______»: the line to write on is a field beside the choice.
      if (answers(tokens) > 0) this.blanks(line, this.choiceSince(from));
      return;
    }

    if (answers(tokens) > 0) {
      this.blanks(line, '');
      return;
    }
    if (text === '') return;
    // A question waiting for its boxes, and another line came instead.
    this.settle();

    const title =
      text.length <= LABEL_MAX &&
      !CLAUSE_START.test(text) &&
      (line.heading ||
        SECTION_ORDINAL.test(text) ||
        // A bold line that ends in a colon asks for what follows it.
        (line.bold && !QUESTION_END.test(text)));
    if (
      this.items.length === 0 &&
      !SECTION_ORDINAL.test(text) &&
      !(line.section && this.opening.length > 0)
    ) {
      this.opening.push(text);
      return;
    }
    if (title) {
      this.section(text, path);
      return;
    }
    if (QUESTION_END.test(text) && text.length <= LABEL_MAX) {
      // «يُرجى الإجابة بـ(نعم) أو (لا) على كل سؤال:» introduces what follows and asks nothing.
      if (/^يُ?رجى/u.test(text)) {
        this.push({ kind: 'TEXT', label: text, anchor: { label: path } });
        return;
      }
      if (ATTACHMENTS_TITLE.test(text)) this.section(text, path);
      else this.question = line;
      return;
    }
    if (ATTACHMENT_LINE.test(text) && text.length <= LABEL_MAX) {
      this.push({
        kind: 'ATTACHMENT',
        label: asLabel(text.replace(/^\s*[\d٠-٩]{1,2}/u, '')),
        anchor: { label: path },
      });
      return;
    }
    this.push({
      doubt:
        text.length <= 60 && NAMES_AN_ANSWER.test(text) && !/[.،]/u.test(text)
          ? 'NO_PLACE_FOR_ANSWER'
          : null,
      kind:
        this.inDeclaration && !/^يُ?رجى/u.test(text) ? 'DECLARATION' : 'TEXT',
      label: text,
      anchor: { label: path },
    });
  }

  /** The question whose boxes were just read, for what is written beside them. */
  private choiceSince(from: number): string {
    return (
      this.items
        .slice(from)
        .find((i) => ['CHOICE', 'CHOICES', 'YES_NO'].includes(i.dataType ?? ''))
        ?.label ?? ''
    );
  }

  private boxes(line: Line): void {
    const { path } = line;
    const { lead, options, boxes } = choicesAt(line);
    const asked = this.question;
    this.question = null;
    if (this.inAttachments && lead === '') {
      options.forEach((label, i) =>
        this.push({
          kind: 'ATTACHMENT',
          label,
          anchor: { label: path, boxes: [boxes[i]] },
        }),
      );
      return;
    }
    if (options.length === 1 && lead === '') {
      if (asked) this.restore(asked);
      this.push({
        kind: 'FIELD',
        label: options[0],
        dataType: 'TICK',
        doubt: options[0] === '' ? 'NO_LABEL' : null,
        anchor: { label: path, boxes },
      });
      return;
    }
    if (lead !== '') {
      if (asked) this.restore(asked);
      this.choice(lead, options, boxes, path);
      return;
    }
    if (asked) {
      this.choice(asked.text, options, boxes, asked.path);
      return;
    }
    // Boxes under a section's own title are that title's answer.
    const before = this.items[this.items.length - 1];
    if (before?.kind === 'SECTION') {
      this.choice(
        before.label.replace(SECTION_ORDINAL, '').trim(),
        options,
        boxes,
        path,
      );
      return;
    }
    if (options.length === 2 && !isYesNo(options)) {
      // Two boxes standing alone: one thing and its opposite, or two things to tick.
      const opposite = areOpposite(options);
      if (opposite || sameOpening(options)) {
        this.push({
          kind: 'FIELD',
          dataType: opposite ? 'CHOICE' : 'CHOICES',
          options,
          label: options.join(' / '),
          doubt: opposite ? null : 'ONE_OR_MANY',
          anchor: { label: path, boxes },
        });
        return;
      }
      options.forEach((label, i) =>
        this.push({
          kind: 'FIELD',
          label,
          dataType: 'TICK',
          anchor: { label: path, boxes: [boxes[i]] },
        }),
      );
      return;
    }
    this.choice('', options, boxes, path);
  }

  private restore(line: Line): void {
    this.question = line;
    this.settle();
  }

  /** «الاسم: ____ التوقيع: ____» — every answer line is named by the words before it. */
  blanks(line: Line, whose: string): void {
    let name = '';
    let nth = 0;
    let afterBox = false;
    const asked = this.question;
    this.question = null;
    for (const token of line.tokens) {
      if (token.kind === 'text') {
        name += token.value;
        continue;
      }
      if (token.kind === 'checkbox') {
        name = '';
        afterBox = true;
        continue;
      }
      let label = asLabel(name);
      if (label === '' && nth === 0 && asked) label = asLabel(asked.text);
      // The slashes of one date «____ / ____ / ____» name nothing: they are the same answer.
      const sameAnswer = !/[\p{L}\p{N}]/u.test(label) && nth > 0 && !afterBox;
      if (!sameAnswer) {
        const full = [whose, label].filter((w) => w !== '').join(' — ');
        const anchor: PaperAnchor = {
          label: line.path,
          blank: { at: line.path, nth },
        };
        if (SIGNATURE_WORD.test(label)) {
          this.push({ kind: 'SIGNATURE', label: full, anchor });
        } else if (token.kind === 'control') {
          this.field(full, anchor, {
            dataType:
              token.dataType === 'ENUM'
                ? 'CHOICE'
                : token.dataType === 'TEXT'
                  ? typeOfLabel(label)
                  : (token.dataType as PaperFieldType),
            options: token.options,
          });
        } else {
          this.field(full, anchor, { dataType: typeOfLabel(label) });
        }
      }
      nth += 1;
      name = '';
      afterBox = false;
    }
    const rest = asLabel(name);
    // Beside a box they are the words of its choice.
    if (rest !== '' && boxesIn(line.tokens) === 0) this.words(rest, line.path);
  }

  words(label: string, path: PaperPath): void {
    this.push({ kind: 'TEXT', label, anchor: { label: path } });
  }

  /** What a cell holds beside the boxes that were read from it: lines to write on, words, a table of its own. */
  besideBoxes(cell: Cell, whose: string): void {
    for (const line of cell.lines) {
      const hasBoxes = boxesIn(line.tokens) > 0;
      const lead = hasBoxes ? choicesAt(line).lead : line.text;
      if (answers(line.tokens) > 0) this.blanks(line, whose);
      else if (lead !== '') this.words(lead, line.path);
    }
    this.tablesOf(cell);
  }

  tablesOf(cell: Cell): void {
    for (const table of cell.tables) readTable(table.element, table.path, this);
  }

  /** What came out of a row whose shape nobody can be sure of is checked against the paper by a person. */
  check(from: number): void {
    const read = this.items.slice(from);
    const answered = read.filter(
      (i) =>
        ['FIELD', 'SIGNATURE', 'GROUP'].includes(i.kind) &&
        i.groupIndex === null,
    );
    for (const item of answered.length > 0 ? answered : read.slice(0, 1))
      item.doubt ??= 'TABLE_SHAPE';
  }

  finish(): void {
    this.settle();
    // One box is nothing to choose between: it is ticked or not.
    for (const item of this.items) {
      if (item.anchor.boxes === undefined || item.options.length !== 1)
        continue;
      item.label = [item.label, item.options[0]]
        .filter((w) => /\p{L}/u.test(w))
        .join(' — ');
      item.dataType = 'TICK';
      item.options = [];
    }
    if (this.tally.pictures > 0 || this.tally.textBoxes > 0) {
      this.push({
        kind: 'NOT_READ',
        // What is written in a text box is shown to whoever reviews the form, and never guessed at.
        label: this.tally.words.filter((w) => w !== '').join(' · '),
        options: [String(this.tally.pictures), String(this.tally.textBoxes)],
        doubt: 'NOT_READ',
      });
    }
  }
}

const NEGATIVE = /^(لن|لا|غير|ليس|not|no)\s/iu;
const OPPOSITES = [
  [/داخل/u, /خارج/u],
  [/كامل|كلي/u, /جزئي/u],
  [/inside|full/iu, /outside|partial/iu],
];
const areOpposite = ([a, b]: string[]): boolean =>
  NEGATIVE.test(a) !== NEGATIVE.test(b) ||
  OPPOSITES.some(
    ([x, y]) => (x.test(a) && y.test(b)) || (x.test(b) && y.test(a)),
  );
const sameOpening = ([a, b]: string[]): boolean => {
  const first = (s: string) => s.split(/\s+/u).slice(0, 2).join(' ');
  return first(a) === first(b);
};

function readLine(p: XmlElement, path: PaperPath, paper: Paper): Line {
  const tokens: Token[] = [];
  readInline(p, tokens, paper.tally);
  const text = textOfTokens(tokens);
  return {
    path,
    tokens,
    text,
    heading: text !== '' && hasTitleStyle(p),
    section: text !== '' && hasTitleStyle(p, /heading\s?[1-6]/iu),
    bold: text !== '' && isBold(p),
  };
}

/** Rows and cells may be wrapped in content controls; the path keeps every step. */
function inside(
  parent: XmlElement,
  path: PaperPath,
  name: string,
): { element: XmlElement; path: PaperPath }[] {
  const found: { element: XmlElement; path: PaperPath }[] = [];
  elementsOf(parent).forEach((child, i) => {
    if (child.name === name) found.push({ element: child, path: [...path, i] });
    else if (child.name === 'w:sdt') {
      elementsOf(child).forEach((content, j) => {
        if (content.name === 'w:sdtContent')
          found.push(...inside(content, [...path, i, j], name));
      });
    }
  });
  return found;
}

function readCell(cell: XmlElement, path: PaperPath, paper: Paper): Cell {
  const lines = inside(cell, path, 'w:p').map((p) =>
    readLine(p.element, p.path, paper),
  );
  const tables = inside(cell, path, 'w:tbl');
  const tokens = lines.flatMap((l) => l.tokens);
  const text = tidy(lines.map((l) => l.text).join(' '));
  const properties = firstChild(cell, 'w:tcPr');
  const merge = properties ? firstChild(properties, 'w:vMerge') : undefined;
  return {
    path,
    merged: merge !== undefined && looseAttribute(merge, 'val') !== 'restart',
    lines,
    text,
    empty:
      text === '' &&
      tokens.every((t) => t.kind === 'text') &&
      tables.length === 0,
    boxes: boxesIn(tokens),
    blanks: answers(tokens),
    tables,
  };
}

const plain = (cell: Cell): boolean =>
  !cell.empty &&
  cell.boxes === 0 &&
  cell.blanks === 0 &&
  cell.tables.length === 0;

const ROW_NUMBER = /^[\d٠-٩.\-)\s]+$/u;
/** An empty cell, or the number of its row. */
const numbered = (cell: Cell): boolean =>
  cell.empty || ROW_NUMBER.test(cell.text);

/** A box with no words of its own: the cell beside it says what it ticks. */
const isLoneBox = (cell: Cell): boolean =>
  cell.boxes === 1 &&
  cell.blanks === 0 &&
  cell.text === '' &&
  cell.tables.length === 0;

/** An empty cell, a line to write on, or boxes for a yes and a no: an answer to words that stand elsewhere. */
function isPlaceAlone(cell: Cell): boolean {
  if (cell.empty || isLoneBox(cell)) return !cell.merged;
  if (cell.tables.length > 0) return false;
  if (cell.boxes === 0) return cell.blanks > 0 && !/\p{L}/u.test(cell.text);
  const read = cell.lines.map(choicesAt);
  return (
    read.every((c) => c.lead === '') && isYesNo(read.flatMap((c) => c.options))
  );
}

/**
 * An Arabic form drawn in a left-to-right table: its words stand in the last cell of a row, and the place to
 * write in before them.
 */
const isMirrored = (row: readonly Cell[]): boolean =>
  row.length >= 2 && isPlaceAlone(row[0]) && plain(row[row.length - 1]);

function readTable(table: XmlElement, path: PaperPath, paper: Paper): void {
  paper.settle();
  const drawn = inside(table, path, 'w:tr').map((row) =>
    inside(row.element, row.path, 'w:tc').map((cell) =>
      readCell(cell.element, cell.path, paper),
    ),
  );
  if (drawn.length === 0) return;
  const mirrored =
    drawn.length > 1 &&
    drawn
      .slice(1)
      .every((row) => row.length === drawn[0].length && isMirrored(row));
  const from = paper.items.length;
  const whole = mirrored ? drawn.map((row) => row.toReversed()) : drawn;
  if (readWhole(whole, path, paper, mirrored)) {
    if (mirrored) paper.check(from);
    return;
  }
  readRows(drawn, paper);
}

/** The three shapes a whole table is read by. Answers false for any other, and nothing is read. */
function readWhole(
  rows: Cell[][],
  path: PaperPath,
  paper: Paper,
  mirrored: boolean,
): boolean {
  const [head, ...rest] = rows;
  const columnOf = (i: number) => (mirrored ? head.length - 1 - i : i);

  // One line per item: a row of titles over rows left empty.
  if (
    head.length >= 2 &&
    head.every(plain) &&
    rest.length >= 1 &&
    rest.every(
      (row) =>
        row.length >= 2 &&
        numbered(row[0]) &&
        row.slice(1).every((c) => c.empty),
    )
  ) {
    const before = paper.items[paper.items.length - 1];
    const group = paper.push({
      kind: 'GROUP',
      label:
        before?.kind === 'SECTION'
          ? before.label
              .replace(SECTION_ORDINAL, '')
              .replace(/^[\s:：–—-]+/u, '')
          : head.map((c) => asLabel(c.text)).join(' · '),
      anchor: { table: { at: path, firstRow: 1, rows: rest.length } },
    });
    head.forEach((cell, i) =>
      paper.field(
        cell.text,
        { label: cell.path, column: columnOf(i) },
        { groupIndex: group },
      ),
    );
    return true;
  }

  // Row names down the side and titles across the top, all empty inside.
  if (
    head.length >= 3 &&
    head.slice(1).every(plain) &&
    rest.length >= 1 &&
    rest.every(
      (row) =>
        row.length === head.length &&
        plain(row[0]) &&
        row.slice(1).every((c) => c.empty),
    )
  ) {
    for (const row of rest) {
      row.slice(1).forEach((cell, i) => {
        const label = `${asLabel(row[0].text)} — ${asLabel(head[i + 1].text)}`;
        paper.field(
          label,
          { label: row[0].path, cell: cell.path },
          {
            hint: asLabel(head[0].text) || null,
            dataType: typeOfLabel(asLabel(head[i + 1].text)),
            // One named line under the titles may be a line somebody filled as an example.
            doubt: rest.length === 1 ? 'TABLE_SHAPE' : null,
          },
        );
      });
    }
    return true;
  }

  // Signers side by side: their titles in one row, «الاسم … التوقيع … التاريخ» under each.
  const signers =
    rows.length >= 2 &&
    head.every(plain) &&
    rest.every(
      (row) =>
        row.length === head.length && row.every((c) => c.blanks > 0 || c.empty),
    ) &&
    rest.some((row) => row.some((c) => SIGNATURE_WORD.test(c.text)));
  if (!signers) return false;
  for (let column = 0; column < head.length; column += 1) {
    const whose = asLabel(head[column].text);
    for (const row of rest) {
      const cell = row[column];
      if (cell.empty && !cell.merged)
        paper.field('', { cell: cell.path }, { hint: whose });
      paper.besideBoxes(cell, whose);
    }
  }
  return true;
}

/** Row by row: words, and the place to write in beside them. */
function readRows(rows: Cell[][], paper: Paper): void {
  let open = -1;
  let emptyBefore = false;
  for (const drawn of rows) {
    const cells = drawn.filter((c) => !c.merged);
    if (cells.every((c) => c.empty)) {
      open = -1;
      // Room left under the words above it. One mark for it, however many rows it takes.
      if (cells.length > 0 && !emptyBefore)
        paper.field('', { cell: cells[0].path });
      emptyBefore = true;
      continue;
    }
    emptyBefore = false;
    if (cells.length === 1) {
      open = -1;
      oneCell(cells[0], paper);
      continue;
    }
    // A second line of boxes under the question of the line above.
    const continued = open >= 0 ? paper.items[open] : undefined;
    if (
      continued &&
      cells[0].empty &&
      cells.length === 2 &&
      cells[1].boxes > 0
    ) {
      for (const { options, boxes } of cells[1].lines.map(choicesAt)) {
        continued.options.push(...options);
        continued.anchor.boxes?.push(...boxes);
      }
      if (continued.dataType !== 'CHOICES' && continued.options.length > 2) {
        continued.dataType = 'CHOICE';
        continued.doubt = 'ONE_OR_MANY';
      }
      paper.besideBoxes(cells[1], continued.label);
      continue;
    }
    const from = paper.items.length;
    const mirrored = isMirrored(cells);
    open = readRow(mirrored ? cells.toReversed() : cells, paper);
    // One box and the words after it are read one way only.
    const sure = mirrored && cells.length === 2 && isLoneBox(cells[0]);
    if ((mirrored && !sure) || (!mirrored && cells[0].empty)) paper.check(from);
  }
}

/** Answers the place of a question whose boxes may go on in the next row, or -1. */
function readRow(row: Cell[], paper: Paper): number {
  let open = -1;
  for (let i = 0; i < row.length; i += 1) {
    const cell = row[i];
    const next = row[i + 1];
    if (cell.empty) {
      // An empty cell that nothing names: it is there, and a person says what it is for.
      if (!row.slice(0, i).some((c) => !c.empty)) continue;
      paper.field('', { cell: cell.path });
      continue;
    }
    if (!plain(cell)) {
      oneCell(cell, paper);
      continue;
    }
    if (next === undefined) {
      paper.push({
        kind: 'TEXT',
        label: cell.text,
        doubt: QUESTION_END.test(cell.text) ? 'NO_PLACE_FOR_ANSWER' : null,
        anchor: { label: cell.path },
      });
      continue;
    }
    if (next.empty) {
      if (SIGNATURE_WORD.test(cell.text) && !DATE_LABEL.test(cell.text)) {
        paper.push({
          kind: 'SIGNATURE',
          label: asLabel(cell.text),
          anchor: { label: cell.path, cell: next.path },
        });
      } else {
        paper.field(cell.text, { label: cell.path, cell: next.path });
      }
      i += 1;
      continue;
    }
    if (next.boxes > 0) {
      const read = next.lines.map(choicesAt).filter((c) => c.boxes.length > 0);
      // A cell that asks its own questions names each of them under the row's words.
      if (read.length > 1 && read.every((c) => c.lead !== '')) {
        paper.words(cell.text, cell.path);
        oneCell(next, paper);
      } else if (isLoneBox(next)) {
        paper.tick(cell.text, read[0].boxes[0], cell.path);
      } else {
        open = paper.choice(
          cell.text,
          read.flatMap((c) => c.options),
          read.flatMap((c) => c.boxes),
          cell.path,
        );
        paper.besideBoxes(next, asLabel(cell.text));
      }
      i += 1;
      continue;
    }
    if (next.blanks > 0) {
      const named = next.lines.some((l) =>
        l.tokens.some((t) => t.kind === 'text' && /\p{L}/u.test(t.value)),
      );
      for (const line of next.lines) {
        if (answers(line.tokens) === 0) {
          if (line.text !== '') paper.words(line.text, line.path);
        } else if (named) paper.blanks(line, asLabel(cell.text));
        else
          paper.field(cell.text, {
            label: cell.path,
            blank: { at: line.path, nth: 0 },
          });
      }
      paper.tablesOf(next);
      i += 1;
      continue;
    }
    // «١ | هل …؟ | ☐ نعم ☐ لا»: the words of this cell stand alone, and the next one has its place after it.
    if (row.slice(i + 2).some((c) => !plain(c))) {
      if (!ROW_NUMBER.test(cell.text)) {
        paper.words(cell.text, cell.path);
        if (row.slice(i + 2).some((c) => c.empty))
          paper.check(paper.items.length - 1);
      }
      continue;
    }
    // Cells of words alone: a printed table of the paper, kept as it reads.
    paper.words(
      row
        .slice(i)
        .map((c) => c.text)
        .join(' — '),
      cell.path,
    );
    break;
  }
  return open;
}

/** The words before the first box, and after each box until the next. What names an answer line is its own. */
function choicesAt(line: Line): {
  lead: string;
  options: string[];
  boxes: { at: PaperPath; nth: number }[];
} {
  let lead = '';
  const options: string[] = [];
  for (const token of line.tokens) {
    if (token.kind === 'checkbox') options.push('');
    else if (token.kind === 'text') {
      if (options.length === 0) lead += token.value;
      else options[options.length - 1] += token.value;
    } else if (options.length === 0) lead = '';
  }
  return {
    lead: asLabel(lead),
    options: options.map(tidy),
    boxes: options.map((_, nth) => ({ at: line.path, nth })),
  };
}

/** A cell standing alone is read as the page is. */
function oneCell(cell: Cell, paper: Paper): void {
  for (const line of cell.lines) paper.line(line);
  paper.settle();
  paper.tablesOf(cell);
}

function readBody(parent: XmlElement, path: PaperPath, paper: Paper): void {
  elementsOf(parent).forEach((child, i) => {
    const at = [...path, i];
    if (child.name === 'w:p') paper.line(readLine(child, at, paper));
    else if (child.name === 'w:tbl') readTable(child, at, paper);
    else if (child.name === 'w:sdt') {
      elementsOf(child).forEach((content, j) => {
        if (content.name === 'w:sdtContent')
          readBody(content, [...at, j], paper);
      });
    }
  });
}

/** The words of a header or a footer, its page numbers left out. */
function wordsOf(part: Buffer | undefined): string {
  if (!part) return '';
  return tidy(
    allElements(parseXml(part.toString('utf8')))
      .filter((e) => localName(e.name) === 't')
      .map((e) => e.children.filter((c) => typeof c === 'string').join(''))
      .join(''),
  );
}

function marginText(parts: Map<string, Buffer>, which: RegExp): string | null {
  const found = [...parts.keys()]
    .filter((name) => which.test(name))
    .sort()
    .map((name) => wordsOf(parts.get(name)))
    .filter((text) => text !== '');
  return [...new Set(found)].join('\n') || null;
}

export function readPaperParts(parts: Map<string, Buffer>): PaperReading {
  const source = parts.get('word/document.xml');
  if (!source) throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
  let document: XmlElement;
  try {
    document = parseXml(source.toString('utf8'));
  } catch (err) {
    if (err instanceof XmlUnreadable)
      throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
    throw err;
  }
  const body = firstChild(document, 'w:body');
  if (!body) throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
  const paper = new Paper();
  readBody(body, [], paper);
  paper.finish();
  const code = /^[A-Z]{2,}(-[A-Z0-9]+)+$/;
  const opening = paper.opening.filter((line) => !code.test(line));
  return {
    title: (opening[0] ?? '').slice(0, 300),
    subtitle: opening.slice(1).join('\n') || null,
    headerText: marginText(parts, /^word\/header\d*\.xml$/),
    footerText: marginText(parts, /^word\/footer\d*\.xml$/),
    items: paper.items,
  };
}

export function readPaper(file: Buffer): PaperReading {
  return readPaperParts(inspectWordForm(file));
}

export const BOX_GLYPH = new RegExp(`[${CHECKBOX_GLYPHS}]`, 'u');
