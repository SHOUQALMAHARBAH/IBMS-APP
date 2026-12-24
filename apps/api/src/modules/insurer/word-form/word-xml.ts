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

const ATTRIBUTE = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function attributesOf(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTRIBUTE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ATTRIBUTE.exec(source)) !== null) {
    out[match[1]] = decodeEntities(match[2] ?? match[3] ?? '');
  }
  return out;
}

/** A depth no real Word document reaches; a file that does is built to exhaust the stack. */
const MAX_DEPTH = 256;

export function parseXml(source: string): XmlElement {
  const root: XmlElement = { name: '#root', attributes: {}, children: [] };
  const stack: XmlElement[] = [root];
  let at = 0;
  while (at < source.length) {
    const open = source.indexOf('<', at);
    if (open < 0) {
      break;
    }
    if (open > at) {
      stack[stack.length - 1].children.push(
        decodeEntities(source.slice(at, open)),
      );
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
      stack[stack.length - 1].children.push(source.slice(open + 9, end));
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
    const close = source.indexOf('>', open + 1);
    if (close < 0) throw new XmlUnreadable('unterminated tag');
    const inner = source.slice(open + 1, close);
    if (inner.startsWith('/')) {
      const name = inner.slice(1).trim();
      const top = stack.pop();
      if (!top || top.name !== name || stack.length === 0) {
        throw new XmlUnreadable('mismatched closing tag');
      }
    } else {
      const selfClosing = inner.endsWith('/');
      const body = selfClosing ? inner.slice(0, -1) : inner;
      const space = body.search(/\s/);
      const name = space < 0 ? body : body.slice(0, space);
      if (name === '') throw new XmlUnreadable('a tag with no name');
      const element: XmlElement = {
        name,
        attributes: space < 0 ? {} : attributesOf(body.slice(space)),
        children: [],
      };
      stack[stack.length - 1].children.push(element);
      if (!selfClosing) {
        if (stack.length >= MAX_DEPTH)
          throw new XmlUnreadable('nested too deeply');
        stack.push(element);
      }
    }
    at = close + 1;
  }
  if (stack.length !== 1) throw new XmlUnreadable('unclosed element');
  const first = root.children.find(
    (child): child is XmlElement => typeof child !== 'string',
  );
  if (!first) throw new XmlUnreadable('no root element');
  return first;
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
