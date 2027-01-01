import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DATA_SHARE_NOT_READY_REASONS } from './vendor-api';
import { lookupOptional } from '../i18n/translations';

/**
 * 🔴 OWNER DECISION 178/180 — THE READINESS REASONS TRAVEL AS CODES, AND BOTH SIDES AGREE.
 *
 * `computeDataShareReadiness` used to return ENGLISH SENTENCES, and `/vendors/[id]` rendered them
 * through `vendNotReadyWithReasons: 'غير جاهز: {reasons}'` — an Arabic frame around the api's own
 * prose, on a screen a broker reads.
 *
 * ⚠️ AND `check:error-sentences` READ ZERO FOR IT. That census hunts `.message` reads, and these
 * reasons ride a **200 BODY**, so decision 172's budget of zero was true of `.message` and not of
 * the product. Message 63 reported exactly that; this is the repair, and this file is what stops
 * the two sides drifting back apart.
 *
 * ## WHY A TEST AND NOT AN IMPORT
 *
 * `apps/web` does not depend on `apps/api`, so the union is MIRRORED. A mirror with nothing
 * comparing it is a second source of truth that goes stale silently — which is the defect
 * `email-gap-code.test.ts` was written for, in the same shape, for the same reason.
 *
 * ⚠️ AND IT READS COMMENT-FREE SOURCE. The api constant's own header QUOTES the codes while
 * explaining them, and the comment-quotes-the-pattern class has been hit eighteen times in this
 * repository — including once inside the test written to prove a removal.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const API_CONFIG = join(
  REPO,
  'apps',
  'api',
  'src',
  'modules',
  'supporting-operations',
  'vendor.config.ts',
);

/** Comment-free source. Newlines kept so a reported position stays real. */
function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, p1: string) =>
      p1 + m.slice(p1.length).replace(/./g, ' '),
    );
}

/** The codes the api declares, sliced from its own `as const` array. */
function apiCodes(): string[] {
  const src = code(readFileSync(API_CONFIG, 'utf8'));
  const at = src.indexOf('DATA_SHARE_NOT_READY_REASONS = [');
  expect(
    at,
    'DATA_SHARE_NOT_READY_REASONS is gone from vendor.config.ts — the api stopped declaring its ' +
      'reason codes, and the web mirror below is now a list of strings nothing sends',
  ).toBeGreaterThanOrEqual(0);
  const end = src.indexOf('] as const', at);
  expect(end, 'the array is unterminated').toBeGreaterThan(at);
  /*
   * 🔴 ANY single-quoted value, NOT just an all-caps one — and the difference is the whole point.
   *
   * A first version matched `/'([A-Z0-9_]+)'/g`, which can only ever find CODES. Planting the
   * English sentence back into the api array then made the set comparison fail (the web list has
   * three entries and the api parse found two) while «⛔ NOT ONE of them is prose» stayed GREEN —
   * because the slicer had silently skipped the prose it was supposed to catch. A matcher that
   * cannot see the defect it is checked against is not a check.
   */
  return [...src.slice(at, end).matchAll(/'([^']*)'/g)].map((m) => m[1]);
}

describe('owner decision 178/180 — the api and the web agree on the reason codes', () => {
  it('the two lists are the SAME SET, in both directions', () => {
    const api = apiCodes();
    // Non-vacuity first: a parse that found nothing would make a set comparison against an empty
    // web list pass, and the whole file would be green and empty.
    expect(api.length, 'parsed no codes out of vendor.config.ts').toBeGreaterThan(
      0,
    );
    expect([...api].sort()).toEqual([...DATA_SHARE_NOT_READY_REASONS].sort());
  });

  it('⛔ and NOT ONE of them is prose — a code carries no space and no full stop', () => {
    // The direction that catches the regression this repair is about: the api putting a sentence
    // back into the array. A set comparison alone would pass if BOTH sides carried the sentence.
    for (const c of apiCodes()) {
      expect(c, `${c} looks like prose rather than a code`).toMatch(
        /^[A-Z][A-Z0-9_]*$/,
      );
    }
  });
});

describe('owner decision 178/180 — every code has an Arabic sentence and an English one', () => {
  const KEY: Record<string, string> = {
    RISK_TIER_NOT_ASSIGNED: 'vendReasonRiskTierNotAssigned',
    NO_SIGNED_DPA: 'vendReasonNoSignedDpa',
    DPO_HAS_NOT_APPROVED: 'vendReasonDpoHasNotApproved',
    VENDOR_TERMINATED: 'c1vReasonTerminated',
    VENDOR_ASSESSMENT_REFUSED: 'c1vReasonRefused',
  };

  it('the key map covers every code the api can send', () => {
    // This mirrors `DATA_SHARE_REASON_LABEL_KEY` on the screen, which the compiler already makes
    // total. What the compiler CANNOT see is a key whose dictionary entry is missing — the next
    // test — so this one exists to keep the two maps the same size.
    expect(Object.keys(KEY).sort()).toEqual(
      [...DATA_SHARE_NOT_READY_REASONS].sort(),
    );
  });

  for (const [codeName, key] of Object.entries(KEY)) {
    it(`${codeName} has a non-empty sentence in BOTH languages`, () => {
      const ar = lookupOptional('AR', key as never);
      const en = lookupOptional('EN', key as never);
      expect(ar, `${key} has no Arabic`).toBeTruthy();
      expect(en, `${key} has no English`).toBeTruthy();
      // An Arabic value that is really the English one would render as English on an AR screen,
      // which is the defect this whole repair is about, one layer in.
      expect(ar).not.toBe(en);
      expect(ar).toMatch(/[؀-ۿ]/);
      expect(en).not.toMatch(/[؀-ۿ]/);
    });
  }

  it('⛔ and no sentence names the CODE, a field or an identifier', () => {
    // Decision 180 ruling 1: never an id or a field name. A sentence reading «NO_SIGNED_DPA» would
    // be the English it replaced, one indirection worse.
    for (const [codeName, key] of Object.entries(KEY)) {
      const ar = lookupOptional('AR', key as never) ?? '';
      expect(ar).not.toContain(codeName);
      expect(ar).not.toContain('_');
      expect(ar).not.toContain('dpoApproved');
      expect(ar).not.toContain('riskTier');
    }
  });
});
