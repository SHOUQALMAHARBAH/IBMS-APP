import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { RECOMMENDATION_SEND_BLOCKERS } from './recommendation-api';
import { lookupOptional } from '../i18n/translations';

/**
 * 🔴 OWNER DECISION 178/180 — WHY A RECOMMENDATION CANNOT BE SENT TRAVELS AS CODES.
 *
 * `blockedFromSend` held ENGLISH SENTENCES the api composed, and `RecommendationSection.tsx`
 * rendered them one per bullet on the screen an underwriter sends from.
 *
 * ## ⚠️ AND IT IS WORTH RECORDING HOW LONG THIS SURVIVED TWO CENSUSES
 *
 *   * `raw-server-text.py` counts `.message` reads and its budget is ZERO — these ride a 200 BODY.
 *   * `server-prose-in-body.py`'s FIRST VERSION counted `.join(` sites — these are rendered by a
 *     `.map(` into `<li>`.
 *
 * Both gates were green, and the api's English was on an underwriter's screen. That gate counts
 * both shapes now, and this file is what stops the two sides drifting apart again.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const API = join(
  REPO,
  'apps',
  'api',
  'src',
  'modules',
  'recommendation',
  'recommendation.service.ts',
);

/** Comment-free source — the api's own header QUOTES the codes while explaining them. */
function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, p1: string) =>
      p1 + m.slice(p1.length).replace(/./g, ' '),
    );
}

function apiBlockers(): string[] {
  const src = code(readFileSync(API, 'utf8'));
  const at = src.indexOf('RECOMMENDATION_SEND_BLOCKERS = [');
  expect(
    at,
    'RECOMMENDATION_SEND_BLOCKERS is gone from the api — the web mirror has nothing to agree with',
  ).toBeGreaterThanOrEqual(0);
  const end = src.indexOf('] as const', at);
  expect(end).toBeGreaterThan(at);
  // ⚠️ ANY quoted value, not just an all-caps one. A matcher that can only find CODES cannot see
  // a sentence being put back, which is the regression this file exists for — the same lesson
  // `vendor-readiness-codes.test.ts` learned by planting it.
  return [...src.slice(at, end).matchAll(/'([^']*)'/g)].map((m) => m[1]);
}

describe('owner decision 178/180 — the api and the web agree on the blocker codes', () => {
  it('the two lists are the SAME SET', () => {
    const api = apiBlockers();
    expect(api.length, 'parsed no codes out of the api').toBeGreaterThan(0);
    expect([...api].sort()).toEqual([...RECOMMENDATION_SEND_BLOCKERS].sort());
  });

  it('⛔ and NOT ONE of them is prose', () => {
    for (const c of apiBlockers()) {
      expect(c, `${c} looks like prose rather than a code`).toMatch(
        /^[A-Z][A-Z0-9_]*$/,
      );
    }
  });

  it('⛔ and the api PUSHES the codes rather than sentences', () => {
    // The set being right does not prove the pushes were converted: a declared union plus an
    // unconverted `blocked.push('Senior-officer approval…')` would satisfy every test above.
    const src = code(readFileSync(API, 'utf8'));
    const pushes = [...src.matchAll(/blocked\.push\(\s*'([^']*)'/g)].map(
      (m) => m[1],
    );
    expect(pushes.length, 'no `blocked.push` found at all').toBeGreaterThan(0);
    for (const value of pushes) {
      expect(
        RECOMMENDATION_SEND_BLOCKERS as readonly string[],
        `the api pushes «${value}», which is not a declared blocker code`,
      ).toContain(value);
    }
  });
});

describe('owner decision 180 — the two sentences the engineer wrote', () => {
  const KEY: Record<string, string> = {
    APPROVAL_REQUIRED: 'recBlockedApprovalRequired',
    COI_DISCLOSURE_REQUIRED: 'recBlockedCoiDisclosureRequired',
  };

  it('the key map covers every code the api can send', () => {
    expect(Object.keys(KEY).sort()).toEqual(
      [...RECOMMENDATION_SEND_BLOCKERS].sort(),
    );
  });

  for (const [codeName, key] of Object.entries(KEY)) {
    it(`${codeName} has a sentence in both languages that names no identifier`, () => {
      const ar = lookupOptional('AR', key as never);
      const en = lookupOptional('EN', key as never);
      expect(ar, `${key} has no Arabic`).toBeTruthy();
      expect(en, `${key} has no English`).toBeTruthy();
      expect(ar).not.toBe(en);
      expect(ar).toMatch(/[؀-ۿ]/);
      // Decision 180 ruling 1: never an id or a field name.
      expect(ar).not.toContain(codeName);
      expect(ar).not.toContain('_');
      expect(ar).not.toContain('blockedFromSend');
    });
  }

  it('⚠️ and each sentence says WHO can clear it, not only what is missing', () => {
    /*
     * The underwriter reading this list is often not the person who can act: the approval is a
     * senior officer's and the disclosure is the discloser's own. A sentence that named only the
     * missing thing would leave them looking for a control that is not theirs — which is the
     * «what does the broker do next» half of decision 180 ruling 1.
     */
    const approval = lookupOptional('AR', 'recBlockedApprovalRequired') ?? '';
    const coi = lookupOptional('AR', 'recBlockedCoiDisclosureRequired') ?? '';
    expect(approval).toContain('اطلب');
    expect(coi).toContain('بنفسه');
  });
});
