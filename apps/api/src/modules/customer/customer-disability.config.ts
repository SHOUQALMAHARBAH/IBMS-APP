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

/** `NONE` is an answer — asked, and there is none. «لم يُسأل» is having no answer at all. `RECORDED`
 * is one disability or more, named in `kinds` (owner decision 234, question 7). */
export const DISABILITY_ANSWERS = ['NOT_ASKED', 'NONE', 'RECORDED'] as const;
export type DisabilityAnswer = (typeof DISABILITY_ANSWERS)[number];

export const DISABILITY_DURATIONS = ['PERMANENT', 'TEMPORARY'] as const;
export type DisabilityDuration = (typeof DISABILITY_DURATIONS)[number];

export interface DisabilityPayload {
  answer: DisabilityAnswer;
  /** Each kind with its own duration (owner decision 236): one may be permanent and another not. */
  kinds: DisabilityKindRecord[];
}

export interface DisabilityKindRecord {
  kind: DisabilityType;
  duration: DisabilityDuration;
}

/**
 * What may be sealed, oldest first: one kind standing where the answer does · several kinds sharing
 * one duration · each kind with its own. ⛔ No row is rewritten: an older one keeps the duration it
 * has, for each of its kinds.
 */
export interface SealedDisability {
  answer: DisabilityAnswer | DisabilityType;
  kinds?: (DisabilityType | DisabilityKindRecord)[];
  duration?: DisabilityDuration | null;
}

export function openedPayload(sealed: SealedDisability): DisabilityPayload {
  const { answer } = sealed;
  if (answer === 'NOT_ASKED' || answer === 'NONE') return { answer, kinds: [] };
  const held = answer === 'RECORDED' ? (sealed.kinds ?? []) : [answer];
  return {
    answer: 'RECORDED',
    kinds: held.map((entry) =>
      typeof entry === 'string'
        ? { kind: entry, duration: sealed.duration ?? 'TEMPORARY' }
        : entry,
    ),
  };
}

/**
 * Whether a report is asked for.
 *
 * `NOT_AGAIN` is the rule itself: a PERMANENT disability whose report the office has seen or holds is
 * never asked for another, at a renewal or at any other time. One temporary kind among them is enough
 * for a newer report to be asked for.
 */
export type ReportRequest = 'NONE' | 'ASK' | 'NOT_AGAIN' | 'MAY_ASK_AGAIN';

export function allPermanent(payload: DisabilityPayload): boolean {
  return payload.kinds.every((entry) => entry.duration === 'PERMANENT');
}

export function reportRequest(
  payload: DisabilityPayload,
  report: { seen: boolean; stored: boolean },
): ReportRequest {
  if (payload.answer !== 'RECORDED') return 'NONE';
  if (!report.seen && !report.stored) return 'ASK';
  return allPermanent(payload) ? 'NOT_AGAIN' : 'MAY_ASK_AGAIN';
}

export const REPORT_CORRECTION_REASON_MIN = 10;
