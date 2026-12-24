import { readZip, ZipRefused } from './zip-reader';
import {
  elementsOf,
  localName,
  findDescendant,
  firstChild,
  parseXml,
  XmlUnreadable,
  type XmlElement,
} from './word-xml';

/**
 * READING AN INSURER'S WORD FORM (owner decision 215).
 *
 * Two jobs, in this order and never the other way round:
 *
 *   1. `inspectWordForm` decides whether the file may be touched at all — by its CONTENT, because
 *      a name is whatever the sender typed (ruling 5).
 *   2. `proposeFields` reads the document body and PROPOSES fields. A proposal is not a form:
 *      nothing here writes a row, and the screen saves only what a person reviewed (ruling 2).
 *
 * ⛔ NOTHING IN THIS FILE OPENS A NETWORK CONNECTION OR A PATH. A relationship that points
 * outside the file is read as a string and is a reason to refuse; it is never followed.
 */

/** The store's own cap — `DocumentContent_byteSize_within_cap`, 2 MiB. One limit, not two. */
export const WORD_FORM_MAX_BYTES = 2 * 1024 * 1024;
/** What the archive may unpack to. A real form's XML is a few hundred kilobytes. */
export const WORD_FORM_MAX_UNPACKED_BYTES = 20 * 1024 * 1024;
/** How many parts it may list. A real form holds a few dozen. */
export const WORD_FORM_MAX_ENTRIES = 500;

export type WordFormRefusal =
  | 'WORD_FORM_FILE_TOO_LARGE'
  | 'WORD_FORM_NOT_A_WORD_DOCUMENT'
  | 'WORD_FORM_HAS_MACROS'
  | 'WORD_FORM_HAS_EXTERNAL_CONTENT'
  | 'WORD_FORM_HAS_ACTIVE_FIELD'
  | 'WORD_FORM_HAS_EMBEDDED_OBJECT'
  | 'WORD_FORM_UNPACKS_TOO_LARGE'
  | 'WORD_FORM_TOO_MANY_PARTS';

export class WordFormRefused extends Error {
  constructor(readonly code: WordFormRefusal) {
    super(code);
  }
}

const MAIN_DOCUMENT_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const HYPERLINK_RELATIONSHIP =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink';

/** Part names are case-INSENSITIVE in the package format, so `X.RELS` is a relationships part. */
function isRelsPart(name: string): boolean {
  return name.toLowerCase().endsWith('.rels');
}

function isXmlPart(name: string): boolean {
  return name.toLowerCase().endsWith('.xml') || isRelsPart(name);
}

/** Every element under `parent`, at any depth. Iterative: depth is the file's to choose. */
function allElements(parent: XmlElement): XmlElement[] {
  const out: XmlElement[] = [];
  const pending: XmlElement[] = [parent];
  while (pending.length > 0) {
    const next = pending.pop() as XmlElement;
    out.push(next);
    for (const child of next.children) {
      if (typeof child !== 'string') pending.push(child);
    }
  }
  return out;
}

/** An attribute by its LOCAL name, whatever prefix or letter case the file wrote it in. */
function looseAttribute(element: XmlElement, wanted: string): string {
  for (const key of Object.keys(element.attributes)) {
    if (localName(key).toLowerCase() === wanted) return element.attributes[key];
  }
  return '';
}

/**
 * The parts of a file that passed every check. Throws `WordFormRefused` otherwise.
 *
 * ⚠️ THE ORDER IS THE ORDER A READER IS TOLD THINGS IN. Size first, because it is the one
 * refusal that needs no parsing; then «is this an archive»; then «is it a Word document»; and
 * only then what is wrong INSIDE a Word document — a macro-enabled file is a Word document, and
 * telling its sender «this is not a Word file» would send them looking for the wrong fault.
 */
export function inspectWordForm(file: Buffer): Map<string, Buffer> {
  if (file.length > WORD_FORM_MAX_BYTES) {
    throw new WordFormRefused('WORD_FORM_FILE_TOO_LARGE');
  }
  let parts: Map<string, Buffer>;
  try {
    parts = readZip(file, {
      maxEntries: WORD_FORM_MAX_ENTRIES,
      maxUnpackedBytes: WORD_FORM_MAX_UNPACKED_BYTES,
    });
  } catch (err) {
    if (err instanceof ZipRefused) {
      if (err.reason === 'TOO_MANY_ENTRIES') {
        throw new WordFormRefused('WORD_FORM_TOO_MANY_PARTS');
      }
      if (err.reason === 'UNPACKS_TOO_LARGE') {
        throw new WordFormRefused('WORD_FORM_UNPACKS_TOO_LARGE');
      }
    }
    throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
  }

  const contentTypes = parts.get('[Content_Types].xml');
  const body = parts.get('word/document.xml');
  if (!contentTypes || !body) {
    throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
  }

  // A DOCTYPE is where both XML entity attacks begin, and no part Word writes carries one.
  for (const [name, bytes] of parts) {
    if (!isXmlPart(name)) continue;
    const text = bytes.toString('utf8');
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) {
      throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
    }
  }

  /*
   * THE CONTENT TYPES ARE PARSED, NOT SEARCHED AS TEXT.
   *
   * The first version tested the raw bytes, and `vba&#80;roject` — a character reference Word
   * reads as «vbaProject» — walked past it, with the plain document type sitting in a comment to
   * satisfy the other test. The parser decodes references and drops comments, so what is compared
   * here is what Word would see. Found by review on 24 December, before merge.
   */
  let typesRoot: XmlElement;
  try {
    typesRoot = parseXml(contentTypes.toString('utf8'));
  } catch {
    throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
  }
  const declaredTypes = allElements(typesRoot).map((element) =>
    looseAttribute(element, 'contenttype').trim().toLowerCase(),
  );
  const names = [...parts.keys()];
  // Macros: the project itself, or a main part that declares itself macro-enabled, or an
  // ActiveX control — each is code that runs when the file is opened.
  if (
    names.some((name) => /(^|\/)vbaProject\.bin$/i.test(name)) ||
    names.some((name) => /(^|\/)vbaData\.xml$/i.test(name)) ||
    names.some((name) => name.toLowerCase().startsWith('word/activex/')) ||
    declaredTypes.some(
      (type) =>
        type.includes('macroenabled') ||
        type.includes('vbaproject') ||
        type.includes('ms-office.activex'),
    )
  ) {
    throw new WordFormRefused('WORD_FORM_HAS_MACROS');
  }
  if (!declaredTypes.includes(MAIN_DOCUMENT_TYPE.toLowerCase())) {
    throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
  }

  // Anything Word would FETCH when the file is opened: a remote template, a linked picture, a
  // linked object, a frame. ⚠️ A plain hyperlink is not that — it is text a reader may click, and
  // nothing opens it for them — so a form that prints its insurer's web address is accepted.
  //
  // ⛔ EVERY element of every relationships part, by LOCAL name and at any depth. The first
  // version asked for children literally named `Relationship`, and a part that declares a prefix
  // (`<r:Relationship …>`, which Word reads identically) matched nothing and was accepted.
  for (const [name, bytes] of parts) {
    if (!isRelsPart(name)) continue;
    let rels: XmlElement;
    try {
      rels = parseXml(bytes.toString('utf8'));
    } catch {
      throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
    }
    for (const rel of allElements(rels)) {
      if (
        looseAttribute(rel, 'targetmode').trim().toLowerCase() === 'external' &&
        looseAttribute(rel, 'type').trim() !== HYPERLINK_RELATIONSHIP
      ) {
        throw new WordFormRefused('WORD_FORM_HAS_EXTERNAL_CONTENT');
      }
    }
  }
  refuseEmbeddedObjects(parts, declaredTypes);
  refuseActiveFields(parts);
  return parts;
}

/*
 * 🔴 MEASURED BY THE COORDINATOR ON HIS OWN FILES (module 6, part 0) — FOUR THINGS PASSED THAT
 * SHOULD NOT. The original file is kept and handed back to an employee who OPENS it in Word, so
 * what matters is what Word does on opening, not only what this reader would do.
 *
 * (a) A FIELD CODE THAT RUNS OR FETCHES. `DDE`/`DDEAUTO` start another program; `INCLUDETEXT`,
 * `INCLUDEPICTURE`, `LINK` and `IMPORT` pull a file or an address into the document. Word writes
 * an instruction either whole, in `w:fldSimple w:instr="…"`, or in pieces: `w:instrText` runs
 * between a `begin` and a `separate`/`end` mark — «INCLUDE» in one run and «TEXT» in the next is
 * the same instruction. So the pieces of ONE field are joined before they are read, with a stack
 * because a field may sit inside another field's instruction.
 */
const ACTIVE_FIELD =
  /^\s*(DDEAUTO|DDE|INCLUDETEXT|INCLUDEPICTURE|LINK|IMPORT)(?![A-Za-z])/i;

function isWordXmlPart(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.startsWith('word/') && lower.endsWith('.xml');
}

function refuseActiveFields(parts: Map<string, Buffer>): void {
  for (const [name, bytes] of parts) {
    if (!isWordXmlPart(name)) continue;
    let root: XmlElement;
    try {
      root = parseXml(bytes.toString('utf8'));
    } catch {
      throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
    }
    const open: string[] = [];
    let loose = '';
    const check = (instruction: string): void => {
      if (ACTIVE_FIELD.test(instruction)) {
        throw new WordFormRefused('WORD_FORM_HAS_ACTIVE_FIELD');
      }
    };
    // Document order, iteratively: a stack of [element, next child index].
    const walk: [XmlElement, number][] = [[root, 0]];
    while (walk.length > 0) {
      const frame = walk[walk.length - 1];
      const [element, index] = frame;
      if (index === 0) {
        const local = localName(element.name);
        if (local === 'fldSimple') {
          check(looseAttribute(element, 'instr'));
        } else if (local === 'fldChar') {
          const kind = looseAttribute(element, 'fldchartype').toLowerCase();
          if (kind === 'begin') {
            open.push('');
          } else if (open.length > 0) {
            check(open[open.length - 1]);
            if (kind === 'end') open.pop();
          }
        } else if (local === 'instrText' || local === 'delInstrText') {
          const text = element.children
            .filter((c): c is string => typeof c === 'string')
            .join('');
          if (open.length > 0) open[open.length - 1] += text;
          else loose += text;
        }
      }
      let next: XmlElement | undefined;
      let at = index;
      while (at < element.children.length && next === undefined) {
        const child = element.children[at];
        at += 1;
        if (typeof child !== 'string') next = child;
      }
      frame[1] = at;
      if (next) walk.push([next, 0]);
      else walk.pop();
    }
    // A field never closed, or instruction text outside any field: read it all the same.
    for (const instruction of open) check(instruction);
    check(loose);
  }
}

/*
 * (b) AN EMBEDDED OBJECT. A spreadsheet, a package, an executable wrapped as an «object», an
 * ActiveX control: the employee double-clicks it inside the form and it opens. It is found by
 * where it is stored, by what the package declares it to be, by the relationship that points at
 * it, and by the element that draws it — any one is enough.
 */
function refuseEmbeddedObjects(
  parts: Map<string, Buffer>,
  declaredTypes: string[],
): void {
  const refuse = (): never => {
    throw new WordFormRefused('WORD_FORM_HAS_EMBEDDED_OBJECT');
  };
  for (const name of parts.keys()) {
    const lower = `/${name.toLowerCase()}`;
    if (lower.includes('/embeddings/') || lower.includes('/activex/')) refuse();
    if (/\.(ole|exe|dll|scr|js|vbs|bat|cmd|ps1)$/.test(lower)) refuse();
  }
  if (
    declaredTypes.some(
      (type) => type.includes('oleobject') || type.includes('activex'),
    )
  ) {
    refuse();
  }
  for (const [name, bytes] of parts) {
    if (isRelsPart(name)) {
      // Already parsed once above without error.
      for (const rel of allElements(parseXml(bytes.toString('utf8')))) {
        const type = looseAttribute(rel, 'type').trim().toLowerCase();
        if (/\/(oleobject|package|control|activexcontrol\w*)$/.test(type)) {
          refuse();
        }
      }
    } else if (isWordXmlPart(name)) {
      let root: XmlElement;
      try {
        root = parseXml(bytes.toString('utf8'));
      } catch {
        throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
      }
      for (const element of allElements(root)) {
        const local = localName(element.name).toLowerCase();
        if (
          local === 'oleobject' ||
          local === 'control' ||
          local === 'object'
        ) {
          refuse();
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The proposal
// ---------------------------------------------------------------------------------------------

export type ProposedFieldType = 'TEXT' | 'NUMBER' | 'DATE' | 'ENUM' | 'BOOLEAN';

/** Where in the document a proposed field was found — shown beside it on the review screen. */
export type ProposedFieldSource = 'TABLE' | 'BLANK' | 'CHECKBOX' | 'CONTROL';

export interface ProposedField {
  fieldKey: string;
  labelAr: string | null;
  labelEn: string | null;
  dataType: ProposedFieldType;
  options: string[];
  displayOrder: number;
  source: ProposedFieldSource;
}

/**
 * What the reader saw and could NOT turn into a field (ruling 3: «state honestly on screen what
 * was not recognised»). A kind, and where there is text, the text — never a guess at a field.
 */
export type UnrecognisedKind =
  'LABEL_WITHOUT_ANSWER_SPACE' | 'REPEATING_TABLE' | 'PICTURE' | 'TEXT_BOX';

export interface UnrecognisedItem {
  kind: UnrecognisedKind;
  text: string | null;
  count: number;
}

export interface WordFormProposal {
  fields: ProposedField[];
  unrecognised: UnrecognisedItem[];
  /**
   * How many fields the file HOLDS. Greater than `fields.length` when the proposal was cut at
   * `WORD_FORM_MAX_PROPOSED_FIELDS` — and the screen says so, in both numbers, never silently.
   */
  fieldsFound: number;
}

/**
 * (c) 150,000 blanks produced 150,000 proposed fields (measured by the coordinator). A form
 * template saves at most this many — the save's own `@ArrayMaxSize(300)` — so a longer proposal
 * could never have been saved, only drawn. The first 300 are proposed and the count is stated.
 */
export const WORD_FORM_MAX_PROPOSED_FIELDS = 300;

type Token =
  | { kind: 'text'; value: string }
  | { kind: 'blank' }
  | { kind: 'checkbox' }
  | { kind: 'control'; dataType: ProposedFieldType; options: string[] };

export const CHECKBOX_GLYPHS = '☐☑☒□▢◻◽⬜❏❐❑❒○◯⭕';
const CHECKBOX_SPLIT = new RegExp(`([${CHECKBOX_GLYPHS}])`, 'u');
/** Wingdings code points Word uses for an empty or ticked box when it writes `w:sym`. */
const WINGDINGS_BOXES = new Set([
  'F06F',
  'F070',
  'F071',
  'F072',
  'F0A8',
  'F0FE',
  'F0FD',
]);
/** Three underscores, four dots or two ellipses in a row: an answer line drawn in characters. */
export const BLANK_RUN = /(_{3,}|\.{4,}|…{2,}|ـ{4,})/u;

function attr(
  element: XmlElement | undefined,
  name: string,
): string | undefined {
  return element?.attributes[name];
}

function isUnderlined(run: XmlElement): boolean {
  const properties = firstChild(run, 'w:rPr');
  const underline = properties ? firstChild(properties, 'w:u') : undefined;
  if (!underline) return false;
  const value = attr(underline, 'w:val');
  return value !== 'none';
}

function pushText(tokens: Token[], value: string): void {
  if (value === '') return;
  for (const piece of value.split(CHECKBOX_SPLIT)) {
    if (piece === '') continue;
    if (piece.length <= 2 && CHECKBOX_GLYPHS.includes(piece)) {
      tokens.push({ kind: 'checkbox' });
      continue;
    }
    for (const part of piece.split(BLANK_RUN)) {
      if (part === '') continue;
      if (BLANK_RUN.test(part) && part.replace(BLANK_RUN, '') === '') {
        tokens.push({ kind: 'blank' });
      } else {
        const last = tokens[tokens.length - 1];
        if (last && last.kind === 'text') last.value += part;
        else tokens.push({ kind: 'text', value: part });
      }
    }
  }
}

function controlOf(sdt: XmlElement): Token | null {
  const properties = firstChild(sdt, 'w:sdtPr');
  if (!properties) return null;
  if (
    firstChild(properties, 'w14:checkbox') ||
    firstChild(properties, 'w:checkbox')
  ) {
    return { kind: 'checkbox' };
  }
  if (firstChild(properties, 'w:date')) {
    return { kind: 'control', dataType: 'DATE', options: [] };
  }
  const list =
    firstChild(properties, 'w:dropDownList') ??
    firstChild(properties, 'w:comboBox');
  if (list) {
    const options = elementsOf(list, 'w:listItem')
      .map((item) => attr(item, 'w:displayText') ?? attr(item, 'w:value') ?? '')
      .map((option) => option.trim())
      .filter((option) => option !== '');
    return { kind: 'control', dataType: 'ENUM', options };
  }
  if (
    firstChild(properties, 'w:text') ||
    firstChild(properties, 'w:richText')
  ) {
    return { kind: 'control', dataType: 'TEXT', options: [] };
  }
  return null;
}

interface Tally {
  pictures: number;
  textBoxes: number;
}

function readRun(run: XmlElement, tokens: Token[], tally: Tally): void {
  const underlined = isUnderlined(run);
  for (const child of elementsOf(run)) {
    switch (child.name) {
      case 'w:t': {
        const value = child.children
          .filter((c): c is string => typeof c === 'string')
          .join('');
        // An underlined run of nothing but spaces is the other way an answer line is drawn.
        if (underlined && value.trim() === '' && value.length >= 3) {
          tokens.push({ kind: 'blank' });
        } else {
          pushText(tokens, value);
        }
        break;
      }
      case 'w:tab':
        if (underlined) tokens.push({ kind: 'blank' });
        else pushText(tokens, ' ');
        break;
      case 'w:br':
      case 'w:cr':
        pushText(tokens, ' ');
        break;
      case 'w:sym':
        if (WINGDINGS_BOXES.has((attr(child, 'w:char') ?? '').toUpperCase())) {
          tokens.push({ kind: 'checkbox' });
        }
        break;
      case 'w:fldChar': {
        const data = firstChild(child, 'w:ffData');
        if (!data) break;
        if (firstChild(data, 'w:checkBox')) tokens.push({ kind: 'checkbox' });
        else if (firstChild(data, 'w:textInput'))
          tokens.push({ kind: 'blank' });
        else if (firstChild(data, 'w:ddList')) {
          const list = firstChild(data, 'w:ddList') as XmlElement;
          tokens.push({
            kind: 'control',
            dataType: 'ENUM',
            options: elementsOf(list, 'w:listEntry')
              .map((entry) => (attr(entry, 'w:val') ?? '').trim())
              .filter((option) => option !== ''),
          });
        }
        break;
      }
      case 'w:drawing':
      case 'w:pict':
      case 'w:object':
        if (findDescendant(child, (e) => e.name === 'w:txbxContent')) {
          tally.textBoxes += 1;
        } else {
          tally.pictures += 1;
        }
        break;
      case 'mc:AlternateContent':
        // A text box is written twice — once per rendering engine — and its text is laid out
        // off the page's flow, so where its label stands relative to a blank cannot be known.
        tally.textBoxes += 1;
        break;
      default:
        break;
    }
  }
}

function readInline(parent: XmlElement, tokens: Token[], tally: Tally): void {
  for (const child of elementsOf(parent)) {
    switch (child.name) {
      case 'w:r':
        readRun(child, tokens, tally);
        break;
      case 'w:sdt': {
        const control = controlOf(child);
        if (control) {
          tokens.push(control);
        } else {
          const content = firstChild(child, 'w:sdtContent');
          if (content) readInline(content, tokens, tally);
        }
        break;
      }
      case 'w:hyperlink':
      case 'w:smartTag':
      case 'w:ins':
      case 'w:fldSimple':
        readInline(child, tokens, tally);
        break;
      default:
        break;
    }
  }
}

function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const LABEL_LEAD = new Set([...' \t\n\r:：؛،,.-–—*•·)]']);
const LABEL_TAIL = new Set([...' \t\n\r:：؛،,-–—([']);
/** Longer than any label a form prints; what is past it is not read as part of one. */
const LABEL_SCAN_LIMIT = 2000;

/*
 * TRIMMED BY WALKING IN FROM EACH END, NOT BY A REGULAR EXPRESSION.
 *
 * `/[\s:…]+$/` is quadratic on a long run of those characters followed by anything else: the
 * engine starts the run at every position and fails at the end each time. One `<w:t>` of 19 MB
 * of colons — about 20 KB compressed — held the api for hours (measured before the fix: 80k
 * characters 8.8 s). Found by review on 24 December, before merge.
 */
export function asLabel(text: string): string {
  const value = tidy(text.slice(0, LABEL_SCAN_LIMIT));
  let from = 0;
  let to = value.length;
  while (from < to && LABEL_LEAD.has(value[from])) from += 1;
  while (to > from && LABEL_TAIL.has(value[to - 1])) to -= 1;
  return value.slice(from, to);
}

function endsAsQuestion(text: string): boolean {
  return /[:：؟?]\s*$/u.test(tidy(text));
}

const ARABIC = /[\u0600-\u06FF]/u;
const DATE_WORDS = /تاريخ|\bdate\b|\bdob\b/iu;
const NUMBER_WORDS =
  /مبلغ|قيمة|عدد|سعر|نسبة|مساحة|\bamount\b|\bvalue\b|\bnumber of\b|\bsum\b|\bprice\b|\bquantity\b/iu;
const YES = new Set(['نعم', 'yes', 'y', 'يوجد']);
const NO = new Set(['لا', 'no', 'n', 'لا يوجد']);

function guessType(label: string): ProposedFieldType {
  if (DATE_WORDS.test(label)) return 'DATE';
  if (NUMBER_WORDS.test(label)) return 'NUMBER';
  return 'TEXT';
}

function isYesNo(options: string[]): boolean {
  if (options.length !== 2) return false;
  const [a, b] = options.map((o) => o.toLowerCase());
  return (YES.has(a) && NO.has(b)) || (NO.has(a) && YES.has(b));
}

class Proposal {
  readonly fields: ProposedField[] = [];
  private readonly loose = new Map<string, UnrecognisedItem>();
  /** A line ending in a colon or a question mark, waiting to see whether choices follow it. */
  private pendingQuestion: string | null = null;
  private pendingOptions: string[] = [];
  readonly tally: Tally = { pictures: 0, textBoxes: 0 };
  private found = 0;

  add(
    rawLabel: string,
    dataType: ProposedFieldType,
    source: ProposedFieldSource,
    options: string[] = [],
  ): void {
    const label = asLabel(rawLabel).slice(0, 200);
    // A «label» with no letter in it is the punctuation between two blanks of ONE answer —
    // the slashes of «____ / ____ / ________» — and not a second and third field.
    if (!/\p{L}/u.test(label)) return;
    this.found += 1;
    if (this.fields.length >= WORD_FORM_MAX_PROPOSED_FIELDS) return;
    const arabic = ARABIC.test(label);
    this.fields.push({
      fieldKey: `field_${this.fields.length + 1}`,
      labelAr: arabic ? label : null,
      labelEn: arabic ? null : label,
      dataType,
      options: dataType === 'ENUM' ? options.slice(0, 100) : [],
      displayOrder: this.fields.length,
      source,
    });
  }

  note(kind: UnrecognisedKind, text: string | null, count = 1): void {
    const key = `${kind}|${text ?? ''}`;
    const existing = this.loose.get(key);
    if (existing) existing.count += count;
    else this.loose.set(key, { kind, text, count });
  }

  /** Close a question that was collecting one-box-per-line choices. */
  flush(): void {
    if (this.pendingQuestion !== null) {
      if (this.pendingOptions.length >= 2) {
        if (isYesNo(this.pendingOptions)) {
          this.add(this.pendingQuestion, 'BOOLEAN', 'CHECKBOX');
        } else {
          this.add(
            this.pendingQuestion,
            'ENUM',
            'CHECKBOX',
            this.pendingOptions,
          );
        }
      } else if (this.pendingOptions.length === 1) {
        this.add(this.pendingOptions[0], 'BOOLEAN', 'CHECKBOX');
        this.note('LABEL_WITHOUT_ANSWER_SPACE', asLabel(this.pendingQuestion));
      } else {
        this.note('LABEL_WITHOUT_ANSWER_SPACE', asLabel(this.pendingQuestion));
      }
    }
    this.pendingQuestion = null;
    this.pendingOptions = [];
  }

  paragraph(tokens: Token[]): void {
    const text = tidy(
      tokens.map((t) => (t.kind === 'text' ? t.value : ' ')).join(''),
    );
    const boxes = tokens.filter((t) => t.kind === 'checkbox').length;
    const answers = tokens.filter(
      (t) => t.kind === 'blank' || t.kind === 'control',
    ).length;

    if (boxes === 0 && answers === 0) {
      if (text === '') {
        // An empty line ends a list of choices; it does not end a question still waiting for one.
        if (this.pendingOptions.length > 0) this.flush();
        return;
      }
      this.flush();
      if (endsAsQuestion(text)) this.pendingQuestion = text;
      return;
    }

    if (boxes > 0) {
      // The text before the first box is the question; the text after each box is its choice.
      let lead = '';
      const options: string[] = [];
      let seenBox = false;
      for (const token of tokens) {
        if (token.kind === 'checkbox') {
          seenBox = true;
          options.push('');
        } else if (token.kind === 'text') {
          if (!seenBox) lead += token.value;
          else options[options.length - 1] += token.value;
        }
      }
      const named = options.map(asLabel).filter((o) => o !== '');
      const question = asLabel(lead);

      if (boxes === 1) {
        const choice = named[0] ?? question;
        if (this.pendingQuestion !== null && named[0] && question === '') {
          this.pendingOptions.push(named[0]);
          return;
        }
        this.flush();
        if (choice) this.add(choice, 'BOOLEAN', 'CHECKBOX');
        return;
      }

      if (question !== '') {
        this.flush();
        if (isYesNo(named)) this.add(question, 'BOOLEAN', 'CHECKBOX');
        else if (named.length >= 2)
          this.add(question, 'ENUM', 'CHECKBOX', named);
        else this.add(question, 'BOOLEAN', 'CHECKBOX');
        return;
      }
      if (this.pendingQuestion !== null && this.pendingOptions.length === 0) {
        this.pendingOptions = named;
        this.flush();
        return;
      }
      this.flush();
      for (const choice of named) this.add(choice, 'BOOLEAN', 'CHECKBOX');
      return;
    }

    // Answer lines and content controls: the text since the previous one is the label.
    let label = '';
    let found = 0;
    const carried = this.pendingQuestion;
    this.pendingQuestion = null;
    this.pendingOptions = [];
    for (const token of tokens) {
      if (token.kind === 'text') {
        label += token.value;
        continue;
      }
      let name = asLabel(label);
      // A blank on its own line, under a line that ended in a colon, answers that line.
      if (name === '' && found === 0 && carried !== null)
        name = asLabel(carried);
      if (name !== '') {
        if (token.kind === 'control') {
          this.add(
            name,
            token.dataType === 'TEXT' ? guessType(name) : token.dataType,
            'CONTROL',
            token.options,
          );
        } else {
          this.add(name, guessType(name), 'BLANK');
        }
        found += 1;
      }
      label = '';
    }
    if (found === 0 && carried !== null) {
      this.note('LABEL_WITHOUT_ANSWER_SPACE', asLabel(carried));
    }
  }

  finish(): WordFormProposal {
    this.flush();
    if (this.tally.pictures > 0)
      this.note('PICTURE', null, this.tally.pictures);
    if (this.tally.textBoxes > 0)
      this.note('TEXT_BOX', null, this.tally.textBoxes);
    return {
      fields: this.fields,
      unrecognised: [...this.loose.values()],
      fieldsFound: this.found,
    };
  }
}

interface Cell {
  element: XmlElement;
  paragraphs: Token[][];
  text: string;
  hasAnswer: boolean;
  hasTable: boolean;
}

function readCell(cell: XmlElement, tally: Tally): Cell {
  const paragraphs: Token[][] = [];
  let hasTable = false;
  for (const child of elementsOf(cell)) {
    if (child.name === 'w:p') {
      const tokens: Token[] = [];
      readInline(child, tokens, tally);
      paragraphs.push(tokens);
    } else if (child.name === 'w:tbl') {
      hasTable = true;
    }
  }
  const flat = paragraphs.flat();
  return {
    element: cell,
    paragraphs,
    text: tidy(flat.map((t) => (t.kind === 'text' ? t.value : ' ')).join('')),
    hasAnswer: flat.some((t) => t.kind !== 'text'),
    hasTable,
  };
}

function rowsOf(table: XmlElement): XmlElement[] {
  const rows: XmlElement[] = [];
  for (const child of elementsOf(table)) {
    if (child.name === 'w:tr') rows.push(child);
    else if (child.name === 'w:sdt') {
      const content = firstChild(child, 'w:sdtContent');
      if (content) rows.push(...elementsOf(content, 'w:tr'));
    }
  }
  return rows;
}

function readTable(table: XmlElement, proposal: Proposal): void {
  proposal.flush();
  const rows = rowsOf(table).map((row) =>
    elementsOf(row, 'w:tc').map((cell) => readCell(cell, proposal.tally)),
  );
  if (rows.length === 0) return;

  const blankCell = (cell: Cell): boolean =>
    cell.text === '' && !cell.hasAnswer && !cell.hasTable;
  const labelCell = (cell: Cell): boolean =>
    cell.text !== '' && !cell.hasAnswer && !cell.hasTable;

  // A grid: a first row of headings over rows left empty to be filled in, one line per item
  // (drivers, vehicles, previous claims). ⚠️ A flat form has no «one line per item», so the
  // columns are proposed ONCE and the screen is told that the table repeats.
  const [head, ...rest] = rows;
  const isGrid =
    head.length >= 2 &&
    head.every(labelCell) &&
    rest.length >= 1 &&
    rest.every(
      (row) =>
        row.length >= 2 && row.slice(1).every(blankCell) && !row[0].hasAnswer,
    );
  if (isGrid) {
    // A first column of row NAMES over empty cells is a two-way table; a first column that is
    // empty or only numbers the lines is the repeating kind.
    const namedRows = rest.filter(
      (row) => row[0].text !== '' && !/^[\d٠-٩.\-)\s]+$/u.test(row[0].text),
    );
    if (namedRows.length === 0 || head.length > 2) {
      for (const cell of head)
        proposal.add(cell.text, guessType(cell.text), 'TABLE');
      proposal.note(
        'REPEATING_TABLE',
        asLabel(head.map((c) => c.text).join(' · ')),
      );
      return;
    }
  }

  for (const row of rows) {
    for (let i = 0; i < row.length; i += 1) {
      const cell = row[i];
      if (cell.hasTable) {
        for (const inner of elementsOf(cell.element, 'w:tbl')) {
          readTable(inner, proposal);
        }
        continue;
      }
      if (cell.hasAnswer) {
        for (const tokens of cell.paragraphs) proposal.paragraph(tokens);
        proposal.flush();
        continue;
      }
      if (labelCell(cell)) {
        const next = row[i + 1];
        if (next && blankCell(next)) {
          proposal.add(cell.text, guessType(cell.text), 'TABLE');
          i += 1;
        } else if (next && next.hasAnswer && endsAsQuestion(cell.text)) {
          // «السؤال:» in one cell and its boxes or blank in the next.
          const before = proposal.fields.length;
          for (const tokens of next.paragraphs) {
            proposal.paragraph([
              { kind: 'text', value: `${cell.text} ` },
              ...tokens,
            ]);
          }
          proposal.flush();
          if (proposal.fields.length > before) i += 1;
        } else if (endsAsQuestion(cell.text)) {
          proposal.note('LABEL_WITHOUT_ANSWER_SPACE', asLabel(cell.text));
        }
      }
    }
  }
}

function readBlocks(parent: XmlElement, proposal: Proposal): void {
  for (const child of elementsOf(parent)) {
    switch (child.name) {
      case 'w:p': {
        const tokens: Token[] = [];
        readInline(child, tokens, proposal.tally);
        proposal.paragraph(tokens);
        break;
      }
      case 'w:tbl':
        readTable(child, proposal);
        break;
      case 'w:sdt': {
        const content = firstChild(child, 'w:sdtContent');
        if (content) readBlocks(content, proposal);
        break;
      }
      default:
        break;
    }
  }
}

/**
 * The fields this document appears to ask for, and what it holds that could not be read as one.
 *
 * ⚠️ AN EMPTY `fields` IS AN ANSWER, NOT A FAILURE (ruling 3): a document with no recognisable
 * field opens the empty builder with a sentence. Only a body that is not readable XML at all is
 * refused, as «not a Word document».
 */
export function proposeFields(parts: Map<string, Buffer>): WordFormProposal {
  const source = parts.get('word/document.xml');
  if (!source) throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
  let document: XmlElement;
  try {
    document = parseXml(source.toString('utf8'));
  } catch (err) {
    if (err instanceof XmlUnreadable) {
      throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
    }
    throw err;
  }
  const body =
    document.name === 'w:document' ? firstChild(document, 'w:body') : undefined;
  if (!body) throw new WordFormRefused('WORD_FORM_NOT_A_WORD_DOCUMENT');
  const proposal = new Proposal();
  readBlocks(body, proposal);
  return proposal.finish();
}

export function readWordForm(file: Buffer): WordFormProposal {
  return proposeFields(inspectWordForm(file));
}
