// The notification bell. Talks to apps/api's notification module
// (notification.controller.ts): GET /notifications.
//
// The payload carries a stable `kind` and a number — never a sentence, and
// never a customer name or a claim narrative. Wording is this app's job (see
// components/app/NotificationBell.tsx), which is what lets one response serve
// both languages; the absence of record detail is a deliberate privacy
// choice on the api side, not an oversight.

import { apiGet, apiPost } from '../auth/api-client';
import type { TranslationKey } from '../i18n/translations';

export const NOTIFICATION_KINDS = [
  'sla_overdue',
  'claim_followup',
  'aml_alert',
  'screening_match',
  'service_request_assigned',
  'customer_pending_kyc',
  'kyc_awaiting_decision',
  /** OWNER DECISION 131 — a permission arrived and this office has not decided on it. */
  'new_permission',
  /* OWNER DECISION 167/10 — the three the full walk found missing: the claims officer on every new
   * claim, the policy checker on every issued policy awaiting its check, and the underwriter when
   * a recommendation stops for a disclosure. Through the EXISTING mechanism — a kind, a code, an
   * href and a count. */
  'claim_new',
  'policy_awaiting_check',
  'recommendation_awaiting_disclosure',
  /* 🔴 OWNER DECISIONS 185/187 — a customer, lead or prospect moved to this reader. The only
   * source in the bell that is an EVENT rather than a standing state, which is why it needs
   * `POST /owner-transfers/acknowledge` to clear: see `notification.service.ts`. */
  'owner_transfer_received',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** OWNER DECISION 131 — one arrived permission, as the api describes it. */
export interface NewPermissionNotice {
  code: string;
  /** The screen the code guards, when one names it. NULL when no screen does, and the
   *  notification falls back to naming the route — see `routes`. */
  screen: string | null;
  /** `METHOD /path`, rendered only when `screen` is null. Not a sentence and not translated:
   *  it is the route as the api declares it, which is the honest answer when no screen exists. */
  routes: readonly string[];
}

export interface NotificationItem {
  kind: NotificationKind;
  /** How many things of this kind need attention. Never zero — the api omits
   *  an empty source rather than reporting "0 things to do". */
  count: number;
  severity: 'action' | 'warning';
  href: string;
  /**
   * OWNER DECISION 131 — present only on `new_permission`, and the only item that carries more
   * than a number.
   *
   * The ratified sentence has slots: «صلاحية جديدة في النظام: [اسمها]. [شرحها]. تتحكّم في:
   * [الشاشة أو الزر]…» — so the bell has to name WHICH permissions arrived. The name and the
   * description still come from this app's own dictionaries in both languages; what the api
   * supplies is the CODE and what it controls. A permission code is catalogue metadata and not
   * customer data, so this does not reach the privacy choice described above.
   */
  newPermissions?: readonly NewPermissionNotice[];
}

export interface NotificationFeed {
  items: NotificationItem[];
  /** The number of THINGS needing attention, not the number of sources: three
   *  sources holding seven pieces of work between them reads 7. */
  total: number;
}

export function listNotifications(): Promise<NotificationFeed> {
  return apiGet('/notifications');
}

/**
 * A notification kind's word, in one place.
 *
 * ⚠️ MOVED HERE FROM `NotificationBell.tsx` ON 2026-12-01, because the home screen
 * (owner decision 182) now renders the same book-wide items in its own work queue. A second copy
 * of the map would have been two homes for one fact — and the FIRST version of that home screen
 * printed `String(kind)` instead, which is a CODE on a screen: the thing the design system's
 * content rules forbid in as many words («Never show an internal id or a permission code»).
 *
 * ⛔ AND IT IS A TOTAL `Record`, DELIBERATELY. That is what made owner decision 167/10's three
 * new kinds a COMPILE ERROR the moment the union grew, rather than three silent blanks — and it
 * is now what makes a kind added to the api without a word here fail the build for BOTH readers
 * at once.
 */
export const NOTIFICATION_LABEL_KEY: Record<NotificationKind, TranslationKey> = {
  sla_overdue: 'notifSlaOverdue',
  claim_followup: 'notifClaimFollowup',
  aml_alert: 'notifAmlAlert',
  screening_match: 'notifScreeningMatch',
  service_request_assigned: 'notifServiceRequestAssigned',
  customer_pending_kyc: 'notifCustomerPendingKyc',
  kyc_awaiting_decision: 'notifKycAwaitingDecision',
  new_permission: 'notifNewPermission',
  // OWNER DECISION 167/10. This is a total `Record<NotificationKind, TranslationKey>`, so the
  // COMPILER demanded these three the moment the union grew — which is the mechanism
  // `notification-kinds-parity.spec.ts` exists to back up one level out, where the union is
  // hand-copied and the compiler cannot see the api at all.
  claim_new: 'notifClaimNew',
  policy_awaiting_check: 'notifPolicyAwaitingCheck',
  recommendation_awaiting_disclosure: 'notifRecommendationAwaitingDisclosure',
  // OWNER DECISIONS 185/187 — and the total `Record` demanded this one too, the moment the union
  // above grew. Fourth time that mechanism has caught a missing word before a reader could.
  owner_transfer_received: 'notifOwnerTransferReceived',
};

/**
 * The reader has SEEN their transfer notifications.
 *
 * ⚠️ THE ONLY ACKNOWLEDGEMENT IN THE BELL, because it is the only EVENT in it. Every other
 * source clears when the work is done; a transfer is already done when it appears, so without
 * this it would sit in the bell forever. ⛔ It takes no argument — see the controller for why
 * that is what makes an ungated route safe here.
 */
export function acknowledgeOwnerTransfers(): Promise<{ acknowledged: number }> {
  return apiPost('/owner-transfers/acknowledge', {});
}
