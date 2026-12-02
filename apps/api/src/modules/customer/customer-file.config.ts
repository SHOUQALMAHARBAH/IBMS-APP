/**
 * WHAT A CUSTOMER'S FILE AND AN OPPORTUNITY'S FILE SHOW — owner decisions 182 and 183.
 *
 * 182 ruling 4: a record's file is a HEAD, a JOURNEY bar, and counted TABS showing **the records
 * themselves** — not a card with a paragraph and a button to a filtered list somewhere else.
 * 182 ruling 6: *«التبويب الذي لا يملك قراءته لا يظهر»* — a tab the reader cannot read is NOT
 * RENDERED, and a name they cannot open is plain text rather than a link.
 *
 * ## THE GATING IS THE SAME SHAPE AS `home.config.ts`, AND FOR THE SAME REASON
 *
 * The FILE's own route is gated on the screen's own permission. Each TAB inside it names the
 * permission that guards the screen those records live on, and a reader without it does not get
 * that tab — so the file can never show somebody a list they could not have opened directly.
 *
 * ⛔ AND NO PERMISSION CODE IS MINTED. Owner message 65's standing rule for §4-§5: every new read
 * is guarded by the permission the record's own screen already needs.
 *
 * ## ⚠️ AND THE JOURNEY IS NOT DERIVED FROM «WHAT EXISTS»
 *
 * 182 ruling 4 wants each stage to say whether it is done. The obvious implementation — «the
 * stage is done if a record of that kind exists» — is wrong in this product, because a journey
 * can SKIP a stage: a customer with an opportunity and no needs assessment is real and ordinary.
 * ⟶ So a stage is `done` when its own record exists, `current` when it is the FIRST stage with
 *   nothing in it, and `todo` after that. A later stage with records and an earlier one without
 *   reports both truthfully, rather than painting the gap green.
 */

/** A tab on a record's file. */
export interface FileTab {
  /** Stable key the web maps to a heading. ⛔ Never a sentence. */
  kind: FileTabKind;
  /** How many records of this kind the file holds. ⚠️ Shown even when ZERO — see below. */
  count: number;
  /** Where the full, filtered list lives, for the reader who wants it. */
  href: string;
}

export const CUSTOMER_FILE_TAB_KINDS = [
  'opportunities',
  'needs_assessments',
  'rfqs',
  'quotations',
  'consents',
  'documents',
  'activity',
] as const;

export const OPPORTUNITY_FILE_TAB_KINDS = [
  'needs_assessment',
  'rfqs',
  'quotations',
  'comparison',
  'activity',
] as const;

/** OWNER MESSAGE 66 §6 — `/needs-assessments/[id]`'s own file. */
export const NEEDS_ASSESSMENT_FILE_TAB_KINDS = [
  'insurance_programs',
  'opportunities',
  'activity',
] as const;

/**
 * OWNER MESSAGE 66 §6 — `/rfqs/[id]`'s own file.
 *
 * ⚠️ `insurers` AND `quotations` ARE TWO TABS, which is message 64 §1.2's whole subject: a
 * shortlisted company is not a company that has been written to, and a company written to is not
 * one that has answered. §6 asks for «the three insurers' replies», and collapsing the two into
 * one «replies» count would give a reader a number that is true of none of the three questions.
 */
export const RFQ_FILE_TAB_KINDS = [
  'insurers',
  'quotations',
  'activity',
] as const;

export type FileTabKind =
  | (typeof CUSTOMER_FILE_TAB_KINDS)[number]
  | (typeof OPPORTUNITY_FILE_TAB_KINDS)[number]
  | (typeof NEEDS_ASSESSMENT_FILE_TAB_KINDS)[number]
  | (typeof RFQ_FILE_TAB_KINDS)[number];

/** One tab's declaration: its kind, the code that guards its records, and where they live. */
export interface FileTabSpec {
  kind: FileTabKind;
  permission: readonly string[];
  href: (recordId: string) => string;
}

/**
 * ⚠️ A TAB WITH ZERO RECORDS IS STILL SHOWN, WHICH IS THE OPPOSITE OF THE HOME SCREEN'S RULE AND
 * IS DELIBERATE.
 *
 * On home, an empty source is omitted: a row saying «0 things to do» is noise. On a record's file
 * the count IS information — «this customer has no needs assessment» is the fact a reader opened
 * the file to learn, and a missing tab would leave them unable to tell «none» from «I cannot see
 * them». ⟶ Zero is rendered; the tab a reader lacks the CODE for is the one that disappears, and
 * those are two different absences.
 */
export const SHOW_EMPTY_TABS = true;

export const CUSTOMER_FILE_TABS: {
  kind: (typeof CUSTOMER_FILE_TAB_KINDS)[number];
  permission: readonly string[];
  href: (customerId: string) => string;
}[] = [
  {
    kind: 'opportunities',
    permission: ['opportunity.read'],
    href: (id) => `/opportunities?customerId=${id}`,
  },
  {
    kind: 'needs_assessments',
    permission: ['needs-assessment.read'],
    href: (id) => `/needs-assessments?customerId=${id}`,
  },
  {
    kind: 'rfqs',
    permission: ['rfq.read'],
    href: (id) => `/rfqs?customerId=${id}`,
  },
  {
    kind: 'quotations',
    permission: ['quotation.read'],
    /*
     * 🔴 CORRECTED — THIS POINTED AT A SCREEN THAT DOES NOT EXIST.
     *
     * `apps/web/app/(app)/` has never had a `quotations` or a `comparisons` directory: a
     * quotation is read inside `/opportunities/[id]`'s own `QuotationsSection` and a comparison
     * inside its `ComparisonSection`. Measured 2026-12-02 over 112 screens by
     * `scripts/measurements/api-hrefs-resolve.py`.
     *
     * ⚠️ AND THAT GATE'S FIRST MATCHER COULD NOT SEE THIS SITE. It was anchored on `href:`
     * followed by a literal, which is how the journey bar writes them — and these are written
     * `href: (id) => \`…\``, with an arrow function in between. It found three dead links and
     * missed three more in the same file. ⟶ It now reads EVERY path literal in its declared
     * sources, and the safety lives in that declared list instead of in the matcher's shape.
     */
    href: (id) => `/opportunities?customerId=${id}`,
  },
  {
    /*
     * ⚠️ `consent.manage` AND NOT the customer-file code, which is the opposite of owner decision
     * 167/8's WARNING and is right for the opposite reason. That warning is a BOOLEAN about one
     * customer and travels with the record, because four holders of the customer file cannot read
     * `GET /consent-records` and a self-fetching screen would warn some readers and not others.
     *
     * This tab is the consent RECORDS themselves — the thing that route returns — so it is gated
     * on the code that route enforces. A reader without it sees no tab, which is honest; the
     * warning they DO see is the boolean.
     */
    kind: 'consents',
    permission: ['consent.manage'],
    href: (id) => `/consent?customerId=${id}`,
  },
  {
    kind: 'documents',
    permission: ['document.read'],
    href: (id) => `/documents?customerId=${id}`,
  },
  {
    /*
     * The 360° timeline, which is Process 10's own read and is already on this screen's own
     * permission — so this tab is always present for anybody who can open the file at all.
     */
    kind: 'activity',
    permission: ['customer.360-view.read'],
    href: (id) => `/customers/${id}`,
  },
];

export const OPPORTUNITY_FILE_TABS: {
  kind: (typeof OPPORTUNITY_FILE_TAB_KINDS)[number];
  permission: readonly string[];
  href: (opportunityId: string) => string;
}[] = [
  {
    kind: 'needs_assessment',
    permission: ['needs-assessment.read'],
    href: () => '/needs-assessments',
  },
  {
    kind: 'rfqs',
    permission: ['rfq.read'],
    href: (id) => `/rfqs?opportunityId=${id}`,
  },
  {
    kind: 'quotations',
    permission: ['quotation.read'],
    /* Corrected with its sibling above — the quotation's records are on the opportunity's own
       screen, which is where this tab's reader already is. */
    href: (id) => `/opportunities/${id}`,
  },
  {
    kind: 'comparison',
    permission: ['comparison.read'],
    href: (id) => `/opportunities/${id}`,
  },
  {
    kind: 'activity',
    permission: ['opportunity.read'],
    href: (id) => `/opportunities/${id}`,
  },
];

/* ---------------------------------------------------------------------------------------
 * THE JOURNEY
 * ------------------------------------------------------------------------------------- */

/** Owner decision 182 ruling 4's own list: «عميل ← تقييم احتياج ← فرصة ← طلب عروض ← عروض ← مقارنة». */
export const JOURNEY_STAGES = [
  'customer',
  'needs_assessment',
  'opportunity',
  'rfq',
  'quotations',
  'comparison',
] as const;

export type JourneyStage = (typeof JOURNEY_STAGES)[number];
export type JourneyState = 'done' | 'current' | 'todo';

export interface JourneyStep {
  stage: JourneyStage;
  state: JourneyState;
  /**
   * Where the stage opens, or `null` when this reader cannot open it.
   *
   * ⛔ `null` IS THE POINT, not a missing value. Owner decision 182 ruling 6: a stage the reader
   * cannot reach renders as PLAIN TEXT, so they never press it and get refused. `Stepper` is
   * built for exactly that — a step with no href is a `<span>`.
   */
  href: string | null;
}

/**
 * The journey, from what the file actually holds.
 *
 * ⛔ IT DOES NOT ASSUME THE PATH WAS WALKED IN ORDER. See the header: a journey can skip a stage,
 * so «everything before the current one is done» is false in this product and would paint a gap
 * green. Each stage answers for itself; `current` is the FIRST stage with nothing in it, which is
 * the one honest reading of «where is this record now».
 *
 * ⚠️ AND `customer` IS ALWAYS DONE ON A CUSTOMER'S FILE, which is not a special case — the file
 * exists, so the stage happened. Stated because the alternative (leaving it `current` until
 * something else exists) would tell a reader their own customer record was not finished.
 */
export function buildJourney(
  present: Readonly<Record<JourneyStage, boolean>>,
  hrefFor: (stage: JourneyStage) => string | null,
): JourneyStep[] {
  const firstEmpty = JOURNEY_STAGES.find((stage) => !present[stage]);
  return JOURNEY_STAGES.map((stage) => ({
    stage,
    state: present[stage] ? 'done' : stage === firstEmpty ? 'current' : 'todo',
    href: hrefFor(stage),
  }));
}

/**
 * The ONE primary «الخطوة التالية» — owner decision 182 ruling 5.
 *
 * It is the first stage that has not happened, and ⛔ it is `null` when there is nothing to do or
 * when the reader lacks the permission for it: *«If no next step applies or the user lacks its
 * permission, no primary button»* (owner message 65 §5). A primary button that refuses is worse
 * than none, which is decision 170's own lesson about a control over an empty list.
 */
export function nextStep(
  journey: readonly JourneyStep[],
  holds: (stage: JourneyStage) => boolean,
): JourneyStage | null {
  const step = journey.find((s) => s.state === 'current');
  if (!step) return null;
  return holds(step.stage) ? step.stage : null;
}

/** The permission that CREATES each stage, for the next-step button. ⛔ Existing codes only. */
export const JOURNEY_CREATE_PERMISSION: Record<
  JourneyStage,
  readonly string[]
> = {
  customer: ['customer.create'],
  needs_assessment: ['needs-assessment.create'],
  opportunity: ['opportunity.create'],
  rfq: ['rfq.create'],
  /*
   * ⚠️ `quotation.capture`, NOT `quotation.create` — MEASURED, because the first version of this
   * map named a code that DOES NOT EXIST. A quotation is CAPTURED against an RFQ (an insurer's
   * answer is recorded, not authored), and the three codes in the catalogue are `capture`,
   * `negotiate` and `read`.
   *
   * ⛔ An undeclared code here would not have failed anything: `holdsAny` is false for a code
   * nobody holds, so the next-step button would simply never have appeared for that stage — a
   * missing control rather than an error, which is the quietest way this file could be wrong.
   * `customer-file.config.spec.ts` asserts every code in this map against the seed.
   */
  quotations: ['quotation.capture'],
  comparison: ['comparison.build'],
};

/* ───────────────────────────────────────────────────────────────────────────────────────────────
 * OWNER MESSAGE 66 §6 — THE NEEDS ASSESSMENT'S AND THE RFQ'S OWN FILES (decision 182 ruling 8).
 *
 * ⚠️ TWO SETS, NOT THREE. §6 names three records — the needs assessment, the RFQ and the
 * QUOTATION — and the third has no screen to live on: there is no `/quotations` and no
 * `/quotations/[id]` under `apps/web/app/(app)/`, measured over 112 screens. A quotation is read
 * inside `/opportunities/[id]`'s own `QuotationsSection`, which already sits under that
 * opportunity's record file. ⟶ Building a quotation screen is a NEW screen with a nav destination
 * and a gating decision, which §6 does not ask for («use the `RecordFileFrame`»), so it is
 * REPORTED rather than invented.
 *
 * ⛔ AND NO PERMISSION CODE IS MINTED for either set, which is 182 ruling 6's own rule: each tab
 * is gated again INSIDE on the code guarding the screen its records live on.
 * ─────────────────────────────────────────────────────────────────────────────────────────────── */

/** `/needs-assessments/[id]` — what this assessment produced, and the file it sits in. */
export const NEEDS_ASSESSMENT_FILE_TABS: readonly FileTabSpec[] = [
  {
    /*
     * THE PROGRAMMES THIS ASSESSMENT PRODUCED. ⛔ `InsuranceProgram.needsAssessmentId` is a
     * DIRECT link — message 65 §5 recorded getting exactly this wrong by walking the risk
     * profile, which counted every programme on the same profile instead.
     */
    kind: 'insurance_programs',
    permission: ['insurance-program.read'],
    href: (id) => `/insurance-programs?needsAssessmentId=${id}`,
  },
  {
    /* The opportunities on the same customer — where the assessment goes next. */
    kind: 'opportunities',
    permission: ['opportunity.read'],
    href: (id) => `/needs-assessments/${id}`,
  },
  {
    kind: 'activity',
    permission: ['needs-assessment.read'],
    href: (id) => `/needs-assessments/${id}`,
  },
];

/** `/rfqs/[id]` — the companies asked, and what came back. */
export const RFQ_FILE_TABS: readonly FileTabSpec[] = [
  {
    /*
     * THE SHORTLISTED COMPANIES — owner message 66 §6's *«the RFQ file shows the three insurers'
     * replies»*, in its first half.
     *
     * ⚠️ THE SHORTLIST AND THE REPLIES ARE TWO TABS, NOT ONE, and that is message 64 §1.2's
     * whole subject: a shortlisted company is not a company that has been written to, and a
     * company written to is not one that has answered. Collapsing them into «replies» would give
     * a reader a number that is true of none of the three questions.
     */
    kind: 'insurers',
    permission: ['rfq.read'],
    href: (id) => `/rfqs/${id}`,
  },
  {
    /* The quotations that came BACK on this RFQ — the replies themselves. */
    kind: 'quotations',
    permission: ['quotation.read'],
    href: (id) => `/rfqs/${id}`,
  },
  {
    kind: 'activity',
    permission: ['rfq.read'],
    href: (id) => `/rfqs/${id}`,
  },
];
