import { describe, expect, it } from 'vitest';

import {
  CLAIM_ASSESSMENT_OUTCOMES,
  CLAIM_JOURNEY_STAGES,
  claimJourney,
} from '../lib/claim/claim-journey';
import { ENUM_LABEL } from '../lib/i18n/enum-labels';

/**
 * 🔴 WALK FINDING K4 — THE CLAIM RECORD'S CHAIN.
 *
 * `/claims/[id]` wore the record board with `journey={[]}`, so a reader could not see where a
 * claim had got to without reading the status word and knowing what follows it.
 */
describe('a claim shows where it has got to', () => {
  it('🔴 the chain and the outcomes together account for every status', () => {
    /*
     * ⚠️ THE MEASUREMENT THAT MATTERS. `ClaimStatus` has nine members; this file splits them
     * into six stages and three outcomes, and a tenth status added without touching this file
     * would be a status the bar silently cannot place — which is what a naive `indexOf` turns
     * into «every stage not yet reached».
     *
     * ⛔ Asserted against `ENUM_LABEL.ClaimStatus`, which is a TOTAL map over the union, so this
     * reads the whole enum rather than a list somebody typed here.
     */
    const all = Object.keys(ENUM_LABEL.ClaimStatus).sort();
    const accounted = [
      ...CLAIM_JOURNEY_STAGES,
      ...CLAIM_ASSESSMENT_OUTCOMES,
    ].sort();
    expect(accounted).toEqual(all);
  });

  it('a newly notified claim is current at the first stage and nothing is done', () => {
    const steps = claimJourney('NOTIFIED');
    expect(steps.map((s) => s.state)).toEqual([
      'current',
      'todo',
      'todo',
      'todo',
      'todo',
      'todo',
    ]);
  });

  it('a settled claim has everything behind it done', () => {
    const steps = claimJourney('SETTLED');
    expect(steps.map((s) => s.state)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'current',
      'todo',
    ]);
  });

  it('🔴 an APPROVED claim is read as «assessed, waiting to be settled»', () => {
    /*
     * ⚠️ THE DIRECTION A NAIVE IMPLEMENTATION GETS WRONG. `APPROVED` is not in the stage list,
     * so `indexOf` returns -1 and every stage comes back `todo` — telling a reader that a claim
     * which has been through assessment has not been notified yet.
     */
    const steps = claimJourney('APPROVED');
    expect(steps.map((s) => s.state)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'current',
      'todo',
    ]);
    const assessment = steps.find((s) => s.stage === 'UNDER_ASSESSMENT');
    expect(assessment?.outcome).toBe('APPROVED');
  });

  it('⛔ a DECLINED claim will never be settled, so that stage is SKIPPED not todo', () => {
    /*
     * `todo` promises a future. A declined claim shows a permanent next step nobody can clear —
     * decision 204 ruling 4's own reasoning about a customer who was never a lead.
     */
    const steps = claimJourney('DECLINED');
    const settled = steps.find((s) => s.stage === 'SETTLED');
    expect(settled?.state).toBe('skipped');
    expect(steps.find((s) => s.stage === 'UNDER_ASSESSMENT')?.outcome).toBe(
      'DECLINED',
    );
  });

  it('⛔ and an outcome rides on the ASSESSMENT stage only', () => {
    /* A note repeated on every box would be decoration; it answers «what did the assessment
       decide», which is one stage's question. */
    const withOutcome = claimJourney('PARTIALLY_APPROVED').filter(
      (s) => s.outcome !== undefined,
    );
    expect(withOutcome).toHaveLength(1);
    expect(withOutcome[0]?.stage).toBe('UNDER_ASSESSMENT');
  });
});
