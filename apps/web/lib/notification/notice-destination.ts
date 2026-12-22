import { hasPermission } from '../auth/permissions';
import type { MeResponse } from '../auth/auth-api';

/**
 * 🔴 WHERE A BELL NOTICE'S OWN RECORD IS — WALK FINDINGS O17 AND S6, 22 DECEMBER 2026.
 *
 * What the coordinator read:
 *
 *   > **O17** — الجرس: إشعار واحد فقرته عشرة أسطر … في نافذة ضيّقة، ولا يُضغَط.
 *   > **S6** — الجرس: ١٣ إشعاراً «صُحِّح رقم في التعليمات…» … لا يُضغَط أيّ منها.
 *
 * And the owner's instruction: **one line, and it opens its record.**
 *
 * ## ⛔ WHY THIS IS RESOLVED PER READER AND NOT STORED ON THE NOTICE
 *
 * The group ROW above a notice already carries an `href` from the api. A NOTICE is different: it is
 * about one permission code or one legal figure, and where that is readable depends on who is
 * looking. ⟶ Asking the reader's own `/auth/me` codes is the same decision the sidebar makes for
 * every link, and it is the only way to avoid the defect walk finding S3 named — a control that is
 * pressable and goes nowhere, or worse, one that 403s after the click.
 *
 * ⛔ AND IT GRANTS NOTHING AND WIDENS NOTHING. Every destination below is a screen that exists
 * today and is gated on a code the catalogue already has; a reader holding none of them gets `null`
 * and the notice renders as a BLOCK, which is exactly what S3's ruling settled for the row.
 *
 * ## ⚠️ AND THE LEGAL-VALUE CASE IS THE ONE WORTH READING
 *
 * `legal-value.read` is held by **ZERO of the twelve seeded roles** — made true on purpose so
 * decision 173's rows 28/29 would be the day-one state. So for almost every office reader a
 * legal-value notice still has no record to open, and that is reported rather than papered over:
 * the sentence is complete in the bell, which is why the api sends `href: null` for its row.
 *
 * ⟶ The provider operator is the exception and the reason this function exists: she holds
 *   `provider.legal-value.declare`, `/provider-legal-values` is her screen, and O17 was HER
 *   reading. The notice she cannot press is about a figure she is the one who enters.
 */

/** The screen a new-permission notice is decided on: the office's own role matrix. */
const ROLE_MATRIX = '/settings/roles';

/** The provider's legal-values register, and the office's own. */
const PROVIDER_LEGAL_VALUES = '/provider-legal-values';
const OFFICE_LEGAL_VALUES = '/office-legal-values';

/**
 * Where this reader can open a NEW-PERMISSION notice, or `null`.
 *
 * ⚠️ `role.read` AND NOT `user.manage`: the notice asks «who should hold this», and that is decided
 * on the role matrix, which `GET /rbac/roles` guards with `role.read`. An administrator who can
 * provision accounts but cannot read roles would be sent to a screen that refuses them.
 */
export function newPermissionNoticeHref(user: MeResponse | null): string | null {
  return hasPermission(user, 'role.read') ? ROLE_MATRIX : null;
}

/**
 * Where this reader can open a LEGAL-VALUE notice, or `null`.
 *
 * ⚠️ THE PROVIDER'S SCREEN IS CHECKED FIRST, because an account holding both codes is the provider
 * operator and the figure she is being notified about is the one SHE entered — her own register is
 * the record, not an office's read-only view of it.
 */
export function legalValueNoticeHref(user: MeResponse | null): string | null {
  if (hasPermission(user, 'provider.legal-value.declare')) {
    return PROVIDER_LEGAL_VALUES;
  }
  if (hasPermission(user, 'legal-value.read')) return OFFICE_LEGAL_VALUES;
  return null;
}
