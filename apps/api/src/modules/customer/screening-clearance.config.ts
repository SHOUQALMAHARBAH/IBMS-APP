import type { MakerCheckerConstraint } from '../../common/maker-checker-pairs.config';

/**
 * OWNER DECISION 167/6 — CLEARING A SANCTIONS MATCH AS A FALSE POSITIVE TAKES TWO PEOPLE, OR A
 * DECLARED ACT.
 *
 * Her ruling: «"مطابقة خاطئة" في العقوبات تتبع إعداد الفصل بين المهام: مفصول ⟵ شخص ثانٍ؛ مدموج ⟵
 * الشخص نفسه بسبب».
 *
 * ## WHAT THIS FILE IS FOR, AND WHY IT IS NOT IN THE SERVICE
 *
 * Two PURE facts about the pair, so the rule is testable without a database, a Prisma client or a
 * Nest module: WHICH constraint backs it, and WHETHER a given match is ready to be cleared. The
 * service is where the writes and the audit live; nothing here reaches either, which is why
 * `screening-clearance.config.spec.ts` can run every branch on this host while the e2e that proves
 * the CHECK constraint cannot.
 *
 * ## ⛔ THE CONFIRMATION IS NOT A PAIR, AND THAT IS HER WORDING
 *
 * «مطابقة خاطئة» is the false positive and nothing else. A CONFIRMED match keeps the customer
 * escalated and hands the file to Compliance — the conservative outcome. Requiring two people for
 * it would read as thoroughness while putting a second person in front of the decision that needs
 * them least, and would make an office with one compliance officer unable to confirm a real hit.
 */
export const SCREENING_CLEARANCE_CONSTRAINT: MakerCheckerConstraint =
  'ScreeningMatch_maker_checker_distinct';

/**
 * The minimum length of the proposer's own basis.
 *
 * The same floor `ReviewScreeningMatchDto` already puts on `reviewReason`, and the same one the
 * database CHECK `ScreeningMatch_clearance_proposal_is_whole` enforces — three homes for one
 * number is two too many, so the DTO and the constraint both read THIS.
 */
export const CLEARANCE_PROPOSAL_REASON_MIN_LENGTH = 10;

/**
 * OWNER DECISION 178/180 — the refusal codes this pair raises.
 *
 * The CODE is what travels on the wire and the Arabic sentence lives in the web dictionary
 * (decision 172). A reworded `message:` below cannot change which sentence a reader sees, which is
 * the whole reason these exist rather than the screen matching on prose.
 */
export const SANCTIONS_CLEARANCE_NEEDS_PROPOSAL =
  'SANCTIONS_CLEARANCE_NEEDS_PROPOSAL';
export const SANCTIONS_CLEARANCE_PROPOSAL_EXISTS =
  'SANCTIONS_CLEARANCE_PROPOSAL_EXISTS';
export const SANCTIONS_CLEARANCE_NOT_YOUR_PROPOSAL =
  'SANCTIONS_CLEARANCE_NOT_YOUR_PROPOSAL';

/** What a match needs to carry for the clearance half to be recordable. */
export interface ClearanceReadiness {
  /** Nobody has proposed the clearance yet, so there is no maker to be different from. */
  needsProposalFirst: boolean;
  /** A proposal exists and this actor is the one who made it. */
  actorIsTheProposer: boolean;
}

/**
 * PURE — may one person record this clearance, and if not, which half is missing?
 *
 * ⛔ It does NOT answer "is the office COMBINED". That belongs to `DutySegregationService`, which
 * is the one place the declared mode is read (nineteen call sites in fourteen modules, and the
 * reason it is a shared service). This function answers only the two questions that are properties
 * of the MATCH, so a caller cannot accidentally re-derive the mode here and end up with a
 * seventeenth copy of a rule that must have exactly one answer.
 */
export function clearanceReadiness(
  match: { clearanceProposedByUserId: string | null },
  actorUserId: string,
): ClearanceReadiness {
  return {
    needsProposalFirst: match.clearanceProposedByUserId === null,
    actorIsTheProposer: match.clearanceProposedByUserId === actorUserId,
  };
}
