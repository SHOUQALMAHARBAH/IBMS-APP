import {
  childElements,
  serializeXml,
  textNodes,
  textOfNode,
} from '../insurer/word-form/word-form-writer';
import { inspectWordForm } from '../insurer/word-form/word-form-reader';
import { PAPER_CSS, paperBody } from '../insurer/word-form/word-paper-html';
import {
  allElements,
  firstChild,
  looseAttribute,
  parseXml,
  type XmlElement,
} from '../insurer/word-form/word-xml';
import {
  documentPage,
  escapeHtml,
  formatDocumentDate,
} from '../document-generation/document-html.util';
import { builtInPaper } from '../office-form/default-forms.config';
import { OFFICE_STANDARDS, type StandardKey } from './standards.config';

/**
 * ONE OF THE FOURTEEN PAPERS IN THE OFFICE'S OWN NAME.
 *
 * ⛔ Only its places to fill are written in: the name of the office, the day, the version and who stands
 * behind it. `standard-paper.spec.ts` compares every paper before and after, word by word.
 */
export interface Approver {
  name: string;
  title: string;
}
export interface IssuedStandard {
  version: number;
  issuedOn: Date;
  approvers: readonly Approver[];
}

const OFFICE_PLACE = '[الاسم القانوني لوسيط التأمين]';
const DAY_PLACE = '[يُدرج التاريخ عند الاعتماد]';
const ROW_DAY_PLACE = '[يُدرج التاريخ]';
const NAME_PLACE = /^_+$/;
/** What a later line of the paper's own table of versions says of itself. */
const RENEWED = 'تجديد الاعتماد';

const wordsOf = (element: XmlElement): string =>
  textNodes(element).map(textOfNode).join('').trim();

/** The cell keeps its look: its first words are replaced and the rest of them leave. */
function write(cell: XmlElement, value: string): void {
  textNodes(cell).forEach((node, i) => {
    node.children = [i === 0 ? value : ''];
  });
}

const clone = (element: XmlElement): XmlElement => ({
  ...element,
  attributes: { ...element.attributes },
  children: element.children.map((c) => (typeof c === 'string' ? c : clone(c))),
});

const day = (value: Date): string => formatDocumentDate(value, 'ar');
const versionText = (version: number): string => `${version}.0`;
const signedAs = ({ name, title }: Approver): string => `${name}، ${title}`;

/** The stored numbers of its table of contents are Word's, and every one of them says «1». */
function withoutStoredPageNumbers(root: XmlElement): void {
  for (const p of allElements(root).filter((e) => e.name === 'w:p')) {
    const style = firstChild(
      firstChild(p, 'w:pPr') ?? { name: '', attributes: {}, children: [] },
      'w:pStyle',
    );
    if (!style || !/^TOC\d/.test(looseAttribute(style, 'val'))) continue;
    const words = textNodes(p).filter((node) => textOfNode(node).trim() !== '');
    const last = words.at(-1);
    if (last && /^\d+$/.test(textOfNode(last).trim())) last.children = [''];
  }
}

export function standardParts(
  key: StandardKey,
  officeName: string,
  versions: readonly IssuedStandard[],
): Map<string, Buffer> {
  const parts = new Map(inspectWordForm(builtInPaper(key)));
  const root = parseXml((parts.get('word/document.xml') as Buffer).toString());
  withoutStoredPageNumbers(root);
  for (const node of textNodes(root)) {
    const words = textOfNode(node);
    if (words.includes(OFFICE_PLACE)) {
      node.children = [words.replaceAll(OFFICE_PLACE, officeName)];
    }
  }
  const current = versions.at(-1);
  if (current) {
    for (const table of allElements(root).filter((e) => e.name === 'w:tbl')) {
      let signer = 0;
      for (const row of childElements(table, 'tr')) {
        const cells = childElements(row, 'tc');
        const [first, second, , fourth] = cells;
        if (!second) continue;
        if (wordsOf(second) === DAY_PLACE) write(second, day(current.issuedOn));
        else if (wordsOf(first) === 'الإصدار' && cells.length === 2)
          write(second, versionText(current.version));
        else if (wordsOf(second) === ROW_DAY_PLACE)
          listVersions(table, row, versions);
        else if (fourth && NAME_PLACE.test(wordsOf(second))) {
          write(second, signedAs(current.approvers[signer]));
          write(fourth, day(current.issuedOn));
          signer += 1;
        }
      }
    }
  }
  parts.set('word/document.xml', Buffer.from(serializeXml(root)));
  return parts;
}

/** The paper's own first line, then one for each time the office issued it again. */
function listVersions(
  table: XmlElement,
  line: XmlElement,
  versions: readonly IssuedStandard[],
): void {
  const later = versions.slice(1).map((issued) => {
    const row = clone(line);
    const cells = childElements(row, 'tc');
    write(cells[0], versionText(issued.version));
    write(cells[1], day(issued.issuedOn));
    write(cells[2], signedAs(issued.approvers[0]));
    write(cells[3], RENEWED);
    return row;
  });
  write(childElements(line, 'tc')[1], day(versions[0].issuedOn));
  table.children.splice(table.children.indexOf(line) + 1, 0, ...later);
}

const DIFFERS = 'يختلف هذا النص عمّا يعمل به النظام في:';
const COVER_CSS = `
  html { background: #fff; }
  @media screen and (max-width: 640px) { td, th { font-size: 0.75rem; padding: 0.25rem; } }
  .differs { border: 1px solid #b7791f; background: #fff8e6; padding: 0.5rem 0.9rem; margin: 0 0 1rem; }
  .differs p { margin: 0 0 0.25rem; }
  .differs ul { margin: 0; padding-inline-start: 1.1rem; }
  .differs li { font-size: 0.875rem; line-height: 1.6; }
`;

function cover(differs: readonly string[]): string {
  return `<section class="differs"><p><strong>${DIFFERS}</strong></p><ul>${differs
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join('')}</ul></section>`;
}

/** The page the printer draws, with what differs above it; on the screen the note is the screen's own. */
export function standardPage(
  key: StandardKey,
  officeName: string,
  versions: readonly IssuedStandard[],
  { withCover }: { withCover: boolean },
): string {
  const { title, differs } = OFFICE_STANDARDS[key];
  const body = paperBody(standardParts(key, officeName, versions));
  return documentPage({
    language: 'AR',
    title,
    body: withCover ? cover(differs) + body : body,
    css: PAPER_CSS + COVER_CSS,
  });
}
