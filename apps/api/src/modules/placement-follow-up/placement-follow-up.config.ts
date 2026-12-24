/*
 * MODULE 6, PART 3 — what happens between the customer's choice and the policy.
 *
 * 🔴 THE FOURTEEN WORKING DAYS (owner decision 218 ruling 7).
 *
 * Insurance Contracts Law No. 11 of 2026, art. 4/b: an insurance application the company has not
 * refused IN WRITING within fourteen working days of RECEIVING it is deemed accepted. The count
 * starts at the company's receipt of the formal application — ⛔ never at the request for quotes,
 * which is an invitation to offer and not an application.
 *
 * 🔴 CORRECTED IN MODULE 19 PART 0, TWICE.
 *
 * (3) THE LAW'S NAME WAS WRONG. This file said «قانون التأمين» / «Insurance Law»; it is the law
 *     of insurance CONTRACTS — «قانون عقود التأمين رقم (11) لسنة 2026».
 *
 * (4) THE FIGURE IS NO LONGER A CONSTANT HERE. It was `DEEMED_ACCEPTANCE_WORKING_DAYS = 14`,
 *     recorded as a question because the article's page could not be read. The owner answered:
 *     it is a PROVIDER row in the legal-values register — shown, not editable by an office
 *     (decision 137) — and this module READS it, at the day the company received the
 *     application. ⛔ No number is written here any more; a missing row is a refusal that names
 *     the code, never a default.
 *
 * ⛔ «مقبول حكماً» ISSUES NOTHING. It is a state the application SHOWS, with the article, and a
 * notice to the employee. No policy, no cover, no letter is produced by the passing of a date.
 */
import type { LegalValue } from '@prisma/client';
import { requireWholeNumber } from '../compliance-risk/legal-figures.config';

export const DEEMED_ACCEPTANCE_LEGAL_VALUE_CODE =
  'INSURANCE_APPLICATION_DEEMED_ACCEPTANCE_WORKING_DAYS';
export const DEEMED_ACCEPTANCE_ARTICLE =
  'قانون عقود التأمين رقم (11) لسنة 2026، المادة 4/ب';
export const DEEMED_ACCEPTANCE_ARTICLE_EN =
  'Insurance Contracts Law No. 11 of 2026, art. 4/b';

/** The figure, from rows already read at the application's own receipt date. */
export function deemedAcceptanceWorkingDaysFrom(
  rows: readonly LegalValue[],
): number {
  return requireWholeNumber(rows, DEEMED_ACCEPTANCE_LEGAL_VALUE_CODE);
}

/**
 * 🔴 PART 0 ITEM 5 — A MISTYPED DATE OR ANSWER IS CORRECTED, NEVER OVERWRITTEN.
 *
 * The application row keeps the date first typed (the database refuses to change it). The date
 * the working days run from is the LATEST correction's; a withdrawn answer stays on the record
 * and is left out of the standing. Pure, so both rules are tested with no database.
 */
export const CORRECTION_REASON_MIN_LENGTH = 10;

export interface ApplicationCorrectionFact {
  /** Set on a withdrawn answer; null on a receipt-date correction. */
  responseId: string | null;
  /** `YYYY-MM-DD`; null on a withdrawn answer. */
  correctedReceivedOn: string | null;
  createdAt: Date;
}

export function effectiveReceiptDate(
  firstRecorded: string,
  corrections: readonly ApplicationCorrectionFact[],
): string {
  const dated = corrections
    .filter((c) => c.responseId === null && c.correctedReceivedOn !== null)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return dated.length === 0
    ? firstRecorded
    : (dated[dated.length - 1].correctedReceivedOn as string);
}

export function withdrawnResponseIds(
  corrections: readonly ApplicationCorrectionFact[],
): ReadonlySet<string> {
  return new Set(
    corrections
      .map((c) => c.responseId)
      .filter((id): id is string => id !== null),
  );
}

export type ApplicationState =
  /** Inside the fourteen working days, with nothing from the company yet. */
  | 'AWAITING_INSURER'
  /** The company accepted in writing. */
  | 'ACCEPTED'
  /** The company refused IN WRITING, on or before the last day. */
  | 'REFUSED'
  /** The last day passed with no written refusal: «مقبول حكماً». */
  | 'DEEMED_ACCEPTED';

export interface ApplicationResponseFact {
  kind: 'ACCEPTED' | 'REFUSED';
  /** `YYYY-MM-DD`. */
  respondedOn: string;
  inWriting: boolean;
}

export interface ApplicationStanding {
  state: ApplicationState;
  /** `YYYY-MM-DD` — the fourteenth working day after the company's receipt. */
  lastDayToRefuse: string;
  /**
   * 🔴 «A late refusal is recorded beside it, never over it». A refusal dated after the last
   * day — or one that was not in writing — does not undo the deemed acceptance; it is shown
   * NEXT to it, with its date, for the people who must now sort the matter out.
   */
  lateOrUnwrittenRefusal: ApplicationResponseFact | null;
}

export function deriveApplicationStanding(
  lastDayToRefuse: string,
  responses: readonly ApplicationResponseFact[],
  today: string,
): ApplicationStanding {
  const ordered = [...responses].sort((a, b) =>
    a.respondedOn.localeCompare(b.respondedOn),
  );
  const timelyRefusal = ordered.find(
    (r) =>
      r.kind === 'REFUSED' && r.inWriting && r.respondedOn <= lastDayToRefuse,
  );
  const otherRefusal =
    ordered.find((r) => r.kind === 'REFUSED' && r !== timelyRefusal) ?? null;
  const accepted = ordered.find((r) => r.kind === 'ACCEPTED');

  if (timelyRefusal !== undefined) {
    return { state: 'REFUSED', lastDayToRefuse, lateOrUnwrittenRefusal: null };
  }
  if (accepted !== undefined) {
    return {
      state: 'ACCEPTED',
      lastDayToRefuse,
      lateOrUnwrittenRefusal: otherRefusal,
    };
  }
  if (today > lastDayToRefuse) {
    return {
      state: 'DEEMED_ACCEPTED',
      lastDayToRefuse,
      lateOrUnwrittenRefusal: otherRefusal,
    };
  }
  return {
    state: 'AWAITING_INSURER',
    lastDayToRefuse,
    // Inside the period an unwritten refusal is still not a refusal the law counts; it is shown.
    lateOrUnwrittenRefusal: otherRefusal,
  };
}

/*
 * 🔴 OWNER DECISION 212 — THE TWO LETTERS, IN HER WORDS, BYTE FOR BYTE.
 * ⛔ Not reworded, not extended, not translated: the body of each letter is exactly this.
 */
export const LETTER_BODY = {
  ACCEPTANCE: 'نعلمكم بموافقتنا على عرض السعر، نرجو تصدير البوليصة',
  APOLOGY: 'نشكركم على تقديم عرض السعر، ولكن يؤسفنا إبلاغكم بعدم الموافقة',
} as const;

/*
 * 🔴 ITEM 14 — «Alert before it ends», ANSWERED BY OWNER DECISION 221 RULING 2: «كل مكتب يحدّد
 * وقته، والأصل ٤٨ ساعة». The period is `Organization.coverNoteAlertHours` now, set by each office
 * on its settings pane. The 48 below is ONLY the default the column is born with and the two
 * bounds the setting accepts — nothing reads it as the alert period.
 */
export const COVER_NOTE_ALERT_HOURS_DEFAULT = 48;
export const COVER_NOTE_ALERT_HOURS_MIN = 1;
export const COVER_NOTE_ALERT_HOURS_MAX = 720;

export type CoverNoteStanding =
  'IN_FORCE' | 'ENDING_SOON' | 'ENDED' | 'NOT_STARTED';

export function deriveCoverNoteStanding(
  note: { issuedAt: Date; expiresAt: Date },
  now: Date,
  /** The OFFICE's own hours (decision 221/2). Required: a caller cannot forget whose it is. */
  alertHoursBeforeEnd: number,
): CoverNoteStanding {
  if (now.getTime() < note.issuedAt.getTime()) return 'NOT_STARTED';
  if (now.getTime() >= note.expiresAt.getTime()) return 'ENDED';
  const alertFrom = note.expiresAt.getTime() - alertHoursBeforeEnd * 3_600_000;
  return now.getTime() >= alertFrom ? 'ENDING_SOON' : 'IN_FORCE';
}
