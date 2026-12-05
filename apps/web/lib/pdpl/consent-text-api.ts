import { apiGet, apiPost } from '../auth/api-client';

/**
 * 🔴 OWNER DECISION 189 — THE OFFICE'S OWN CONSENT TEXT.
 *
 * «نصّ الموافقة يكتبه كل مكتب ويعدّله بأقسامه (الغرض · فئات البيانات · الجهات التي تُشارَك معها)
 * مثل النموذج. لا نصّ ثابت في النظام.»
 *
 * ⛔ THERE IS NO `updateConsentText` AND NO `deleteConsentText` HERE, and that is her ruling 3
 * rather than an omission: «كل تعديل يصنع إصداراً جديداً؛ الإصدار القديم لا يُعدَّل ولا يُحذَف».
 * Publishing IS editing, which is why the screen's form is pre-filled from the version in force.
 */

export interface ConsentTextVersionView {
  id: string;
  versionNumber: number;
  purposeAr: string;
  purposeEn: string | null;
  dataCategoriesAr: string;
  dataCategoriesEn: string | null;
  sharingPartiesAr: string;
  sharingPartiesEn: string | null;
  /** ISO. Rendered through `formatDate` — ⛔ never a slice, which prints a UTC day. */
  publishedAt: string;
  /** The author's name AS IT STOOD. ⛔ The user id is not on the wire at all. */
  publishedByNameShown: string;
}

export interface ConsentTextView {
  /**
   * The office's own version in force, or null if it has published none.
   *
   * ⚠️ NULL IS THE STATE EVERY OFFICE IS IN ON DAY ONE, and it is not an error.
   * `consent-text.publish` lands with no roles (her ruling 4 and decision 131), so until an
   * administrator grants it nobody can publish — and every consent capture refuses with her row
   * 28's sentence until one exists.
   */
  inForce: ConsentTextVersionView | null;
  /** Every version, newest first — the series her ruling 3 creates. */
  series: ConsentTextVersionView[];
}

export interface PublishConsentTextBody {
  purposeAr: string;
  purposeEn?: string;
  dataCategoriesAr: string;
  dataCategoriesEn?: string;
  sharingPartiesAr: string;
  sharingPartiesEn?: string;
}

/**
 * The version in force and the whole series, in one read.
 *
 * ⚠️ GATED ON `consent.manage`, NOT on the publish code — the api's controller header gives the
 * reason: whoever captures a consent must be able to display the text being consented to, so
 * gating the read on the publish code would mean an officer able to take a consent and unable to
 * show the data subject what it says.
 */
export function getConsentText(): Promise<ConsentTextView> {
  return apiGet<ConsentTextView>('/consent-text');
}

/**
 * Publish the next version — which is what «editing» the text IS.
 *
 * ⛔ The body carries no version number: her ruling 1 is «لا كتابة يدوية لرقم الإصدار», and the
 * server assigns it inside the publishing transaction where the unique index guarantees it.
 */
export function publishConsentText(
  body: PublishConsentTextBody,
): Promise<ConsentTextVersionView> {
  return apiPost<ConsentTextVersionView>('/consent-text', body);
}
