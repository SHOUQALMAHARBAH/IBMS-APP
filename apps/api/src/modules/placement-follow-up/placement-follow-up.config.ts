/*
 * MODULE 6, PART 3 — what happens between the customer's choice and the policy.
 *
 * 🔴 THE FOURTEEN WORKING DAYS (owner decision 218 ruling 7).
 *
 * Insurance Law No. 11 of 2026, art. 4/b: an insurance application the company has not refused
 * IN WRITING within fourteen working days of RECEIVING it is deemed accepted. The count starts at
 * the company's receipt of the formal application — ⛔ never at the request for quotes, which is
 * an invitation to offer and not an application.
 *
 * ⚠️ THE FIGURE IS A CONSTANT HERE AND NOT A ROW IN THE DURATIONS TABLE, deliberately. That
 * table holds periods an OFFICE may change; this one is the law's, and an office that could edit
 * it could give itself a different statute. It is one named constant with its article beside it,
 * read by one function, and it is recorded as a question for the owner whether she wants it
 * moved to the legal-values register once that article's page is read into it.
 *
 * ⛔ «مقبول حكماً» ISSUES NOTHING. It is a state the application SHOWS, with the article, and a
 * notice to the employee. No policy, no cover, no letter is produced by the passing of a date.
 */
export const DEEMED_ACCEPTANCE_WORKING_DAYS = 14;
export const DEEMED_ACCEPTANCE_ARTICLE =
  'قانون التأمين رقم (11) لسنة 2026، المادة 4/ب';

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
 * 🔴 ITEM 14 — «Alert before it ends». The brief names no period, so this is the ENGINEER'S
 * default and is recorded as a question for the owner: two days, counted in hours because a
 * cover note carries its end by hour and minute.
 */
export const COVER_NOTE_ALERT_HOURS_BEFORE_END = 48;

export type CoverNoteStanding =
  'IN_FORCE' | 'ENDING_SOON' | 'ENDED' | 'NOT_STARTED';

export function deriveCoverNoteStanding(
  note: { issuedAt: Date; expiresAt: Date },
  now: Date,
): CoverNoteStanding {
  if (now.getTime() < note.issuedAt.getTime()) return 'NOT_STARTED';
  if (now.getTime() >= note.expiresAt.getTime()) return 'ENDED';
  const alertFrom =
    note.expiresAt.getTime() - COVER_NOTE_ALERT_HOURS_BEFORE_END * 3_600_000;
  return now.getTime() >= alertFrom ? 'ENDING_SOON' : 'IN_FORCE';
}
