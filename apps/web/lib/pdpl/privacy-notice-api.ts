// Notices (backlog Part D §5.1, Process #52). privacy-notice.publish
// (DPO + Compliance) gates create/list/legal-review; current() also
// accepts consent.manage — the touchpoint-facing roles that display it.

import { apiGet, apiPost } from '../auth/api-client';

export const PRIVACY_NOTICE_TOUCHPOINTS = [
  'lead_capture',
  'onboarding_kyc',
  'needs_risk_assessment',
  'rfq_market_placement',
  'claims',
  'group_medical_life_motor_fleet',
  'renewal_cross_sell',
] as const;

/**
 * 🔴 OWNER DECISION 191 — closure B item 13: `lead_capture` was printed AS STORED.
 *
 * `/privacy-notices` rendered `<Td>{n.touchpoint}</Td>` in its table, so the column showed
 * `lead_capture` — while the `<select>` SEVENTY LINES ABOVE IT on the same screen rendered
 * `t(ENUM_LABEL.PrivacyNoticeTouchpoint[opt])` and showed the Arabic. One screen, one vocabulary,
 * two answers: you pick «التقاط عميل محتمل» and the row you created is labelled `lead_capture`.
 *
 * The words were never missing — all seven ship. What was missing is a TYPE: this field was
 * `string`, and a `string` cannot index a total label map, so the compiler had no opinion.
 * Narrowed to the union `PRIVACY_NOTICE_TOUCHPOINTS` already declares `as const`, which is the
 * same repair item 22 needed for `organizationStatus` and the same reason.
 */
export type PrivacyNoticeTouchpoint =
  (typeof PRIVACY_NOTICE_TOUCHPOINTS)[number];

/** PRIV-STD-01 6.5 — the five things a notice says. */
export const PRIVACY_NOTICE_PARTS = [
  'WHO_WE_ARE',
  'PURPOSES',
  'RECIPIENTS',
  'RETENTION',
  'RIGHTS',
] as const;
export type PrivacyNoticePart = (typeof PRIVACY_NOTICE_PARTS)[number];

export interface PrivacyNotice {
  id: string;
  touchpoint: PrivacyNoticeTouchpoint;
  versionNumber: number;
  textAr: string;
  textEn: string;
  legallyReviewedAt: string | null;
  publishedAt: string;
  /** What its publisher did not tick, in the order of the standard. */
  missingContents: PrivacyNoticePart[];
}

export function listPrivacyNotices(
  touchpoint?: string,
): Promise<PrivacyNotice[]> {
  return apiGet(
    `/privacy-notices${touchpoint ? `?touchpoint=${touchpoint}` : ''}`,
  );
}

export async function currentPrivacyNotice(
  touchpoint: string,
): Promise<PrivacyNotice | null> {
  const res = await apiGet<{ notice: PrivacyNotice | null }>(
    `/privacy-notices/current?touchpoint=${touchpoint}`,
  );
  return res.notice;
}

export function createPrivacyNotice(body: {
  touchpoint: string;
  textAr: string;
  textEn: string;
  contents: PrivacyNoticePart[];
}): Promise<PrivacyNotice> {
  return apiPost('/privacy-notices', body);
}

export function recordPrivacyNoticeLegalReview(
  id: string,
): Promise<PrivacyNotice> {
  return apiPost(`/privacy-notices/${id}/legal-review`, {});
}
