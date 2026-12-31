import { todayInJordan } from '../regulatory-returns/regulatory-shared';

/*
 * 🔴 OWNER DECISION 218 RULING 5 + MODULE 6 ITEM 9 — until when a quotation stands.
 *
 * «تاريخُ الشركة؛ فإن لم تذكره فرقمُ المكتب». The company's own date wins; where it gave none,
 * the office's own number of days is counted from the day the quotation was received; and where
 * the office has set no number either, the quotation has NO known end and says so — ⛔ no figure
 * is invented to fill the gap.
 *
 * ⛔ An ended validity deletes nothing, hides nothing and blocks nothing. It is a fact the
 * acceptance screen warns about, beside a place to record the company's confirmation.
 */
export type ValiditySource = 'INSURER_DATE' | 'OFFICE_DAYS' | 'NOT_STATED';

export interface QuotationValidity {
  /** `YYYY-MM-DD`, the last day the quotation stands; null when nobody stated one. */
  validUntil: string | null;
  source: ValiditySource;
  ended: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function deriveQuotationValidity(
  row: { validUntil: Date | null; receivedAt: Date },
  officeValidityDays: number | null,
  now: Date,
): QuotationValidity {
  let until: Date | null = null;
  let source: ValiditySource = 'NOT_STATED';
  if (row.validUntil !== null) {
    until = row.validUntil;
    source = 'INSURER_DATE';
  } else if (officeValidityDays !== null && officeValidityDays >= 1) {
    const received = todayInJordan(row.receivedAt);
    until = new Date(received.getTime() + officeValidityDays * DAY_MS);
    source = 'OFFICE_DAYS';
  }
  if (until === null) return { validUntil: null, source, ended: false };
  const day = until.toISOString().slice(0, 10);
  // Valid THROUGH its last day: it has ended only once today's date is past it.
  return {
    validUntil: day,
    source,
    ended: todayInJordan(now).toISOString().slice(0, 10) > day,
  };
}
