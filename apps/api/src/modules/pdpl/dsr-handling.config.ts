import type { ConsentPurpose, DsrType } from '@ibms/db';

/**
 * MODULE 11 ITEM 12 — what each kind of request does in this system, and what its outcome names.
 *
 * `touched` on an outcome is a list of NAMES of what was done, worked out by the server from what is
 * recorded and never typed: a typed one would be a claim, and a value would be his data again in a
 * row nobody can correct.
 */
export const DSR_TOUCHED = [
  'COPY_GIVEN',
  'CUSTOMER_DETAILS',
  'CUSTOMER_FILE',
  'MARKETING_CONSENT',
  'OTHER_CONSENT',
] as const;
export type DsrTouched = (typeof DSR_TOUCHED)[number];

/** The kinds that are answered by taking back a consent. */
export function endsConsents(type: DsrType): boolean {
  return (
    type === 'OBJECTION' ||
    type === 'RESTRICTION' ||
    type === 'CONSENT_WITHDRAWAL'
  );
}

export interface DsrConsentRow {
  id: string;
  purpose: ConsentPurpose;
  isMarketing: boolean;
  granted: boolean;
  grantedAt: Date | null;
  withdrawnAt: Date | null;
}

export const isMarketingConsent = (row: DsrConsentRow): boolean =>
  row.isMarketing || row.purpose === 'MARKETING';

export const standsToday = (row: DsrConsentRow): boolean =>
  row.granted && row.withdrawnAt === null;

/** The consents taken back since the request arrived. */
export function withdrawnSince(
  rows: readonly DsrConsentRow[],
  receivedAt: Date,
): DsrConsentRow[] {
  return rows.filter(
    (r) =>
      r.withdrawnAt !== null && r.withdrawnAt.getTime() >= receivedAt.getTime(),
  );
}

/**
 * The legal answer to «erase my data», in four words the screen says plainly.
 *
 * ⛔ `NOT_DUE` carries no date and no reason. The database answers the same thing for a customer
 * whose relationship continues, one whose period has not ended and one kept for a reason that must
 * not be told; a screen that said more for two of them would say it about the third.
 */
export type ErasureAnswer = 'NOT_DUE' | 'DUE' | 'COURT_HOLD' | 'ERASED';

/** Art. 17 and the anti-money-laundering instructions: five years is the least. */
export const LEAST_KEEPING_MONTHS = 60;

/** The years the law keeps his records, as this office's own table says and never less than five. */
export function keepingYears(officeMonths: number | null): number {
  return Math.ceil(Math.max(officeMonths ?? 0, LEAST_KEEPING_MONTHS) / 12);
}
