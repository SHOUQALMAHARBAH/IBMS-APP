import type { ClaimStatus } from './claim-api';

/**
 * The claim's path in the LIGHT form («قرارات ٩ تشرين الأول» رقم ٤٣, module 10).
 *
 * Five stages a reader walks: reported · sent to the company · the company decided · the
 * customer was told · closed. «طلبت الشركة أوراقاً» is NOT a sixth stage: the claim is still at
 * the company, so it is drawn on the «sent» stage with its own word as the note — a stage of
 * its own would say the claim had moved forward, and it has gone back and forth instead.
 *
 * ⛔ The eight words the office used before the change are not on the path. Every row was
 * mapped to a light state by the migration; the old words stay in the status history, and a
 * status that is somehow still one of them draws no stage as current rather than a guessed one.
 */
export const CLAIM_JOURNEY_STAGES = [
  'REPORTED',
  'SENT_TO_COMPANY',
  'COMPANY_DECIDED',
  'CUSTOMER_TOLD',
  'CLOSED',
] as const satisfies readonly ClaimStatus[];

export type ClaimJourneyStage = (typeof CLAIM_JOURNEY_STAGES)[number];
export type ClaimJourneyState = 'done' | 'current' | 'todo';

export interface ClaimJourneyStep {
  stage: ClaimJourneyStage;
  state: ClaimJourneyState;
  /** A state the claim is in INSIDE this stage — today only «طلبت الشركة أوراقاً». */
  within?: ClaimStatus;
}

export function claimJourney(status: ClaimStatus): ClaimJourneyStep[] {
  const askedForPapers = status === 'COMPANY_ASKED_FOR_PAPERS';
  const effective = askedForPapers ? 'SENT_TO_COMPANY' : status;
  const at = (CLAIM_JOURNEY_STAGES as readonly string[]).indexOf(effective);
  return CLAIM_JOURNEY_STAGES.map((stage, index) => {
    const state: ClaimJourneyState =
      at < 0 ? 'todo' : index < at ? 'done' : index === at ? 'current' : 'todo';
    return askedForPapers && stage === 'SENT_TO_COMPANY'
      ? { stage, state, within: status }
      : { stage, state };
  });
}
