import { escapeHtml } from '../../document-generation/document-html.util';
import { childElements, textOfNode } from './word-form-writer';
import { oldTick } from './word-old-fields';
import type { PaperPath } from './word-paper-reader';
import {
  allElements,
  elementsOf,
  firstChild,
  localName,
  looseAttribute,
  parseXml,
  type XmlElement,
} from './word-xml';

/**
 * OWNER DECISION 249 — THE PAPER AS IT LOOKS, drawn from the Word file itself.
 *
 * It serves two readers: the office, which sees its paper beside the form that came out of it, and the
 * printer, which turns the filled file into the page the customer signs. Its tables, shading, borders,
 * colours, pictures, header and footer are the file's own.
 *
 * ⛔ The file's words are escaped and nothing it names is fetched: a picture is embedded from the
 * file's own parts, a link is drawn as text, and a field shows the value the file last stored.
 */

interface Look {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  background?: string;
  /** Points. */
  size?: number;
}

interface BlockLook extends Look {
  align?: string;
  before?: number;
  after?: number;
  heading?: number;
}

const HEX = /^[0-9A-Fa-f]{6}$/;
/**
 * ⛔ Nothing of the file is written inside a tag but a number, six hex digits, or a word of these two lists:
 * any other value is whatever whoever wrote the file put there, a quotation mark and a script included.
 */
const VERTICAL: ReadonlyMap<string, string> = new Map([
  ['center', 'middle'],
  ['bottom', 'bottom'],
]);
const IMAGE_TYPES: ReadonlyMap<string, string> = new Map([
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['gif', 'image/gif'],
]);

const on = (
  parent: XmlElement | undefined,
  name: string,
): boolean | undefined => {
  const found = parent ? firstChild(parent, name) : undefined;
  if (!found) return undefined;
  return !['0', 'false', 'none'].includes(looseAttribute(found, 'val'));
};

const number = (
  element: XmlElement | undefined,
  name: string,
): number | undefined => {
  const value = element ? Number(looseAttribute(element, name)) : Number.NaN;
  return Number.isFinite(value) &&
    element &&
    looseAttribute(element, name) !== ''
    ? value
    : undefined;
};

function lookOfRun(rPr: XmlElement | undefined): Look {
  if (!rPr) return {};
  const color = firstChild(rPr, 'w:color');
  const shade = firstChild(rPr, 'w:shd');
  const colorValue = color ? looseAttribute(color, 'val') : '';
  const shadeValue = shade ? looseAttribute(shade, 'fill') : '';
  const half = number(
    firstChild(rPr, 'w:szCs') ?? firstChild(rPr, 'w:sz'),
    'val',
  );
  const look: Look = {
    bold: on(rPr, 'w:b') ?? on(rPr, 'w:bCs'),
    italic: on(rPr, 'w:i'),
    underline: on(rPr, 'w:u'),
    strike: on(rPr, 'w:strike'),
    color: HEX.test(colorValue) ? `#${colorValue}` : undefined,
    background: HEX.test(shadeValue) ? `#${shadeValue}` : undefined,
    size: half === undefined ? undefined : half / 2,
  };
  return Object.fromEntries(
    Object.entries(look).filter(([, v]) => v !== undefined),
  );
}

interface Context {
  parts: Map<string, Buffer>;
  images: Map<string, string>;
  styles: Map<string, { run: Look; block: BlockLook; name: string }>;
  numbering: Map<string, string[]>;
  counters: Map<string, number[]>;
  /** Draws `data-at`, so the review screen can point at the place a field came from. */
  withPlaces: boolean;
}

function readStyles(parts: Map<string, Buffer>): Context['styles'] {
  const found: Context['styles'] = new Map();
  const source = parts.get('word/styles.xml');
  if (!source) return found;
  const root = parseXml(source.toString('utf8'));
  const all = elementsOf(root, 'w:style');
  const byId = new Map(all.map((s) => [looseAttribute(s, 'styleid'), s]));
  for (const [id, style] of byId) {
    const chain: XmlElement[] = [];
    let here: XmlElement | undefined = style;
    while (here && chain.length < 10) {
      chain.unshift(here);
      const based: XmlElement | undefined = firstChild(here, 'w:basedOn');
      here = based ? byId.get(looseAttribute(based, 'val')) : undefined;
    }
    const nameElement = firstChild(style, 'w:name');
    found.set(id, {
      name: nameElement ? looseAttribute(nameElement, 'val') : id,
      run: Object.assign(
        {},
        ...chain.map((s) => lookOfRun(firstChild(s, 'w:rPr'))),
      ) as Look,
      block: Object.assign(
        {},
        ...chain.map((s) => lookOfBlock(firstChild(s, 'w:pPr'))),
      ) as BlockLook,
    });
  }
  return found;
}

function lookOfBlock(pPr: XmlElement | undefined): BlockLook {
  if (!pPr) return {};
  const spacing = firstChild(pPr, 'w:spacing');
  const jc = firstChild(pPr, 'w:jc');
  const align = jc ? looseAttribute(jc, 'val') : '';
  const before = number(spacing, 'before');
  const after = number(spacing, 'after');
  const rtl = on(pPr, 'w:bidi') ?? false;
  const look: BlockLook = {};
  // In a right-to-left paragraph Word's «right» and «left» are the end and the start of the line.
  if (align === 'center') look.align = 'center';
  else if (align === 'both' || align === 'distribute') look.align = 'justify';
  else if (align === 'right') look.align = rtl ? 'start' : 'right';
  else if (align === 'left') look.align = rtl ? 'start' : 'left';
  else if (align === 'end') look.align = 'end';
  if (before !== undefined) look.before = before / 20;
  if (after !== undefined) look.after = after / 20;
  return look;
}

function readNumbering(parts: Map<string, Buffer>): Map<string, string[]> {
  const found = new Map<string, string[]>();
  const source = parts.get('word/numbering.xml');
  if (!source) return found;
  const root = parseXml(source.toString('utf8'));
  const shapes = new Map(
    elementsOf(root, 'w:abstractNum').map((a) => [
      looseAttribute(a, 'abstractnumid'),
      elementsOf(a, 'w:lvl').map((lvl) => {
        const format = firstChild(lvl, 'w:numFmt');
        const text = firstChild(lvl, 'w:lvlText');
        return format && looseAttribute(format, 'val') === 'bullet'
          ? 'bullet'
          : text
            ? looseAttribute(text, 'val')
            : '%1.';
      }),
    ]),
  );
  for (const num of elementsOf(root, 'w:num')) {
    const link = firstChild(num, 'w:abstractNumId');
    const shape = link ? shapes.get(looseAttribute(link, 'val')) : undefined;
    if (shape) found.set(looseAttribute(num, 'numid'), shape);
  }
  return found;
}

function readImages(
  parts: Map<string, Buffer>,
  owner: string,
): Map<string, string> {
  const found = new Map<string, string>();
  const source = parts.get(`word/_rels/${owner}.rels`);
  if (!source) return found;
  for (const rel of allElements(parseXml(source.toString('utf8')))) {
    const target = looseAttribute(rel, 'target');
    const bytes = parts.get(`word/${target.replace(/^\/?word\//, '')}`);
    const type = IMAGE_TYPES.get(target.split('.').pop()?.toLowerCase() ?? '');
    if (bytes && type) {
      found.set(
        looseAttribute(rel, 'id'),
        `data:${type};base64,${bytes.toString('base64')}`,
      );
    }
  }
  return found;
}

const css = (look: Look): string =>
  [
    look.bold ? 'font-weight:700' : '',
    look.italic ? 'font-style:italic' : '',
    look.underline ? 'text-decoration:underline' : '',
    look.strike ? 'text-decoration:line-through' : '',
    look.color ? `color:${look.color}` : '',
    look.background ? `background:${look.background}` : '',
    look.size ? `font-size:${look.size}pt` : '',
  ]
    .filter((rule) => rule !== '')
    .join(';');

function drawRun(run: XmlElement, base: Look, context: Context): string {
  const own = lookOfRun(firstChild(run, 'w:rPr'));
  const style = css({ ...base, ...own });
  let words = '';
  let pictures = '';
  for (const child of elementsOf(run)) {
    const name = localName(child.name);
    if (name === 't') words += escapeHtml(textOfNode(child));
    else if (name === 'fldChar') words += oldTick(child) ?? '';
    else if (name === 'tab') words += '&emsp;';
    else if (name === 'br' || name === 'cr') {
      words += looseAttribute(child, 'type') === 'page' ? '' : '<br>';
    } else if (name === 'sym') words += '☐';
    else if (name === 'drawing' || name === 'pict') {
      pictures += drawPicture(child, context);
    }
  }
  if (words === '') return pictures;
  return `${style ? `<span style="${style}">${words}</span>` : words}${pictures}`;
}

function drawPicture(drawing: XmlElement, context: Context): string {
  const all = allElements(drawing);
  const blip = all.find((e) =>
    ['blip', 'imagedata'].includes(localName(e.name)),
  );
  const source = blip
    ? context.images.get(
        looseAttribute(blip, 'embed') || looseAttribute(blip, 'id'),
      )
    : undefined;
  if (!source) return '';
  const extent = all.find((e) => localName(e.name) === 'extent');
  const width = number(extent, 'cx');
  const size = width
    ? `width:${Math.round(width / 12700)}pt`
    : 'max-width:100%';
  return `<img alt="" src="${source}" style="${size}">`;
}

function drawInline(parent: XmlElement, base: Look, context: Context): string {
  let out = '';
  // A field is «begin … instruction … separate … result … end»: only its result is drawn.
  let inInstruction = false;
  for (const child of elementsOf(parent)) {
    const name = localName(child.name);
    if (name === 'r') {
      const marks = elementsOf(child, 'w:fldChar');
      const last = marks.at(-1);
      if (last) inInstruction = looseAttribute(last, 'fldchartype') === 'begin';
      // A box of an older form is drawn where it begins: it has no result of its own.
      if (!inInstruction || marks.some((m) => oldTick(m) !== null))
        out += drawRun(child, base, context);
    } else if (name === 'sdt') {
      const content = firstChild(child, 'w:sdtContent');
      if (content) out += drawInline(content, base, context);
    } else if (['hyperlink', 'ins', 'smartTag', 'fldSimple'].includes(name)) {
      out += drawInline(child, base, context);
    }
  }
  return out;
}

const place = (path: PaperPath, context: Context): string =>
  context.withPlaces ? ` data-at="${path.join('.')}"` : '';

function drawParagraph(
  p: XmlElement,
  path: PaperPath,
  context: Context,
): string {
  const pPr = firstChild(p, 'w:pPr');
  const styleElement = pPr ? firstChild(pPr, 'w:pStyle') : undefined;
  const style = styleElement
    ? context.styles.get(looseAttribute(styleElement, 'val'))
    : undefined;
  const block = { ...style?.block, ...lookOfBlock(pPr) };
  const level = /^(?:heading|title)\s*(\d)?/iu.exec(style?.name ?? '');
  let words = drawInline(p, style?.run ?? {}, context);
  const list = pPr ? firstChild(pPr, 'w:numPr') : undefined;
  if (list && words !== '') {
    const id = firstChild(list, 'w:numId');
    const depth = number(firstChild(list, 'w:ilvl'), 'val') ?? 0;
    const key = id ? looseAttribute(id, 'val') : '';
    const shape = context.numbering.get(key)?.[depth] ?? 'bullet';
    if (shape === 'bullet') words = `•&ensp;${words}`;
    else {
      const counts = context.counters.get(key) ?? [];
      counts[depth] = (counts[depth] ?? 0) + 1;
      counts.length = depth + 1;
      context.counters.set(key, counts);
      words = `${escapeHtml(
        shape.replace(/%(\d)/g, (_, n: string) =>
          String(counts[Number(n) - 1] ?? 1),
        ),
      )}&ensp;${words}`;
    }
  }
  const shade = pPr ? firstChild(pPr, 'w:shd') : undefined;
  const shadeFill = shade ? looseAttribute(shade, 'fill') : '';
  const fill = HEX.test(shadeFill) ? `#${shadeFill}` : '';
  const rules = [
    block.align ? `text-align:${block.align}` : '',
    `margin:${block.before ?? 0}pt 0 ${block.after ?? 4}pt`,
    list ? 'padding-inline-start:14pt' : '',
    fill ? `background:${fill};padding:3pt 6pt` : '',
    pPr && firstChild(pPr, 'w:pBdr')
      ? 'border-bottom:1px solid #8a94a6;padding-bottom:3pt'
      : '',
  ]
    .filter((rule) => rule !== '')
    .join(';');
  const tag =
    level && words !== '' ? `h${Math.min(6, Number(level[1] ?? 1) + 1)}` : 'p';
  return `<${tag}${place(path, context)} style="${rules}">${words || '&nbsp;'}</${tag}>`;
}

function borderOf(
  borders: XmlElement | undefined,
  side: string,
): string | null {
  const line = borders
    ? elementsOf(borders).find((e) => localName(e.name) === side)
    : undefined;
  if (!line) return null;
  const kind = looseAttribute(line, 'val');
  if (kind === 'nil' || kind === 'none') return 'none';
  const color = looseAttribute(line, 'color');
  const size = (number(line, 'sz') ?? 4) / 8;
  return `${Math.max(0.5, size)}pt solid ${HEX.test(color) ? `#${color}` : '#8a94a6'}`;
}

interface Placed {
  element: XmlElement;
  path: PaperPath;
}

function placed(parent: XmlElement, path: PaperPath, name: string): Placed[] {
  return elementsOf(parent).flatMap((child, i): Placed[] => {
    if (child.name === name) return [{ element: child, path: [...path, i] }];
    if (child.name !== 'w:sdt') return [];
    return elementsOf(child).flatMap((content, j) =>
      content.name === 'w:sdtContent'
        ? placed(content, [...path, i, j], name)
        : [],
    );
  });
}

function drawTable(
  table: XmlElement,
  path: PaperPath,
  context: Context,
): string {
  const tblPr = firstChild(table, 'w:tblPr');
  const borders = tblPr ? firstChild(tblPr, 'w:tblBorders') : undefined;
  const grid = firstChild(table, 'w:tblGrid');
  const widths = grid
    ? elementsOf(grid, 'w:gridCol').map((g) => number(g, 'w') ?? 0)
    : [];
  const total = widths.reduce((a, b) => a + b, 0);
  const rows = placed(table, path, 'w:tr').map((row) => ({
    ...row,
    cells: placed(row.element, row.path, 'w:tc').map((cell) => {
      const tcPr = firstChild(cell.element, 'w:tcPr');
      const merge = tcPr ? firstChild(tcPr, 'w:vMerge') : undefined;
      return {
        ...cell,
        tcPr,
        span:
          number(tcPr ? firstChild(tcPr, 'w:gridSpan') : undefined, 'val') ?? 1,
        merge: merge ? looseAttribute(merge, 'val') || 'continue' : null,
        column: 0,
      };
    }),
  }));
  for (const row of rows) {
    let column = 0;
    for (const cell of row.cells) {
      cell.column = column;
      column += cell.span;
    }
  }
  const body = rows
    .map((row, r) => {
      const cells = row.cells
        .filter((cell) => cell.merge !== 'continue')
        .map((cell) => {
          let height = 1;
          if (cell.merge === 'restart') {
            while (
              rows[r + height]?.cells.some(
                (c) => c.column === cell.column && c.merge === 'continue',
              )
            )
              height += 1;
          }
          const own = cell.tcPr
            ? firstChild(cell.tcPr, 'w:tcBorders')
            : undefined;
          const shade = cell.tcPr ? firstChild(cell.tcPr, 'w:shd') : undefined;
          const fill = shade ? looseAttribute(shade, 'fill') : '';
          const vAlign = cell.tcPr
            ? firstChild(cell.tcPr, 'w:vAlign')
            : undefined;
          const vertical =
            VERTICAL.get(vAlign ? looseAttribute(vAlign, 'val') : '') ?? 'top';
          const side = (name: string, inner: string) =>
            borderOf(own, name) ??
            borderOf(borders, inner) ??
            borderOf(borders, name);
          const width = widths
            .slice(cell.column, cell.column + cell.span)
            .reduce((a, b) => a + b, 0);
          const rules = [
            total > 0 ? `width:${((width / total) * 100).toFixed(1)}%` : '',
            HEX.test(fill) ? `background:#${fill}` : '',
            `vertical-align:${vertical}`,
            `border:${side('top', 'insideH') ?? side('left', 'insideV') ?? 'none'}`,
          ]
            .filter((rule) => rule !== '')
            .join(';');
          const spans =
            (cell.span > 1 ? ` colspan="${cell.span}"` : '') +
            (height > 1 ? ` rowspan="${height}"` : '');
          // A shaded first cell names the box after it: a reader who cannot see the page is told so.
          const head = HEX.test(fill) && fill.toUpperCase() !== 'FFFFFF';
          const tag = head ? 'th' : 'td';
          const scope = head
            ? r === 0 &&
              row.cells.every((c) => c.tcPr && firstChild(c.tcPr, 'w:shd'))
              ? ' scope="col"'
              : ' scope="row"'
            : '';
          return `<${tag}${scope}${spans}${place(cell.path, context)} style="${rules}">${drawBlocks(
            cell.element,
            cell.path,
            context,
          )}</${tag}>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');
  return `<table${place(path, context)}>${body}</table>`;
}

function drawBlocks(
  parent: XmlElement,
  path: PaperPath,
  context: Context,
): string {
  return elementsOf(parent)
    .map((child, i) => {
      const at = [...path, i];
      if (child.name === 'w:p') return drawParagraph(child, at, context);
      if (child.name === 'w:tbl') return drawTable(child, at, context);
      if (child.name === 'w:sdt') {
        return elementsOf(child)
          .map((content, j) =>
            content.name === 'w:sdtContent'
              ? drawBlocks(content, [...at, j], context)
              : '',
          )
          .join('');
      }
      return '';
    })
    .join('');
}

/** A header or a footer: its words, without the counting of pages the printer does itself. */
function drawMargin(
  parts: Map<string, Buffer>,
  which: 'header' | 'footer',
  context: Context,
): string {
  const name = [...parts.keys()]
    .filter((n) => new RegExp(`^word/${which}\\d*\\.xml$`).test(n))
    .sort()
    .find((n) =>
      allElements(parseXml((parts.get(n) as Buffer).toString('utf8'))).some(
        (e) =>
          (localName(e.name) === 't' && textOfNode(e).trim() !== '') ||
          localName(e.name) === 'blip',
      ),
    );
  if (!name) return '';
  const root = parseXml((parts.get(name) as Buffer).toString('utf8'));
  for (const p of allElements(root).filter((e) => e.name === 'w:p')) {
    if (!allElements(p).some((e) => e.name === 'w:instrText')) continue;
    // «صفحة 1 من 1 | تصنيف الوثيقة…» — what stands after the counting is what the paper says.
    const words = childElements(p, 'r')
      .flatMap((r) => childElements(r, 't').map(textOfNode))
      .join('');
    const kept = /\|\s*(.+)$/u.exec(words)?.[1] ?? '';
    const model = childElements(p, 'r')[0];
    p.children = [
      ...p.children.filter((c) => typeof c !== 'string' && c.name === 'w:pPr'),
      ...(kept === '' || !model
        ? []
        : [
            {
              ...model,
              children: [
                ...model.children.filter(
                  (c) => typeof c !== 'string' && c.name === 'w:rPr',
                ),
                { name: 'w:t', attributes: {}, children: [kept] },
              ],
            },
          ]),
    ];
  }
  const own = {
    ...context,
    withPlaces: false,
    images: readImages(parts, name.replace('word/', '')),
  };
  const words = drawBlocks(root, [], own);
  return /<img|[^\s>]<\//u.test(words.replaceAll('&nbsp;', ''))
    ? `<div class="paper-${which}">${words}</div>`
    : '';
}

export const PAPER_CSS = `
  .paper-header, .paper-footer { color: #5b6472; font-size: 0.75rem; }
  .paper-header { border-bottom: 1px solid #c9d0da; margin-bottom: 0.75rem; }
  .paper-footer { border-top: 1px solid #c9d0da; margin-top: 1rem; padding-top: 0.25rem; }
  table { margin: 0.35rem 0 0.75rem; }
  td, th { font-weight: 400; padding: 0.3rem 0.5rem; }
  td p, th p { margin: 0 !important; }
  tr, table:not(:has(tr:nth-child(7))) { break-inside: avoid; }
  tr:has(> th[scope='col']) { break-after: avoid; }
  h2, h3, h4 { font-size: 1rem; break-after: avoid; }
  p[style*='background'] { break-after: avoid; }
`;

export function paperBody(
  parts: Map<string, Buffer>,
  options: { withPlaces?: boolean } = {},
): string {
  const document = parseXml(
    (parts.get('word/document.xml') as Buffer).toString('utf8'),
  );
  const body = firstChild(document, 'w:body') as XmlElement;
  const context: Context = {
    parts,
    images: readImages(parts, 'document.xml'),
    styles: readStyles(parts),
    numbering: readNumbering(parts),
    counters: new Map(),
    withPlaces: options.withPlaces ?? false,
  };
  return (
    drawMargin(parts, 'header', context) +
    drawBlocks(body, [], context) +
    drawMargin(parts, 'footer', context)
  );
}
