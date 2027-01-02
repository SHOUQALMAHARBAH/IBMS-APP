import type { InvoiceNumberView } from '../finance/finance.config';

import type { HomeWorkKind } from './home.config';

/**
 * 🔴 THE RECORDS A HOME ROW COUNTED — WALK 2 ROWS 25 AND 35, 24 DECEMBER 2026.
 *
 *   > «الرئيسية: «١٨٢ عميلاً نشطاً بلا موافقة ← سجِّل الموافقة» تفتح قائمة **كل** العملاء (٢٥٧)
 *   >  بلا ترشيح»
 *   > «بنود الرئيسية تفتح القائمة كلها لا المعدود: «١ فرصة تنتظر» تفتح ٢٠ فرصة»
 *
 * Every work row's `href` is a LIST SCREEN, and every list screen shows its whole book. So the
 * row said «1» and the screen said «20», and the reader had to find the one.
 *
 * ## ⛔ WHY THIS IS NOT A FILTER ON FOURTEEN LIST ROUTES
 *
 * The obvious repair is `?work=<kind>` on each `href` and a matching filter on each list route.
 * Measured before choosing: the sixteen sources land on FOURTEEN different screens, each with its
 * own query DTO and its own repository — and **two of the counts are raw SQL**
 * (`countOverdueCollections`, `countInvoicesAwaitingCollection`), because «collected in full» is
 * a cross-row aggregate Prisma cannot express in a `where`. ⟶ A per-route filter would be
 * fourteen edits that could not cover two of the sixteen rows at all.
 *
 * ## ⟶ THE PRESS OPENS THE RECORDS **IN THE ROW**, WHICH IS THIS REPOSITORY'S OWN ANSWER
 *
 * `/incidents` settled the identical question for its four tiles, and its docblock states the
 * rule: *«The press FILTERS THE TABLE ALREADY ON SCREEN. ⛔ Not a navigation to a fifth screen:
 * these four counts are four readings of the same list, the list is right below them, and a new
 * route would be a new nav destination and a new gating decision for a filter.»*
 *
 * ⟶ One route, one shape, all sixteen kinds — including the two the aggregate blocks — and the
 *   row's own act button still opens the list for a reader who wants the whole book.
 *
 * ## ⚠️ WHAT A RECORD CARRIES, AND WHAT IT DELIBERATELY DOES NOT
 *
 * A title a person recognises and the href of the record's own page. ⛔ NOT a narrative, not an
 * amount, not a customer's status: this payload renders on the home screen of every reader who
 * holds the row's code, and `notification.repository.ts`'s header is the rule it follows — the
 * screen the link opens enforces its own permissions and writes its own audit row when the
 * reader actually arrives.
 *
 * ⛔ AND NO INTERNAL ID IS EVER THE TITLE. Decision 182's own words, and the design system
 * repeats them: «Never show an internal id or a permission code». Where a record has no name a
 * person would recognise, the title is the fact that identifies it to them — a loss date, a
 * subject's name, an email address.
 */

/**
 * One record behind a home row's count.
 *
 * ⚠️ `title` IS RESOLVED ON THE api, not keyed for the web to translate. These are DATA — a
 * customer's legal name, a policy number, an employee's name — and the only member that is not
 * is `subtitle`, which is absent rather than invented where a record has nothing to add.
 */
export interface HomeWorkRecord {
  id: string;
  title: string;
  /** A second line where the record has one — never a sentence, never a narrative. */
  subtitle?: string;
  /** An invoice's own number. The screen words the series (عام / حياة) in the reader's language. */
  invoiceNumber?: InvoiceNumberView | null;
  /**
   * MODULE 18 — a policy renewal's end date, the working days left to it and its next step. The
   * step is a KIND the screen words, like an invoice's series; ⛔ never a sentence from here.
   */
  renewal?: {
    endsOn: string | null;
    workingDaysToEnd: number | null;
    nextStep: string;
  } | null;
  /** The record's own page. ⛔ Always a route that exists; the screen gates itself. */
  href: string;
}

/**
 * How many records a row will list.
 *
 * ⛔ A CAP RATHER THAN EVERY ROW, and the count beside it is what keeps the cap honest: the row
 * already states the total, so a reader who sees twenty-five listed under «١٨٢» can tell these
 * are the first of them. ⚠️ `check:absence`'s own lesson applies in reverse — a truncation nobody
 * states reads as a complete answer.
 */
export const HOME_WORK_RECORD_LIMIT = 25;

/**
 * Which of the sixteen kinds can list its records today.
 *
 * ⛔ DECLARED RATHER THAN ASSUMED, in both directions: `home-work-records.spec.ts` asserts that
 * every `HomeWorkKind` is either here or in `NO_RECORDS_YET` below, so a seventeenth source
 * cannot ship with a press that opens nothing.
 */
export const KINDS_WITH_RECORDS: readonly HomeWorkKind[] = [
  'opportunity_awaiting_rfq',
  'rfq_awaiting_insurer',
  'quotation_awaiting_comparison',
  'needs_assessment_draft',
  'customer_missing_consent',
  'claim_open',
  // Module 10 — the three claim rows list the claims they count, by the same `where`.
  'claim_decided_customer_not_told',
  'claim_mine_open',
  'claim_company_late',
  'complaint_open',
  'dsr_open',
  'policy_awaiting_check',
  'collection_overdue',
  'invoice_awaiting_collection',
  'reconciliation_exception_open',
  'premium_collected_not_remitted',
  'user_without_role',
  'employee_awaiting_deprovisioning',
  'incident_awaiting_containment',
  // Module 12 leftovers — the one record is the LAST assessment, whose period the next follows.
  'aml_assessment_due',
  /*
   * MODULE 12 — listed by `HomeService.module12Records`, from the same service call each one's
   * count reads; the repository's switch answers nothing for them and is never reached.
   */
  'training_hours_alert',
  'regulator_submission_overdue',
  'licensed_line_idle',
  'insurer_violation_unreported',
  // MODULE 16 — the same, from the staff screen's own service.
  'staff_vacancy_clock',
  'staff_expiry_alert',
  // MODULE 18 — the first of the work list, in the work list's own order (nearest end first).
  'renewal_open',
  // Decision 138 — what the office decides by hand.
  'office_values_undecided',
  'office_durations_unreviewed',
  // Decision 139/3.
  'rfq_exemption_without_evidence',
];

/**
 * Kinds whose records cannot be listed, each with the reason.
 *
 * ⚠️ EMPTY TODAY, and the constant exists so the next source that genuinely cannot list its rows
 * is a DECLARATION rather than a press that does nothing.
 */
export const NO_RECORDS_YET: Readonly<Partial<Record<HomeWorkKind, string>>> =
  {};
