/**
 * THE SMALLEST XML READER THAT CAN READ A WORD DOCUMENT, AND NOTHING MORE.
 *
 * No general XML parser is used on an uploaded file on purpose: the two classic XML attacks —
 * an external entity that reads a server file, and an entity that expands into gigabytes — both
 * need a parser that HONOURS a `<!DOCTYPE>`. This one has no notion of an entity beyond the five
 * predefined ones and numeric references, and `word-form-reader.ts` refuses any part that
 * declares a DOCTYPE before this file is ever asked to read it.
 */

export interface XmlElement {
  name: string;
  attributes: Record<string, string>;
  children: XmlNode[];
}
export type XmlNode = XmlElement | string;

export class XmlUnreadable extends Error {}

const NAMED: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

export function decodeEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(
    /&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g,
    (whole, body: string) => {
      if (body.startsWith('#x') || body.startsWith('#X')) {
        const code = Number.parseInt(body.slice(2), 16);
        return Number.isFinite(code) && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : whole;
      }
      if (body.startsWith('#')) {
        const code = Number.parseInt(body.slice(1), 10);
        return Number.isFinite(code) && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : whole;
      }
      return NAMED[body] ?? whole;
    },
  );
}

/*
 * A HAND-WRITTEN SCANNER, NOT A REGULAR EXPRESSION — and the regex it replaced is why.
 *
 * `/([^\s=]+)\s*=\s*(?:"…"|'…')/g` is QUADRATIC on a tag that is one long run with no `=`: the
 * engine tries the name from every start position and walks to the end each time. A `.rels` part
 * holding `<a ` + 19 MB of `x` + `>` deflates to about 20 KB, passes every size limit, and held
 * the api's one thread for days (measured before the fix: 40k characters 2.7 s, 80k 10.3 s).
 * Found by review on 24 December, before merge. This walks the tag ONCE.
 */
function isSpace(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13;
}

function attributesOf(source: string): Record<string, string> {
  // No prototype: an attribute is named by the file, and `__proto__` is a name like any other.
  const out = Object.create(null) as Record<string, string>;
  const n = source.length;
  let at = 0;
  while (at < n) {
    while (at < n && isSpace(source.charCodeAt(at))) at += 1;
    const nameStart = at;
    while (
      at < n &&
      !isSpace(source.charCodeAt(at)) &&
      source.charCodeAt(at) !== 61 /* = */
    ) {
      at += 1;
    }
    const name = source.slice(nameStart, at);
    while (at < n && isSpace(source.charCodeAt(at))) at += 1;
    if (at >= n) break;
    if (source.charCodeAt(at) !== 61) {
      // A bare word with no value. Not XML; skipped rather than guessed at.
      if (name === '') at += 1;
      continue;
    }
    at += 1;
    while (at < n && isSpace(source.charCodeAt(at))) at += 1;
    const quote = source.charCodeAt(at);
    if (quote !== 34 && quote !== 39) {
      throw new XmlUnreadable('an attribute value with no quotes');
    }
    const end = source.indexOf(quote === 34 ? '"' : "'", at + 1);
    if (end < 0) throw new XmlUnreadable('unterminated attribute value');
    if (name !== '') out[name] = decodeEntities(source.slice(at + 1, end));
    at = end + 1;
  }
  return out;
}

/**
 * Where a tag that opens at `open` ends: the first `>` that is NOT inside a quoted value.
 *
 * ⚠️ `indexOf('>')` was the first version, and `Id="a>" TargetMode="External"` then ended the tag
 * inside its first attribute — so the attribute this reader exists to refuse on was never read.
 */
function tagEnd(source: string, open: number): number {
  let quote = 0;
  for (let at = open + 1; at < source.length; at += 1) {
    const code = source.charCodeAt(at);
    if (quote !== 0) {
      if (code === quote) quote = 0;
    } else if (code === 34 || code === 39) {
      quote = code;
    } else if (code === 62 /* > */) {
      return at;
    }
  }
  return -1;
}

/** `r:Relationship` → `Relationship`. A prefix is the file's choice; the local name is the element. */
export function localName(name: string): string {
  const colon = name.indexOf(':');
  return colon < 0 ? name : name.slice(colon + 1);
}

/** A depth no real Word document reaches; a file that does is built to exhaust the stack. */
const MAX_DEPTH = 256;

/**
 * What a walk over a part reports, in document order. A workbook's sheet can hold a hundred thousand
 * cells, so its reader listens to the walk and never builds the tree (module 3 item 7).
 */
export interface XmlVisitor {
  open(name: string, attributes: Record<string, string>): void;
  close(name: string): void;
  text(value: string): void;
}

/** ONE scanner for both readers: every refusal a hostile part meets is here, once. */
export function walkXml(source: string, visitor: XmlVisitor): void {
  const names: string[] = [];
  let elements = 0;
  let at = 0;
  while (at < source.length) {
    const open = source.indexOf('<', at);
    if (open < 0) {
      break;
    }
    if (open > at) {
      visitor.text(decodeEntities(source.slice(at, open)));
    }
    if (source.startsWith('<!--', open)) {
      const end = source.indexOf('-->', open + 4);
      if (end < 0) throw new XmlUnreadable('unterminated comment');
      at = end + 3;
      continue;
    }
    if (source.startsWith('<![CDATA[', open)) {
      const end = source.indexOf(']]>', open + 9);
      if (end < 0) throw new XmlUnreadable('unterminated CDATA');
      visitor.text(source.slice(open + 9, end));
      at = end + 3;
      continue;
    }
    if (source.startsWith('<?', open)) {
      const end = source.indexOf('?>', open + 2);
      if (end < 0) throw new XmlUnreadable('unterminated instruction');
      at = end + 2;
      continue;
    }
    if (source.startsWith('<!', open)) {
      throw new XmlUnreadable('a declaration this reader does not accept');
    }
    const close = tagEnd(source, open);
    if (close < 0) throw new XmlUnreadable('unterminated tag');
    const inner = source.slice(open + 1, close);
    if (inner.startsWith('/')) {
      const name = inner.slice(1).trim();
      if (names.pop() !== name) {
        throw new XmlUnreadable('mismatched closing tag');
      }
      visitor.close(name);
    } else {
      const selfClosing = inner.endsWith('/');
      const body = selfClosing ? inner.slice(0, -1) : inner;
      const space = body.search(/\s/);
      const name = space < 0 ? body : body.slice(0, space);
      if (name === '') throw new XmlUnreadable('a tag with no name');
      visitor.open(name, space < 0 ? {} : attributesOf(body.slice(space)));
      elements += 1;
      if (selfClosing) {
        visitor.close(name);
      } else {
        if (names.length + 1 >= MAX_DEPTH)
          throw new XmlUnreadable('nested too deeply');
        names.push(name);
      }
    }
    at = close + 1;
  }
  if (names.length !== 0) throw new XmlUnreadable('unclosed element');
  if (elements === 0) throw new XmlUnreadable('no root element');
}

export function parseXml(source: string): XmlElement {
  const root: XmlElement = { name: '#root', attributes: {}, children: [] };
  const stack: XmlElement[] = [root];
  walkXml(source, {
    open(name, attributes) {
      const element: XmlElement = { name, attributes, children: [] };
      stack[stack.length - 1].children.push(element);
      stack.push(element);
    },
    close() {
      stack.pop();
    },
    text(value) {
      stack[stack.length - 1].children.push(value);
    },
  });
  return root.children.find(
    (child): child is XmlElement => typeof child !== 'string',
  ) as XmlElement;
}

export function elementsOf(parent: XmlElement, name?: string): XmlElement[] {
  return parent.children.filter(
    (child): child is XmlElement =>
      typeof child !== 'string' && (name === undefined || child.name === name),
  );
}

export function firstChild(
  parent: XmlElement,
  name: string,
): XmlElement | undefined {
  return elementsOf(parent, name)[0];
}

/** Depth-first, the element itself excluded. */
export function findDescendant(
  parent: XmlElement,
  test: (element: XmlElement) => boolean,
): XmlElement | undefined {
  for (const child of elementsOf(parent)) {
    if (test(child)) return child;
    const deeper = findDescendant(child, test);
    if (deeper) return deeper;
  }
  return undefined;
}

/** Part names are case-INSENSITIVE in the package format, so `X.RELS` is a relationships part. */
export function isRelsPart(name: string): boolean {
  return name.toLowerCase().endsWith('.rels');
}

export function isXmlPart(name: string): boolean {
  return name.toLowerCase().endsWith('.xml') || isRelsPart(name);
}

/** Every element under `parent`, at any depth. Iterative: depth is the file's to choose. */
export function allElements(parent: XmlElement): XmlElement[] {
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
export function looseAttribute(element: XmlElement, wanted: string): string {
  for (const key of Object.keys(element.attributes)) {
    if (localName(key).toLowerCase() === wanted) return element.attributes[key];
  }
  return '';
}
