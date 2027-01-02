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
  /* 🔴 OWNER DECISION 135 — a figure the Instructions themselves state has changed, and this
   * office has not been told. The SECOND event source, so it clears through
   * `POST /legal-values/instrument/acknowledge` rather than by the work being done — and unlike
   * the transfer above, that route is GATED, because the notice belongs to the OFFICE rather than
   * to one reader. See the controller. */
  'legal_value_changed',
  /* MODULE 6 PART 3 — fourteen working days passed with no written refusal (Law 11 of 2026,
   * art. 4/b), and a cover note inside its last hours. Both clear when the work is done. */
  'application_deemed_accepted',
  'cover_note_ending',
  /* MODULE 19 ITEM 10 — a request arrived at a COMPANY and nobody there has opened it; and, for
   * the office employee who sent a request, something came back (owner decision 212/أ). */
  'gate_request_new',
  'gate_reply_received',
  /* MODULE 17 — an insurance company's: a transfer made to it, waiting for its answer. */
  'gate_transfer_new',
  'gate_change_to_confirm',
  'company_notice_new',
  /* MODULE 3 ITEM 11 — refused import rows nobody corrected or dropped yet. */
  'import_rows_refused',
  /* MODULE 4 ITEM 7 — a mandate link closed after five wrong answers. */
  'mandate_link_closed',
  /* MODULE 15 ITEM 13 — suspicion reports awaiting the notification officer's decision. A number
   * and a link, to a holder of `suspicion.manage` only: it names no customer and no word of a
   * report (AML Instructions 2/2016 art. 16/ج). */
  'suspicion_report_new',
  /* MODULE 16 ITEM 10 — acts declared after the longest term of a vacant post had passed. Rises
   * with every act, to the office's administrator (decision 141/3). */
  'staff_acts_after_term',
  /* MODULE 11 — an approved erasure that may still be stopped, a paper attached to nothing, and
   * refused import rows, the last two told two days before they are deleted. */
  'erasure_waiting',
  'paper_deletion_near',
  'import_rows_deletion_near',
  // MODULE 8, decision 241/5 — papers uploaded in a form and not saved; ONE item for each form.
  'unsaved_paper_waiting',
  'unsaved_paper_deletion_near',
  // MODULE 8 — the money that is not the office's.
  'remittance_due',
  'cheque_due',
  'cheque_returned',
  'claim_money_held',
  'refund_to_pay',
  'money_difference_open',
  'debt_closure_waiting',
  'voucher_cancellation_waiting',
  'carried_payment_waiting',
  'carried_payment_to_make',
  'ledger_request_waiting',
  'office_standard_to_read',
  'privacy_report_due',
  // MODULE 9 — the insurers' debt, one ledger each.
  'commission_late',
  'commission_late_life',
  'commission_difference',
  'commission_difference_life',
  'commission_invoice_owed',
  'commission_invoice_owed_life',
  'commission_credit_note_owed',
  'commission_credit_note_owed_life',
  'commission_rate_missing',
  'partner_share_owed',
  'partner_share_owed_life',
  'privacy_round_due',
  'privacy_sample_to_check',
  'access_review_to_close',
  'access_request_waiting',
  'staff_access_to_set',
  'staff_of_my_department',
  'temporary_permission_received',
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
  /** `null` for an item whose content is complete in the bell — walk finding S3. */
  href: string | null;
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
  /**
   * 🔴 OWNER DECISION 135 — present only on `legal_value_changed`, the SECOND item that carries
   * more than a number, and for the same reason as the first.
   *
   * Her ratified sentences have slots. Row 5: «تغيّر رقم في التعليمات: {اسم الرقم} صار {الجديد}
   * بدل {القديم}، ويُعمَل به من {التاريخ} (المادة {المادة}، صفحة {الصفحة}).» Row 6 is the
   * correction's shorter form. A count alone would say a figure in the Instructions moved and not
   * which, from what, to what, or when it starts applying.
   *
   * ⛔ NOT CUSTOMER DATA. An instrument's own figure, its article and its printed page are
   * published law — the privacy choice this file's header describes is about a claim or a customer
   * reaching a payload rendered on every page.
   */
  legalValueChanges?: readonly LegalValueChangeNotice[];
  /** On `temporary_permission_received`: what the reader was given and the last day he has it. */
  temporaryPermissions?: readonly { code: string; untilDay: string }[];
}

/**
 * 🔴 ONE CHANGED INSTRUMENT FIGURE — OWNER DECISION 135, as the api describes it.
 *
 * ⚠️ `nameAr` IS THE ONE ARABIC STRING THE api SENDS IN THIS WHOLE PAYLOAD, and it is not a
 * breach of the «the api never sends a sentence» rule: it is either a span of a ratified decision
 * paper or the ARTICLE REFERENCE, resolved by the api's own `legalValueNameAr`, whose header
 * carries the measurement of which of the thirteen figures have an Arabic name at all (five do,
 * one of those covers five codes, and four have none).
 *
 * ⟶ SO IT CANNOT BE RESOLVED HERE. The web has no copy of the legal-value catalogue and no way to
 *   know which article a code cites; `legal-value.read` holds zero grants, so there is not even a
 *   screen to read one from. This is the `NewPermissionNotice.routes` case one step further: when
 *   the honest answer is a reference the api already holds, sending it beats inventing a word.
 */
export interface LegalValueChangeNotice {
  code: string;
  nameAr: string;
  /** The figure now in force, as a STRING. A JOD amount is never a JS number in this codebase. */
  value: string | null;
  /** What both figures are counted in (`LegalValueKind`). */
  kind: string;
  /** What it replaced — `null` for a figure that is NEW rather than changed, which is why her
   *  rows 5 and 6 are two sentences and not one with an optional clause. */
  previousValue: string | null;
  /** `YYYY-MM-DD`. A calendar day: a figure starts applying on a day, not at an instant. */
  effectiveFrom: string;
  article: string | null;
  printedPage: number | null;
  /** True when this row replaces one entered in error — her row 6 rather than row 5. */
  isCorrection: boolean;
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
  // OWNER DECISION 135 — and the total `Record` demanded this one too, the FIFTH time that
  // mechanism has caught a missing word before a reader could.
  legal_value_changed: 'notifLegalValueChanged',
  // MODULE 6 PART 3 — art. 4/b's deemed acceptance, and a cover note about to end.
  application_deemed_accepted: 'notifApplicationDeemedAccepted',
  cover_note_ending: 'notifCoverNoteEnding',
  // MODULE 19 ITEM 10 — the portal's two notices.
  gate_request_new: 'notifGateRequestNew',
  gate_reply_received: 'notifGateReplyReceived',
  gate_transfer_new: 'notifGateTransferNew',
  gate_change_to_confirm: 'notifGateChangeToConfirm',
  company_notice_new: 'notifCompanyNoticeNew',
  import_rows_refused: 'notifImportRowsRefused',
  mandate_link_closed: 'm4NotifLinkClosed',
  // MODULE 15 ITEM 13 — a count of undecided suspicion reports, for the notification officer.
  suspicion_report_new: 'notifSuspicionReportNew',
  // MODULE 16 ITEM 10 — decision 141/3, «ومعها إشعار لأدمن المكتب في كل مرة».
  staff_acts_after_term: 'm16oNotifAfterTerm',
  erasure_waiting: 'm11NotifErasureWaiting',
  paper_deletion_near: 'm11NotifPaperDeletion',
  import_rows_deletion_near: 'm11NotifImportRowsDeletion',
  unsaved_paper_waiting: 'unsavedPaperNotifWaiting',
  unsaved_paper_deletion_near: 'unsavedPaperNotifDeletion',
  remittance_due: 'm8NotifRemittanceDue',
  cheque_due: 'm8NotifChequeDue',
  cheque_returned: 'm8NotifChequeReturned',
  claim_money_held: 'm8NotifClaimMoneyHeld',
  refund_to_pay: 'm8NotifRefundToPay',
  money_difference_open: 'm8NotifDifferenceOpen',
  debt_closure_waiting: 'm8NotifClosureWaiting',
  voucher_cancellation_waiting: 'm14vNotifWaiting',
  carried_payment_waiting: 'c1cpNotifWaiting',
  carried_payment_to_make: 'c1cpNotifToMake',
  ledger_request_waiting: 'm14lNotifWaiting',
  office_standard_to_read: 'c1tNotifStandards',
  privacy_report_due: 'c1tNotifReport',
  commission_late: 'm9cNotifLateGeneral',
  commission_late_life: 'm9cNotifLateLife',
  commission_difference: 'm9cNotifDiffGeneral',
  commission_difference_life: 'm9cNotifDiffLife',
  commission_invoice_owed: 'm9cNotifBillGeneral',
  commission_invoice_owed_life: 'm9cNotifBillLife',
  commission_credit_note_owed: 'm9cNotifCreditGeneral',
  commission_credit_note_owed_life: 'm9cNotifCreditLife',
  commission_rate_missing: 'm9cNotifRateMissing',
  partner_share_owed: 'm13sNotifOwed',
  partner_share_owed_life: 'm13sNotifOwedLife',
  privacy_round_due: 'c1rNotifRound',
  privacy_sample_to_check: 'c1rNotifSample',
  access_review_to_close: 'c1rNotifReview',
  access_request_waiting: 'c1rNotifRequest',
  staff_access_to_set: 'c1rNotifStaff',
  staff_of_my_department: 'c1rNotifMyStaff',
  temporary_permission_received: 'c1rNotifTemporary',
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

/**
 * THE OFFICE HAS SEEN THE CHANGED INSTRUMENT FIGURES — decision 135 criterion 5's «مرّة واحدة».
 *
 * ⚠️ THE SECOND ACKNOWLEDGEMENT, AND IT IS GATED WHERE THE FIRST IS NOT. A transfer notice is one
 * reader's; this one is the OFFICE's — one row per office per figure — so an ungated route would
 * let any employee clear the administrator's notice. The route carries `role.update`, which is the
 * same code that RECEIVES it: the act is «I, the office's administrator, have seen this».
 *
 * ⛔ It takes no argument either. The set it clears is exactly the set the count covered, resolved
 * server-side from the office's own `createdAt` — a caller-supplied list would let somebody
 * acknowledge figures they were never shown.
 */
export function acknowledgeLegalValueChanges(): Promise<{
  acknowledged: number;
}> {
  return apiPost('/legal-values/instrument/acknowledge', {});
}
