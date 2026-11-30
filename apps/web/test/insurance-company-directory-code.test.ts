import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { lookupOptional } from '../lib/i18n/translations';

/**
 * 🔴 OWNER DECISION 167/3 + 179 ROW 2 — THE DIRECTORY-MATCH CODE IS ONE STRING IN TWO WORKSPACES,
 * AND HER SENTENCE IS ONE STRING IN TWO FILES.
 *
 * Two independent things can drift here and both are pinned:
 *
 *   1. The CODE. `/provider-register-insurer` recognises «this company is already in the directory»
 *      by `error.code`, and the api sends it. ⛔ `apps/web` does not depend on `apps/api` and must
 *      not start, so a copied literal is the most the two can share — the constraint
 *      `email-gap-code.test.ts` works under for the same reason, one refusal over.
 *   2. The SENTENCE. The Arabic is the owner's, from decision 179's ruling table, and it is
 *      RE-SLICED FROM HER PAPER here rather than retyped — so a shipped value that drifts from
 *      what she ratified fails by name.
 *
 * ## AND NON-VACUITY COMES FIRST, IN BOTH HALVES
 *
 * A path that stops resolving makes both slices `undefined`, and `undefined === undefined` passes —
 * the recorded failure `provider-standing-words.test.ts` carries. A slicer whose class stops
 * matching finds ZERO spans and reports a clean nothing — the recorded failure decision 172's row
 * ٣١ caused. Each side is asserted FOUND before anything is compared.
 */
const API = join(
  __dirname,
  '..',
  '..',
  'api',
  'src',
  'modules',
  'provider',
  'insurance-company-registration.service.ts',
);
const WEB = join(
  __dirname,
  '..',
  'app',
  '(app)',
  'provider-register-insurer',
  'page.tsx',
);
const PAPER = join(__dirname, '..', '..', '..', 'docs', 'decision-179-rules-words.md');

const CODE = 'INSURANCE_COMPANY_ALREADY_IN_DIRECTORY';

/** The value assigned to a `const <NAME> = '…'` declaration in `source`. */
function declared(source: string, name: string): string | undefined {
  const match = new RegExp(
    `(?:export )?const ${name}\\s*=\\s*\\n?\\s*'([A-Z0-9_]+)'`,
  ).exec(source);
  return match?.[1];
}

/**
 * Her sentence for ruling row `n`, sliced on the BOLD-WRAPPED guillemets.
 *
 * ⛔ NOT BY POSITION. Decision 169's lesson: a rulings row may quote several spans and only the
 * ratified one carries her own `**`. Scoped to the ROW as well, which is decision 157's rule —
 * that paper carries a row ٧ in two different tables.
 */
function ratifiedSentence(paper: string, rowLabel: string): string {
  const rows = paper.split('\n').filter((l) => l.startsWith(`| ${rowLabel} |`));
  expect(rows, `exactly one row ${rowLabel}`).toHaveLength(1);
  const spans = [...rows[0].matchAll(/\*\*«(.*?)»\*\*/g)].map((m) => m[1]);
  // NON-VACUITY: a row whose bold moved finds zero spans, and a zero-span slice must fail here
  // rather than compare `undefined` to `undefined` two lines down.
  expect(spans, `bold-wrapped spans in row ${rowLabel}`).toHaveLength(1);
  return spans[0];
}

describe('the directory-match code agrees across the workspace boundary', () => {
  const api = readFileSync(API, 'utf8');
  const web = readFileSync(WEB, 'utf8');

  it('⛔ AND BOTH SIDES ARE REALLY FOUND — otherwise the comparison below is vacuous', () => {
    expect(declared(api, CODE), 'the api constant').toBeTypeOf('string');
    expect(declared(web, CODE), 'the web constant').toBeTypeOf('string');
  });

  it('the api and the web spell the code identically', () => {
    expect(declared(web, CODE)).toBe(declared(api, CODE));
  });

  it('the api SENDS it on the refusal, rather than declaring it and not using it', () => {
    // A constant nothing throws is a constant the screen can match forever and never see.
    expect(api).toMatch(/code:\s*INSURANCE_COMPANY_ALREADY_IN_DIRECTORY/);
  });

  it('⛔ the screen matches on the CODE and never on the message', () => {
    // The defect `/settings/email` shipped once: a prose match makes a sentence a wire format.
    expect(web).toMatch(/error\.code === INSURANCE_COMPANY_ALREADY_IN_DIRECTORY/);
    // Built rather than written, so this file never holds the pattern it bans.
    const prose = ['message.includes(', 'already registered'].join('');
    expect(web).not.toContain(prose);
  });
});

describe("the screen's sentence is the owner's, byte for byte (179 row 2)", () => {
  const paper = readFileSync(PAPER, 'utf8');

  it('⛔ AND THE SHIPPED KEY RESOLVES — a typo makes both sides undefined', () => {
    expect(lookupOptional('AR', 'regInsAlreadyInDirectory')).toBeTypeOf('string');
    expect(lookupOptional('EN', 'regInsAlreadyInDirectory')).toBeTypeOf('string');
  });

  it('the Arabic is re-sliced from her ruling table and matches', () => {
    expect(lookupOptional('AR', 'regInsAlreadyInDirectory')).toBe(
      ratifiedSentence(paper, '٢'),
    );
  });

  it('her sentence ends in a full stop, and both of its own sentences do', () => {
    // Decision 145's lesson, inverted: she writes the punctuation and it is not ours to add or
    // remove. Hers is TWO sentences and both are stopped.
    const ar = lookupOptional('AR', 'regInsAlreadyInDirectory') as string;
    expect(ar.endsWith('.')).toBe(true);
    expect(ar.split('.').filter((part) => part.trim().length > 0)).toHaveLength(
      2,
    );
  });

  it('⛔ the English half carries no Arabic and the Arabic no Latin run', () => {
    const ar = lookupOptional('AR', 'regInsAlreadyInDirectory') as string;
    const en = lookupOptional('EN', 'regInsAlreadyInDirectory') as string;
    expect(ar).not.toMatch(/[A-Za-z]{3,}/);
    expect(en).not.toMatch(/[؀-ۿ]/);
  });
});
