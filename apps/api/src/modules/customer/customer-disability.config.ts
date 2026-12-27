/**
 * MODULE 3 ITEM 5 — what is recorded about a customer's disability, and when a medical report is
 * asked for (owner decision 213 rulings 3 and 4).
 *
 * The names are the owner's words, not a legal classification.
 *
 * ⛔ NO PRICE, PREMIUM, SCORE OR RECOMMENDATION READS THIS (instructions 12 of 2018 on persons with
 * disabilities). `customer-disability.inventory.spec.ts` holds the list of files that may name it.
 */
export const DISABILITY_TYPES = [
  'MOBILITY',
  'VISUAL',
  'HEARING',
  'INTELLECTUAL',
  'PSYCHOLOGICAL',
  'OTHER',
] as const;
export type DisabilityType = (typeof DISABILITY_TYPES)[number];

/** `NONE` is an answer — asked, and there is none. «لم يُسأل» is having no answer at all. */
export const DISABILITY_ANSWERS = [
  'NOT_ASKED',
  'NONE',
  ...DISABILITY_TYPES,
] as const;
export type DisabilityAnswer = (typeof DISABILITY_ANSWERS)[number];

export const DISABILITY_DURATIONS = ['PERMANENT', 'TEMPORARY'] as const;
export type DisabilityDuration = (typeof DISABILITY_DURATIONS)[number];

export interface DisabilityPayload {
  answer: DisabilityAnswer;
  duration: DisabilityDuration | null;
}

/**
 * Whether a report is asked for.
 *
 * `NOT_AGAIN` is the rule itself: a PERMANENT disability whose report the office has seen or holds is
 * never asked for another, at a renewal or at any other time.
 */
export type ReportRequest = 'NONE' | 'ASK' | 'NOT_AGAIN' | 'MAY_ASK_AGAIN';

export function reportRequest(
  payload: DisabilityPayload,
  report: { seen: boolean; stored: boolean },
): ReportRequest {
  if (payload.answer === 'NOT_ASKED' || payload.answer === 'NONE')
    return 'NONE';
  if (!report.seen && !report.stored) return 'ASK';
  return payload.duration === 'PERMANENT' ? 'NOT_AGAIN' : 'MAY_ASK_AGAIN';
}

export const REPORT_CORRECTION_REASON_MIN = 10;
