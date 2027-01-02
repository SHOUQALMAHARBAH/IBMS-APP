// The home screen. Talks to apps/api's home module (home.controller.ts): GET /home.
//
// OWNER DECISIONS 182 AND 183. The payload carries stable `kind`s, numbers and hrefs — ⛔ never a
// sentence, never a customer name, never a record. Wording is this app's job
// (`app/(app)/page.tsx`), which is what lets one response serve both languages; and the absence
// of record detail is the same deliberate privacy choice `notification-api.ts` records, for the
// same reason: reading a claim or a screening match is an `isSensitiveDataAccess` audit event on
// the api, so a surface that renders on every sign-in must not pull rows.
//
// ⚠️ EVERY LAYER CAN BE EMPTY, and that is the ordinary state rather than an error. Decision 131
// starts a new office with `OFFICE_ADMINISTRATOR` and nothing else, so a reader whose office has
// granted their role nothing gets four empty arrays and the screen's own empty state speaks.

import type { InvoiceNumber } from '../finance/invoice-api';
import { apiGet } from '../auth/api-client';
import type { NotificationItem } from '../notification/notification-api';

export const HOME_WORK_KINDS = [
  /*
   * 🔴 WALK FINDINGS P1 AND F1 — four sources the home screen had none of. The placement officer's
   * home said «لا شيء ينتظرك الآن» beside an office full of work, and the finance officer's carried
   * nothing financial because its ONLY money source counts overdue invoices and nothing was
   * overdue. ⛔ No permission code was minted for any of the four.
   */
  'opportunity_awaiting_rfq',
  'invoice_awaiting_collection',
  'reconciliation_exception_open',
  'premium_collected_not_remitted',
  'rfq_awaiting_insurer',
  'quotation_awaiting_comparison',
  'needs_assessment_draft',
  'customer_missing_consent',
  /*
   * OWNER MESSAGE 66 §8 — five more sources. ⚠️ THEIR NAMES DO NOT START `my_`, and that is
   * information rather than a style choice: three of the five are OFFICE-WIDE and two ask their
   * own screen's all-owners question, so a `my_` prefix would be a claim about scope that four of
   * them cannot support. `home.config.ts` carries the measurement.
   */
  'claim_open',
  // MODULE 10 — following a claim: decided and not told · mine · the company is late.
  'claim_decided_customer_not_told',
  'claim_mine_open',
  'claim_company_late',
  'complaint_open',
  'dsr_open',
  'policy_awaiting_check',
  'collection_overdue',
  /*
   * ── OWNER DECISION 199 RULING 2, ITEM 5 — THE OFFICE ADMINISTRATOR'S OWN WORK. ──
   *
   * 🔴 «For an office administrator it must not be near-empty.» Measured against the generated
   * fixture: that role holds 48 codes and NOT ONE of them gates any of the nine sources above, so
   * their work queue was empty BY CONSTRUCTION — nine sources about selling, placing, claiming
   * and collecting, which is not what an administrator does.
   *
   * ⛔ NO NEW PERMISSION CODE. Each of the three is gated on a code this role already holds and
   * that already gates the screen the row opens — `user.manage`, `deprovisioning.execute`,
   * `incident.contain`.
   *
   * ⚠️ AND TWO OF THEM HAVE REAL DEADLINES rather than invented ones: de-provisioning and
   * incident containment are both in `SLA_REGISTRY`, so their rows carry a limit bar that means
   * something, where a row with a made-up threshold would be a bar measuring nothing.
   */
  'user_without_role',
  'employee_awaiting_deprovisioning',
  'incident_awaiting_containment',
  /** Module 12 leftovers (decision 235/22) — the yearly risk assessment is due or nearly due. */
  'aml_assessment_due',
  /** Module 12 — four alerts about what the Central Bank is given; each opens its own screen. */
  'training_hours_alert',
  'regulator_submission_overdue',
  'licensed_line_idle',
  'insurer_violation_unreported',
  /** Module 16 — a vacant post whose term is near its end, and approvals or certificates ending. */
  'staff_vacancy_clock',
  'staff_expiry_alert',
  /** Module 18 — the open renewals of policies, nearest end first. */
  'renewal_open',
  /** Decision 138 — what the office has to decide by hand before it starts. */
  'office_values_undecided',
  'office_durations_unreviewed',
  /** Decision 139/3 — an exemption still waiting for the customer's message. */
  'rfq_exemption_without_evidence',
] as const;

export type HomeWorkKind = (typeof HOME_WORK_KINDS)[number];

export interface HomeWorkRow {
  kind: HomeWorkKind;
  count: number;
  href: string;
  /** The oldest one's age and its threshold, for the limit bar. ⛔ Both or neither. */
  elapsed?: number;
  limit?: number;
  /**
   * 🔴 WALK 2 ROW 26 — WHICH UNIT THE PAIR IS COUNTED IN. Absent means working days.
   *
   * This field did not exist and two of the three sources send HOURS, so the containment row read
   * «أقدمها منذ ٤٢٤ يوم عمل والحد ٤» — 424 hours labelled as working days. See
   * `HomeWorkItem.elapsedUnit` on the api for why the figures are NOT converted to days instead.
   */
  elapsedUnit?: 'businessDays' | 'hours';
  severity: 'action' | 'warning';
}

export const HOME_FIGURE_KINDS = [
  'open_opportunities',
  'rfqs_awaiting_reply',
  'active_customers',
] as const;

export type HomeFigureKind = (typeof HOME_FIGURE_KINDS)[number];

/**
 * 🔴 ONE RECORD BEHIND A WORK ROW'S COUNT — WALK 2 ROWS 25 AND 35.
 *
 *   > «بنود الرئيسية تفتح القائمة كلها لا المعدود: «١ فرصة تنتظر» تفتح ٢٠ فرصة»
 *
 * ⛔ THE TITLE IS RESOLVED ON THE api AND NOT KEYED HERE: these are DATA — a customer's legal
 * name, a policy number, an invoice number — and the api is where the record is read. ⛔ Never an
 * id, which decision 182 forbids by name.
 */
export interface HomeWorkRecord {
  id: string;
  title: string;
  subtitle?: string;
  /** An invoice's own number; the screen words its series. */
  invoiceNumber?: InvoiceNumber | null;
  /** Module 18 — a policy renewal's end date, working days left and next step; the screen words them. */
  renewal?: {
    endsOn: string | null;
    workingDaysToEnd: number | null;
    nextStep: string;
  } | null;
  href: string;
}

/**
 * The records one work row counted, capped by the api.
 *
 * ⚠️ ASKED ONLY WHEN A ROW IS OPENED, so a home screen does not load sixteen lists nobody looked
 * at. ⛔ And a reader who does not hold the row's code gets `[]` rather than a 403: the api
 * re-resolves the row's own permission, act code and ownership scope, because a gate on the
 * screen alone is a gate on nothing.
 */
export function getHomeWorkRecords(
  kind: HomeWorkKind,
): Promise<HomeWorkRecord[]> {
  return apiGet(`/home/work/${encodeURIComponent(kind)}/records`);
}

export interface HomeFigure {
  kind: HomeFigureKind;
  value: number;
  /**
   * `mine` = under the customers this reader owns; `office` = the whole book.
   *
   * ⚠️ THE SCREEN MUST SAY WHICH. The same tile with the same number means two different things,
   * and a figure without its scope is the bare-number defect owner decision 58 exists to remove.
   */
  scope: 'mine' | 'office';
  href: string;
  previous?: number;
}

export const HOME_CREATE_KINDS = [
  'lead',
  'customer',
  'needs_assessment',
  'rfq',
  'claim',
  'complaint',
] as const;

export type HomeCreateKind = (typeof HOME_CREATE_KINDS)[number];

export interface HomeResponse {
  work: HomeWorkRow[];
  figures: HomeFigure[];
  create: HomeCreateKind[];
  /** The notification bell's own book-wide items, so the home screen does not re-derive them. */
  bookWide: NotificationItem[];
}

export function getHome(): Promise<HomeResponse> {
  return apiGet<HomeResponse>('/home');
}
