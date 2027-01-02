'use client';

import { invoiceNumberText } from '../../lib/finance/invoice-number';
import { renewalHomeLine } from '../../lib/renewal/renewal-words';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { slaProcessName } from '../../lib/sla/sla-process-names';
import { pageStackStyle } from '../../components/lead/lead.styles';
import { useAuth } from '../../lib/auth/auth-context';
import { formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  canReach,
  DESTINATION_GROUPS,
} from '../../components/app/destinations';
import {
  getHome,
  getHomeWorkRecords,
  type HomeCreateKind,
  type HomeFigure,
  type HomeFigureKind,
  type HomeResponse,
  type HomeWorkKind,
  type HomeWorkRecord,
} from '../../lib/home/home-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import {
  NOTIFICATION_LABEL_KEY,
  type NotificationKind,
} from '../../lib/notification/notification-api';
import {
  Button,
  ErrorState,
  KpiTile,
  SkeletonList,
  WorkQueue,
  type QueueRow,
} from '../../components/ui';
import {
  homeCreateRowStyle,
  homeGroupHeadingStyle,
  homeSectionCountStyle,
  homeSectionHeadStyle,
  homeKpiRowStyle,
  homeSectionStyle,
} from '../../components/app/app.styles';
import type { TranslationKey } from '../../lib/i18n/translations';

/**
 * «شغلي اليوم» · the figures · «ابدأ جديد» — OWNER DECISIONS 182 AND 183.
 *
 * ## 🔴 WHAT THIS REPLACED, AND WHY SHE ASKED FOR IT
 *
 * A grid of cards naming the screens this user may open — which is what decision 182 was about:
 * *«الداش بوردز هما نسخة عن السايد بار رسمي وهذا مش اشي حلو أبدا»*. The rail already lists every
 * screen, so a launcher that lists them again is the rail twice, with no number on it and nothing
 * waiting.
 *
 * ⚠️ AND THE OLD PAGE WAS NOT A MISTAKE WHEN IT WAS WRITTEN. Its own header records what it fixed:
 * a hard-coded six cards with NO permission check, four of which answered 403 for the office
 * administrator while the three screens she could use had no card at all. The permission filter
 * it introduced is the thing this page keeps; the CARDS are what 182 removes.
 *
 * ## THE THREE LAYERS, AND THE RULE OVER ALL OF THEM
 *
 * 182 ruling 1: *«ما لا يملكه لا يظهر أبداً، لا رمادي ولا مقفول»* — what the reader cannot use is
 * NOT RENDERED. That is already true by construction here: the api filters every source on the
 * permission guarding its own screen (`home.config.ts`), so this page renders what it is given
 * and has no permission logic of its own.
 *
 * ⟶ THAT IS DELIBERATE AND IT IS THE DIFFERENCE FROM THE OLD PAGE, which held the filter itself
 *   through `canReach`. A filter in two places is two places to get it wrong, and the api is the
 *   half that also has to decide what to COUNT.
 *
 * ## ⛔ AND A TILE IS NOT A SUBSCRIPTION TO A FIGURE
 *
 * Each `KpiTile` opens the list behind it (182 ruling 1: «كل رقم يفتح القائمة التي خلفه») and the
 * list enforces its own permission and writes its own audit row. The tile itself carries a COUNT
 * and no record — `home-api.ts` records why: reading a claim or a screening match is an
 * `isSensitiveDataAccess` event, and a surface that renders on every sign-in must not pull rows.
 */

const WORK_LABEL: Record<HomeWorkKind, TranslationKey> = {
  /* ── 🔴 WALK FINDINGS P1 AND F1 — and the TOTAL `Record` demanded all four words at once. ── */
  opportunity_awaiting_rfq: 'homeWorkOpportunityAwaitingRfq',
  invoice_awaiting_collection: 'homeWorkInvoiceAwaitingCollection',
  reconciliation_exception_open: 'homeWorkReconciliationExceptionOpen',
  premium_collected_not_remitted: 'homeWorkPremiumCollectedNotRemitted',
  rfq_awaiting_insurer: 'homeWorkRfqAwaitingInsurer',
  quotation_awaiting_comparison: 'homeWorkQuotationAwaitingComparison',
  needs_assessment_draft: 'homeWorkNeedsAssessmentDraft',
  customer_missing_consent: 'homeWorkCustomerMissingConsent',
  /*
   * OWNER MESSAGE 66 §8 — and the TOTAL `Record` demanded all five the moment the union grew,
   * which is the mechanism that makes a new source without a word a build failure rather than a
   * blank line in a work queue. Fifth time it has caught a missing word before a reader could.
   */
  claim_open: 'homeWorkClaimOpen',
  /* MODULE 10 — worded in `module10.ts`, not in `operations.ts`. */
  claim_decided_customer_not_told: 'm10HomeDecidedNotTold',
  claim_mine_open: 'm10HomeMyClaims',
  claim_company_late: 'm10HomeLateClaims',
  complaint_open: 'homeWorkComplaintOpen',
  dsr_open: 'homeWorkDsrOpen',
  policy_awaiting_check: 'homeWorkPolicyAwaitingCheck',
  collection_overdue: 'homeWorkCollectionOverdue',
  /* ── owner decision 199 ruling 2, item 5 — the office administrator's own three. ── */
  user_without_role: 'homeWorkUserWithoutRole',
  employee_awaiting_deprovisioning: 'homeWorkEmployeeAwaitingDeprovisioning',
  incident_awaiting_containment: 'homeWorkIncidentAwaitingContainment',
  /* Module 12 leftovers (decision 235/22) — the alert `/aml-program` draws, here too. */
  aml_assessment_due: 'm12lHomeWorkAmlAssessmentDue',
  /* Module 12 — what the Central Bank is given: four alerts, none of which blocks anything. */
  training_hours_alert: 'm12HomeWorkTrainingAlert',
  regulator_submission_overdue: 'm12HomeWorkSubmissionOverdue',
  licensed_line_idle: 'm12HomeWorkIdleLine',
  insurer_violation_unreported: 'm12HomeWorkViolationUnreported',
  /* Module 16 — the vacant posts' terms, and what is ending in the employees' files. */
  staff_vacancy_clock: 'm16oHomeVacancy',
  staff_expiry_alert: 'm16oHomeExpiry',
  /* MODULE 18 — the renewal of policies. */
  renewal_open: 'm18rHomeOpen',
  /* Decision 138 — what the office decides by hand. */
  office_values_undecided: 'c1HomeValues',
  office_durations_unreviewed: 'c1HomeDurations',
  /* Decision 139/3. */
  rfq_exemption_without_evidence: 'c1HomeNoEvidence',
};

/**
 * 🔴 WHAT EACH ROW ASKS OF THE READER — message 73 row 3, owner §0b.
 *
 * *«one action button that opens the filtered list («افتح» is not enough: name the act, e.g. «أسنِد
 * دوراً»)»*. A reader scanning twelve rows that all say «open» learns nothing from the control; a
 * verb per kind tells them what the row is for before they press it.
 *
 * ⛔ A TOTAL `Record`, for the same reason `WORK_LABEL` above is one: a thirteenth kind cannot ship
 * without somebody deciding its verb, and that has caught a missing word before a reader could five
 * times in this file alone.
 */
const WORK_ACT: Record<HomeWorkKind, TranslationKey> = {
  opportunity_awaiting_rfq: 'homeActOpportunityAwaitingRfq',
  invoice_awaiting_collection: 'homeActInvoiceAwaitingCollection',
  reconciliation_exception_open: 'homeActReconciliationExceptionOpen',
  premium_collected_not_remitted: 'homeActPremiumCollectedNotRemitted',
  rfq_awaiting_insurer: 'homeActRfqAwaitingInsurer',
  quotation_awaiting_comparison: 'homeActQuotationAwaitingComparison',
  needs_assessment_draft: 'homeActNeedsAssessmentDraft',
  customer_missing_consent: 'homeActCustomerMissingConsent',
  claim_open: 'homeActClaimOpen',
  claim_decided_customer_not_told: 'm10HomeActTell',
  claim_mine_open: 'm10HomeActMine',
  claim_company_late: 'm10HomeActLate',
  complaint_open: 'homeActComplaintOpen',
  dsr_open: 'homeActDsrOpen',
  policy_awaiting_check: 'homeActPolicyAwaitingCheck',
  collection_overdue: 'homeActCollectionOverdue',
  user_without_role: 'homeActUserWithoutRole',
  employee_awaiting_deprovisioning: 'homeActEmployeeAwaitingDeprovisioning',
  incident_awaiting_containment: 'homeActIncidentAwaitingContainment',
  aml_assessment_due: 'm12lHomeActAmlAssessmentDue',
  training_hours_alert: 'm12HomeActTrainingAlert',
  regulator_submission_overdue: 'm12HomeActSubmissionOverdue',
  licensed_line_idle: 'm12HomeActIdleLine',
  insurer_violation_unreported: 'm12HomeActViolationUnreported',
  staff_vacancy_clock: 'm16oHomeActVacancy',
  staff_expiry_alert: 'm16oHomeActExpiry',
  renewal_open: 'm18rHomeActOpen',
  office_values_undecided: 'c1HomeValuesDo',
  office_durations_unreviewed: 'c1HomeDurationsDo',
  rfq_exemption_without_evidence: 'c1HomeNoEvidenceDo',
};

/**
 * The same, for the rows the bell contributes.
 *
 * ⚠️ A SEPARATE MAP RATHER THAN ONE MERGED WITH `WORK_ACT`, and that is the call
 * `record-entity-types.ts` already records for two overlapping label maps: the two unions overlap
 * (`policy_awaiting_check` is in both) without either containing the other, so a single merged map
 * would be TOTAL over neither and a kind could go missing from the set that needed it while the map
 * still looked complete.
 */
const BELL_ACT: Record<NotificationKind, TranslationKey> = {
  sla_overdue: 'homeActSlaOverdue',
  claim_followup: 'homeActClaimFollowup',
  aml_alert: 'homeActAmlAlert',
  screening_match: 'homeActScreeningMatch',
  service_request_assigned: 'homeActServiceRequestAssigned',
  customer_pending_kyc: 'homeActCustomerPendingKyc',
  kyc_awaiting_decision: 'homeActKycAwaitingDecision',
  new_permission: 'homeActNewPermission',
  claim_new: 'homeActClaimNew',
  policy_awaiting_check: 'homeActPolicyAwaitingCheck',
  recommendation_awaiting_disclosure: 'homeActRecommendationAwaitingDisclosure',
  owner_transfer_received: 'homeActOwnerTransferReceived',
  legal_value_changed: 'homeActLegalValueChanged',
  application_deemed_accepted: 'homeActApplicationDeemedAccepted',
  cover_note_ending: 'homeActCoverNoteEnding',
  import_rows_refused: 'homeActImportRowsRefused',
  mandate_link_closed: 'm4HomeActLinkClosed',
  gate_request_new: 'homeActGateRequestNew',
  gate_reply_received: 'homeActGateReplyReceived',
  gate_transfer_new: 'homeActGateTransferNew',
  gate_change_to_confirm: 'homeActGateChangeToConfirm',
  company_notice_new: 'homeActCompanyNoticeNew',
  suspicion_report_new: 'homeActSuspicionReportNew',
  staff_acts_after_term: 'm16oHomeActAfterTerm',
  erasure_waiting: 'm11HomeActErasureWaiting',
  paper_deletion_near: 'm11HomeActPaperDeletion',
  import_rows_deletion_near: 'm11HomeActImportRowsDeletion',
  unsaved_paper_waiting: 'unsavedPaperHomeAct',
  unsaved_paper_deletion_near: 'unsavedPaperHomeAct',
  remittance_due: 'm8HomeActRemittanceDue',
  cheque_due: 'm8HomeActChequeDue',
  cheque_returned: 'm8HomeActChequeReturned',
  claim_money_held: 'm8HomeActClaimMoneyHeld',
  refund_to_pay: 'm8HomeActRefundToPay',
  money_difference_open: 'm8HomeActDifferenceOpen',
  debt_closure_waiting: 'm8HomeActClosureWaiting',
  voucher_cancellation_waiting: 'm8HomeActClosureWaiting',
  carried_payment_waiting: 'c1cpHomeDecide',
  carried_payment_to_make: 'c1cpHomePay',
  ledger_request_waiting: 'm8HomeActClosureWaiting',
  commission_late: 'm9cHomeLateAct',
  commission_late_life: 'm9cHomeLateAct',
  commission_difference: 'm9cHomeDiffAct',
  commission_difference_life: 'm9cHomeDiffAct',
  commission_invoice_owed: 'm9cHomeBillAct',
  commission_invoice_owed_life: 'm9cHomeBillAct',
  commission_credit_note_owed: 'm9cHomeCreditAct',
  commission_credit_note_owed_life: 'm9cHomeCreditAct',
  commission_rate_missing: 'm9cHomeRateAct',
  partner_share_owed: 'm13sHomeAct',
  partner_share_owed_life: 'm13sHomeAct',
  office_standard_to_read: 'c1tHomeStandards',
  privacy_report_due: 'c1tHomeReport',
  privacy_round_due: 'c1rActRound',
  privacy_sample_to_check: 'c1rActSample',
  access_review_to_close: 'c1rActReview',
  access_request_waiting: 'c1rActRequest',
  staff_access_to_set: 'c1rActStaff',
  staff_of_my_department: 'c1rAsk',
  temporary_permission_received: 'c1rActTemporary',
};

const FIGURE_LABEL: Record<HomeFigureKind, TranslationKey> = {
  open_opportunities: 'homeFigureOpenOpportunities',
  rfqs_awaiting_reply: 'homeFigureRfqsAwaitingReply',
  active_customers: 'homeFigureActiveCustomers',
};

const CREATE_LABEL: Record<HomeCreateKind, TranslationKey> = {
  lead: 'homeCreateLead',
  customer: 'homeCreateCustomer',
  needs_assessment: 'homeCreateNeedsAssessment',
  rfq: 'homeCreateRfq',
  claim: 'homeCreateClaim',
  complaint: 'homeCreateComplaint',
};

/**
 * 🔴 WHERE «ابدأ جديد» ACTUALLY GOES — walk findings K2, P2, M1 and L1.
 *
 * ## WHAT THESE SIX USED TO BE
 *
 * Four of them were the LIST screen: `/leads`, `/customers`, `/needs-assessments`, `/claims`. A
 * reader who pressed «ابدأ جديد: مطالبة» landed on the claims list — which, for the claims
 * officer, is the screen they were already looking at. The coordinator's words: «يفتح قائمة
 * المطالبات نفسها». «ابدأ جديد» that starts nothing is a label that is simply untrue.
 *
 * ⟶ **Each one opens the ACT now**, by the shape that screen already has: a `?new=1` the list
 *   reads to open its own create panel, or the create route where one exists.
 *
 * ⛔ AND `?new=1` IS READ ONCE INTO STATE BY EACH SCREEN, never used as the open condition
 * directly — with the query string as the condition, pressing «إغلاق» re-opens the panel on the
 * next render and the reader is trapped.
 *
 * ⚠️ `/rfqs/new` IS UNCHANGED HERE AND WAS FIXED AT THE OTHER END. It answered «لم تُحدَّد فرصة»
 * (walk P2) because an RFQ needs an opportunity and home cannot know which; the route offers the
 * opportunities that are ready for one instead of refusing. A different href would have hidden
 * that rather than fixed it.
 */
const CREATE_HREF: Record<HomeCreateKind, string> = {
  lead: '/leads?new=1',
  customer: '/customers/new',
  needs_assessment: '/needs-assessments/new',
  rfq: '/rfqs/new',
  claim: '/claims?notify=1',
  complaint: '/complaints?new=1',
};

export default function HomePage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t, tPlural } = useLanguage();

  const [home, setHome] = useState<HomeResponse | null>(null);
  /**
   * 🔴 THE RECORDS BEHIND EACH OPENED ROW — WALK 2 ROWS 25 AND 35.
   *
   *   > «بنود الرئيسية تفتح القائمة كلها لا المعدود: «١ فرصة تنتظر» تفتح ٢٠ فرصة»
   *
   * ⚠️ KEYED BY KIND AND FETCHED ONCE. `WorkQueue` asks on the first open of a row's disclosure
   * and never again, because `records` stops being `undefined` — so opening and closing a row
   * does not re-request it.
   *
   * ⛔ A FAILED FETCH LEAVES THE ROW AS IT WAS. The count is still true and the act button still
   * works, so taking the home screen down for a list nobody had before this message would be the
   * worse outcome — the same choice `/incidents` makes for its own server-side count.
   */
  const [workRecords, setWorkRecords] = useState<
    Partial<Record<HomeWorkKind, HomeWorkRecord[]>>
  >({});
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setHome(await getHome());
    } catch (err) {
      setLoadError(actionErrorText(err, t, 'homeWorkLoadError'));
    }
  }, [t]);

  useEffect(() => {
    if (isLoading || !user) return;
    /*
     * ⚠️ AN ASYNC IIFE, NOT A BARE `void load()`. `react-hooks/set-state-in-effect` fails a
     * setState reached straight from an effect body, and every sibling screen here wraps the call
     * so the setState is a CALLBACK — message 57 §21's lesson, found by CI's own lint step.
     */
    void (async () => {
      await load();
    })();
  }, [isLoading, user, load]);

  if (isLoading || !user) return null;

  /*
   * Can this reader reach ANY screen at all? `SECURITY` is excluded deliberately: it is ungated
   * on purpose (it is where a person enrols in MFA), so counting it would make this answer `true`
   * for everybody and the sentence below unreachable — which is the shape the old launcher's own
   * comment records paying for: *«keying the empty state on the full list made it unreachable,
   * which is what the zero-permission test caught»*.
   */
  const reachesNothing = !DESTINATION_GROUPS.some((group) =>
    group.items.some((d) => canReach(user, d)),
  );

  /*
   * «شغلي اليوم» — the reader's own rows, plus the bell's book-wide ones.
   *
   * ⚠️ BOTH IN ONE QUEUE, which is the owner's own framing: «ما ينتظر هذا الشخص». A licence
   * warning and an unanswered RFQ are both things waiting on them, and splitting them into two
   * lists would make the reader ask which list to read first.
   *
   * ⛔ THE BELL'S ROWS CARRY NO LIMIT BAR. They have no threshold on the wire, and
   * `WorkQueue` draws no bar without one — which is the rule rather than an omission: a bar with
   * an invented denominator reads as «80% of the way to something» when there is no something.
   */
  const rows: QueueRow[] = [
    ...(home?.work ?? []).map((w) => ({
      id: w.kind,
      what: t(WORK_LABEL[w.kind]),
      about: String(w.count),
      href: w.href,
      elapsed: w.elapsed,
      limit: w.limit,
      /*
       * 🔴 HOW LONG THE OLDEST ONE HAS WAITED, IN WORDS — message 73 row 3.
       *
       * ⚠️ THE FIGURE WAS ALREADY ON THE WIRE AND THIS SCREEN THREW IT AWAY. `elapsed` is
       * documented on the api as «the oldest one's age in working days», and `QueueRow.ageLabel`
       * has existed since `WorkQueue` was written — and NOT ONE caller ever passed it. So a sighted
       * reader got a 5rem bar and the number reached only a screen reader, through the
       * visually-hidden sentence beside it.
       *
       * ⛔ `undefined` where there is no figure, NOT «0 days»: an absent age and an age of zero are
       * different facts, and `WorkQueue` renders nothing for the first.
       */
      /*
       * 🔴 WALK 2 ROW 26 — THE SENTENCE NAMES THE UNIT, SO IT HAS TO BE THE RIGHT ONE.
       *
       * `homeQueueOldest` says «يوم عمل» and two of the three sources send HOURS, so the
       * containment row read «أقدمها منذ ٤٢٤ يوم عمل والحد ٤». ⚠️ The BAR was right throughout —
       * its fraction is elapsed ÷ limit and both are in one unit — which is why nothing but a
       * reader could see it.
       */
      ageLabel:
        w.elapsed === undefined
          ? undefined
          : tPlural(
              w.elapsedUnit === 'hours'
                ? 'homeQueueOldestHours'
                : 'homeQueueOldest',
              w.elapsed,
            ),
      actLabel: t(WORK_ACT[w.kind]),
      tone:
        w.severity === 'warning' ? ('warning' as const) : ('normal' as const),
      /*
       * 🔴 WALK 2 ROWS 25 AND 35 — the records this row counted, once they have been asked for.
       * ⚠️ `undefined` until then, which is what `WorkQueue` reads to decide whether to ask.
       */
      records: workRecords[w.kind],
    })),
    /*
     * ⚠️ THE BELL'S OWN WORDS, THROUGH THE ONE MAP BOTH SURFACES READ.
     *
     * 🔴 The first version of this printed `String(n.kind)`, which is a CODE on a screen — the
     * thing the design system's content rules forbid in as many words («Never show an internal
     * id or a permission code»). `NOTIFICATION_LABEL_KEY` lived privately inside
     * `NotificationBell.tsx`; it is in `notification-api.ts` now so both readers share it, and
     * it is a TOTAL `Record`, so a kind the api adds without a word is a COMPILE ERROR here
     * rather than a code rendered to a broker.
     */
    ...(home?.bookWide ?? [])
      .filter((n) => n.kind in NOTIFICATION_LABEL_KEY)
      // One kind may come more than once: unsaved papers are one item for each form (241/5). The first
      // of a kind keeps the kind's own name.
      .map((n, index, all) => ({
        id:
          all.findIndex((x) => x.kind === n.kind) === index
            ? `bell-${n.kind}`
            : `bell-${n.kind}-${index}`,
        what: t(NOTIFICATION_LABEL_KEY[n.kind]),
        about: String(n.count),
        href: n.href,
        actLabel: t(BELL_ACT[n.kind]),
        tone:
          n.severity === 'warning' ? ('warning' as const) : ('normal' as const),
      })),
  ];

  return (
    <main style={pageStackStyle}>
      {/*
        🔴 CORRECTED 14 DECEMBER — THE GREETING CARRIES THE READER'S OWN NAME AGAIN, AND THE
        COMMENT THAT STOOD HERE IS WHY IT HAD GONE.

        It read: «the greeting carries no name now, which is her own sentence … ⛔ The parameter is
        REMOVED rather than left unused: a `{name}` nobody reads is the next engineer's invitation
        to put it back.» The owner's answer, verbatim: *«كانت تظهر اسم المستخدم الي معو الحساب…
        بتمنى انو رجعها زي ما كانت و بس خلى "مرحبا، كيفك يا هندسة" للمزود فقطططط»*.

        ⟶ So the name comes back, and the thing that was ACTUALLY wrong stays fixed: message 70 §3
          finding 13 measured the defect correctly — `user.fullName` was an English role label on
          the platform and sample accounts — and then removed the name instead of the English.
          Decision 199 ruling 3 closed the platform half (the operator has her own sentence, below)
          and message 69 item 9 closed the sample half (eleven Arabic names). ⛔ Nothing is left to
          interpolate an English label.
      */}
      {/*
        🔴 OWNER DECISION 199 RULING 3 — «مرحبا، كيفك يا هندسة» IS THE PLATFORM OPERATOR'S ALONE.
        She wrote that sentence ON the `operator` account in her walk, and message 70 shipped it
        to every reader — so a broker signing in to their own office met a line addressed to the
        person who runs the platform. Everybody else gets «مرحباً».

        ⚠️ KEYED ON `organizationType`, NOT ON A PERMISSION. «Platform operator» is a fact about
        which ORGANISATION the reader belongs to — the provider's, not a brokerage office — and no
        permission code means «you run this platform». A code-based test would also drift the day
        a broker is granted something the operator happens to hold.

        ⛔ And an ABSENT type falls to the generic greeting, which is the safe direction:
        `organizationType` is optional on `MeResponse`, and treating unknown as «the operator»
        would greet an ordinary broker with her sentence on any stale session.
      */}
      <h1>
        {user.organizationType === 'PROVIDER'
          ? t('homeWelcomeOperator')
          : /*
             * ⚠️ `fullName` IS THE NAME EVERY OTHER SCREEN SHOWS THEM BY — `AppNavbar` renders it
             * and its initials in the chrome on every screen — so the greeting and the chrome
             * cannot disagree about who is signed in. ⛔ Not a second source: `MeResponse` carries
             * one name, and inventing an «Arabic display name» beside it would be two homes for
             * one fact, free to drift.
             */
            t('homeWelcome', { name: user.fullName })}
      </h1>
      <p>
        {t('homeSignedInAs', {
          roles:
            user.roleNames.length > 0
              ? /*
                 * DECISION 157 («ما لا يحتاج قراراً») — a role by its NAME, never its code. There
                 * is no fallback because there is nothing to fall back to: `Role.nameAr` and
                 * `Role.nameEn` are both NOT NULL. And the Arabic comma, which this dictionary
                 * already joins lists with: a LATIN comma in a right-to-left line sits on the
                 * wrong side of the word it follows (the final walk §ب-١١).
                 */
                user.roleNames
                  .map((r) => (language === 'AR' ? r.ar : r.en))
                  .join(language === 'AR' ? '، ' : ', ')
              : t('homeNoRole'),
        })}
      </p>

      {/*
        ⚠️ TWO DIFFERENT EMPTY STATES, BECAUSE THEY ARE TWO DIFFERENT TRUE THINGS.
        
        «لا شيء ينتظرك الآن.» is for a reader who is up to date. A reader whose role grants NOTHING
        has no screens at all — the Role screen can produce that deliberately and decision 131
        makes it a real starting state — and telling THEM «nothing is waiting on you» would be
        true and misleading: it implies there is work to be up to date with.
        
        ⟶ `homeNoDestinations` («No screen is available…») is kept and stays reachable for exactly
          that case. ⛔ The api cannot answer it: all four of its layers can be empty for a reader
          who can still OPEN read-only screens, so the question «can this person reach anything at
          all» is the destination catalogue's, which is where the old launcher asked it too.
      */}
      {reachesNothing ? (
        <p role="status" data-home-no-destinations>
          {t('homeNoDestinations')}
        </p>
      ) : null}

      {/* ---- 1. «شغلي اليوم» ------------------------------------------------------------ */}
      {/*
        🔴 «ابدأ جديد» IS AT THE TOP — owner decision 199 ruling 2, item 5 puts it there by name.
        It was section 3, below the work queue AND below the figures, so the one row on this
        screen that STARTS something sat under everything that reports on what is already
        running. A reader who came to open a lead scrolled past their own backlog to do it.

        ⛔ Its own heading stays. The controls are destinations rather than a sentence, and
        without «ابدأ جديد» over them a row of links under the page title says nothing about
        what pressing one does.
      */}
      {home && home.create.length > 0 ? (
        <section style={homeSectionStyle} data-home-create>
          <h2 style={homeGroupHeadingStyle}>{t('commonStartNew')}</h2>
          <div style={homeCreateRowStyle}>
            {/*
              🔴 BUTTONS, NOT BARE TEXT — walk findings M1 and L1, the same complaint from two
              roles: «ابدأ جديد / شكوى» نصّ عارٍ بلا شكل زرّ».
              ⚠️ A `Button` WITH `router.push`, NOT A `Link` WEARING A BUTTON'S CLASS. `Button`
              renders a `<button>` and nothing else — measured, it takes no `href` — and nesting
              an anchor inside one is markup no two browsers resolve alike. ⛔ And a bare `<a>`
              with the variant class copied onto it would be the raw control `check:raw-controls`
              exists to count.
            */}
            {home.create.map((kind) => (
              <Button
                key={kind}
                variant="secondary"
                onClick={() => router.push(CREATE_HREF[kind])}
                data-home-create-action={kind}
              >
                {t(CREATE_LABEL[kind])}
              </Button>
            ))}
          </div>
        </section>
      ) : null}
      <section style={homeSectionStyle} data-home-work>
        {/*
          ⚠️ THE NAME AND THE SIZE OF THE DAY ON ONE LINE — the owner's 16 December request.
          A reader arriving at «شغلي اليوم» wants to know how much of it there is before reading
          any of it, and the count was only discoverable by counting the cards.
          ⛔ No Arabic was written for it: a figure beside the name is the convention `Tabs`
          already uses for every tab's count, so the number says it without a sentence.
        */}
        <div style={homeSectionHeadStyle}>
          <h2 style={homeGroupHeadingStyle}>{t('commonMyWorkToday')}</h2>
          {rows.length > 0 ? (
            <span style={homeSectionCountStyle} data-home-work-count>
              {formatNumber(rows.length, language)}
            </span>
          ) : null}
        </div>
        {loadError ? (
          /* The load-error state, with a way forward — `check:load-error-way-forward`'s rule. */
          <ErrorState
            title={loadError}
            action={
              /* The WAY FORWARD — `check:load-error-way-forward`'s rule: a load error that
                 offers nothing to do is a dead end. */
              <Button variant="secondary" size="sm" onClick={() => void load()}>
                {t('commonTryAgain')}
              </Button>
            }
            data-home-work-error
          />
        ) : home === null ? (
          <SkeletonList rows={3} label={t('commonLoading')} />
        ) : rows.length === 0 ? (
          /*
           * ⚠️ «لا شيء ينتظرك الآن.» AND NOT «لا توجد سجلات». The records exist; what does not
           * exist is anything waiting. A reader whose office has granted their role nothing
           * (decision 131's ordinary starting state) lands here, and so does a reader who is
           * simply up to date — and both are told the same true thing.
           */
          <p role="status" data-home-no-work>
            {t('homeNoWork')}
          </p>
        ) : (
          <WorkQueue
            rows={rows}
            label={t('commonMyWorkToday')}
            limitLabel={t('commonFollowUpLimit')}
            /*
             * 🔴 WALK 2 ROWS 25 AND 35 — the row opens the records it counted.
             *
             * ⛔ «عرض» IS A SHIPPED WORD (`slaDashShow`, the filter control on `/sla-dashboard`),
             * and it is the honest one here: the disclosure shows records rather than performing
             * the row's act, which is what the ACT LABEL at the end of the link names.
             */
            showRecordsLabel={t('slaDashShow')}
            onRequestRecords={(kind) => {
              void (async () => {
                try {
                  const records = await getHomeWorkRecords(
                    kind as HomeWorkKind,
                  );
                  setWorkRecords((current) => ({
                    ...current,
                    [kind]: records.map((record) =>
                      record.invoiceNumber
                        ? {
                            ...record,
                            title: invoiceNumberText(record.invoiceNumber, t),
                            subtitle: record.title,
                          }
                        : record.renewal
                          ? {
                              ...record,
                              /*
                               * MODULE 18 item 10 — the next step and how near the end is, in
                               * the reader's words; the line opens the renewal itself.
                               */
                              subtitle: renewalHomeLine(
                                record.renewal,
                                language,
                                t,
                              ),
                            }
                          : kind === 'office_durations_unreviewed'
                            ? {
                                ...record,
                                title: slaProcessName(record.title, t),
                              }
                            : record,
                    ),
                  }));
                } catch {
                  /* See the state's own note: the row keeps its count and its act. */
                }
              })();
            }}
            data-home-queue="true"
          />
        )}
      </section>

      {/* ---- 2. the figures ------------------------------------------------------------- */}
      {home && home.figures.length > 0 ? (
        <section style={homeSectionStyle} data-home-figures>
          <h2 style={homeGroupHeadingStyle}>{t('homeFiguresHeading')}</h2>
          <div style={homeKpiRowStyle}>
            {home.figures.map((figure) => (
              <HomeKpi key={figure.kind} figure={figure} />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}

/**
 * One figure, as the design system's `KpiTile`.
 *
 * ⚠️ ITS SCOPE IS PART OF THE LABEL, NOT A FOOTNOTE. The same tile with the same number means
 * «my eleven opportunities» or «the office's eleven», and owner decision 182 ruling 3 makes which
 * one a permission question. A figure without its scope is the bare-number defect decision 58
 * exists to remove — and `Tile`'s own header already states the rule: a figure carries its own
 * denominator or its own period.
 */
function HomeKpi({ figure }: { figure: HomeFigure }) {
  const { t } = useLanguage();
  /* ⛔ `router.push`, NOT `window.location.assign`: a full page load would re-fetch
     `/auth/me`, the dictionaries and the shell to move inside the app. */
  const router = useRouter();
  return (
    <KpiTile
      label={t(FIGURE_LABEL[figure.kind])}
      value={String(figure.value)}
      unit={t(figure.scope === 'office' ? 'homeScopeOffice' : 'homeScopeMine')}
      /*
       * 182 ruling 1: «كل رقم يفتح القائمة التي خلفه». ⛔ A plain `router.push` rather than a
       * link because `KpiTile` renders the whole tile as the control — see its header for why it
       * is a button when it opens something and a `div` when it does not.
       */
      onOpen={() => router.push(figure.href)}
      openLabel={t(FIGURE_LABEL[figure.kind])}
      data-home-figure={figure.kind}
      data-home-figure-scope={figure.scope}
    />
  );
}
