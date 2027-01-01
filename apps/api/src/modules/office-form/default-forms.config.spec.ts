import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inspectWordForm } from '../insurer/word-form/word-form-reader';
import { readPaper } from '../insurer/word-form/word-paper-reader';
import {
  builtInPaper,
  defaultForms,
  type FormDefinition,
  PAPERS_FOLDER,
} from './default-forms.config';

/**
 * THE OWNER'S FOURTEEN FORMS: THE COUNT, PAPER AGAINST SCREEN.
 *
 * What the paper holds is counted here from its raw file, by this spec's own few lines and never with the
 * reader. Then the same places are looked for in the definitions every office receives.
 */
const ROOT = join(__dirname, '../../../../..');
const digest = (bytes: Buffer) =>
  createHash('sha256').update(bytes).digest('hex');
const words = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];

function countedOnPaper(key: string) {
  const xml = inspectWordForm(builtInPaper(key))
    .get('word/document.xml')!
    .toString('utf8');
  const text = (part: string) =>
    [...part.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/gu)]
      .map((m) => m[1])
      .join('')
      .replace(/&amp;/gu, '&')
      .replace(/&lt;/gu, '<')
      .replace(/&gt;/gu, '>')
      .replace(/&quot;/gu, '"');
  const rows = xml
    .split(/<w:tr(?: [^>]*)?>/u)
    .slice(1)
    .map((row) =>
      row
        .split('</w:tr>')[0]
        .split(/<w:tc>/u)
        .slice(1)
        .map((c) => text(c.split('</w:tc>')[0]).trim()),
    );
  const paragraphs = xml
    .split(/<w:p(?: [^>]*)?>/u)
    .slice(1)
    .map((p) => text(p.split('</w:p>')[0]));
  return {
    boxes: [...text(xml).matchAll(/[☐□]/gu)].length,
    // One left empty before more boxes carries on the question of the line above: nothing is written in it.
    emptyCells: rows.flatMap((r) =>
      r.filter((c, i) => c === '' && !/^[☐□]/u.test(r[i + 1] ?? '')),
    ).length,
    answerLines: paragraphs.reduce(
      (n, p) =>
        n +
        // «____ / ____ / ____» is one day.
        [
          ...p
            .replace(/_{2,}(\s*\/\s*_{2,})+/gu, '____')
            .matchAll(/_{3,}|\.{4,}|…{2,}/gu),
        ].length,
      0,
    ),
    // The number of a form of the office stands beside its name on the list, and is no part of its text.
    words: paragraphs
      .filter((p) => !/^PRIV-FRM-\d+$/u.test(p.trim()))
      .flatMap(words),
  };
}

function countedOnScreen(form: FormDefinition) {
  const of = (kind: string) => form.items.filter((i) => i.kind === kind);
  const anchors = form.items.flatMap((i) => (i.anchor ? [i.anchor] : []));
  return {
    sections: of('SECTION').length,
    fields: of('FIELD').length,
    tables: of('GROUP').length,
    papers: of('ATTACHMENT').length,
    signatures: of('SIGNATURE').length,
    texts: of('TEXT').length + of('DECLARATION').length,
    boxes: anchors.reduce((n, a) => n + (a.boxes?.length ?? 0), 0),
    cells:
      anchors.filter((a) => a.cell !== undefined).length +
      form.items
        .filter((i) => i.kind === 'GROUP')
        .reduce(
          (n, g) =>
            n +
            (g.anchor?.table?.rows ?? 0) *
              form.items.filter((i) => i.groupKey === g.key).length,
          0,
        ),
    answerLines: anchors.filter((a) => a.blank !== undefined).length,
  };
}

const forms = defaultForms();

describe('the papers kept beside the code', () => {
  const named = (folder: string) =>
    readdirSync(join(ROOT, 'docs', folder))
      .filter((f) => f.endsWith('.docx'))
      .map((f) => digest(readFileSync(join(ROOT, 'docs', folder, f))));

  it('are the owner’s own files, byte for byte', () => {
    const hers = new Set([...named('forms/office'), ...named('standards')]);
    const kept = readdirSync(PAPERS_FOLDER);
    expect(kept).toHaveLength(28);
    for (const file of kept)
      expect(
        hers.has(digest(readFileSync(join(PAPERS_FOLDER, file)))),
        file,
      ).toBe(true);
  });
});

describe('what the migration gives to every office', () => {
  it('is what the reader reads from the fourteen papers today', () => {
    const sql = readFileSync(
      join(
        ROOT,
        'packages/db/prisma/migrations/20270218110000_closing_1_forms_and_standards/migration.sql',
      ),
      'utf8',
    );
    const planted = JSON.parse(sql.split('$forms$')[1]) as unknown;
    if (process.env.WRITE_DEFAULTS)
      writeFileSync(process.env.WRITE_DEFAULTS, JSON.stringify(forms));
    expect(planted).toEqual(JSON.parse(JSON.stringify(forms)));
  });
});

describe.each(forms.map((f) => [f.defaultKey, f] as const))(
  '%s, paper against screen',
  (key, form) => {
    const paper = countedOnPaper(key);
    const screen = countedOnScreen(form);

    it('has a place on the screen for every place on the paper', () => {
      expect({
        boxes: screen.boxes,
        cells: screen.cells,
        answerLines: screen.answerLines,
      }).toEqual({
        boxes: paper.boxes,
        cells: paper.emptyCells,
        answerLines: paper.answerLines,
      });
    });

    it('drops no word of the paper', () => {
      const reading = readPaper(builtInPaper(key));
      const kept = new Set(
        [
          reading.title,
          reading.subtitle ?? '',
          ...form.items.flatMap((i) => [i.label, i.hint ?? '', ...i.options]),
        ].flatMap(words),
      );
      expect(paper.words.filter((w) => !kept.has(w))).toEqual([]);
    });

    it('leaves no question of the reader open, and no box without a grade', () => {
      expect(form.items.filter((i) => i.doubt !== null)).toEqual([]);
      expect(
        form.items.filter((i) => i.kind === 'FIELD' && i.grade === null),
      ).toEqual([]);
      expect(screen.sections).toBeGreaterThan(0);
      if (process.env.COUNTS)
        writeFileSync(
          process.env.COUNTS,
          `${key}\t${Object.entries({
            ...screen,
            paperBoxes: paper.boxes,
            paperCells: paper.emptyCells,
            paperLines: paper.answerLines,
          })
            .map(([k, v]) => `${k}=${v}`)
            .join('\t')}\n`,
          { flag: 'a' },
        );
    });
  },
);
