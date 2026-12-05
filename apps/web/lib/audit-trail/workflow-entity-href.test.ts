import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  WORKFLOW_ENTITY_LABEL,
  WORKFLOW_ENTITY_RECORD_HREF,
  WORKFLOW_ENTITY_TYPES,
  workflowEntityRecordHref,
} from './workflow-entity-types';

/**
 * 🔴 EVERY LINK THE AUDIT TRAIL OFFERS MUST OPEN SOMETHING — OWNER DECISION 146 §8.7.
 *
 * ## THE FAILURE THIS GUARDS IS SILENT IN THE PRODUCT, WHICH IS WHY IT NEEDS A TEST
 *
 * Message 66 §31 found NINE dead links and recorded why none had ever been reported: a reader
 * presses one, gets Next's 404, and reads it as a **missing record** rather than a broken link —
 * so the bug is never filed against the thing that produced the href. `api-hrefs-resolve.py` was
 * built for the api side of that; this is the same question one workspace over.
 *
 * ## ⚠️ AND «DOES THE DIRECTORY EXIST» IS ONLY HALF THE CHECK
 *
 * The other half cannot be automated and is therefore DECLARED and argued in the map itself:
 * whether the id this log STORES is the id that route TAKES. `RFQInsurer` is the case — `/rfqs/[id]`
 * exists and the submissions table on it is literally the `RFQInsurer` rows, but the stored id is a
 * submission's and the route wants an RFQ's. ⟶ A filesystem check would have passed it, which is
 * exactly why the entry is `null` with its reason written beside it.
 */

const APP = join(__dirname, '..', '..', 'app', '(app)');

describe('the audit trail\'s record links', () => {
  it('finds the app directory at all — a path that reads nothing passes everything', () => {
    /*
     * NON-VACUITY, and on a guard shaped as "every declared path exists" it is the whole ballgame:
     * a wrong `APP` makes every `existsSync` false and the FAILURES would at least be loud — but a
     * guard that checked for ABSENCE would then pass silently. Both directions are asserted below,
     * so this pins the root before either runs.
     */
    expect(existsSync(join(APP, 'customers', '[id]'))).toBe(true);
    expect(existsSync(join(APP, 'policies', '[id]'))).toBe(true);
  });

  it('every declared href names a directory that exists WITH an `[id]` segment', () => {
    for (const [type, base] of Object.entries(WORKFLOW_ENTITY_RECORD_HREF)) {
      if (base === null) continue;
      const dir = join(APP, base.replace(/^\//, ''), '[id]');
      expect(
        existsSync(dir),
        `${type} links to ${base}/[id] and that screen does not exist — a reader would press it ` +
          'and get a 404, which reads as a MISSING RECORD rather than a broken link',
      ).toBe(true);
    }
  });

  it('🔴 and the OTHER direction: a `null` entry for a type whose screen DOES exist is argued, not assumed', () => {
    /*
     * This is the assertion that keeps the `null`s honest. A `null` whose screen is absent needs no
     * argument — there is nothing to link to. A `null` whose screen EXISTS is a judgement, and the
     * only one in the map today is `RFQInsurer`: the id does not fit the route.
     *
     * ⟶ So the test demands that any such entry be NAMED here. A later batch that nulls a working
     *   link to silence something would have to come and change this list, which is the difference
     *   between a decision and a quiet omission.
     */
    const nullWithAScreen = Object.entries(WORKFLOW_ENTITY_RECORD_HREF)
      .filter(([, base]) => base === null)
      .map(([type]) => type)
      .filter((type) => {
        /*
         * The directory a reader would GUESS for this type, from the label map's own pointer. Only
         * `RFQInsurer` has one, because only its label names a screen whose id is not its own.
         */
        const guess: Record<string, string> = { RFQInsurer: 'rfqs' };
        const dir = guess[type];
        return dir !== undefined && existsSync(join(APP, dir, '[id]'));
      });
    expect(
      nullWithAScreen,
      'a type is declared unlinkable while its screen exists — if that is deliberate, its reason ' +
        'belongs in WORKFLOW_ENTITY_RECORD_HREF beside the entry',
    ).toEqual(['RFQInsurer']);
  });

  it('the map is TOTAL over the eighteen, so a nineteenth type cannot ship undecided', () => {
    /*
     * `satisfies Record<WorkflowEntityType, string | null>` already makes that a compile error. This
     * asserts it at runtime too, because the union and this map are both in one file and a future
     * refactor that loosened the `satisfies` would remove the compile check with no test noticing.
     */
    expect(Object.keys(WORKFLOW_ENTITY_RECORD_HREF).sort()).toEqual(
      [...WORKFLOW_ENTITY_TYPES].sort(),
    );
    expect(Object.keys(WORKFLOW_ENTITY_LABEL).sort()).toEqual(
      [...WORKFLOW_ENTITY_TYPES].sort(),
    );
  });

  it('⚠️ TEN of the eighteen have a screen and NINE can be linked — the measurement, pinned', () => {
    /*
     * A PIN rather than a floor, for `route-role-reach`'s reason: a type gaining a detail screen is
     * a product decision and must fail here until somebody records it. ⛔ And the two figures are
     * pinned SEPARATELY, because they can move independently — a new `/[id]` screen whose route
     * takes a different id moves the first and not the second, which is exactly the `RFQInsurer`
     * case and the one a single total could not tell apart.
     */
    const linkable = Object.values(WORKFLOW_ENTITY_RECORD_HREF).filter(
      (v) => v !== null,
    );
    expect(linkable).toHaveLength(9);

    const withAScreen = WORKFLOW_ENTITY_TYPES.filter((type) => {
      const guess: Record<string, string> = {
        Opportunity: 'opportunities',
        RFQInsurer: 'rfqs',
        Policy: 'policies',
        Claim: 'claims',
        Lead: 'leads',
        Customer: 'customers',
        NeedsAssessment: 'needs-assessments',
        InsuranceProgram: 'insurance-programs',
        CrossSellOpportunity: 'cross-sell',
        UpSellRecommendation: 'up-sell',
      };
      const dir = guess[type];
      return dir !== undefined && existsSync(join(APP, dir, '[id]'));
    });
    expect(withAScreen).toHaveLength(10);
  });

  it('builds a path that encodes the id, and `null` stays null', () => {
    expect(workflowEntityRecordHref('Customer', 'cust-1')).toBe(
      '/customers/cust-1',
    );
    /*
     * ⚠️ ENCODED. An `entityId` here is a uuid today, but this column is a bare `String` recording
     * every model the product touches — dev holds 32 distinct types — so an id with a slash in it
     * is not impossible, and an unencoded one would silently address a different route.
     */
    expect(workflowEntityRecordHref('Customer', 'a/b')).toBe(
      '/customers/a%2Fb',
    );
    expect(workflowEntityRecordHref('RFQInsurer', 'sub-1')).toBeNull();
    expect(workflowEntityRecordHref('Invoice', 'inv-1')).toBeNull();
  });
});
