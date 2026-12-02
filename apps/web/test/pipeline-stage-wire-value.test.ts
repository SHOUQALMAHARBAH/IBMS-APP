import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { PIPELINE_ALL_OPEN } from '../components/ui/Pipeline';
import { LEAD_STAGE_ALL_OPEN } from '../lib/lead/lead-api';

/**
 * «كل المفتوحين» IS A VALUE ON THE WIRE, AND FOUR FILES CARRY IT.
 *
 * The pipeline's default stage travels on the query string, so the server has to recognise the
 * exact literal the screen sends. Two spellings do not fail loudly: the server's `@IsIn` would
 * refuse an unknown value, but a MISMATCH in the other direction — the screen sending nothing, or
 * the server defaulting differently — makes the stage fall through to «no filter», which puts
 * CONVERTED and DISQUALIFIED leads and CLOSED claims back into the open list. **That is the exact
 * shape decision 166 removes, re-arriving as a silent default.**
 *
 * ⛔ AND IT CANNOT BE ONE SHARED CONSTANT. `apps/web` does not depend on `apps/api` and there is
 * no shared package for this — the same gap `lead-api.ts`'s own `LEAD_SOURCES` comment records.
 * ⟶ So the four are pinned EQUAL here, and the api's own
 * `claim-pipeline.config.spec.ts` pins its two against each other.
 *
 * ⚠️ THE api's HALVES ARE READ AS TEXT, not imported: this file runs in the web workspace, whose
 * `tsconfig` does not reach `apps/api/src`. Reading the source is what
 * `insurance-company-directory-code.test.ts` and `email-gap-code.test.ts` already do for exactly
 * this, and the matcher below is non-vacuous by assertion — a regex that found nothing would
 * otherwise report agreement between two absences.
 */
const API = join(__dirname, '..', '..', 'api', 'src', 'modules');

function literalOf(file: string, constant: string): string {
  const src = readFileSync(file, 'utf8');
  /*
   * ⚠️ THE MATCH IS ASSERTED BEFORE IT IS USED. The recorded empty-dictionary lesson: a slicer
   * that matches nothing makes both sides read `''` and the comparison then passes against two
   * values that do not exist.
   */
  const m = new RegExp(
    `export const ${constant}\\s*=\\s*['"]([^'"]+)['"]`,
  ).exec(src);
  expect(m, `${constant} not found in ${file} — the matcher is stale`).not.toBeNull();
  return (m as RegExpExecArray)[1];
}

describe('«كل المفتوحين» has ONE spelling across both workspaces', () => {
  it('the web agrees with itself', () => {
    expect(PIPELINE_ALL_OPEN).toBe('ALL_OPEN');
    expect(LEAD_STAGE_ALL_OPEN).toBe(PIPELINE_ALL_OPEN);
  });

  it('and the api agrees with the web, in both staged modules', () => {
    const apiLead = literalOf(
      join(API, 'lead', 'lead.constants.ts'),
      'LEAD_STAGE_ALL_OPEN',
    );
    const apiClaim = literalOf(
      join(API, 'claim', 'claim.config.ts'),
      'CLAIM_STAGE_ALL_OPEN',
    );

    expect(apiLead).toBe(PIPELINE_ALL_OPEN);
    expect(apiClaim).toBe(PIPELINE_ALL_OPEN);
  });
});
