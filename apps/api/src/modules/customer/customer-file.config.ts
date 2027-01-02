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
  /*
   * 🔴 WALK FINDING M19 — THE HALF OF THE FILE THAT COMES AFTER THE SALE WAS NOT ON IT.
   *
   * Every tab above belongs to the chain BEFORE a policy exists, so a customer who had actually
   * been sold to — which is every customer the office earns from — opened a file that stopped
   * at the comparison and said nothing about what they hold, have claimed, owe, or have
   * complained about.
   *
   * ⛔ AND NO PERMISSION CODE IS MINTED: each names the code its own screen already demands,
   * so a reader who could not open that list directly never sees the tab (182 ruling 6).
   */
  'policies',
  'claims',
  'invoices',
  'complaints',
  'consents',
  'documents',
  'activity',
] as const;

export const OPPORTUNITY_FILE_TAB_KINDS = [
  'needs_assessment',
  'rfqs',
  'quotations',
  'comparison',
  /*
   * ⛔ `activity` WAS HERE AND IS GONE (owner decision 197 ruling 1). Its count was a literal
   * zero and its href was the page the reader was already on -- the dead control twice over. The
   * reason is at its spec below; it is removed from the KINDS too, so the count switch is
   * exhaustive over four and a kind added back without a count is a compile error.
   */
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

/**
 * One tab's declaration: its kind, the code that guards its records, and where they live.
 *
 * ## 🔴 `href` TAKES THE RELATED RECORD TOO, BECAUSE A TAB'S COUNT AND ITS DESTINATION MUST BE
 * ##    THE SAME LIST — AND ON THE NEEDS ASSESSMENT THEY WERE NOT
 *
 * Measured 2026-12-12 (owner decision 197 ruling 1): the needs assessment's `opportunities` tab
 * counts `countOpportunitiesFor(CUSTOMER)` and its `activity` tab counts
 * `countInteractionsFor(CUSTOMER)` — both facts about the customer — while both hrefs pointed at
 * `/needs-assessments/:id`, the page the reader is already on, which holds neither list. So the
 * tab said «12» and had nowhere to send anybody.
 *
 * ⟶ The second argument is the record the count is really ABOUT. `tabsFor` passes the record's
 * own id when there is no second one, so every existing spec is unchanged by construction.
 *
 * ⚠️ THIS IS THE SAME DEFECT CLASS `api-hrefs-resolve.py` WAS BUILT FOR, one step in: that gate
 * asks whether an href resolves to a screen that EXISTS, and these all did — they resolved to a
 * screen that exists and does not hold the records the tab counts. A link can be dead without
 * being broken.
 */
export interface FileTabSpec {
  kind: FileTabKind;
  permission: readonly string[];
  /** `relatedId` is the record the COUNT is about — the customer, for a tab counting theirs. */
  href: (recordId: string, relatedId: string) => string;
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
  href: (customerId: string, relatedId: string) => string;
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
     * `apps/web/app/(app)/` has never had a `quotations` or a `comparisons` directory. Measured
     * 2026-12-02 over 112 screens by `scripts/measurements/api-hrefs-resolve.py`.
     *
     * 🔴 AND THE SECOND HALF OF THAT SENTENCE WAS FALSE WHEN WRITTEN, CORRECTED 2026-12-12. It
     * read «a quotation is read inside `/opportunities/[id]`'s own `QuotationsSection` and a
     * comparison inside its `ComparisonSection`» -- and measured, `<QuotationsSection` and
     * `<ComparisonSection` are rendered at exactly TWO sites and both are `/rfqs/[id]`. That
     * screen's own source carried the correction («a quotation and a comparison are read on the
     * RFQ screen») while this one still described the world the other way: one fact, two homes,
     * disagreeing. ⟶ The destination follows the measurement.
     *
     * ⚠️ AND THAT GATE'S FIRST MATCHER COULD NOT SEE THIS SITE. It was anchored on `href:`
     * followed by a literal, which is how the journey bar writes them — and these are written
     * `href: (id) => \`…\``, with an arrow function in between. It found three dead links and
     * missed three more in the same file. ⟶ It now reads EVERY path literal in its declared
     * sources, and the safety lives in that declared list instead of in the matcher's shape.
     */
    href: (id) => `/rfqs?customerId=${id}`,
  },
  /* Walk finding M19's four. ⚠️ Each href carries `customerId` AND each of those four
     screens reads it — a link to an unfiltered list would answer a different question from the
     count beside it. `scripts/measurements/api-hrefs-resolve.py` proves the routes exist. */
  {
    kind: 'policies',
    permission: ['policy.read'],
    href: (id) => `/policies?customerId=${id}`,
  },
  {
    kind: 'claims',
    permission: ['claim.read'],
    href: (id) => `/claims?customerId=${id}`,
  },
  {
    /*
     * ⚠️ `client-accounting.read`, MEASURED ON THE CONTROLLER — there is no `invoice.read`.
     * Naming a code that does not exist would hide the tab from everybody in silence, which is
     * the quietest way this file can be wrong; `JOURNEY_CREATE_PERMISSION`'s own comment records
     * the same class of fault, caught the same way.
     */
    kind: 'invoices',
    permission: ['client-accounting.read'],
    href: (id) => `/invoices?customerId=${id}`,
  },
  {
    /* ⚠️ `complaint.log`, MEASURED — there is no `complaint.read`, and `complaint.log` is
       what `/complaints` gates its own list on. */
    kind: 'complaints',
    permission: ['complaint.log'],
    href: (id) => `/complaints?customerId=${id}`,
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
  href: (opportunityId: string, relatedId: string) => string;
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
    /*
     * 🔴 CORRECTED (owner decision 197 ruling 1) — IT POINTED AT A SCREEN THAT DOES NOT HOLD
     * QUOTATIONS. The comment it replaces said «the quotation's records are on the opportunity's
     * own screen, which is where this tab's reader already is», and measured, they are not:
     * `/opportunities/[id]` renders no quotations section at all. That screen's OWN `start[stage]`
     * map records the identical correction for the identical reason — «a quotation is read inside
     * `/rfqs/[id]`» — so one half of this page was fixed and its sibling left.
     *
     * ⟶ The RFQs of this opportunity, which is where a quotation is read.
     */
    kind: 'quotations',
    permission: ['quotation.read'],
    href: (id) => `/rfqs?opportunityId=${id}`,
  },
  {
    /* The same correction, for the same reason: the comparison is a pane of `/rfqs/[id]`. */
    kind: 'comparison',
    permission: ['comparison.read'],
    href: (id) => `/rfqs?opportunityId=${id}`,
  },
  /*
   * ⛔ AND THE `activity` TAB IS GONE RATHER THAN RE-POINTED, WHICH THE API'S OWN COUNT DECIDED.
   *
   * `countOpportunityTab('activity')` returned `Promise.resolve(0)` — a literal, with its reason
   * written beside it: «AN OPPORTUNITY HAS NO INTERACTION LOG OF ITS OWN — `Interaction.customerId`
   * is the only link, and there is no `opportunityId`». So this tab could never read anything but
   * «0», and its href pointed at the page the reader was already on.
   *
   * A permanently-zero tab leading nowhere is the dead control the frontend directive rules out,
   * and there is no honest destination to give it: the customer's interactions are the CUSTOMER's
   * tab, and showing them here is what that same comment refuses («would put every touchpoint on
   * the customer's whole book behind a tab labelled 'this opportunity's activity'»).
   *
   * ⛔ Not replaced by a tab counting the customer's — that is the refusal above, still standing.
   */
];

/* ---------------------------------------------------------------------------------------
 * THE JOURNEY
 * ------------------------------------------------------------------------------------- */

/**
 * 🔴 OWNER DECISION 204 RULING 4 — THE CHAIN STARTS AT «عميل محتمل», AMENDING DECISION 182
 * RULING 4.
 *
 * 182/4's own list was «عميل ← تقييم احتياج ← فرصة ← طلب عروض ← عروض ← مقارنة», and it started at
 * the CUSTOMER. Walk sentence 36 asked for it to start at the lead; 204 ruling 4 answers:
 * «السلسلة: عميل محتمل ← عميل ← تقييم ← … كما هي بعد ذلك».
 *
 * ⛔ THE REST IS UNCHANGED, deliberately. An amendment that re-ordered the five stages behind it
 * would be a new ruling wearing an amendment's clothes.
 */
export const JOURNEY_STAGES = [
  'lead',
  'customer',
  'needs_assessment',
  'opportunity',
  'rfq',
  'quotations',
  'comparison',
  // What the office recommends and the customer chooses stands between the comparison and the policy: without
  // it the file said «next: the policy» to somebody whose customer had decided nothing.
  'recommendation',
  'decision',
  /*
   * 🔴 WALK FINDING M19 — THE CHAIN STOPPED AT THE COMPARISON, WHICH IS BEFORE ANYTHING
   * THE OFFICE IS PAID FOR.
   *
   * Decision 182 ruling 4's list ends at «مقارنة» and decision 204 ruling 4 extended it
   * BACKWARD to the lead; neither says the journey ends there, and her walk reads a file whose
   * last stage sits `current` for ever on every customer who already holds a policy.
   *
   * ⛔ THE SEVEN BEFORE THEM ARE UNTOUCHED — 204 ruling 4's own rule about amending a chain:
   * re-ordering what is already decided would be a new ruling wearing an amendment's clothes.
   *
   * ⚠️ AND `renewal` IS LAST AND NOT A LOOP. A renewal produces a new policy and the cycle
   * begins again, but a journey bar is a bar: drawing the arrow back would have every renewed
   * customer's file claim the chain had restarted at the lead.
   */
  'policy',
  'claim',
  'renewal',
] as const;

export type JourneyStage = (typeof JOURNEY_STAGES)[number];
/**
 * 🔴 A FOURTH STATE, AND IT IS NOT A SHADE OF `todo` — OWNER DECISION 204 RULING 4.
 *
 * «العميل الذي أُضيف مباشرة: خانة «عميل محتمل» رمادية ومكتوب فيها «أُضيف مباشرة»».
 *
 * `todo` means «this has not happened YET», which is a promise about the future. A customer
 * entered straight into the book was never a lead and never will be — the stage did not happen
 * and cannot. ⛔ Painting that `todo` would show a permanent «next step» a reader can never
 * clear, and painting it `done` would claim a lead record that does not exist.
 *
 * ⚠️ AND IT MUST BE DECIDED BEFORE `current`. `buildJourney` calls the first empty stage
 * `current`; with `lead` first and absent, EVERY directly-added customer would open on «your
 * next step is: find the lead», which is the one thing nobody can do.
 */
export type JourneyState = 'done' | 'current' | 'todo' | 'skipped';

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
  /**
   * Stages that did not happen and CANNOT — owner decision 204 ruling 4.
   *
   * ⚠️ A SET PASSED IN rather than inferred from `present`, because the two facts are different:
   * `present.lead === false` says «no lead record is linked», which is also true of a customer
   * whose lead is simply not readable by this reader. Only the caller knows which, and inventing
   * the answer here would tell a reader their customer was walked in from the street on the
   * strength of a permission they lack.
   */
  skipped: ReadonlySet<JourneyStage> = new Set(),
): JourneyStep[] {
  // ⛔ THE SKIPPED STAGES ARE OUT OF THE RUNNING FOR `current` BEFORE IT IS CHOSEN. With `lead`
  //   first and absent, the old line would make «find the lead» the next step of every directly
  //   added customer — a step that can never be taken.
  const firstEmpty = JOURNEY_STAGES.find(
    (stage) => !present[stage] && !skipped.has(stage),
  );
  return JOURNEY_STAGES.map((stage) => ({
    stage,
    state: skipped.has(stage)
      ? 'skipped'
      : present[stage]
        ? 'done'
        : stage === firstEmpty
          ? 'current'
          : 'todo',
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
  /*
   * ⚠️ `lead.create`, AND IT IS A REAL NEXT STEP ONLY ON A JOURNEY WHERE THE LEAD STAGE IS
   * `current` — which it never is on a customer's file, because a customer either came from a
   * lead (`done`) or was added directly (`skipped`). It is in the map because the map is TOTAL
   * over the union and a partial one would not compile; a lead stage that could be `current`
   * would need it anyway.
   */
  lead: ['lead.create'],
  customer: ['customer.create'],
  needs_assessment: ['needs-assessment.create'],
  opportunity: ['opportunity.create'],
  rfq: ['rfq.create'],
  /* Walk finding M19's three, each MEASURED on its own controller: a policy is ISSUED, a claim
     begins by being NOTIFIED (there is no earlier act a broker performs), and a renewal case is
     worked under `renewal.manage`. */
  policy: ['policy.issue'],
  claim: ['claim.notify'],
  renewal: ['renewal.manage'],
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
  recommendation: ['recommendation.draft'],
  decision: ['client-decision.capture'],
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
    /*
     * The opportunities on the same customer — where the assessment goes next.
     *
     * 🔴 CORRECTED (owner decision 197 ruling 1): this counted the CUSTOMER's opportunities and
     * sent the reader to `/needs-assessments/:id`, the page they were already on, which holds no
     * opportunities list. The count and the destination are the same list now.
     */
    kind: 'opportunities',
    permission: ['opportunity.read'],
    href: (_id, customerId) => `/opportunities?customerId=${customerId}`,
  },
  {
    /*
     * 🔴 CORRECTED for the same reason — it counts `countInteractionsFor(CUSTOMER)`, and an
     * `Interaction` hangs off a customer. ⟶ The customer's file, opened ON its activity pane:
     * `?pane=` exists because a tab promising «12 interactions» that lands on the identity pane
     * is a link that arrives at the wrong place, which is the defect being fixed rather than a
     * smaller version of it.
     */
    kind: 'activity',
    permission: ['needs-assessment.read'],
    href: (_id, customerId) => `/customers/${customerId}?pane=activity`,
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
