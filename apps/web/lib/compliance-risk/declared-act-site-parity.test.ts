import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  DECLARED_ACT_SITE_KEY,
  type DeclaredActSite,
} from './declared-act-api';
import { lookupOptional } from '../i18n/translations';

/**
 * 🔴 THE SEVEN DECLARATION SITES, ON BOTH SIDES OF A BOUNDARY `tsc` CANNOT CROSS.
 *
 * ## THE DEFECT THIS EXISTS FOR, WHICH IT WAS WRITTEN AFTER FINDING
 *
 * `declared-act-api.ts`'s union is HAND-COPIED from `schema.prisma`, because `apps/web` cannot
 * import `packages/db`'s generated types. Its first version wrote
 * `MANAGER_ALSO_HOLDS_DATA_PROTECTION` where the enum says
 * `OFFICE_MANAGER_HOLDS_DATA_PROTECTION` — and **nothing would have failed**:
 *
 *   * the union was internally consistent, so `tsc` was happy;
 *   * `DECLARED_ACT_SITE_KEY` was a valid total `Record` over it, so the one mechanism designed to
 *     catch a missing word was satisfied;
 *   * and the register would have rendered the RAW CODE in the «الإجراء» column for that one site
 *     — the thing the design system forbids in as many words, reached through the one door the
 *     total `Record` cannot watch.
 *
 * ⚠️ THE SAME CLASS AS MESSAGE 65 §5's INVENTED PERMISSION CODE (`quotation.create`, which does not
 * exist): `holdsAny` was simply false, the control never appeared, and there was no error and
 * nothing in a log. Both were found by READING THE SOURCE rather than by a red run, and both are
 * now guarded by a test that reads the other side as TEXT.
 *
 * ## ⛔ IT READS THE SCHEMA, NOT A GENERATED TYPE
 *
 * The same reason `domain-refusal-codes.test.ts` reads the api's file as text and
 * `email-gap-code.test.ts` reads both workspaces: a boundary that cannot be crossed by an import
 * can still be crossed by a test, and the alternative — trusting two hand-kept lists to agree — is
 * what produced the defect.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const SCHEMA = join(REPO, 'packages', 'db', 'prisma', 'schema.prisma');

function enumMembers(): string[] {
  const body = readFileSync(SCHEMA, 'utf8');
  /*
   * NON-VACUITY FIRST, and on a guard shaped as "these two lists are equal" it is the whole
   * ballgame: if the matcher breaks, both sides come back empty and `[] === []` passes while the
   * boundary is unguarded. Message 65 §2's own lesson — *a diff is only a diff when both sides
   * were read*.
   */
  expect(
    body.length,
    'schema.prisma read as implausibly short — the path is wrong, and an empty read would make ' +
      'the comparison below pass against anything',
  ).toBeGreaterThan(100_000);

  const block = /enum DeclaredActSite \{([\s\S]*?)\n\}/.exec(body);
  expect(
    block,
    'the `enum DeclaredActSite` block was not found — the matcher has stopped matching, not the ' +
      'enum stopped existing',
  ).not.toBeNull();

  return (block as RegExpExecArray)[1]
    .split('\n')
    .map((l) => l.trim())
    // ⚠️ COMMENTS STRIPPED FIRST. Every member in that enum carries a `///` docblock, and several
    // of them NAME other members inside their prose — so a line filter that kept comments would
    // read a mention as a member. The comment-quotes-the-pattern class, which this repository has
    // now recorded nineteen times.
    .filter((l) => l !== '' && !l.startsWith('///') && !l.startsWith('//'));
}

describe('DeclaredActSite — the web union and the schema enum', () => {
  it('finds the enum at all: the seven of decision 126 and module 9\'s one', () => {
    const members = enumMembers();
    /*
     * SEVEN, PINNED. Decision 126 §٨.٢ names seven sites and the schema's own comment says the
     * member list is «الدقيقة السبعة rather than the six that happen to be general» — so an
     * eighth is a DECISION and must fail here until somebody records it, exactly as
     * `route-role-reach`'s role-set pin does.
     *
     * EIGHT since module 9 (item 10): a fee from the customer beside the insurer's commission is
     * declared under art. 16/ي/٧.
     */
    expect(members).toHaveLength(8);
    expect(members).toContain('ARTICLE_16_Y_7_FEE_AND_COMMISSION');
    expect(members).toContain('ARTICLE_15_D_FEWER_THAN_THREE_INSURERS');
  });

  it('🔴 the union and the enum are equal in BOTH directions', () => {
    const members = enumMembers().sort();
    const union = (Object.keys(DECLARED_ACT_SITE_KEY) as DeclaredActSite[]).sort();

    /*
     * BOTH DIRECTIONS, and the two failures have different fixes:
     *
     *   a member in the schema and not here  -> the register renders a raw code for that site
     *   a member here and not in the schema  -> a dead word, and the invented one it replaced is
     *                                           silently uncovered
     *
     * A single `toContain` loop would catch only the first, and the defect this file was written
     * after was the SECOND.
     */
    expect(union).toEqual(members);
  });

  it('every site has a word in BOTH languages, and none of them is its own code', () => {
    for (const [site, key] of Object.entries(DECLARED_ACT_SITE_KEY)) {
      for (const language of ['AR', 'EN'] as const) {
        const word = lookupOptional(language, key as never);
        expect(word, `${site} has no ${language} word under «${key}»`).not.toBeUndefined();
        /*
         * ⛔ AND THE WORD IS NOT THE CODE. A `Record` is satisfied by a key whose VALUE resolves
         * to the enum member itself, which would pass every assertion above and still put
         * `ARTICLE_15_D_FEWER_THAN_THREE_INSURERS` on an inspector's screen — the whole thing
         * this map exists to prevent.
         */
        expect(
          word,
          `${site}'s ${language} word IS its own code — the map is satisfied and the screen still ` +
            'shows an identifier',
        ).not.toBe(site);
        // Nor does it merely CONTAIN one, which a careless «site: X» label would.
        expect(word as string).not.toContain('ARTICLE_');
        expect(word as string).not.toContain('_');
      }
    }
  });
});
