/**
 * 🔴 WALK FINDING K4 — THE CLAIM RECORD'S OWN CHAIN.
 *
 * Her sentence: «the claim record on the record board with its chain». `/claims/[id]` already
 * wears `RecordPage` (decision 195 ruling 1) and passed `journey={[]}` — the board with none of
 * its parts, so a reader opening a claim could not see where it had got to without reading the
 * status word and knowing what comes after it.
 *
 * ## ⛔ SIX STAGES, AND THE OTHER THREE ARE NOT STAGES
 *
 * `ClaimStatus` has nine members and three of them — `APPROVED`, `PARTIALLY_APPROVED`,
 * `DECLINED` — are the ASSESSMENT'S OUTCOME rather than a step along the way. A bar is a line;
 * drawing three mutually exclusive outcomes as three boxes would show a reader two stages that
 * can never happen on their claim.
 *
 * ⟶ They are the assessment stage's own note, which is what `JourneyStep.note` is for — decision
 *   204 ruling 4 put «أُضيف مباشرة» there for exactly this kind of fact.
 *
 * ## ⚠️ AND A DECLINED CLAIM IS NOT «NOT YET SETTLED»
 *
 * `todo` promises a future. A declined claim will never be settled, so painting that stage `todo`
 * shows a permanent next step nobody can clear — decision 204 ruling 4's own reasoning about a
 * customer who was never a lead. ⛔ It is `skipped`.
 */

import type { ClaimStatus } from './claim-api';

/**
 * The chain, in order.
 *
 * ⚠️ DECLARED HERE AND PINNED BY A TEST, because the order it describes is the api's
 * (`WORKFLOW_TRANSITIONS.Claim`) and the web cannot import it. The test asserts the list against
 * the shipped status labels so a tenth status cannot be added without this file being opened.
 */
export const CLAIM_JOURNEY_STAGES = [
  'NOTIFIED',
  'REGISTERED',
  'DOCUMENTATION_IN_PROGRESS',
  'UNDER_ASSESSMENT',
  'SETTLED',
  'CLOSED',
] as const satisfies readonly ClaimStatus[];

export type ClaimJourneyStage = (typeof CLAIM_JOURNEY_STAGES)[number];

/** The three assessment outcomes — ⛔ not stages; see this file's header. */
export const CLAIM_ASSESSMENT_OUTCOMES = [
  'APPROVED',
  'PARTIALLY_APPROVED',
  'DECLINED',
] as const satisfies readonly ClaimStatus[];

export type ClaimJourneyState = 'done' | 'current' | 'todo' | 'skipped';

export interface ClaimJourneyStep {
  stage: ClaimJourneyStage;
  state: ClaimJourneyState;
  /** The assessment's outcome, on the assessment stage only. */
  outcome?: (typeof CLAIM_ASSESSMENT_OUTCOMES)[number];
}

/**
 * Where a claim has got to, as the bar draws it.
 *
 * ⚠️ AN OUTCOME STATUS IS READ AS «the assessment has happened». A claim sitting at `APPROVED`
 * has been through assessment and is waiting to be settled, so the bar must show the first four
 * stages done and `SETTLED` as what is next — ⛔ not every stage `todo` because the status is not
 * in the list, which is what a naive `indexOf` would produce.
 */
export function claimJourney(status: ClaimStatus): ClaimJourneyStep[] {
  const declined = status === 'DECLINED';
  const outcome = (
    CLAIM_ASSESSMENT_OUTCOMES as readonly string[]
  ).includes(status)
    ? (status as (typeof CLAIM_ASSESSMENT_OUTCOMES)[number])
    : undefined;

  /* An outcome means assessment is behind us: the claim is at the SETTLED step. */
  const effective: ClaimJourneyStage = outcome
    ? 'SETTLED'
    : (status as ClaimJourneyStage);
  const at = CLAIM_JOURNEY_STAGES.indexOf(effective);

  return CLAIM_JOURNEY_STAGES.map((stage, index) => {
    const base: ClaimJourneyStep =
      index < at
        ? { stage, state: 'done' }
        : index === at
          ? { stage, state: 'current' }
          : { stage, state: 'todo' };

    /* ⛔ A declined claim will never be settled — `skipped`, never a `todo` nobody can clear. */
    const state: ClaimJourneyState =
      declined && stage === 'SETTLED' ? 'skipped' : base.state;

    return stage === 'UNDER_ASSESSMENT' && outcome
      ? { stage, state, outcome }
      : { stage, state };
  });
}
