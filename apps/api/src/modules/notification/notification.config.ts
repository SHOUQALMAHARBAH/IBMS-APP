import type { LegalValueKind } from '@ibms/db';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * What the notification bell is allowed to tell each reader.
 *
 * The endpoint itself needs no permission — a notification centre that 403s
 * for most roles is not a notification centre. The CONTENT is what is gated,
 * and the rule is one line: **you are only notified about work you could
 * already open**. Each source below names the permission that guards its own
 * screen, and a reader without it simply does not get that source.
 *
 * That is deliberately stricter than "your role sounds relevant". A Sales
 * Officer holds no `aml.alert.open`, so an AML alert never reaches their bell —
 * not even as a count, because a count of open AML alerts is itself a signal
 * about the book.
 */

/** A source of notifications, as the API describes it. The wording lives in
 *  the web dictionaries: this returns a stable `kind` and a number, never a
 *  sentence, so the same payload serves both languages. */
export interface NotificationItem {
  /** Stable key the web maps to a translation and an icon. */
  kind: NotificationKind;
  /** How many things of this kind need attention. Never zero — an empty
   *  source is omitted rather than reported as "0 things to do". */
  count: number;
  severity: 'action' | 'warning';
  /**
   * Where the reader goes to act on it. A real screen that exists today.
   *
   * 🔴 OR `null` FOR AN ITEM THAT OPENS NOTHING — WALK FINDING S3 and the owner's rule in message
   * 77: «every home item … opens the exact record or a list filtered to exactly the counted rows,
   * OR IT IS NOT SHOWN». An item whose content is complete in the bell itself takes `null`, and
   * the screen then renders it with no pressable affordance at all. ⛔ It is NOT a licence to
   * drop a destination that exists: `null` is for the one case where there is no screen to go to.
   */
  href: string | null;
  /**
   * OWNER DECISION 131 — the only source whose item needs more than a number.
   *
   * Every other kind says "7 things need attention" and the web supplies the sentence. This one
   * has to name WHICH permissions arrived and what each controls, because the ratified sentence
   * (decision 133) has slots: «صلاحية جديدة في النظام: [اسمها]. [شرحها]. تتحكّم في: [الشاشة أو
   * الزر].» A count alone would tell an administrator that something arrived and not what.
   *
   * ⚠️ STILL KEYS AND NEVER A SENTENCE. This carries permission CODES and hrefs; the name and
   * the description come from the web's own dictionaries, which already hold both languages, and
   * the sentence itself is a translation key. The rule in this file's header is intact — the one
   * thing that changed is that a key is not always a single word.
   *
   * A permission code is catalogue metadata, not customer data, so returning them here does not
   * reach the concern that keeps every other source to counts.
   */
  newPermissions?: readonly {
    code: string;
    screen: string | null;
    routes: readonly string[];
  }[];
  /**
   * 🔴 OWNER DECISION 135 — the SECOND source whose item needs more than a number, and for
   * exactly the reason the first one does.
   *
   * Her ratified sentences have slots: row 5 is «تغيّر رقم في التعليمات: {اسم الرقم} صار {الجديد}
   * بدل {القديم}، ويُعمَل به من {التاريخ} (المادة {المادة}، صفحة {الصفحة}).» and row 6 is the
   * correction's shorter form. A count alone would tell an administrator that a figure in the
   * Instructions moved and not which, from what, to what, or when it starts applying — which is
   * the entire content of the notice.
   *
   * ⚠️ STILL KEYS AND FIGURES, NEVER A SENTENCE. The web composes her sentence from these fields;
   * this file returns the slots. `nameAr` is the one Arabic string here and it is NOT engineer
   * prose — it is either a span of a ratified paper or the ARTICLE REFERENCE, resolved by
   * `legalValueNameAr`, whose header carries the measurement of which codes have a name at all.
   *
   * ⛔ AND IT IS NOT CUSTOMER DATA. An instrument's own figure, its article and its printed page
   * are published law; the concern that keeps every other source to counts is about a claim or a
   * customer reaching a payload rendered on every page. The `newPermissions` note one field up
   * makes the same argument for catalogue metadata.
   *
   * `previousValue` is `null` when the figure is NEW rather than changed — there was nothing
   * before it — which is why her row 5 and row 6 are two sentences rather than one with an
   * optional clause.
   */
  legalValueChanges?: readonly {
    code: string;
    nameAr: string;
    /** What it is counted in: a screen says «4 أشهر», never «4». */
    kind: LegalValueKind;
    /** The figure now in force, as a string. A JOD amount may never be a JS number. */
    value: string | null;
    /** What it replaced, or `null` for a figure that is new rather than changed. */
    previousValue: string | null;
    /** `YYYY-MM-DD`. A calendar day, because a figure starts applying on a day. */
    effectiveFrom: string;
    article: string | null;
    printedPage: number | null;
    /** True when this row REPLACES one entered in error — her row 6 rather than row 5. */
    isCorrection: boolean;
  }[];
  /** What the reader was given for a time, each with its last day. */
  temporaryPermissions?: readonly { code: string; untilDay: string }[];
}

export const NOTIFICATION_KINDS = [
  'sla_overdue',
  'claim_followup',
  'aml_alert',
  'screening_match',
  'service_request_assigned',
  'customer_pending_kyc',
  'kyc_awaiting_decision',
  /** OWNER DECISION 131: a permission arrived and this office has not decided on it. */
  'new_permission',
  /*
   * 🔴 OWNER DECISION 167/10 — THE THREE THE WALK FOUND MISSING.
   *
   * «تنبيهات: المطالبات بكل مطالبة جديدة · مدقّقة الوثائق بكل وثيقة صادرة · الاكتتاب حين تقف
   * توصيته بانتظار إفصاح، بآلية الإشعارات الموجودة» — through the EXISTING mechanism, which is
   * what these three lines are: a kind, a permission, an href and a count. No new delivery
   * channel, no stored notification, nothing scheduled.
   *
   * ⛔ AND «TO HOLDERS OF THE RELEVANT CODE IN THAT OFFICE ONLY» IS NOT A NEW RULE EITHER — it is
   * what `BOOK_WIDE_SOURCES` already does: the bell filters on the reader's granted codes, and
   * every count runs through `tenantScopeExtension`, so «in that office» is the tenant scope the
   * whole api has. Stated here because her ruling says it, and a reader should not have to
   * re-derive that it was already true.
   */
  'claim_new',
  'policy_awaiting_check',
  'recommendation_awaiting_disclosure',
  /*
   * 🔴 OWNER DECISIONS 185/187 — A BOOK MOVED TO THIS READER, AND IT IS THE FIRST SOURCE IN THIS
   * FILE THAT IS AN **EVENT** RATHER THAN A STANDING STATE.
   *
   * Every other kind is a live count of work that still needs doing, and it disappears when the
   * work is done. A transfer is finished the moment it happens: there is nothing left to count.
   * ⟶ `OwnerTransfer.acknowledgedAt` is what makes it derivable at all — the one nullable column
   *   that turns «has this reader seen it» into a query, which this file's own header says the
   *   bell otherwise cannot answer («no cross-device read/unread state»).
   *
   * ⛔ AND IT IS THE NEW OWNER'S ALONE, which is §7's instruction and her ruling 3's wording
   * («يُشعَر الموظف الجديد»). It needs no permission for the same reason the reader's own
   * assigned service requests need none: the count is scoped to their own user id.
   */
  'owner_transfer_received',
  /*
   * 🔴 OWNER DECISION 135 — AN INSTRUMENT FIGURE CHANGED, AND THIS OFFICE HAS NOT BEEN TOLD.
   *
   * «ويصل أدمن كل مكتب إشعار» on an addition, and «والتصحيح تغيّر قيمة، فيصل أدمن كل مكتب إشعاره
   * كأي إضافة» on a correction. Criterion 5 bounds it: «كل أدمن مكتب يصله الإشعار **مرّة واحدة**».
   *
   * ⚠️ THE SECOND **EVENT** SOURCE IN THIS FILE, after `owner_transfer_received`, and for the same
   * structural reason: every other kind is a live count of work still waiting, which clears itself
   * when the work is done. A changed instrument figure is not work — decision 135's whole point is
   * «ولا يُلمَس الكود», and there is nothing for the office to DO. So it needs something that
   * records it was seen, which is `OfficeLegalValueNotice`.
   *
   * ⛔ AND `'warning'`, NOT `'action'`, for `owner_transfer_received`'s own reason: nothing the
   * reader does removes it. It clears when they SEE it.
   */
  'legal_value_changed',
  // Module 6: an application deemed accepted (decision 218/7), and a cover note about to end.
  'application_deemed_accepted',
  'cover_note_ending',
  /*
   * MODULE 19 ITEM 10 — the two notices of the insurer's portal.
   *
   * `gate_request_new` is a COMPANY's: requests that arrived and nobody there has opened. It is a
   * standing count and clears when the request is opened.
   *
   * `gate_reply_received` is the office EMPLOYEE's who sent the request (owner decision 212/أ): a
   * quotation, a question or a decline came back. It clears when THAT employee opens the request
   * — nobody else's reading clears it, because nobody else was told.
   */
  'gate_request_new',
  'gate_reply_received',
  /** MODULE 17 — an insurance company's: a transfer an office made to it, waiting for its answer. */
  'gate_transfer_new',
  'gate_change_to_confirm',
  'company_notice_new',
  // MODULE 3 item 11: refused rows of a customer import that nobody corrected or dropped yet.
  'import_rows_refused',
  // MODULE 4 item 7: a mandate link closed after five wrong answers, its request still waiting.
  'mandate_link_closed',
  /*
   * MODULE 15 ITEM 13 — an employee sent a suspicion report and the notification officer has not
   * decided it. A standing count that clears when each report is decided.
   *
   * 🔴 ART. 16/ج — IT IS A NUMBER AND NOTHING ELSE. No customer, no name, no word of the report:
   * the bell's payload is rendered on every page. And it reaches a holder of `suspicion.manage`
   * only — never the reporter, never the customer's own employee.
   */
  'suspicion_report_new',
  /*
   * MODULE 16 ITEM 10 (decision 141/3) — an act was done after the term of art. 22/ج had passed
   * while the post was still vacant. A count of the declarations, so it rises with every act, and
   * it clears when the post is filled or covered.
   */
  'staff_acts_after_term',
  /*
   * MODULE 11 — three things about to be deleted, each told to a person who can still act.
   *
   * `erasure_waiting`: a customer's approved erasure, during the days it may be cancelled (decision
   * 240/2) — the approver, and whoever holds the manager's half. The other two are the notices the
   * deletion itself waits for (decisions 233/2 and 234): read from the notice row, never recomputed,
   * so the bell cannot say something the deletion did not count.
   */
  'erasure_waiting',
  'paper_deletion_near',
  'import_rows_deletion_near',
  /*
   * OWNER DECISION 241/5 — a paper uploaded for a form and not saved with it.
   *
   * `unsaved_paper_waiting`: the work was cut off (the browser closed, the session ended) and the paper
   * is still there. ONE item for each form, with the papers that wait in it, so that it opens that
   * form; a form still open does not ring (`UNSAVED_PAPER_RINGS_AFTER_MINUTES`).
   * `unsaved_paper_deletion_near`: the notice the deletion waits for was written, read from the notice
   * row like the two above.
   */
  'unsaved_paper_waiting',
  'unsaved_paper_deletion_near',
  // MODULE 8 — the money that is not the office's: a transfer whose day is near or past, a cheque's day,
  // a cheque the bank returned, a claimant's money still here, a refund not paid out, a difference
  // nobody closed, and a debt somebody asked to close uncollected.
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
  // CLOSING STAGE 1 — what this reader has not read yet, and the office's half-yearly report.
  'office_standard_to_read',
  'privacy_report_due',
  // MODULE 9 — the insurers' debt: late, short or over, not billed yet, or with no rate; one ledger each.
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
  // Closing stage 1 — the privacy rounds, the samples, and who may do what.
  'privacy_round_due',
  'privacy_sample_to_check',
  'access_review_to_close',
  'access_request_waiting',
  'staff_access_to_set',
  'staff_of_my_department',
  'temporary_permission_received',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/**
 * The four SLA escalation targets that name a real `RoleName`.
 *
 * `SlaTimer.escalatedTo` is free text. `GENERAL_MANAGER`, `IT_MANAGEMENT`,
 * `CUSTOMER_RETENTION` and `DPO_AND_LEGAL_COUNSEL` name functions this system
 * has no RBAC role for, so a timer escalated to one of them cannot be
 * delivered to anybody — see README § Known gaps. Rather than guess a
 * recipient, those timers are shown to nobody through the bell; they remain
 * visible on the SLA dashboard, which is book-wide.
 */
export const SLA_ESCALATION_ROLES = [
  'BRANCH_DEPARTMENT_MANAGER',
  'CLAIMS_OFFICER',
  'COMPLIANCE_OFFICER',
  'DATA_PROTECTION_OFFICER',
] as const;

/** Sources that are about the whole book, and the permission each needs. */
export const BOOK_WIDE_SOURCES: {
  kind: NotificationKind;
  permission: string;
  href: string;
  severity: NotificationItem['severity'];
}[] = [
  {
    // Module 3 item 11 — «ودفعة فيها صفوف مرفوضة تُنبّه حملة صلاحية التصحيح». A standing count: it
    // clears when every refused row is corrected, dropped or sent back in a new file.
    kind: 'import_rows_refused',
    permission: 'customer-import.correct',
    href: '/settings/customer-import',
    severity: 'action',
  },
  {
    // Module 4 item 7 — it clears when a new link is sent, or the request is answered or cancelled.
    kind: 'mandate_link_closed',
    permission: 'mandate.request',
    href: '/mandates',
    severity: 'action',
  },
  /*
   * DECISION 229 ANSWER 12 — `claim_followup` IS NO LONGER A SOURCE. The office reads ONE line,
   * «مطالبات لم يتم الرد عليها في الوقت المحدد», and it is the day home's own work row
   * (`claim_company_late`), which opens the late claims themselves. The older alert said the
   * same thing a second time, in other words, and led to `/opportunities`. Its rows stay.
   */
  {
    // Module 16 item 10 — the office administrator, every time (decision 141/3).
    kind: 'staff_acts_after_term',
    permission: 'user.manage',
    href: '/office-staff',
    severity: 'warning',
  },
  {
    kind: 'aml_alert',
    permission: 'aml.alert.open',
    href: '/transaction-monitoring',
    severity: 'warning',
  },
  {
    kind: 'screening_match',
    permission: 'sanctions.screen',
    href: '/screening-matches',
    severity: 'action',
  },
  {
    // DEFECT 2 of `docs/kyc-path.md`. Keyed on who may ACT on the file — `kyc.approve` — and NOT on the
    // customer's owner. The owner-scoped count below it stays: it tells the capturing officer something
    // true about their own book, and the two answer different questions.
    //
    // `kyc.approve` rather than `kyc.capture` OR `kyc.approve`: a book-wide source names ONE permission,
    // and the person who must act on a file awaiting a decision is the one who can decide it. The
    // capturing officer already has the owner-scoped count.
    kind: 'kyc_awaiting_decision',
    permission: 'kyc.approve',
    href: '/customers/kyc-queue',
    severity: 'action',
  },
  {
    /*
     * OWNER DECISION 167/10 — THE CLAIMS OFFICER ON EVERY NEW CLAIM.
     *
     * `claim.register` and NOT `claim.read`: her ruling is that the claims officer is told, and
     * the person who must ACT on a newly notified claim is the one who can register it. Six roles
     * hold a claim READ code and would all be told about work that is not theirs — the same
     * reasoning `kyc_awaiting_decision` records one entry up, which chose `kyc.approve` over
     * `kyc.capture` for exactly this.
     *
     * ⚠️ AND 167/5 IS WHY THE CODE IS NOT THE LOGGING ONE. «الإبلاغ عن مطالبة» becomes a
     * permission the office grants to whoever it likes — so the person who REPORTS a claim may be
     * anybody, and the notification must still reach the officer who works it.
     */
    kind: 'claim_new',
    permission: 'claim.register',
    href: '/claims',
    severity: 'action',
  },
  {
    /*
     * OWNER DECISION 167/10 — THE POLICY CHECKER ON EVERY ISSUED POLICY AWAITING ITS CHECK.
     *
     * `policy.check`, which POLICY_CHECKING_OFFICER holds alone — so this is the one source whose
     * audience is exactly one seeded role.
     *
     * ⚠️ AND THE href IS `/policies` RATHER THAN A CHECKING QUEUE, because there is no checking
     * queue screen: message 60 established that `/policies/[id]` is the one screen a policy
     * checking officer can reach, and `/policies` is the list that leads there. ⛔ Inventing a
     * route here would put a dead link in a bell.
     */
    kind: 'policy_awaiting_check',
    permission: 'policy.check',
    href: '/policies',
    severity: 'action',
  },
  {
    /*
     * OWNER DECISION 167/10 — THE UNDERWRITER WHEN A RECOMMENDATION STOPS FOR A DISCLOSURE.
     *
     * ⚠️ `conflict-of-interest.disclose` AND NOT a placement code, which is the judgement here.
     * Her ruling says «الاكتتاب حين تقف توصيته بانتظار إفصاح» — when THEIR recommendation stops.
     * What unsticks it is the disclosure, and only the person with the conflict can record one
     * (`recommendation.service.ts`: «`conflict-of-interest.disclose` is a self-disclosure»). A
     * notification to whoever drafted it would name work they cannot do.
     *
     * ⛔ `warning`, not `action`, and that is the honest severity: a recommendation waiting on a
     * disclosure is not late, it is incomplete, and the bell's `action` items are things with a
     * deadline behind them.
     */
    kind: 'recommendation_awaiting_disclosure',
    permission: 'conflict-of-interest.disclose',
    href: '/opportunities',
    severity: 'warning',
  },
  {
    /*
     * MODULE 15 ITEM 13 — `suspicion.manage` and no other code: reading the register IS the
     * notification officer's work, and nobody else may learn that a report exists (art. 16/ج).
     * `action`: art. 16/ب has the officer notify the Unit «فوراً» once he finds the suspicion
     * founded, so an undecided report is work with the law's own clock behind it.
     */
    kind: 'suspicion_report_new',
    permission: 'suspicion.manage',
    href: '/suspicion-reports',
    severity: 'action',
  },
  /* MODULE 8 — each opens its own screen on exactly the rows it counted. */
  {
    kind: 'remittance_due',
    permission: 'remittance.record',
    href: '/insurer-transfers?due=1',
    severity: 'warning',
  },
  {
    kind: 'cheque_due',
    permission: 'cheque.record',
    href: '/cheques?state=due',
    severity: 'action',
  },
  {
    kind: 'cheque_returned',
    permission: 'cheque.record',
    href: '/cheques?state=returned',
    severity: 'warning',
  },
  {
    kind: 'claim_money_held',
    permission: 'claim-money.record',
    href: '/refunds?tab=claims&state=held',
    severity: 'warning',
  },
  {
    kind: 'refund_to_pay',
    permission: 'refund.disburse',
    href: '/refunds?tab=refunds',
    severity: 'action',
  },
  {
    kind: 'money_difference_open',
    permission: 'reconciliation-exception.investigate',
    href: '/trust-account?tab=differences',
    severity: 'action',
  },
  {
    kind: 'debt_closure_waiting',
    permission: 'uncollected-debt.close.approve',
    href: '/unpaid-premiums?state=waiting',
    severity: 'action',
  },
  {
    kind: 'voucher_cancellation_waiting',
    permission: 'voucher.cancel.approve',
    href: '/trust-account?tab=cancellations',
    severity: 'action',
  },
  {
    kind: 'carried_payment_waiting',
    permission: 'carried-premium.pay.approve',
    href: '/unpaid-premiums?state=carried',
    severity: 'action',
  },
  {
    kind: 'carried_payment_to_make',
    permission: 'carried-premium.pay.request',
    href: '/unpaid-premiums?state=carried',
    severity: 'action',
  },
  {
    kind: 'ledger_request_waiting',
    permission: 'ledger.entry.approve',
    href: '/ledger?tab=requests',
    severity: 'action',
  },
  /* MODULE 9 — the same rule: each opens the rows it counted, in its own ledger. */
  {
    kind: 'commission_late',
    permission: 'commission.reconcile',
    href: '/commission?tab=statement&series=GENERAL',
    severity: 'warning',
  },
  {
    kind: 'commission_late_life',
    permission: 'commission.reconcile',
    href: '/commission?tab=statement&series=LIFE',
    severity: 'warning',
  },
  {
    kind: 'commission_difference',
    permission: 'commission.reconcile',
    href: '/commission?tab=settlements&series=GENERAL&only=difference',
    severity: 'action',
  },
  {
    kind: 'commission_difference_life',
    permission: 'commission.reconcile',
    href: '/commission?tab=settlements&series=LIFE&only=difference',
    severity: 'action',
  },
  {
    kind: 'commission_invoice_owed',
    permission: 'commission.reconcile',
    href: '/commission?tab=settlements&series=GENERAL&only=without-invoice',
    severity: 'action',
  },
  {
    kind: 'commission_invoice_owed_life',
    permission: 'commission.reconcile',
    href: '/commission?tab=settlements&series=LIFE&only=without-invoice',
    severity: 'action',
  },
  {
    kind: 'commission_credit_note_owed',
    permission: 'commission.reconcile',
    href: '/commission?tab=settlements&series=GENERAL&only=credit-note',
    severity: 'action',
  },
  {
    kind: 'commission_credit_note_owed_life',
    permission: 'commission.reconcile',
    href: '/commission?tab=settlements&series=LIFE&only=credit-note',
    severity: 'action',
  },
  {
    kind: 'commission_rate_missing',
    permission: 'commission-rate.manage',
    href: '/commission?tab=waiting',
    severity: 'action',
  },
  // MODULE 13 part 2 — partners whose share was received and not paid.
  {
    kind: 'partner_share_owed',
    permission: 'partner-share.pay',
    href: '/partner-shares?series=GENERAL',
    severity: 'action',
  },
  {
    kind: 'partner_share_owed_life',
    permission: 'partner-share.pay',
    href: '/partner-shares?series=LIFE',
    severity: 'action',
  },
  {
    kind: 'privacy_round_due',
    permission: 'privacy-round.record',
    href: '/privacy-rounds',
    severity: 'warning',
  },
  {
    kind: 'privacy_sample_to_check',
    permission: 'privacy-round.record',
    href: '/privacy-rounds?tab=samples',
    severity: 'action',
  },
  {
    kind: 'access_review_to_close',
    permission: 'privacy-round.record',
    href: '/access-recertification?tab=cycles',
    severity: 'action',
  },
];

/** The escalation targets this reader may be notified about: the intersection
 *  of their roles and the four that map to a real role at all.
 *
 *  Roles, not permissions: `SlaTimer.escalatedTo` names a ROLE, so this is a
 *  direct comparison rather than a permission lookup. */
export function slaTargetsFor(user: AuthenticatedUser): string[] {
  return SLA_ESCALATION_ROLES.filter((r) =>
    (user.roles as readonly string[]).includes(r),
  );
}
