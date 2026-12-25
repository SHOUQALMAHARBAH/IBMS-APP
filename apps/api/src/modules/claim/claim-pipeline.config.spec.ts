import { describe, expect, it } from 'vitest';
import { ClaimStatus } from '@ibms/db';

import {
  CLAIM_OPEN_STATUSES,
  CLAIM_STAGE_ALL_OPEN,
  CLAIM_STAGE_VALUES,
  CLAIM_TERMINAL_STATUSES,
} from './claim.config';
import {
  LIGHT_CLAIM_STATES,
  RETIRED_CLAIM_STATES,
} from './claim-follow.config';
import { WORKFLOW_TRANSITIONS } from '../workflow/workflow-transitions.config';
import { LEAD_STAGE_ALL_OPEN } from '../lead/lead.constants';

/**
 * THE CLAIMS STRIP — owner decision 166's piece on `/claims`, message 66 §4, decision 187 ruling 4
 * («المطالبات» is the first screen after the leads pipeline to wear «المسار»).
 *
 * ## 🔴 WHAT THIS PINS — REWRITTEN FOR MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣)
 *
 * The office FOLLOWS a claim; it no longer assesses, approves or settles one. So the strip is
 * derived over the six LIGHT states and nothing else:
 *
 *   reported → sent to the company ⇄ company asked for papers → company decided ⇄ customer told → closed
 *
 * The eight older words (`NOTIFIED` … `SETTLED`) stay keys of `WORKFLOW_TRANSITIONS.Claim` with
 * EMPTY lists, because the enum keeps them for the status history. ⚠️ That makes «a status with
 * nowhere to go» no longer the same thing as «terminal»: read naively off the map, all eight
 * would be terminal. They are in NEITHER half — no claim is in one, and eight empty stages on the
 * strip a claims employee reads all day would be eight questions with no answer.
 *
 * ⚠️ What this file USED to pin — «`DECLINED` and `SETTLED` still lead to `CLOSED`, so a declined
 * claim is still open work» — is the behaviour module 10 removed. The property it protected is
 * kept in its light form: «company decided» and «customer told» are OPEN, so a decided claim is
 * still visible as work until somebody tells the customer and closes it.
 */
describe('the claims strip is derived, never written out', () => {
  const RETIRED = Object.values(ClaimStatus).filter(
    (s) => !(LIGHT_CLAIM_STATES as readonly ClaimStatus[]).includes(s),
  );

  it('🔴 CLOSED is the only terminal status — a decided claim still leads somewhere', () => {
    expect(CLAIM_TERMINAL_STATUSES).toEqual(['CLOSED']);
    // Decision 229/5 — `CLOSED` from here is the «could not be reached» close, with its reason.
    expect(WORKFLOW_TRANSITIONS.Claim.COMPANY_DECIDED).toEqual([
      'CUSTOMER_TOLD',
      'CLOSED',
    ]);
    expect(WORKFLOW_TRANSITIONS.Claim.CUSTOMER_TOLD).toEqual([
      'COMPANY_DECIDED',
      'CLOSED',
    ]);
  });

  it('the open set is the five light states before CLOSED, in the order a claim walks them', () => {
    expect(CLAIM_OPEN_STATUSES).toEqual([
      'REPORTED',
      'SENT_TO_COMPANY',
      'COMPANY_ASKED_FOR_PAPERS',
      'COMPANY_DECIDED',
      'CUSTOMER_TOLD',
    ]);
    expect(CLAIM_OPEN_STATUSES).not.toContain('CLOSED');
  });

  it('⛔ and the two halves partition the LIGHT states, with nothing left out', () => {
    // Message 57 §31's `OPEN_INVOICE_STATUSES` defect: literals standing in for «all but these»,
    // where a status added later is treated as closed by default and its rows vanish from a
    // screen somebody works all day. This asserts the partition is TOTAL over the light states.
    const all = [...CLAIM_OPEN_STATUSES, ...CLAIM_TERMINAL_STATUSES].sort();
    expect(all).toEqual([...LIGHT_CLAIM_STATES].sort());
    expect(
      CLAIM_OPEN_STATUSES.filter((s) => CLAIM_TERMINAL_STATUSES.includes(s)),
    ).toEqual([]);
  });

  it('⛔ and none of the eight older words is in EITHER half, though each has nowhere to go', () => {
    // Non-vacuity first: there really are eight, and each really is a dead end in the map — the
    // exact shape a naive «no next status ⟶ terminal» derivation would have swept up.
    expect(RETIRED).toHaveLength(8);
    for (const old of RETIRED) {
      expect(WORKFLOW_TRANSITIONS.Claim[old]).toEqual([]);
      expect(CLAIM_TERMINAL_STATUSES).not.toContain(old);
      expect(CLAIM_OPEN_STATUSES).not.toContain(old);
    }
  });

  it('⛔ and a status ADDED to the enum is accounted for — light or retired, never neither', () => {
    // The guard the old total-partition assertion gave, kept: a fifteenth `ClaimStatus` fails
    // here until somebody decides which list it belongs to.
    expect([...LIGHT_CLAIM_STATES, ...RETIRED_CLAIM_STATES].sort()).toEqual(
      Object.values(ClaimStatus).sort(),
    );
  });

  it('every status in the transition map is a real ClaimStatus, so the derivation reads the enum', () => {
    // Non-vacuity: a map keyed on strings the enum does not contain would make both lists above
    // agree with each other and with nothing in the database.
    expect(Object.keys(WORKFLOW_TRANSITIONS.Claim).sort()).toEqual(
      Object.values(ClaimStatus).sort(),
    );
  });

  it('the strip offers «كل المفتوحين» plus every light state by name', () => {
    expect(CLAIM_STAGE_VALUES[0]).toBe(CLAIM_STAGE_ALL_OPEN);
    // MODULE 10 — every LIGHT state, in walking order; no older word is offered as a stage.
    expect([...CLAIM_STAGE_VALUES].slice(1)).toEqual([...LIGHT_CLAIM_STATES]);
    for (const old of RETIRED) {
      expect(CLAIM_STAGE_VALUES as readonly string[]).not.toContain(old);
    }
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
