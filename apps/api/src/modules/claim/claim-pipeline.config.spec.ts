import { describe, expect, it } from 'vitest';
import { ClaimStatus } from '@ibms/db';

import {
  CLAIM_OPEN_STATUSES,
  CLAIM_STAGE_ALL_OPEN,
  CLAIM_STAGE_VALUES,
  CLAIM_TERMINAL_STATUSES,
} from './claim.config';
import { WORKFLOW_TRANSITIONS } from '../workflow/workflow-transitions.config';
import { LEAD_STAGE_ALL_OPEN } from '../lead/lead.constants';

/**
 * THE CLAIMS STRIP — owner decision 166's piece on `/claims`, message 66 §4, decision 187 ruling 4
 * («المطالبات» is the first screen after the leads pipeline to wear «المسار»).
 *
 * ## 🔴 WHAT THIS PINS, AND IT IS A FINDING RATHER THAN AN ARRANGEMENT
 *
 * The stages are DERIVED from `WORKFLOW_TRANSITIONS.Claim`, and the derivation says something the
 * full walk already complained about in other words: **`CLOSED` is the only terminal claim
 * status.** `DECLINED` and `SETTLED` both still lead somewhere, so a declined claim is NOT
 * finished — somebody still has to close it.
 *
 * ⟶ That is «المطالبة بتعلق للأبد» made VISIBLE: both sit in the OPEN half of the strip, with
 *   their own counts, on the screen a claims officer works all day. ⛔ No claim rule changed —
 *   message 66 §4 says so explicitly — and this is the one thing the new screen does about it.
 */
describe('the claims strip is derived, never written out', () => {
  it('🔴 CLOSED is the only terminal status — DECLINED and SETTLED still lead somewhere', () => {
    // The measurement, stated as an assertion so it cannot quietly stop being true. If a future
    // schema makes DECLINED terminal, this fails and somebody reads the sentence above.
    expect(CLAIM_TERMINAL_STATUSES).toEqual(['CLOSED']);
    expect(WORKFLOW_TRANSITIONS.Claim.DECLINED).toEqual(['CLOSED']);
    expect(WORKFLOW_TRANSITIONS.Claim.SETTLED).toEqual(['CLOSED']);
  });

  it('the open set is every other status, so a declined claim is still visible as work', () => {
    expect(CLAIM_OPEN_STATUSES).toContain('DECLINED');
    expect(CLAIM_OPEN_STATUSES).toContain('SETTLED');
    expect(CLAIM_OPEN_STATUSES).not.toContain('CLOSED');
  });

  it('⛔ and the two halves are derived from the SAME map, with nothing left out', () => {
    // Message 57 §31's `OPEN_INVOICE_STATUSES` defect: literals standing in for «all but these»,
    // where a status added to the enum is treated as closed by default and its rows vanish from a
    // screen somebody works all day. This asserts the partition is TOTAL over the real enum.
    const all = [...CLAIM_OPEN_STATUSES, ...CLAIM_TERMINAL_STATUSES].sort();
    expect(all).toEqual(Object.values(ClaimStatus).sort());
    expect(
      CLAIM_OPEN_STATUSES.filter((s) => CLAIM_TERMINAL_STATUSES.includes(s)),
    ).toEqual([]);
  });

  it('every status in the transition map is a real ClaimStatus, so the derivation reads the enum', () => {
    // Non-vacuity: a map keyed on strings the enum does not contain would make both lists above
    // agree with each other and with nothing in the database.
    expect(Object.keys(WORKFLOW_TRANSITIONS.Claim).sort()).toEqual(
      Object.values(ClaimStatus).sort(),
    );
  });

  it('the strip offers «كل المفتوحين» plus every status by name', () => {
    expect(CLAIM_STAGE_VALUES[0]).toBe(CLAIM_STAGE_ALL_OPEN);
    expect([...CLAIM_STAGE_VALUES].slice(1).sort()).toEqual(
      Object.values(ClaimStatus).sort(),
    );
  });

  it('⚠️ and BOTH staged screens spell «كل المفتوحين» the same way on the wire', () => {
    /*
     * IT IS A VALUE ON THE WIRE, so two spellings would make the default stage fall through to
     * «no filter» on the server — which puts CLOSED claims and converted leads back into the open
     * list, the exact shape decision 166 removes.
     *
     * ⛔ The WEB's copy cannot be imported here (`apps/api` does not depend on `apps/web`), so
     * that half is pinned by `pipeline-stage-wire-value.test.ts` in the web workspace, which reads
     * all four files as TEXT — the `insurance-company-directory-code.test.ts` shape.
     */
    expect(CLAIM_STAGE_ALL_OPEN).toBe(LEAD_STAGE_ALL_OPEN);
  });
});
