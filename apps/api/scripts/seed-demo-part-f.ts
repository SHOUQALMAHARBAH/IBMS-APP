import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import {
  attempt,
  combinedDuty,
  postAs,
  maybeClaimPolicy,
  runFullPipeline,
  stepUpActor,
  type Actors,
  type OrgInsurer,
  type Tally,
} from './seed-demo-core';
import { HALTED_CHAINS_PER_OFFICE } from './demo-chain-plan';

/**
 * PART F — THE THREE TABLES THAT NO SEEDER HAD EVER WRITTEN, AND THE ACTOR WHO COULD NOT EXIST.
 *
 * ## 🔴 WHY IT EXISTS: THREE OF HER WALK SENTENCES WERE ABOUT THE SAME ABSENCE
 *
 * The owner's walk asks for data on nine screens. Measured against her own database on
 * 2026-12-16 — counted, not assumed — six of the nine already had rows, and the gap was not
 * where the sentences pointed:
 *
 *   renewalCase              5    ✅ part C
 *   dataSharingApproval      6    ✅ part C
 *   privacyNotice           14    ✅
 *   remittance               7    ✅ part C
 *   reconciliationException  3    ✅ part C
 *   riskRegisterItem        10    ✅ part C
 *   retentionScheduleItem   18    ✅ the template
 *   ──────────────────────────────────────────────────────────────────────────────────────
 *   salesTarget              0    🔴 NO SEEDER HAS EVER WRITTEN ONE
 *   legalHold                0    🔴 NO SEEDER HAS EVER WRITTEN ONE
 *   disposalBatch            0    🔴 NO SEEDER HAS EVER WRITTEN ONE
 *
 * ⚠️ AND FOUR MORE TABLES READ ZERO FOR A DIFFERENT REASON ENTIRELY, which is worth recording
 * because the two look identical from a screen. `informationAsset`, `bcpDrPlan`,
 * `knowledgeBaseArticle` and `accessRecertificationCycle` are all seeded by part D — and part D
 * was added to this directory on 2026-12-13, where her last top-up run was **2026-12-12 at
 * 22:53** (dated from the rows it wrote). Those four are empty because the steps that fill them
 * did not exist when she ran it, so NOTHING is broken there and nothing needed writing: one more
 * run fills them. ⛔ Not diagnosed as a defect and not «fixed» — a seeder rewritten to repair a
 * fault it never had is a day spent making working code different.
 *
 * ## 🔴 AND TWO OF THE THREE COULD NOT BE WRITTEN BY ANY ACTOR ON THE LIST
 *
 * Both codes that fill the retention screen's two empty sections are the Data Protection
 * Officer's and nobody else's — `legal-hold.manage` and `retention.dispose.approve`, measured
 * against the seeded grid — and the demo offices had **no account holding that role**. See the
 * `dpo` note on `ActorKey`: the answer is a twenty-first and twenty-second ACCOUNT, never a grant.
 *
 * ⚠️ AND THE DPO'S APPROVAL NEEDED A STEP-UP NOBODY COULD PERFORM. `POST
 * /disposal-batches/:id/dpo-approve` carries `@RequireStepUp()`, and `enrolMfa` threw away the
 * only secret that could answer it. So M06's dual control had an unreachable second half from
 * every seeder in this directory, which is why the demo has never shown a completed destruction.
 * `stepUpActor` is that half.
 *
 * ## ⛔ WHAT THIS PART DELIBERATELY DOES NOT DO
 *
 * **It confirms ONE retention period and never a second.** A disposal batch may only name a
 * record category whose period `confirmedByLegalCounselAt` is set — and of the nine categories,
 * the template's own `legalBasis` text decides which may be confirmed here:
 *
 *   - `Quotation` (1 month) — «NO STATUTORY FLOOR IS DECIDED FOR THIS CATEGORY, so this one month
 *     is the office's own default rather than a minimum». An office's own default, confirmed by
 *     the office's own compliance officer, is the product working as designed.
 *   - `AuditLogEntry` (120 months) — «It needs a cited figure from Legal/Compliance/DPO before
 *     confirmedByLegalCounselAt can be set, and until it is set this row is INERT». ⛔ So this
 *     part does not touch it. Its own record forbids exactly the act that would have been
 *     convenient here.
 *   - the other seven carry `retentionPeriodMonths: null` — there is no figure to confirm, and
 *     ⛔ typing one is the thing the standing rule forbids outright. The owner's documents leave
 *     them blank pending advice and they stay blank.
 *
 * **And it never writes a hold against the category it disposes.** A legal hold stops a
 * nomination by design, so a part that held `Quotation` and then nominated it would seed its own
 * refusal — and report it as a failure of the api rather than of the seeder.
 */

/* ───────────────────────────── sales targets (her sentence «بدي فيه بيانات») ───────────────── */

/**
 * Three consecutive quarters, so `/sales-performance` opens on a BOOK rather than a single row.
 *
 * ⚠️ A SCREEN WITH ONE PERIOD CANNOT SHOW THE THING IT IS FOR. Performance against target is a
 * comparison over time; one quarter renders a number beside a number and no trend at all, which is
 * indistinguishable from a screen that cannot draw one.
 *
 * ⚠️ AND THE TARGETS RISE, because a target that never moves is not a target anybody set.
 */
const SALES_TARGET_PERIODS = [
  {
    periodLabel: 'الربع الثاني ٢٠٢٦',
    periodStart: '2026-04-01',
    periodEnd: '2026-06-30',
    salesTarget: 12,
    managerTarget: 4,
  },
  {
    periodLabel: 'الربع الثالث ٢٠٢٦',
    periodStart: '2026-07-01',
    periodEnd: '2026-09-30',
    salesTarget: 15,
    managerTarget: 5,
  },
  {
    periodLabel: 'الربع الرابع ٢٠٢٦',
    periodStart: '2026-10-01',
    periodEnd: '2026-12-31',
    salesTarget: 18,
    managerTarget: 6,
  },
] as const;

/**
 * One target per owner per quarter, set by the branch manager.
 *
 * ⚠️ THE MANAGER CARRIES A TARGET TOO, AND A SMALLER ONE. In an office this size the branch
 * manager sells as well as manages, and a performance screen with a single person on it reads as a
 * screen that only knows about one person. The second owner is also what shows the screen's
 * ORDERING doing anything at all.
 *
 * ⛔ `ownerUserId` AND `branchId` ARE EXCLUSIVE — `isExactlyOneScope` refuses a body carrying both
 * and a body carrying neither, so this sends the owner alone. A branch target is a different
 * question and is not invented here.
 */
export async function seedSalesTargets(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  const setter = actors.manager;
  if (!setter) {
    tally.errors.push(
      '[salesTarget] no manager actor — `sales-target.manage` is MANAGER and EXEC (measured), ' +
        'and EXECUTIVE_MANAGEMENT has no demo account',
    );
    return 0;
  }

  const owners = [actors.sales, actors.manager].filter(
    (actor): actor is NonNullable<typeof actor> => Boolean(actor),
  );
  if (owners.length === 0) return 0;

  /*
   * READ BEFORE WRITE — owner decision 197 ruling 5. The api refuses a duplicate
   * (owner, periodLabel) with a named conflict, so a blind second run would report a wall of
   * failures rather than duplicating anything; this makes the second run SILENT instead, which is
   * what «additive and safe to re-run» means.
   */
  const already = await rawPrisma.salesTarget.count({
    where: { organizationId: orgId },
  });
  if (already >= SALES_TARGET_PERIODS.length * owners.length) return 0;

  const existing = await rawPrisma.salesTarget.findMany({
    where: { organizationId: orgId },
    select: { ownerUserId: true, periodLabel: true },
  });
  const have = new Set(
    existing.map((row) => `${row.ownerUserId ?? ''}|${row.periodLabel}`),
  );

  let created = 0;
  for (const period of SALES_TARGET_PERIODS) {
    for (const owner of owners) {
      if (have.has(`${owner.id}|${period.periodLabel}`)) continue;
      const ok = await attempt(tally, 'salesTarget', () =>
        postAs(app, setter.token, '/sales-targets', {
          ownerUserId: owner.id,
          periodLabel: period.periodLabel,
          periodStart: period.periodStart,
          periodEnd: period.periodEnd,
          targetNewProspects:
            owner.id === actors.manager?.id
              ? period.managerTarget
              : period.salesTarget,
        }),
      );
      if (ok) created += 1;
    }
  }
  return created;
}

/* ───────────────────────── the legal-hold register (her «اقسام فاضية») ──────────────────────── */

/**
 * Three holds, in the three shapes the register actually takes.
 *
 * ⚠️ EACH ONE NAMES A REASON A HOLD EXISTS, NOT A PLACEHOLDER. A hold is the one record on this
 * screen that overrides a destruction already approved, so «hold 1 / hold 2 / hold 3» would be
 * worse than an empty section: it would teach a reader that the register carries nothing they need
 * to read.
 *
 * ⛔ AND NOT ONE OF THEM CITES AN ARTICLE OR NAMES A COURT CASE. A seeded legal basis is a legal
 * claim about a real instrument, and a fixture does not invent one — so these say what the office
 * is waiting FOR and never what entitles it to wait.
 */
const LEGAL_HOLDS = [
  {
    /* Scoped to a CUSTOMER — the shape the screen's own form offers first. */
    kind: 'customer' as const,
    scope: 'ملفُّ العميلِ ومستنداتُه المرتبطةُ بالمطالبة',
    reason:
      'نزاعٌ قضائيٌّ قائمٌ بشأنِ مطالبةٍ لهذا العميل، فلا يُتلَفُ أيُّ مستندٍ من ملفِّه حتى صدورِ حكمٍ نهائيّ',
  },
  {
    /* Scoped to a record CATEGORY in the schedule. */
    kind: 'category' as const,
    recordCategory: 'Invoice',
    scope: 'سجلُّ الفواتيرِ والإيصالاتِ للسنةِ الماليّةِ قيدَ التدقيق',
    reason:
      'تدقيقٌ ضريبيٌّ مفتوحٌ على السنةِ الماليّة، والمستنداتُ مطلوبةٌ للمراجعةِ حتى إغلاقِه',
  },
  {
    kind: 'category' as const,
    recordCategory: 'AuditLogEntry',
    scope: 'سجلُّ التدقيقِ الخاصُّ بعمليّاتِ المكتب',
    reason:
      'طلبُ تفتيشٍ من الجهةِ الرقابيّة، ويُحتفَظُ بالسجلِّ كما هو إلى حينِ إغلاقِ الطلب',
  },
] as const;

export async function seedLegalHolds(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  const dpo = actors.dpo;
  if (!dpo) {
    tally.errors.push(
      '[legalHold] no dpo actor — `legal-hold.manage` is DATA_PROTECTION_OFFICER alone ' +
        '(measured), so no other account on the list can write one',
    );
    return 0;
  }

  const already = await rawPrisma.legalHold.count({
    where: { organizationId: orgId },
  });
  if (already >= LEGAL_HOLDS.length) return 0;

  const items = await rawPrisma.retentionScheduleItem.findMany({
    where: { organizationId: orgId },
    select: { id: true, recordCategory: true },
  });
  const itemByCategory = new Map(
    items.map((item) => [item.recordCategory, item.id]),
  );
  /* One real customer for the first hold — a hold against nobody is a sentence, not a record. */
  const customer = await rawPrisma.customer.findFirst({
    where: { organizationId: orgId },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });

  let created = 0;
  for (let i = already; i < LEGAL_HOLDS.length; i += 1) {
    const hold = LEGAL_HOLDS[i];
    const target =
      hold.kind === 'customer'
        ? { customerId: customer?.id }
        : { retentionScheduleItemId: itemByCategory.get(hold.recordCategory) };
    /*
     * ⚠️ A hold whose target is missing is SKIPPED rather than written unscoped. «Every customer
     * file in the office» is a different and much larger assertion than «this customer's file»,
     * and silently widening one is the kind of demo row somebody later reads as a decision.
     */
    if (!Object.values(target).some(Boolean)) continue;
    const ok = await attempt(tally, 'legalHold', () =>
      postAs(app, dpo.token, '/legal-holds', {
        scope: hold.scope,
        reason: hold.reason,
        ...target,
      }),
    );
    if (ok) created += 1;
  }
  return created;
}

/* ──────────────────── and a FLOOR under `/claims`, because 0.4 is a coin ─────────────── */

/**
 * 🔴 `/claims` CAN BE EMPTY BY LUCK, AND THE OWNER ASKED FOR SCREENS THAT ARE NOT.
 *
 * `runFullPipeline` raises a claim on each issued policy with probability **0.4**, which is
 * right for a demo that must show open and settled files in realistic proportion — and it means
 * an office with two policies has a **36% chance of showing an empty claims screen**. Measured
 * on her database on 2026-12-17: `claim` **7 / 0** — office B had none, and its own cause was
 * the stranded chain rather than the draw.
 *
 * ⟶ A FLOOR, not a replacement: if the office has no claim at all after the pipeline has run,
 *   ONE is raised on an issued policy. ⛔ The 0.4 draw is untouched, because the proportion is
 *   what makes the dashboards honest.
 *
 * ⚠️ AND IT READS THE COUNT FIRST, so a second run writes nothing — the same contract every
 * other seeder in this file keeps.
 */
export async function ensureOneClaim(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  const already = await rawPrisma.claim.count({
    where: { organizationId: orgId },
  });
  if (already > 0) return 0;

  /*
   * ⚠️ AN ISSUED POLICY, AND ITS OWN INCEPTION. `maybeClaimPolicy` draws the loss date from the
   * inception — the adjuster-progress-dates fix — so passing a guess would let a loss predate
   * the cover it is claimed against.
   */
  /*
   * ⚠️ `status` AND `inceptionDate`, NOT an `issuanceComplete` flag — that column is on the
   * ISSUANCE record, not on the policy, and `tsc` is what said so. A policy with no inception
   * date cannot carry a loss date derived from it, so it is excluded here rather than
   * defaulted: a guessed inception is a loss that may predate its own cover.
   */
  const policy = await rawPrisma.policy.findFirst({
    where: {
      organizationId: orgId,
      status: { in: ['ISSUED', 'VERIFIED', 'DELIVERED', 'ACTIVE'] },
      inceptionDate: { not: null },
    },
    select: { id: true, inceptionDate: true, insuranceLine: true },
    orderBy: { createdAt: 'asc' },
  });
  if (!policy || !policy.inceptionDate) {
    tally.errors.push(
      '[claim] this office has no issued policy, so no claim can be raised against one. ' +
        '⛔ Not written around: a claim with no policy is the row the API refuses by design',
    );
    return 0;
  }

  const inceptionDaysAgo = Math.max(
    2,
    Math.round((Date.now() - policy.inceptionDate.getTime()) / 86_400_000),
  );
  const claim = await maybeClaimPolicy(
    app,
    actors,
    policy.id,
    inceptionDaysAgo,
    policy.insuranceLine,
    tally,
  );
  return claim ? 1 : 0;
}

/* ──────────────────── a FIFTH table no seeder had ever written (message 75) ─────────────── */

/**
 * 🔴 `/feedback` WAS EMPTY IN BOTH OFFICES, AND NOTHING SAID SO.
 *
 * Measured on her database on 2026-12-17, per office: `customerFeedback` **0 / 0**. The screen
 * is built, its route is built, `feedback.log` is granted — and no seeder had ever POSTed one,
 * which is the same shape part F opened with for `salesTarget`, `legalHold` and `disposalBatch`.
 *
 * ⚠️ IT WAS FOUND BY COUNTING, NOT BY LOOKING. A capture of `/feedback` shows an empty list and
 * an empty list is a legitimate state, so the picture could not tell «nothing has happened yet»
 * from «no seeder writes this». ⟶ The owner's own instruction is the test: «I would like these
 * screens to be populated with data so I can see how they look».
 *
 * ## ⚠️ THREE CONTEXTS AND THREE SHAPES, DELIBERATELY
 *
 * `FEEDBACK_CONTEXTS` is a closed set of three and the screen filters on it, so three rows all
 * reading `post_issuance` would demonstrate nothing the filter does. And the SHAPES differ:
 *
 *   · a high score WITH words           — the ordinary good case
 *   · a low score WITH words            — the one a retention officer acts on
 *   · a score with NO comment at all    — ⚠️ `comments` is optional, and a screen that only ever
 *                                         meets filled rows hides what the cell does when empty
 *
 * ⛔ AND THE WORDS ARE THE OFFICE'S, NOT A TRANSLATION. They are what a Jordanian broker's
 * customer would actually write, and they carry ⛔/⚠️ nowhere near them —
 * `check:seeded-arabic-markers` holds that at budget zero.
 */
const FEEDBACK_ROWS = [
  {
    context: 'post_issuance',
    score: 5,
    comments: 'وصلتني الوثيقة بسرعة والشرح كان واضحاً.',
  },
  {
    context: 'post_claim',
    score: 2,
    comments: 'المطالبة تأخرت أكثر مما توقّعت، وتابعت بنفسي مرّتين.',
  },
  /* ⚠️ NO `comments` — the optional column, so the screen is seen with the cell empty. */
  { context: 'post_renewal', score: 4 },
] as const;

export async function seedCustomerFeedback(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<number> {
  const sales = actors.sales;
  if (!sales) {
    tally.errors.push(
      '[customerFeedback] no sales actor — `feedback.log` is the sales relationship ' +
        "officer's (measured against the seeded grid), so no other account can write one",
    );
    return 0;
  }

  const already = await rawPrisma.customerFeedback.count({
    where: { organizationId: orgId },
  });
  if (already >= FEEDBACK_ROWS.length) return 0;

  /*
   * ⚠️ REAL CUSTOMERS, ONE PER ROW WHERE THERE ARE ENOUGH. Feedback about the same customer
   * three times reads as one unhappy file rather than as three survey responses, and the
   * screen's customer filter would then have nothing to tell apart.
   */
  const customers = await rawPrisma.customer.findMany({
    where: { organizationId: orgId },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: FEEDBACK_ROWS.length,
  });
  if (customers.length === 0) {
    tally.errors.push(
      '[customerFeedback] this office has no customer, and feedback about nobody is a row ' +
        'with no subject',
    );
    return 0;
  }

  let created = 0;
  for (let i = already; i < FEEDBACK_ROWS.length; i += 1) {
    const row = FEEDBACK_ROWS[i];
    const customer = customers[i % customers.length];
    const ok = await attempt(tally, 'customerFeedback', () =>
      postAs(app, sales.token, '/feedback', {
        customerId: customer.id,
        context: row.context,
        score: row.score,
        ...('comments' in row ? { comments: row.comments } : {}),
      }),
    );
    if (ok) created += 1;
  }
  return created;
}

/* ──────────────────── the destruction chain, in every state (her «اقسام فاضية») ─────────────── */

/**
 * How far each batch is carried. ⚠️ FOUR BATCHES AND FOUR DEPTHS, which is the only way the screen
 * can show what the chain IS: a section holding four rows all reading `NOMINATED` demonstrates
 * nothing about dual control, and one row reading `CLOSED` hides every state a reader has to
 * recognise in order to act.
 */
const DISPOSAL_DEPTHS = [
  'NOMINATED',
  'MANAGER_APPROVED',
  'DPO_APPROVED',
  'CLOSED',
] as const;

/** ⛔ From `DISPOSAL_METHODS` — a method the api does not know is refused by name. */
const DISPOSAL_METHOD = 'certified_secure_wipe_nist_800_88';

export interface DisposalChainResult {
  nominated: number;
  managerApproved: number;
  dpoApproved: number;
  executed: number;
  closed: number;
  /** The one period this part confirmed, or null if it was already confirmed or is not there. */
  confirmedCategory: string | null;
}

export async function seedDisposalBatches(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  tally: Tally,
): Promise<DisposalChainResult> {
  const out: DisposalChainResult = {
    nominated: 0,
    managerApproved: 0,
    dpoApproved: 0,
    executed: 0,
    closed: 0,
    confirmedCategory: null,
  };

  const manager = actors.manager;
  const dpo = actors.dpo;
  const confirmer = actors.compliance ?? actors.dpo;
  if (!manager || !dpo || !confirmer) {
    tally.errors.push(
      '[disposalBatch] M06 destruction is ALWAYS dual control — the manager nominates ' +
        '(`retention.dispose.nominate`) and the DPO approves (`retention.dispose.approve`), ' +
        'measured. Both accounts are required and one is absent',
    );
    return out;
  }

  const already = await rawPrisma.disposalBatch.count({
    where: { organizationId: orgId },
  });
  if (already >= DISPOSAL_DEPTHS.length) return out;

  /*
   * THE ONE CONFIRMATION — see this file's header for why it is `Quotation` and why it is not any
   * of the other eight. Read first: a row already confirmed is left exactly as it is, which also
   * means a period the OWNER confirmed herself is never re-stamped with a demo actor's name.
   */
  const quotationItem = await rawPrisma.retentionScheduleItem.findFirst({
    where: { organizationId: orgId, recordCategory: 'Quotation' },
    select: { id: true, confirmedByLegalCounselAt: true, recordCategory: true },
  });
  if (quotationItem && quotationItem.confirmedByLegalCounselAt === null) {
    const confirmed = await attempt(tally, 'retentionPeriodConfirmed', () =>
      postAs(
        app,
        confirmer.token,
        `/retention-schedule/${quotationItem.id}/confirm`,
        {},
      ),
    );
    if (confirmed) out.confirmedCategory = quotationItem.recordCategory;
  }

  /*
   * ⚠️ THE BATCH NAMES A CATEGORY ONLY IF ONE IS CONFIRMED. `retentionScheduleItemId` is optional
   * on the nomination, and an unconfirmed item is refused by name — so an office where nobody has
   * confirmed anything still gets its chain, with the category column honestly empty, rather than
   * four refusals.
   */
  const confirmedItem = await rawPrisma.retentionScheduleItem.findFirst({
    where: {
      organizationId: orgId,
      confirmedByLegalCounselAt: { not: null },
      legalHolds: { none: { releasedAt: null } },
    },
    select: { id: true },
  });

  /*
   * ONE STEP-UP FOR THE WHOLE RUN. `StepUpGuard` reads session freshness rather than per-call
   * proof, so re-proving the password before every approval would be six round trips to answer one
   * question. ⚠️ It is attempted BEFORE the first nomination: a chain that nominates four batches
   * and then discovers it cannot approve any of them leaves the screen in the one state this step
   * exists to avoid.
   */
  const steppedUp = await attempt(tally, 'dpoStepUp', () =>
    stepUpActor(app, dpo),
  );
  if (steppedUp === undefined) {
    tally.errors.push(
      '[disposalBatch] the DPO could not step up, so only the nomination half can be written. ' +
        '`POST /disposal-batches/:id/dpo-approve` carries @RequireStepUp()',
    );
  }

  for (let i = already; i < DISPOSAL_DEPTHS.length; i += 1) {
    const depth = DISPOSAL_DEPTHS[i];
    const batch = await attempt(tally, 'disposalBatch', () =>
      postAs<{ id: string }>(app, manager.token, '/disposal-batches', {
        retentionScheduleItemId: confirmedItem?.id,
      }),
    );
    if (!batch) continue;
    out.nominated += 1;
    if (depth === 'NOMINATED') continue;

    const managerApproved = await attempt(tally, 'disposalManagerApprove', () =>
      postAs(
        app,
        manager.token,
        `/disposal-batches/${batch.id}/manager-approve`,
        /* ⚠️ The reason, where this office has declared one person may do both halves — see
           `setCombinedDutyReason`. `{}` everywhere else, which is offices A and B. */
        { ...combinedDuty() },
      ),
    );
    if (!managerApproved) continue;
    out.managerApproved += 1;
    if (depth === 'MANAGER_APPROVED' || steppedUp === undefined) continue;

    const dpoApproved = await attempt(tally, 'disposalDpoApprove', () =>
      postAs(app, dpo.token, `/disposal-batches/${batch.id}/dpo-approve`, {
        ...combinedDuty(),
      }),
    );
    if (!dpoApproved) continue;
    out.dpoApproved += 1;
    if (depth === 'DPO_APPROVED') continue;

    /*
     * THE LAST BATCH RUNS TO THE END, and the end is three acts rather than one: destruction is
     * RECORDED with its method, a Certificate of Destruction is issued, and only then may the batch
     * be closed — `DISPOSAL_CLOSURE_NEEDS_A_CERTIFICATE` refuses the short cut by name. M06 says
     * destruction «ALWAYS produces a Certificate of Destruction», so a demo that closed without one
     * would show a chain the product does not allow.
     */
    const executed = await attempt(tally, 'disposalExecute', () =>
      postAs(app, dpo.token, `/disposal-batches/${batch.id}/execute`, {
        method: DISPOSAL_METHOD,
      }),
    );
    if (!executed) continue;
    out.executed += 1;

    const certificate = await attempt(tally, 'disposalCertificate', () =>
      postAs(app, dpo.token, `/disposal-batches/${batch.id}/certificate`, {}),
    );
    if (!certificate) continue;

    const closed = await attempt(tally, 'disposalClose', () =>
      postAs(app, dpo.token, `/disposal-batches/${batch.id}/close`, {}),
    );
    if (closed) out.closed += 1;
  }

  return out;
}

/* ────────────── the office whose chain was stranded, not halted (her ruling 3) ──────────────── */

/**
 * Drive every opportunity that is stuck at `NEEDS_CONFIRMED` through to an issued policy.
 *
 * 🔴 HALF THE DEMO HAD NO POLICY, NO INVOICE AND NO CLAIM AT ALL. Measured on the owner's own
 * database on 2026-12-16, the two offices are identical up to the programme and then diverge
 * completely:
 *
 *                      office A                                office B
 *   insuranceProgram   22 FINALIZED                            22 FINALIZED
 *   opportunity        16 PLACEMENT · 2 RFQ_ISSUED · 2 NEEDS    20 NEEDS_CONFIRMED
 *   RFQ · quotation · policy · invoice · claim
 *                      18 · 57 · 16 · 10 · 7                   0 · 0 · 0 · 0 · 0
 *
 * ⟶ So five of her «this screen needs data» sentences are true of office B for ONE reason, and it
 * is not that those screens were never seeded: `/renewal-cases`, the remitted column on
 * `/invoices`, `/bank-reconciliation` and the claims screens all read rows that hang off a POLICY,
 * and office B has none to hang them on.
 *
 * ⚠️ AND IT IS STRANDED RATHER THAN HALTED, WHICH IS THE WHOLE FINDING. `demo-chain-plan.ts`
 * halts chains ON PURPOSE so every stage has an example — and a halted chain is recorded, counted
 * and reported. These twenty are not in that plan. `carryForwardOneOffice` resumes from a needs
 * assessment at `REVIEWED`, and BOTH offices now hold 24 at `APPROVED`, so the resume point has
 * moved past them: ⛔ re-running the top-up gives office B nothing, however many times it is run.
 *
 * ⛔ AND NOTHING IS RE-CREATED. `runFullPipeline`'s `resumeOpportunity` skips the risk profile,
 * the assessment, the programme and the opportunity — all four exist — and starts at the quote
 * request, which is the first step that never happened.
 */
export async function resumeStrandedOpportunities(
  app: INestApplication<App>,
  actors: Actors,
  orgId: string,
  orgSlug: string,
  insurers: OrgInsurer[],
  tally: Tally,
): Promise<{ stranded: number; issued: number }> {
  /*
   * READ FIRST, and the read IS the guard: an office whose chain already ran has no opportunity at
   * `NEEDS_CONFIRMED` beyond the ones the halt plan put there, so this writes nothing on a second
   * run. ⚠️ `insuranceProgramId` must be present — an opportunity with no programme has no
   * designed lines, and a quote request for lines nobody designed is the one thing this must not
   * send.
   */
  const stranded = await rawPrisma.opportunity.findMany({
    where: {
      organizationId: orgId,
      status: 'NEEDS_CONFIRMED',
      insuranceProgramId: { not: null },
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      insuranceProgram: {
        select: {
          lines: { select: { insuranceLine: true } },
          riskProfile: {
            select: { customer: { select: { id: true, legalName: true } } },
          },
        },
      },
    },
  });

  /*
   * ⛔ THE HALT PLAN'S OWN CHAINS ARE LEFT ALONE. `HALTED_CHAINS_PER_OFFICE` puts a deliberate
   * number of chains at `opportunityNeedsConfirmed`, and finishing those would destroy the one
   * example of that stage — the state a reader has to be able to recognise. ⟶ The newest N are
   * kept, because the halt plan runs AFTER the full chains in `carryForwardOneOffice`.
   */
  const keep = HALTED_CHAINS_PER_OFFICE.opportunityNeedsConfirmed;
  const toResume = stranded.slice(0, Math.max(0, stranded.length - keep));
  if (toResume.length === 0) {
    return { stranded: stranded.length, issued: 0 };
  }

  let issued = 0;
  for (const row of toResume) {
    const customer = row.insuranceProgram?.riskProfile?.customer;
    const lines = (row.insuranceProgram?.lines ?? []).map(
      (line) => line.insuranceLine,
    );
    if (!customer || lines.length === 0) {
      /* Named rather than stepped over — an opportunity with no customer or no designed line is a
         data fault worth seeing, which is the reading `carryForwardOneOffice` already takes. */
      tally.errors.push(
        `[strandedOpportunity] ${row.id} has no customer or no designed line through its programme`,
      );
      continue;
    }
    const result = await runFullPipeline(
      app,
      actors,
      orgSlug,
      insurers,
      customer.id,
      tally,
      undefined,
      customer.legalName,
      { resumeOpportunity: { opportunityId: row.id, designedLines: lines } },
    );
    if (result && !('halted' in result)) issued += 1;
  }
  return { stranded: stranded.length, issued };
}
