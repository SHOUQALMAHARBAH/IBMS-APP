import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  DataClassification,
  OfficeFormItem,
  OfficeFormVersion,
} from '@ibms/db';
import { DocumentRepository } from '../../repositories/document.repository';
import { documentPage } from '../document-generation/document-html.util';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { inspectWordForm } from '../insurer/word-form/word-form-reader';
import { writeZip } from '../insurer/word-form/word-form-writer';
import { PAPER_CSS, paperBody } from '../insurer/word-form/word-paper-html';
import {
  readPaperParts,
  type PaperAnchor,
} from '../insurer/word-form/word-paper-reader';
import {
  fillPaperParts,
  type PaperFill,
} from '../insurer/word-form/word-paper-writer';
import { choicesOf, printedAnswer } from './answer-value';
import { builtFormDocx, EMPTY_LINES } from './built-form-docx';
import { builtInPaper } from './default-forms.config';
import { hasPlace } from './form-items';

export const DOCX_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export type PaperVersion = Pick<
  OfficeFormVersion,
  | 'id'
  | 'title'
  | 'subtitle'
  | 'headerText'
  | 'footerText'
  | 'builtInPaper'
  | 'sourceDocumentId'
> & { items: OfficeFormItem[] };

/** item id, then the line of its table, then what is stored there, in clear. */
export type PaperAnswers = ReadonlyMap<string, ReadonlyMap<number, string>>;

export const NO_ANSWERS: PaperAnswers = new Map();

const FROM_LOOSEST: readonly DataClassification[] = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
];

/** The strictest grade of what is written on it; an empty form is the office's own paper. */
export function gradeOfForm(
  items: readonly Pick<OfficeFormItem, 'id' | 'grade'>[],
  answers: PaperAnswers,
): DataClassification {
  const written = items
    .filter((i) => answers.has(i.id))
    .map((i) => FROM_LOOSEST.indexOf(i.grade ?? 'HIGHLY_CONFIDENTIAL'));
  return FROM_LOOSEST[Math.max(1, ...written)];
}

const anchorOf = (item: OfficeFormItem): PaperAnchor | null =>
  item.anchor as PaperAnchor | null;

const anchorsOf = (items: readonly OfficeFormItem[]): PaperAnchor[] =>
  items.flatMap((i) => anchorOf(i) ?? []);

/** One place of the paper, whatever number the reader gives today to what stands in it. */
const placeOf = (anchor: PaperAnchor): string =>
  JSON.stringify([
    anchor.label,
    anchor.cell,
    anchor.blank?.at,
    anchor.blank?.nth,
    anchor.boxes?.map((b) => [b.at, b.nth]),
    anchor.table?.at,
    anchor.column,
  ]);

/**
 * OWNER DECISION 249 — IT PRINTS ON THE OFFICE'S OWN PAPER, FILLED.
 *
 * The paper is the owner's, the office's own Word file, or the plain one built for a form written by
 * hand. Every answer goes to the place the reader stored; what the office added follows the field
 * before it, and what it hid leaves the print.
 */
@Injectable()
export class FormPaperService {
  constructor(
    private readonly documents: DocumentRepository,
    private readonly pdf: PdfRendererService,
  ) {}

  /** The file a version was read from, or null for one written by hand. */
  async sourceOf(
    version: PaperVersion,
  ): Promise<{ bytes: Buffer; contentType: string; fileName: string } | null> {
    if (version.builtInPaper !== null) {
      return {
        bytes: builtInPaper(version.builtInPaper),
        contentType: DOCX_TYPE,
        fileName: `${version.title}.docx`,
      };
    }
    if (version.sourceDocumentId === null) return null;
    const [document, stored] = await Promise.all([
      this.documents.findById(version.sourceDocumentId),
      this.documents.findStoredContent(version.sourceDocumentId),
    ]);
    if (document === null || stored === null)
      throw new NotFoundException('The file of this form is missing.');
    return {
      bytes: stored.bytes,
      contentType: stored.contentType,
      fileName: document.fileName,
    };
  }

  private async parts(
    version: PaperVersion,
    answers: PaperAnswers,
    letterhead: readonly string[],
  ): Promise<Map<string, Buffer>> {
    const source = await this.sourceOf(version);
    const shown = version.items.filter((i) => !i.hidden);
    const text = (item: OfficeFormItem, row = 0) =>
      answers.get(item.id)?.get(row) ?? '';
    const printed = (item: OfficeFormItem, row = 0) =>
      item.dataType === 'TICK'
        ? text(item, row) === 'true'
          ? '☒'
          : '☐'
        : [printedAnswer(item.dataType, text(item, row))].flat().join('، ');
    const linesOf = (columns: readonly OfficeFormItem[]): string[][] => {
      const last = Math.max(
        -1,
        ...columns.flatMap((c) => [...(answers.get(c.id)?.keys() ?? [])]),
      );
      return Array.from({ length: last + 1 }, (_, row) =>
        columns.map((c) => printed(c, row)),
      );
    };
    if (source === null) {
      return inspectWordForm(
        builtFormDocx({
          ...version,
          letterhead,
          items: shown,
          values: new Map(
            shown
              .filter((i) => i.kind === 'FIELD' && i.groupKey === null)
              .map((i) => [i.key, printedAnswer(i.dataType, text(i))]),
          ),
          rows: new Map(
            shown
              .filter((i) => i.kind === 'GROUP')
              .map((g) => [
                g.key,
                linesOf(shown.filter((i) => i.groupKey === g.key)),
              ]),
          ),
        }),
      );
    }
    const parts = inspectWordForm(source.bytes);
    const onPaper = new Map(
      readPaperParts(parts).items.map((item) => [placeOf(item.anchor), item]),
    );
    const columnsOf = (group: OfficeFormItem) =>
      version.items.filter((i) => i.groupKey === group.key);
    const entries: PaperFill['entries'][number][] = [];
    const tables: NonNullable<PaperFill['tables']>[number][] = [];
    const reworded: NonNullable<PaperFill['reworded']>[number][] = [];
    const added: NonNullable<PaperFill['added']>[number][] = [];
    /** A table the office wrote has no place on the file: it is drawn whole, its lines filled. */
    const addTable = (
      group: OfficeFormItem,
      after: PaperAnchor | null,
      columns: readonly OfficeFormItem[],
    ) => {
      if (columns.length === 0) return;
      const rows = linesOf(columns);
      while (rows.length < EMPTY_LINES) rows.push(columns.map(() => ''));
      added.push({
        after,
        label: group.label,
        value: '',
        table: { titles: columns.map((c) => c.label), rows },
      });
    };
    let before: PaperAnchor | null = null;
    for (const item of version.items) {
      const anchor = anchorOf(item);
      // A column of the paper that left its table has no cell of its own any more.
      const leftItsTable =
        item.groupKey === null && anchor?.column !== undefined;
      if (
        anchor === null ||
        leftItsTable ||
        (item.kind === 'FIELD' && !hasPlace(anchor)) ||
        (item.kind === 'GROUP' && anchor.table === undefined)
      ) {
        // Written by the office, or a label whose box the paper does not show.
        if (item.hidden || item.groupKey !== null) continue;
        const after = leftItsTable ? before : (anchor ?? before);
        if (item.kind === 'GROUP')
          addTable(
            item,
            after,
            columnsOf(item).filter((i) => !i.hidden),
          );
        else
          added.push({
            after,
            label: item.label,
            value: item.kind === 'FIELD' ? printed(item) : '',
          });
        continue;
      }
      if (!item.hidden) before = anchor;
      const written = onPaper.get(placeOf(anchor))?.label;
      if (!item.hidden && written !== undefined && written !== item.label)
        reworded.push({ anchor, from: written, to: item.label });
      if (item.hidden) continue;
      if (item.kind === 'GROUP') {
        const own = columnsOf(item);
        const columns = own
          .filter((i) => anchorOf(i)?.column !== undefined)
          .sort(
            (a, b) => (anchorOf(a)?.column ?? 0) - (anchorOf(b)?.column ?? 0),
          );
        const lines = linesOf(columns);
        if (lines.length > 0) tables.push({ anchor, rows: lines });
        // What the office added to it stands below, beside the column that says whose line it is.
        const more = own.filter((i) => !i.hidden && !columns.includes(i));
        const first = own.filter((i) => !i.hidden && columns.includes(i));
        if (more.length > 0)
          addTable(item, anchor, [...first.slice(0, 1), ...more]);
        continue;
      }
      const stored = item.kind === 'FIELD' ? text(item) : '';
      if (item.groupKey !== null || stored === '') continue;
      entries.push({
        anchor,
        options: onPaper.get(placeOf(anchor))?.options ?? item.options,
        value:
          anchor.boxes === undefined
            ? printed(item)
            : item.dataType === 'TICK'
              ? 'true'
              : choicesOf(stored),
      });
    }
    return fillPaperParts(parts, {
      entries,
      tables,
      reworded,
      added,
      hidden: anchorsOf(version.items.filter((i) => i.hidden)),
      shown: anchorsOf(shown),
      letterhead,
      letterheadAlways: version.builtInPaper !== null,
    });
  }

  async docx(
    version: PaperVersion,
    answers: PaperAnswers,
    letterhead: readonly string[],
  ): Promise<Buffer> {
    return writeZip(await this.parts(version, answers, letterhead));
  }

  async html(
    version: PaperVersion,
    answers: PaperAnswers,
    letterhead: readonly string[],
    options: { withPlaces?: boolean } = {},
  ): Promise<string> {
    return documentPage({
      language: 'AR',
      title: version.title,
      css: PAPER_CSS,
      body: paperBody(await this.parts(version, answers, letterhead), options),
    });
  }

  async pdfOf(
    version: PaperVersion,
    answers: PaperAnswers,
    letterhead: readonly string[],
  ): Promise<Buffer> {
    return this.pdf.renderHtmlToPdf(
      await this.html(version, answers, letterhead),
      gradeOfForm(version.items, answers),
    );
  }
}
