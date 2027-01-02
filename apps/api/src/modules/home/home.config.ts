import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * WHAT THE HOME SCREEN IS ALLOWED TO TELL EACH READER — owner decisions 182 and 183.
 *
 * 182 ruling 1: the home screen becomes «شغلي اليوم» (what is waiting on this person), then the
 * figures they may read, then what they may create — and *«ما لا يملكه لا يظهر أبداً، لا رمادي
 * ولا مقفول»*: what they cannot use is NOT RENDERED, not greyed and not locked.
 *
 * 183 ruling 3 replaces 182 ruling 2 on what «mine» means: *«شغلي اليوم = ما يخصّ عملائي»* — the
 * records under the customers, leads and prospects I OWN, not the records I created.
 *
 * ## THE ROUTE IS UNGATED AND THE CONTENT IS GATED, WHICH IS `notification.config.ts`'s RULE
 *
 * A home screen that 403s is not a home screen. So `GET /home` needs no permission and every
 * SOURCE below names the permission that guards its own screen — **you are only shown work you
 * could already open**. A reader without that code simply does not get that source.
 *
 * ⛔ AND NO PERMISSION CODE IS MINTED. Owner message 65 §5's standing rule for §4-§5: *«No new
 * permission code anywhere. Every new read is guarded by the permission the record's own screen
 * already needs.»* Every string below is a code that exists and gates a shipped screen.
 *
 * ## ⛔ AND THE BOOK-WIDE HALF IS NOT REBUILT HERE
 *
 * §4's examples include a licence warning for compliance and the new-permission mark for an
 * office administrator. Both are already in the NOTIFICATION BELL, already gated on the same
 * rule, already tenant-scoped and already tested. ⟶ `HomeService` asks `NotificationService` for
 * them rather than growing a second copy of six queries — which would be two homes for one fact
 * and would drift the first time somebody changed a threshold.
 *
 * ⟶ So what is declared here is only the part the bell cannot answer: the bell is BOOK-WIDE by
 *   design (*«you are only notified about work you could already open»* says nothing about
 *   ownership), and «شغلي» is the opposite question.
 */

/** A row in «شغلي اليوم». */
export interface HomeWorkRow {
  /** Stable key the web maps to a sentence and an icon. ⛔ Never a sentence — decision 172. */
  kind: HomeWorkKind;
  /** How many of this kind are waiting. An empty source is OMITTED, never reported as zero. */
  count: number;
  /** Where the reader goes to act on it. A real screen that exists today. */
  href: string;
  /**
   * The oldest one's age, and the threshold it is measured against — so the web can draw
   * `WorkQueue`'s limit bar.
   *
   * ⛔ BOTH OR NEITHER. A bar with an invented denominator reads as «80% of the way to
   * something» when there is no something, which is why `WorkQueue` draws none without a limit.
   *
   * ## 🔴 WALK 2 ROW 26 — THIS SAID «IN WORKING DAYS» AND TWO OF THREE SOURCES SENT HOURS
   *
   *   > «أقدمها منذ ٤٢٤ يوم عمل والحد ٤»
   *
   * 424 HOURS, drawn under a word that says working days, against a limit of 4 HOURS. Both
   * figures were internally consistent — the bar's fraction was right — and the SENTENCE beside
   * them was wrong by a factor of twenty-four, which is the only part a reader reads.
   *
   * ⚠️ AND THE API WAS NOT WRONG TO SEND HOURS. `oldestUncontainedIncidentAgeHours` carries its
   * own note: `incident_containment` is `{ value: 4, unit: 'hours' }`, so «reported in days, every
   * incident inside its own target would read 0 against a limit of 0». ⛔ So the repair is not to
   * convert — it is to SAY WHICH UNIT, because a figure whose unit is a comment is a figure the
   * next reader will label from the comment.
   */
  elapsed?: number;
  limit?: number;
  /**
   * Which unit `elapsed` and `limit` are counted in. ABSENT means working days, which is what
   * every caller predating walk 2 row 26 sent and what the web's own `homeQueueOldest` says.
   *
   * ⛔ A UNION OF THE TWO THAT OCCUR, not `SlaDurationUnit`: the web has to have a plural set per
   * member, and declaring three that no source sends would be three sentences nobody can read in
   * place.
   */
  elapsedUnit?: 'businessDays' | 'hours';
  severity: 'action' | 'warning';
}

export const HOME_WORK_KINDS = [
  /*
   * ── 🔴 WALK FINDINGS P1 AND F1, 22 DECEMBER 2026 — FOUR SOURCES THAT DID NOT EXIST. ──
   *
   * The placement officer's home said «لا شيء ينتظرك الآن» and the finance officer's carried only
   * complaints and data-subject requests. Both were true of the sources that existed, and both were
   * false about the office. Measured on the walk database, built from nothing and seeded:
   *
   *     opportunities ready for a first quote request   no source at all
   *     invoices awaiting collection                     4   · no source at all
   *     open reconciliation exceptions                   4   · no source at all
   *     premiums collected and not remitted              0   · no source at all
   *     overdue collections                              0   ← the ONLY financial source there was
   *
   * ⟶ So a finance officer's home was empty because nothing was OVERDUE, while four invoices waited
   *   to be collected and four reconciliation exceptions stood open. ⛔ No permission code is
   *   minted for any of the four: each is gated on a code that already gates the screen it opens.
   */
  /** An opportunity ready for its first quote request, with none issued. Walk finding P1. */
  'opportunity_awaiting_rfq',
  /** An invoice not yet due and not collected in full. Walk finding F1. */
  'invoice_awaiting_collection',
  /** A bank-reconciliation exception still open. Walk finding F1. */
  'reconciliation_exception_open',
  /** A receipt from a customer with no remittance to the insurer against it. Walk finding F1. */
  'premium_collected_not_remitted',
  /** An RFQ with an insurer that has not replied, past its follow-up threshold. */
  'rfq_awaiting_insurer',
  /** A quotation received and not yet compared. */
  'quotation_awaiting_comparison',
  /** A needs assessment still in draft. */
  'needs_assessment_draft',
  /** An ACTIVE customer with no granted onboarding consent (owner decision 167/8). */
  'customer_missing_consent',
  /*
   * 🔴 OWNER MESSAGE 66 §8 — FIVE MORE SOURCES, AND THEIR SCOPE WAS **MEASURED** RATHER THAN
   * READ OFF THE INSTRUCTION. THIS IS THE SHARPEST FINDING OF THE SECTION.
   *
   * §8's rule is «‚mine‘ through `Customer.ownerUserId` where the record hangs from a customer,
   * office-wide otherwise». All five of these records carry `customerId` **directly**, so read
   * literally all five are mine-scoped — and two of them would then be **permanently zero for
   * every reader who holds their code**.
   *
   * MEASURED on dev by `scripts/measurements/home-source-ownership.ts`:
   *
   *     policies awaiting checking   3 holders of `policy.check`          0 own a customer
   *     overdue collections          8 holders of the invoice codes       0 own a customer
   *
   * ⟶ Which is no accident and no seed artefact: `maker-checker-segregation.md` exists so that
   *   the person who reads a policy's quality check is NOT the person who placed it, and a
   *   collections officer's book is the receivables ledger rather than a list of customers. A
   *   mine-scoped figure for either is decision 170's empty-beneath-its-own-gate defect arriving
   *   as a NUMBER instead of a control — and a zero in a count is the quietest form of it,
   *   because it looks like good news.
   *
   * ⟶ SO EACH SOURCE ASKS **EXACTLY THE QUESTION ITS OWN SCREEN ASKS**, which is the one property
   *   that cannot lie: the home figure can never be wider than the screen it links to (which
   *   would leak) and can never be narrower (which would read as «nothing is waiting» beside a
   *   screen full of rows). `scope` below records which, per source, measured from the service
   *   that serves that screen today.
   */
  /** A claim on a customer of mine that is not closed. Scope: `claim.all-owners.read`. */
  'claim_open',
  /** MODULE 10 item 6 — the company decided and the customer has not been told. Scope: `claim.all-owners.read`. */
  'claim_decided_customer_not_told',
  /** MODULE 10 item 7 — an open claim the READER is the responsible employee for. Scope: mine. */
  'claim_mine_open',
  /** MODULE 10 item 8 — at the company and «لم يتم الرد في الوقت المحدد». Scope: `claim.all-owners.read`. */
  'claim_company_late',
  /** A complaint that is not closed. Scope: OFFICE-WIDE — `/complaints` has no owner filter. */
  'complaint_open',
  /** A data-subject request still running. Scope: OFFICE-WIDE — `/dsr` has no owner filter. */
  'dsr_open',
  /** An issued policy whose check is not recorded. Scope: `policy.all-owners.read`. */
  'policy_awaiting_check',
  /** An invoice past its due date and not collected in full. Scope: OFFICE-WIDE. */
  'collection_overdue',
  /*
   * ── OWNER DECISION 199 RULING 2, ITEM 5 — THE OFFICE ADMINISTRATOR'S OWN WORK. ──
   *
   * ⚠️ THIS UNION IS DUPLICATED ON THE WEB (`apps/web/lib/home/home-api.ts`) and both halves have
   * to gain a kind together: the web's `WORK_LABEL` is a TOTAL `Record` over it, so a kind added
   * there without a word is a compile error rather than a blank line in a work queue -- which is
   * the mechanism that has caught a missing word five times.
   */
  /** An account that can sign in and reach nothing, because it holds no role. */
  'user_without_role',
  /** A departing employee whose access has not been revoked (`SLA_REGISTRY`, 2 business days). */
  'employee_awaiting_deprovisioning',
  /** An incident reported and not yet contained. */
  'incident_awaiting_containment',
  /**
   * MODULE 12 leftovers (owner decision 235, question 22) — the yearly money-laundering risk
   * assessment is due within thirty days, or overdue. The same alert `/aml-program` draws, from
   * the same function (`nextAssessmentDue`), so the two cannot disagree. Scope: OFFICE-WIDE —
   * it is one fact about the office.
   */
  'aml_assessment_due',
  /**
   * MODULE 12 — four alerts about what the Central Bank is given, each counted by the service
   * its own screen reads (so the home and the screen cannot disagree), each OFFICE-WIDE, and
   * each shown only to a holder of the code that ACTS on it there. None of them blocks anything.
   */
  /** People asked the yearly hours who are short while the year is about to end (art. 15/ل). */
  'training_hours_alert',
  /** The audited final accounts are past their date and nothing was recorded as sent (art. 18). */
  'regulator_submission_overdue',
  /** A licensed insurance line with no business since month nine (art. 21/أ/10). */
  'licensed_line_idle',
  /** An insurer's violation the office knows of and has not told the Central Bank (art. 15/ص). */
  'insurer_violation_unreported',
  /** MODULE 16 — a clock of art. 22/ج on a vacant post is near its last day or past it. */
  'staff_vacancy_clock',
  /** MODULE 16 — a Central Bank approval or a certificate ends soon, or has ended. */
  'staff_expiry_alert',
  /**
   * MODULE 18 item 10 — the open renewals of POLICIES, nearest end first. Scope: OFFICE-WIDE,
   * because `/renewal-cases` has no owner filter and the row asks exactly what its screen asks.
   */
  'renewal_open',
  /**
   * OWNER DECISION 138 — what the office has to decide by hand before it starts: the values no
   * instrument gives, and its durations while nobody has opened one. Both inform and block nothing,
   * and each is shown only to whoever holds the code that fills it.
   */
  'office_values_undecided',
  'office_durations_unreviewed',
  /**
   * OWNER DECISION 139/3 — a request exempted «at the customer's request» whose message is not
   * attached yet. A reminder with no deadline, until the message is attached.
   */
  'rfq_exemption_without_evidence',
] as const;

export type HomeWorkKind = (typeof HOME_WORK_KINDS)[number];

/**
 * The four mine-scoped sources, each gated on the permission that guards its own screen.
 *
 * ⚠️ `permission` IS AN ANY-OF, not a single code, and the reason is decision 170: whoever holds
 * a screen's permission gets what that screen needs. A quotation is reachable from two screens
 * with two codes, and a reader holding either may be shown the row.
 */
/**
 * How a source decides whose records it counts — owner message 66 §8, measured.
 *
 *   * `'mine'`          — always the reader's own customers. The four decision-182 sources.
 *   * `'all-owners'`    — the reader's own customers UNLESS they hold `allOwnersCode`, which is
 *                        the identical decision the screen's own service makes.
 *   * `'office'`        — every record in the office, because the screen has no owner filter at
 *                        all and a narrower figure would read as «nothing waiting» beside a
 *                        screen full of rows.
 *
 * ⛔ `'office'` IS NOT A WIDENING. It is asserted against the screen: `/complaints`, `/dsr` and
 * `/invoices` each serve every holder of their code the whole office's rows today, measured, so
 * the count shows nothing a reader could not already open — which is `notification.config.ts`'s
 * rule and the only test that matters here.
 */
export type HomeWorkScope = 'mine' | 'all-owners' | 'office';

export const HOME_WORK_SOURCES: {
  kind: HomeWorkKind;
  permission: readonly string[];
  href: string;
  severity: HomeWorkRow['severity'];
  scope: HomeWorkScope;
  /** Required for `'all-owners'` and meaningless otherwise — asserted in the config spec. */
  allOwnersCode?: string;
  /**
   * 🔴 THE CODE THAT LETS A READER DO THE WORK — WALK 2 ROW 25.
   *
   *   > «وهذا الدور لا يستطيع تسجيل موافقة أصلاً (لا تبويب موافقات عنده). يخالف البند ٦»
   *
   * Every row on this screen carries an ACT LABEL — «سجِّل الموافقة», «ابدأ طلب عرض» — and the
   * row was gated on the code that lets a reader SEE the records. For `customer_missing_consent`
   * those are different codes: the warning is behind `customer.360-view.read` (deliberately, so
   * it travels with the customer file for every reader of it) and recording a consent needs
   * `consent.manage`. ⚠️ MEASURED in message 77 item 25: `consent.manage` is held by
   * `SALES_RELATIONSHIP_OFFICER`, `DATA_PROTECTION_OFFICER`, `CLAIMS_OFFICER` and
   * `PLACEMENT_TECHNICAL_OFFICER`, and NOT by `COMPLIANCE_OFFICER` — who was being told to
   * record one.
   *
   * ⟶ A row is shown only to a reader holding BOTH: the read code and this. ⛔ THIS IS A
   *   NARROWING AND NEVER A GRANT — decision 131 is untouched, and the frontend directive's own
   *   rule is that «a control a role cannot use does not exist on their screen».
   *
   * ⚠️ ABSENT WHERE THE READ CODE **IS** THE ACT CODE, which is most of them: a reader who may
   * open `/complaints` with `complaint.log` may log one. ⛔ Declared absent rather than repeated,
   * and `home.config.spec.ts` asserts every member is one or the other.
   */
  actPermission?: string;
}[] = [
  /*
   * ── 🔴 WALK FINDING P1, 22 DECEMBER 2026 — «قائمة شغله فارغة». ──
   *
   * The placement officer's home read «لا شيء ينتظرك الآن» while his office held confirmed-needs
   * opportunities waiting for a quote request and quote requests with no reply. ⟶ MEASURED on the
   * walk database: **`demo.placement` owns ZERO customers** — the same cause as walk finding K2 —
   * and `/rfqs`, `/opportunities` and `/needs-assessments` each serve him the WHOLE OFFICE, because
   * all three ask `canReadAllCustomerFileOwners` and he holds `customer-file.all-owners.read`.
   *
   * 🔴 SO THE ROW WAS NARROWER THAN THE SCREEN IT OPENS — the exact defect the `'office'`
   * paragraph above names: *«a narrower figure would read as «nothing waiting» beside a screen full
   * of rows»*. ⛔ Not a widening and ⛔ not a grant: `'all-owners'` asks the SAME question the
   * screen's own service asks, through one `granted.has`.
   *
   * ⚠️ AND THE CODE IS PER SOURCE, NOT ONE FOR THE FOUR. `/customers` asks
   * `canReadAllCustomerOwners` — `customer.all-owners.read`, a DIFFERENT code from the other
   * three's `customer-file.all-owners.read`. Measured per screen, because a rule belongs to its
   * own layer and one code copied across four sources would be right three times by luck.
   *
   * ⚠️ AND THE `my_` PREFIX WENT WITH THE SCOPE. These four were `my_rfq_awaiting_insurer` and its
   * siblings; a name asserting «mine» on a row that may count the whole office is the shape this
   * file already records — the `/quotations` comment that *«asserted the screen's existence and
   * read as evidence for it»*.
   */
  {
    kind: 'opportunity_awaiting_rfq',
    /*
     * 🔴 P1's FIRST HALF, WHICH HAD NO SOURCE AT ALL — «فرص مؤكَّدة الاحتياج تنتظر طلب عرض».
     * `quotation_awaiting_comparison` is a LATER stage: a quotation exists by then. Nothing counted
     * the opportunity that is ready for its first quote request and has none.
     *
     * ⛔ «READY AND NONE ISSUED», not `isReadyForRfq` alone: that helper admits `RFQ_ISSUED` too,
     * because one opportunity takes an RFQ per insurance line. A row saying «waiting for a quote
     * request» must not count one that already has three.
     */
    permission: ['opportunity.read', 'rfq.create'],
    href: '/opportunities',
    severity: 'action',
    scope: 'all-owners',
    allOwnersCode: 'customer-file.all-owners.read',
  },
  {
    kind: 'rfq_awaiting_insurer',
    // `rfq.read` is what `GET /rfqs` asks for, which is the screen this row opens.
    permission: ['rfq.read'],
    href: '/rfqs',
    severity: 'warning',
    scope: 'all-owners',
    allOwnersCode: 'customer-file.all-owners.read',
  },
  {
    kind: 'quotation_awaiting_comparison',
    /*
     * ⚠️ TWO CODES, AND THAT IS NOT LAZINESS. The row says «a quotation is waiting to be
     * compared», and either code is enough to act on it: a quotation is read and a comparison is
     * built on the SAME screen, which is the opportunity's.
     *
     * 🔴 AND THE `href` IS CORRECTED — IT POINTED AT A SCREEN THAT DOES NOT EXIST. It read
     * `/quotations`, and `apps/web/app/(app)/` has never had a `quotations` directory: a
     * quotation lives inside `/opportunities/[id]`'s own `QuotationsSection`. Measured
     * 2026-12-02 over 112 screens by `scripts/measurements/api-hrefs-resolve.py`, which exists
     * because of this and two sibling dead links in the journey bar.
     *
     * ⚠️ The comment above used to name `/quotations` as one of «two screens», which is how the
     * mistake survived review: the sentence asserted the screen's existence and read as evidence
     * for it. ⟶ It is corrected rather than deleted, because that is the lesson.
     *
     * ⛔ `/opportunities` AND NOT A FILTERED URL. This row is a COUNT across the reader's own
     * customers, so there is no single opportunity to open; the list is where they choose.
     */
    permission: ['quotation.read', 'comparison.read'],
    href: '/opportunities',
    severity: 'action',
    /* Walk finding P1 — `/opportunities` asks `canReadAllCustomerFileOwners`; see the block above. */
    scope: 'all-owners',
    allOwnersCode: 'customer-file.all-owners.read',
  },
  {
    kind: 'needs_assessment_draft',
    permission: ['needs-assessment.read'],
    href: '/needs-assessments',
    severity: 'action',
    /* Walk finding P1 — `NeedsAssessmentService.canViewAll` IS `canReadAllCustomerFileOwners`. */
    scope: 'all-owners',
    allOwnersCode: 'customer-file.all-owners.read',
  },
  {
    kind: 'customer_missing_consent',
    /*
     * ⚠️ `customer.360-view.read` AND NOT `consent.manage`. Owner decision 167/8's warning
     * travels WITH the customer for exactly this reason, measured in message 64 §2.4:
     * `GET /consent-records` is `consent.manage`'s, which four holders of the customer file do
     * not have — so keying this row on the consent code would show the warning to some readers
     * of a customer file and silently not to others.
     */
    permission: ['customer.360-view.read'],
    /*
     * 🔴 WALK 2 ROW 25 — the act is «سجِّل الموافقة» and this is the code it needs. The
     * paragraph above argues, correctly, why the row is not GATED on `consent.manage`: the
     * warning travels with the customer file. ⟶ Both are true at once — the warning is behind the
     * file's code and the WORK ROW is behind the act's, because a work row is an instruction.
     */
    actPermission: 'consent.manage',
    href: '/customers',
    severity: 'warning',
    /*
     * Walk finding P1 — and ⚠️ A DIFFERENT CODE FROM ITS THREE NEIGHBOURS. `/customers` asks
     * `canReadAllCustomerOwners`, which reads `customer.all-owners.read`; the RFQ, opportunity and
     * needs-assessment screens ask `customer-file.all-owners.read`. Measured per screen.
     */
    scope: 'all-owners',
    allOwnersCode: 'customer.all-owners.read',
  },
  /* ── OWNER MESSAGE 66 §8 — the five the walk found missing. ⛔ NO NEW PERMISSION CODE: every
   * code below gates a shipped screen today, and §8 says so in as many words. ── */
  {
    kind: 'claim_open',
    /*
     * `claim.read` is what `GET /claims` asks for — the screen this row opens, which §4 just
     * gave a stage strip with its own counts. ⛔ NOT `claim.register` or `claim.assess`: those
     * are acts, and a reader who may only READ claims still needs to know one is open on their
     * customer.
     */
    permission: ['claim.read'],
    href: '/claims',
    severity: 'action',
    /*
     * ⚠️ THE SAME DECISION `ClaimService` ITSELF MAKES — `canReadAllClaimOwners(actor)`, read at
     * `claim.service.ts:2300`, which is what `/claims` uses to decide whether to pass an owner
     * filter to `findManyForActor`. One question, asked once, so the count and the list cannot
     * disagree about whose claims they are about.
     */
    scope: 'all-owners',
    allOwnersCode: 'claim.all-owners.read',
  },
  /*
   * MODULE 10 — three rows about FOLLOWING a claim, each opening the claims list already
   * filtered to what the row counts, so the figure and the screen cannot disagree.
   *
   * ⛔ `claim_decided_customer_not_told` is keyed on the code that performs the act it asks for
   * (`claim.customer.inform`): a reader who cannot tell the customer is not handed a to-do he
   * cannot do. The other two are facts a reader of claims needs to know.
   */
  {
    kind: 'claim_decided_customer_not_told',
    permission: ['claim.customer.inform'],
    href: '/claims?stage=COMPANY_DECIDED',
    severity: 'action',
    scope: 'all-owners',
    allOwnersCode: 'claim.all-owners.read',
  },
  {
    kind: 'claim_mine_open',
    permission: ['claim.read'],
    href: '/claims?responsible=me',
    severity: 'action',
    scope: 'mine',
  },
  {
    kind: 'claim_company_late',
    permission: ['claim.read'],
    href: '/claims?late=1',
    severity: 'action',
    scope: 'all-owners',
    allOwnersCode: 'claim.all-owners.read',
  },
  {
    kind: 'complaint_open',
    permission: ['complaint.log'],
    href: '/complaints',
    severity: 'action',
    /*
     * 🔴 OFFICE-WIDE, AND MEASURED: `complaint.service.ts` mentions `ownerUserId` **zero
     * times** — `list()` filters on customer, status, claim and responsible employee, and
     * nothing else. So every holder of `complaint.log` already reads the whole office's
     * complaints, and a mine-scoped count would say «nothing is waiting» beside a screen showing
     * 25 rows.
     *
     * ⛔ This is therefore NOT a widening, which is the only thing that would matter.
     */
    scope: 'office',
  },
  {
    kind: 'dsr_open',
    /*
     * The three codes `/dsr` is gated on, as an ANY-OF — decision 170: whoever holds a screen's
     * permission gets what that screen needs.
     */
    permission: ['dsr.handle', 'dsr.close', 'dsr.log'],
    href: '/dsr',
    severity: 'action',
    /*
     * 🔴 OFFICE-WIDE, AND HERE IT IS NOT ONLY THE SCREEN'S SHAPE — IT IS THE RECORD'S.
     * `DataSubjectRequest.customerId` IS NULLABLE: a data subject need not be a customer at all
     * (an employee, a website visitor, somebody exercising a right over data we hold about them
     * and no file). ⟶ An owner filter would make exactly those requests invisible to everyone,
     * and they are the ones with no file for anybody to notice them on — while the clock on them
     * is statutory (`pdpl-sla-timers.md`).
     *
     * ⚠️ Measured on dev: 0 DSR rows, so this source is silent in the demo today. Reported
     * rather than hidden — a zero here is a true zero and not a scoping bug.
     */
    scope: 'office',
  },
  {
    kind: 'policy_awaiting_check',
    /*
     * ⚠️ `policy.check` ALONE, which is NARROWER than `/policies`' own any-of
     * (`claim.notify`, `policy.check`, `policy.read`) — stated rather than slipped in. This row
     * is «a check is waiting on you»; a reader who may read policies and not check them has
     * nothing to do about it, and §8's own rule is each source behind «its own screen's existing
     * permission» for the work that source names.
     */
    permission: ['policy.check'],
    href: '/policies',
    severity: 'action',
    /*
     * ⚠️ `canReadAllPolicyOwners`, read at `policy.service.ts:367` — the same decision
     * `/policies` makes. 🔴 AND MEASURED: 0 of the 3 holders of `policy.check` own a customer on
     * dev, so a plain mine-scope would be permanently zero for all of them. With this it is
     * office-wide for a holder of the all-owners code and zero for one without — which is
     * **exactly what their own screen shows them**, so the figure and the list agree even when
     * the answer is nothing.
     */
    scope: 'all-owners',
    allOwnersCode: 'policy.all-owners.read',
  },
  {
    kind: 'collection_overdue',
    /*
     * The two `/invoices` codes that are about MONEY COMING IN. ⛔ Not `remittance.record`, which
     * is money going OUT to an insurer — a different ledger and a different officer.
     */
    permission: ['client-accounting.read', 'receipt.record'],
    href: '/invoices',
    severity: 'warning',
    /*
     * 🔴 OFFICE-WIDE, AND `invoice.repository.ts` SAYS WHY IN ITS OWN WORDS: *«Book-wide
     * (`insurer-accounting.read` is a cross-book reporting permission)»*. Receivables are an
     * office's ledger, not a salesperson's list — and measured, 0 of the 8 holders own a
     * customer, so a mine-scope would be permanently zero here too.
     */
    scope: 'office',
  },
  /*
   * ── 🔴 WALK FINDING F1, 22 DECEMBER 2026 — «لا شيء ماليّ». ──
   *
   * The finance officer's home carried «شكاوى لم تُغلق» and «طلبات بيانات» and nothing else. He
   * holds `client-accounting.read` AND `receipt.record`, so `collection_overdue` was offered to him
   * — and **measured on the walk database it counts ZERO**, because no seeded invoice is past its
   * due date. ⟶ One financial source, and it reads zero on a healthy book; so the only officer
   * whose whole job is money had a home with no money on it.
   *
   * ⛔ AND THESE THREE DO NOT OVERLAP `collection_overdue`. An overdue invoice is also uncollected,
   * and two rows counting one invoice twice is the defect `home.service.ts` names in its own words
   * («the mine-scoped count and the office-wide count are the same rows counted twice»). ⟶
   * `invoice_awaiting_collection` EXCLUDES anything past its due date, so the two rows PARTITION
   * the uncollected book: «not due yet» and «late».
   */
  {
    kind: 'invoice_awaiting_collection',
    /* The same two codes as its overdue sibling, for the same reason, naming the same screen. */
    permission: ['client-accounting.read', 'receipt.record'],
    href: '/invoices',
    /*
     * ⚠️ `warning`, NOT `action`, AND ITS SIBLING IS THE SAME. An invoice that is not due yet is
     * not late; what it needs is a reader who knows it is there. ⛔ Making this louder than the
     * overdue row would invert the two.
     */
    severity: 'warning',
    /* Office-wide for `collection_overdue`'s own measured reason — the same ledger, same screen. */
    scope: 'office',
  },
  {
    kind: 'reconciliation_exception_open',
    /*
     * ⚠️ BOTH EXCEPTION CODES, AND THE SCREEN ASKS EITHER. `/bank-reconciliation` renders its list
     * to a holder of `reconciliation-exception.investigate`, and whoever may RESOLVE one may
     * certainly see that it is open.
     */
    permission: [
      'reconciliation-exception.investigate',
      'reconciliation-exception.resolve',
    ],
    href: '/bank-reconciliation',
    severity: 'action',
    /* ⛔ Office-wide: a bank statement line belongs to the office's account, not to an owner. */
    scope: 'office',
  },
  {
    kind: 'premium_collected_not_remitted',
    /*
     * ⛔ `remittance.record` — money going OUT, which `collection_overdue`'s comment above
     * deliberately excludes from the receivables rows. This is the other direction and its own row.
     */
    permission: ['remittance.record', 'insurer-accounting.read'],
    href: '/insurer-accounting',
    /*
     * ⚠️ AND NO LIMIT BAR, BECAUSE THERE IS NO SOURCED THRESHOLD. Art. 15's premium-remittance
     * deadline is one of the four statutory PLACES whose figure the owner has not entered (message
     * 77 row 4), and `SLA_REGISTRY` carries no entry for it. ⛔ A number typed here would be the
     * exact thing §٤.٥ forbids, and a bar with an invented denominator measures nothing. The row
     * says a premium is uncollected-forward; it does not claim it is late.
     */
    severity: 'warning',
    scope: 'office',
  },
  /* ── OWNER DECISION 199 RULING 2, ITEM 5 — THE OFFICE ADMINISTRATOR'S OWN WORK. ──
   *
   * 🔴 «For an office administrator it must not be near-empty.» Measured against the generated
   * permission fixture: that role holds 48 codes and NOT ONE of them gates any source above, so
   * their queue was empty BY CONSTRUCTION — nine rows about selling, placing, claiming and
   * collecting, which is not what an administrator does.
   *
   * ⛔ NO NEW PERMISSION CODE, like §8 before it: each is gated on a code this role already holds
   * and which already gates the screen the row opens.
   *
   * ⛔ AND ALL THREE ARE `scope: 'office'`. An account with no role, a departing employee's access
   * and an uncontained incident belong to the OFFICE — «my accounts with no role» is not a
   * question anybody asks, and an owner filter would silently report zero.
   */
  {
    kind: 'user_without_role',
    /* `user.manage` is what `/settings/users` asks for — the screen this row opens. */
    permission: ['user.manage'],
    href: '/settings/users',
    /*
     * An account that can sign in and reach nothing is a provisioning job half done rather than a
     * deadline, so `action` and no limit bar. ⛔ A bar here would need a threshold nobody has set.
     */
    severity: 'action',
    scope: 'office',
  },
  {
    kind: 'employee_awaiting_deprovisioning',
    permission: ['deprovisioning.execute'],
    href: '/employees',
    /*
     * ⚠️ `warning`, and the bar it draws MEANS something: `termination_access_revocation` is in
     * `SLA_REGISTRY` at two business days, so this is a real clock rather than a threshold
     * invented to justify a progress bar.
     */
    severity: 'warning',
    scope: 'office',
  },
  {
    kind: 'incident_awaiting_containment',
    permission: ['incident.contain'],
    href: '/incidents',
    severity: 'warning',
    scope: 'office',
  },
  {
    // Decision 235/22: «لمن يحمل صلاحية إدارته» — the code that RECORDS the assessment, which is
    // also a code that opens `/aml-program`. A reader who may only read the programme sees the
    // alert there and is not told here to do work he cannot do.
    kind: 'aml_assessment_due',
    permission: ['aml.program.manage'],
    href: '/aml-program',
    severity: 'warning',
    scope: 'office',
  },
  {
    kind: 'staff_vacancy_clock',
    permission: ['office-vacancy.read'],
    href: '/office-staff?tab=vacancies',
    severity: 'warning',
    scope: 'office',
  },
  {
    kind: 'staff_expiry_alert',
    permission: ['office-vacancy.read'],
    href: '/office-staff?tab=expiry',
    severity: 'warning',
    scope: 'office',
  },
  /*
   * MODULE 18 item 10 — «the renewal list on the home of whoever holds the code». Either code
   * that opens `/renewal-cases` opens the row: the reader of renewals, and whoever only records
   * the notices (who reaches the same list and one case).
   */
  {
    kind: 'renewal_open',
    permission: ['renewal.read', 'renewal.notice.record'],
    href: '/renewal-cases',
    severity: 'action',
    scope: 'office',
  },
  {
    kind: 'training_hours_alert',
    permission: ['training.record'],
    href: '/training',
    severity: 'warning',
    scope: 'office',
  },
  {
    kind: 'regulator_submission_overdue',
    permission: ['regulator-submission.manage'],
    href: '/regulator-returns?tab=submissions',
    severity: 'warning',
    scope: 'office',
  },
  {
    kind: 'licensed_line_idle',
    permission: ['regulator-submission.manage'],
    href: '/regulator-returns?tab=idle-lines',
    severity: 'warning',
    scope: 'office',
  },
  {
    kind: 'insurer_violation_unreported',
    permission: ['insurer-violation.manage'],
    href: '/regulator-returns?tab=violations',
    severity: 'warning',
    scope: 'office',
  },
  {
    kind: 'rfq_exemption_without_evidence',
    // The code that ATTACHES the message, which is what the row asks for.
    permission: ['rfq.communication.log'],
    href: '/rfqs',
    severity: 'action',
    scope: 'all-owners',
    allOwnersCode: 'customer-file.all-owners.read',
  },
  {
    kind: 'office_values_undecided',
    permission: ['legal-value.declare'],
    href: '/office-legal-values',
    severity: 'action',
    scope: 'office',
  },
  {
    kind: 'office_durations_unreviewed',
    permission: ['sla.policy.update'],
    href: '/sla-policies',
    severity: 'action',
    scope: 'office',
  },
];

/**
 * A figure on the home screen, and the list it opens.
 *
 * ## ⛔ THE OFFICE-WIDE ONES ARE BEHIND THE DASHBOARD CODES AND NOTHING ELSE
 *
 * Owner decision 182 ruling 3: *«أرقام المكتب كله تظهر فقط لمن يملك صلاحية اللوحة الموجودة …
 * لا صلاحية جديدة»*. So an office-wide figure is gated on the EXISTING dashboard permission
 * (`dashboard.sales.view`, `dashboard.compliance.view`, …) and a reader without it gets their
 * OWN figures only — which is the same count over the same query with the ownership filter left
 * on.
 *
 * ⟶ That is why `scope` is a property of the ROW rather than of the endpoint: one query, two
 *   audiences, and the difference is one `where` clause rather than two code paths that can
 *   disagree about what they are counting.
 */
export interface HomeFigure {
  kind: HomeFigureKind;
  value: number;
  /** `mine` = under the customers this reader owns. `office` = the whole book. */
  scope: 'mine' | 'office';
  href: string;
  /** The same figure one period earlier, for the delta chip. Absent when there is no history. */
  previous?: number;
}

export const HOME_FIGURE_KINDS = [
  'open_opportunities',
  'rfqs_awaiting_reply',
  'active_customers',
] as const;

export type HomeFigureKind = (typeof HOME_FIGURE_KINDS)[number];

export const HOME_FIGURE_SOURCES: {
  kind: HomeFigureKind;
  /** Reading the figure at all. */
  permission: readonly string[];
  /** Holding ANY of these widens the same figure from «mine» to «the office». */
  officeWide: readonly string[];
  href: string;
}[] = [
  {
    kind: 'open_opportunities',
    permission: ['opportunity.read'],
    officeWide: ['dashboard.sales.view'],
    href: '/opportunities',
  },
  {
    kind: 'rfqs_awaiting_reply',
    permission: ['rfq.read'],
    officeWide: ['dashboard.sales.view'],
    href: '/rfqs',
  },
  {
    kind: 'active_customers',
    permission: ['customer.read'],
    officeWide: ['dashboard.sales.view'],
    href: '/customers',
  },
];

/**
 * «ابدأ جديد» — what this reader may create.
 *
 * ⛔ DERIVED FROM THE PERMISSION, NEVER FROM A ROLE NAME. `OFFICE_ADMINISTRATOR` is a per-office
 * row whose grants that office decides (decision 131), so a role-keyed list would be wrong in
 * every office that has edited it — and `Role.name` is not an identity at all
 * (`docs/office-scoped-rbac.md` constraint 1).
 */
export const HOME_CREATE_ACTIONS: {
  kind: string;
  permission: readonly string[];
  href: string;
}[] = [
  { kind: 'lead', permission: ['lead.create'], href: '/leads' },
  { kind: 'customer', permission: ['customer.create'], href: '/customers' },
  {
    kind: 'needs_assessment',
    permission: ['needs-assessment.create'],
    href: '/needs-assessments',
  },
  { kind: 'rfq', permission: ['rfq.create'], href: '/rfqs/new' },
  { kind: 'claim', permission: ['claim.register'], href: '/claims' },
  { kind: 'complaint', permission: ['complaint.log'], href: '/complaints' },
];

/** Does this reader hold any of the codes a source names? */
export function holdsAny(
  granted: ReadonlySet<string>,
  codes: readonly string[],
): boolean {
  return codes.some((code) => granted.has(code));
}

/**
 * The reader's own id, for the ownership filter.
 *
 * A one-line helper so the service never reaches for a role, a name or an email to decide what
 * «mine» means. ⚠️ `AuthenticatedUser.id` is the USER id, which is what `Customer.ownerUserId`
 * holds — not the Employee id, which is a different table and a recorded trap (message 61's
 * employee-performance work resolves Employee → User precisely because they differ).
 */
export function ownerIdOf(user: AuthenticatedUser): string {
  return user.id;
}
