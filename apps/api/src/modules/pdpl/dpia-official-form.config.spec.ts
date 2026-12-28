import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DPIA_FORM_PAGES,
  DPIA_OFFICIAL_FORM as FORM,
  DPIA_SIGNATURE_ROWS,
  printedChoices,
} from './dpia-official-form.config';

/**
 * MODULE 11 item 9 — THE FORM ON THE SCREEN IS THE PAPER'S, WORD FOR WORD.
 *
 * The paper holds what a program pulled out of the PDF, and that program made two mistakes it always
 * makes the same way. They are undone here by rule, never by hand:
 *
 *   1. INSIDE A LEFT-TO-RIGHT RUN (U+202A … U+202C) the characters are in reverse order, letters and
 *      digits excepted: «(‪ ،)2023‬» is «(2023)، ». So a run is turned round, its words kept whole.
 *   2. LAM-ALEF is one glyph and came out alef first: «األمنية» for «الأمنية», «ال» for «لا». That
 *      cannot be undone without knowing the word, because «ال» is also the article. So the SAME swap
 *      is made on OUR text before the two are compared, and `notSwapped` below refuses a string of
 *      ours that still carries it.
 *
 * And «وفقا ً» has its tanween one space away from the letter it sits on.
 */
const PAPER = join(
  __dirname,
  '../../../../../docs/forms/dpia-official-form.md',
);

function unextracted(raw: string): string {
  return raw
    .replace(/\u202a([^\u202a-\u202c]*)\u202c/g, (_all, run: string) =>
      (run.match(/[A-Za-z0-9]+|[^A-Za-z0-9]/g) ?? []).reverse().join(''),
    )
    .replace(/[\u202a-\u202e\u200e\u200f]/g, '')
    .replace(/\s+(?=[\u064b-\u0652])/g, '');
}
const swapped = (ours: string) => ours.replace(/ل([اأإآ])/g, '$1ل');
const flat = (text: string) => text.replace(/\s+/g, ' ').trim();
const words = (text: string) => flat(text).split(' ').sort();

const fence = /```\n([\s\S]*?)\n```/.exec(readFileSync(PAPER, 'utf8'))?.[1];
const paper = flat(unextracted(fence ?? ''));

/** The form as it is printed, cell by cell. A cell of a table is one entry. */
const r = FORM.risks;
const m = FORM.measures;
const d = FORM.documentation;
const PROSE = [
  FORM.title,
  ...FORM.intro,
  ...Object.values(FORM.controller),
  ...Object.values(FORM.officer),
  ...Object.values(FORM.need),
  FORM.processing.heading,
  ...[
    FORM.processing.processingNature,
    FORM.processing.processingScope,
    FORM.processing.processingContext,
    FORM.processing.processingPurposes,
    FORM.consultation,
    FORM.compliance,
  ].flatMap((s) => Object.values(s)),
  r.heading,
  r.guidance,
  m.heading,
  m.guidance,
  d.heading,
];
const CELLS = [
  r.description,
  r.likelihood.label,
  ...Object.values(r.likelihood.values).map((v) => `- ${v}`),
  r.severity.label,
  printedChoices(r.severity.values),
  r.result.label,
  printedChoices(r.result.values),
  m.riskNature,
  m.measures,
  m.effect.label,
  printedChoices(m.effect.values),
  m.residualRisk.label,
  printedChoices(m.residualRisk.values),
  m.approved.label,
  printedChoices(m.approved.values),
  ...Object.values(d.columns),
  ...DPIA_SIGNATURE_ROWS.map((row) => d.rows[row]),
  d.summary,
  d.notes,
  d.notes,
  d.notes,
];

describe('the official DPIA form, word for word', () => {
  it('reads the paper, and the paper is the form', () => {
    expect(paper.length).toBeGreaterThan(3500);
    expect(paper).toContain('المادة (11/ب/2)، والتي تنص');
    expect(paper).toContain('رقم (24) لسنة (2023)، ولما');
  });

  it.each(PROSE.map((text) => [text]))('the paper holds «%s»', (text) => {
    expect(paper).toContain(swapped(text));
  });

  it('nothing of the paper is missing here and nothing is added: the same words, the same count', () => {
    const header = `${FORM.issuer} ${FORM.documentName}`;
    const ours = [
      ...Array.from({ length: DPIA_FORM_PAGES }, () => header),
      ...PROSE,
      ...CELLS,
    ].join(' ');
    expect(words(swapped(ours))).toEqual(words(paper));
  });

  it('the page heading stands on each of the seven pages', () => {
    expect(paper.split(FORM.issuer).length - 1).toBe(DPIA_FORM_PAGES);
  });

  it('the rows of the last table are in the order the paper prints them', () => {
    const at = DPIA_SIGNATURE_ROWS.map((row) =>
      // The word before «من قبل» of each row is on the paper's own line; the first words are enough.
      paper.lastIndexOf(swapped(d.rows[row].split(' ').slice(0, 3).join(' '))),
    );
    expect(at.every((i) => i > 0)).toBe(true);
    // The summary's own line repeats «توصية مراقب حماية», so the recommendation is found first.
    const recommendation = paper.indexOf(
      'توصية مراقب حماية',
      paper.indexOf(swapped(d.columns.item)),
    );
    expect(at[1]).toBeLessThan(recommendation);
    expect(recommendation).toBeLessThan(at[3]);
    expect(at[3]).toBeLessThan(at[4]);
    expect(at[4]).toBeLessThan(at[5]);
  });

  it('no string here still carries the swapped lam-alef', () => {
    const artefact =
      /(^|[\s"(])ال($|[\s")])|األ|اإل|اآل|(^|\s)أل|سالمة|سالمت|الحاالت|الالزمة|العالقة|مالحظات/;
    const notSwapped = [...PROSE, ...CELLS].filter((s) => artefact.test(s));
    expect(notSwapped).toEqual([]);
    // And the test can fail: these are the paper's own raw spellings.
    for (const raw of ['ال يمتلكون', 'األمنية', 'ألحكام القانون', 'مالحظات:']) {
      expect(artefact.test(raw)).toBe(true);
    }
  });
});
