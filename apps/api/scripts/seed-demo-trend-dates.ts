import { prisma as rawPrisma } from '@ibms/db';

/**
 * 🔴 TWELVE MONTHS OF VARIED DATA — MESSAGE 77 PART 3, ROW 43, AND WALK FINDING M5.
 *
 * What the coordinator read on the claims board: *«كل المطالبات في شريحة «٠–٣٠ يوماً» والثلاث
 * الباقية صفر، والدائرة 100%. بيانات التجربة مسطّحة»* — every claim in the 0–30 day bucket, the
 * other three empty, the donut at 100%. And her verdict on the boards as a whole: *«لا اتجاه زمني
 * في أيّ لوحة … وبيانات مسطّحة»*.
 *
 * ## ⚠️ AND THE DATA IS NOT AS FLAT AS IT LOOKS — MEASURED BEFORE ANYTHING WAS WRITTEN
 *
 * On the walk database, built from nothing and seeded:
 *
 *     Policy.inceptionDate    2026-01 → 2026-10    EIGHT distinct months
 *     Claim.lossDate          2026-05 → 2026-12    SIX distinct months
 *     Invoice.dueDate         2026-12 → 2027-01    two
 *     Receipt.receivedAt      2026-12              ONE
 *     Opportunity.createdAt   2026-12              ONE
 *     Invoice.createdAt       2026-12              ONE
 *     Claim.createdAt         2026-12              ONE
 *
 * ⟶ The DOMAIN dates the seeder sets deliberately already spread. What is flat is every
 *   `createdAt`, because the demo drives the real HTTP api and a row's `createdAt` is a database
 *   default — it is the moment the seeder ran, which is one afternoon.
 *
 * ⟶ AND THAT IS WHY THE CLAIMS AGEING IS ONE BAR. An ageing chart asks «how long has this been
 *   open», which is `now - createdAt`; every claim is hours old, so every claim is in the first
 *   bucket — even though its LOSS happened across six months.
 *
 * ## ⛔ WHAT THIS DOES NOT TOUCH, AND THE SEEDER'S OWN RULE THAT SAYS SO
 *
 * `seed-demo-topup.script.ts` argues this exact question about the invoice ageing and reaches the
 * right answer, which stands:
 *
 *   > *«`invoice.service.ts` refuses a due date in the past … ⛔ And `rawPrisma` is not used to
 *   > backdate one: that is writing around a guard, and the guard is a business rule about raising
 *   > an invoice.»*
 *
 * ⟶ SO NO GUARDED BUSINESS DATE MOVES HERE. ⛔ Not `Invoice.dueDate`, ⛔ not `Policy.inceptionDate`
 *   or its expiry, ⛔ not `Claim.lossDate`, ⛔ not a status, an amount or a workflow stamp. The
 *   overdue ageing buckets stay empty and the top-up keeps reporting that they do.
 *
 * ⚠️ WHAT MOVES IS `createdAt` AND ITS TWO SIBLINGS — bookkeeping timestamps with a database
 * default and no api guard over them. Moving one is not writing around a rule; it is the
 * difference between a demo office that opened this afternoon and one that has been trading for a
 * year, which is owner decision 195 ruling 3's «كأن موظفين حقيقيين يعملون».
 *
 * ## ⛔ AND EVERY NEW DATE IS DERIVED, NEVER DRAWN AT RANDOM
 *
 * A claim created before the loss it is about is nonsense, and a chart built on nonsense is worse
 * than a flat one. ⟶ Each date hangs off a date that already spreads and keeps the order the
 * business requires:
 *
 *     Opportunity.createdAt  ←  its policy's inception, 30–60 days BEFORE
 *     Invoice.createdAt      ←  its policy's inception (an invoice is raised when cover starts)
 *     Claim.createdAt        ←  its own lossDate, 0–6 days AFTER (a loss is notified after it)
 *     Receipt.receivedAt     ←  its invoice's createdAt, 1–45 days after, never after now
 *     Remittance.remittedAt  ←  its receipt, 1–15 days after, never after now
 *
 * ## ⚠️ IDEMPOTENT BY COMPARISON, NOT BY A FLAG
 *
 * The top-up runs again and again. Each row is moved only when its `createdAt` is LATER than the
 * date derived for it — which is true exactly once, on a row the seeder has just made. ⛔ A
 * «backdated» boolean column would be a second home for a fact the dates already carry.
 */

/** A deterministic offset in days, so two runs of this produce the same database. */
function spread(seed: string, min: number, max: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return min + (hash % (max - min + 1));
}

const DAY_MS = 24 * 60 * 60 * 1000;

function shift(from: Date, days: number): Date {
  return new Date(from.getTime() + days * DAY_MS);
}

/** Never into the future: a row created tomorrow is a worse lie than a row created today. */
function noLaterThanNow(when: Date, now: Date): Date {
  return when.getTime() > now.getTime() ? now : when;
}

export interface TrendDateReach {
  opportunities: number;
  invoices: number;
  claims: number;
  receipts: number;
  remittances: number;
  monthsCovered: number;
}

/**
 * Spread this office's bookkeeping timestamps across the year its own records already describe.
 *
 * Returns what moved, so the run's own output can say it — the halted-chain lesson: a seeder whose
 * output nobody checks is indistinguishable from one that never ran.
 */
export async function spreadTrendDates(
  organizationId: string,
  now: Date = new Date(),
): Promise<TrendDateReach> {
  const reach: TrendDateReach = {
    opportunities: 0,
    invoices: 0,
    claims: 0,
    receipts: 0,
    remittances: 0,
    monthsCovered: 0,
  };

  /* ---- 1. opportunities, from the policy their chain produced ------------------------------ */
  const policies = await rawPrisma.policy.findMany({
    where: { organizationId },
    select: {
      id: true,
      inceptionDate: true,
      opportunityId: true,
      createdAt: true,
    },
  });

  for (const policy of policies) {
    /* ⚠️ BOTH ARE NULLABLE AND `tsc` SAID SO. A policy with no inception date has no date for its
       opportunity to precede, and one with no opportunity is a direct placement — neither is an
       error and ⛔ neither gets a guessed date. */
    if (!policy.opportunityId || !policy.inceptionDate) continue;
    const want = shift(
      policy.inceptionDate,
      -spread(`opp:${policy.opportunityId}`, 30, 60),
    );
    const moved = await rawPrisma.opportunity.updateMany({
      /* ⚠️ THE CONDITION IS THE IDEMPOTENCE. A second run finds `createdAt` already at `want` or
         earlier and moves nothing, which is also what makes the count honest. */
      where: { id: policy.opportunityId, createdAt: { gt: want } },
      data: { createdAt: want },
    });
    reach.opportunities += moved.count;
  }

  /* ---- 2. invoices, from the policy they bill ---------------------------------------------- */
  const invoices = await rawPrisma.invoice.findMany({
    where: { organizationId },
    select: { id: true, policyId: true, createdAt: true },
  });
  const inceptionByPolicy = new Map(
    policies
      .filter((p): p is typeof p & { inceptionDate: Date } =>
        Boolean(p.inceptionDate),
      )
      .map((p) => [p.id, p.inceptionDate]),
  );

  for (const invoice of invoices) {
    /* ⚠️ `Invoice.policyId` IS NULLABLE TOO — an invoice may be raised against no policy. It keeps
       the date it has rather than borrowing one. */
    if (!invoice.policyId) continue;
    const inception = inceptionByPolicy.get(invoice.policyId);
    if (!inception) continue;
    const want = noLaterThanNow(
      shift(inception, spread(`inv:${invoice.id}`, 0, 5)),
      now,
    );
    const moved = await rawPrisma.invoice.updateMany({
      where: { id: invoice.id, createdAt: { gt: want } },
      data: { createdAt: want },
    });
    reach.invoices += moved.count;
  }

  /* ---- 3. claims, from their own loss date ------------------------------------------------- */
  const claims = await rawPrisma.claim.findMany({
    where: { organizationId },
    select: { id: true, lossDate: true, createdAt: true },
  });

  for (const claim of claims) {
    const want = noLaterThanNow(
      shift(claim.lossDate, spread(`clm:${claim.id}`, 0, 6)),
      now,
    );
    const moved = await rawPrisma.claim.updateMany({
      where: { id: claim.id, createdAt: { gt: want } },
      data: { createdAt: want },
    });
    reach.claims += moved.count;
  }

  /* ---- 4. receipts, from the invoice they settle ------------------------------------------- */
  const receipts = await rawPrisma.receipt.findMany({
    where: { organizationId },
    select: { id: true, invoiceId: true, receivedAt: true },
  });
  const invoiceCreatedAt = new Map(
    (
      await rawPrisma.invoice.findMany({
        where: { organizationId },
        select: { id: true, createdAt: true },
      })
    ).map((i) => [i.id, i.createdAt]),
  );

  for (const receipt of receipts) {
    const raised = invoiceCreatedAt.get(receipt.invoiceId);
    if (!raised) continue;
    const want = noLaterThanNow(
      shift(raised, spread(`rcp:${receipt.id}`, 1, 45)),
      now,
    );
    const moved = await rawPrisma.receipt.updateMany({
      where: { id: receipt.id, receivedAt: { gt: want } },
      data: { receivedAt: want },
    });
    reach.receipts += moved.count;
  }

  /* ---- 5. remittances, from the receipt they forward --------------------------------------- */
  const remittances = await rawPrisma.remittance.findMany({
    where: { organizationId },
    select: { id: true, receiptId: true, remittedAt: true },
  });
  const receivedAt = new Map(
    (
      await rawPrisma.receipt.findMany({
        where: { organizationId },
        select: { id: true, receivedAt: true },
      })
    ).map((r) => [r.id, r.receivedAt]),
  );

  for (const remittance of remittances) {
    const collected = receivedAt.get(remittance.receiptId);
    if (!collected) continue;
    const want = noLaterThanNow(
      shift(collected, spread(`rem:${remittance.id}`, 1, 15)),
      now,
    );
    const moved = await rawPrisma.remittance.updateMany({
      where: { id: remittance.id, remittedAt: { gt: want } },
      data: { remittedAt: want },
    });
    reach.remittances += moved.count;
  }

  /*
   * ⚠️ AND THE REACH IS MEASURED RATHER THAN ASSUMED. «Twelve months of varied data» is a claim
   * about the RESULT, so the result is counted: how many distinct months this office's claims now
   * fall in. ⛔ A count of rows moved would say the pass ran, not that it worked.
   */
  /*
   * ⚠️ THE COLUMN IS CAST, NOT THE PARAMETER — the SECOND time I made this exact mistake in one
   * session. Prisma binds the value, so a cast written on it lands on the wrong side of the
   * comparison and Postgres answers «operator does not exist: text = uuid».
   *
   * ⚠️ AND THE NOTE SITS HERE RATHER THAN INSIDE THE TEMPLATE, which is the SECOND mistake: a
   * backtick inside a tagged template literal CLOSES it, so the comment turned the query into a
   * syntax error and vitest reported «no tests» rather than a failing one.
   */
  const months = await rawPrisma.$queryRaw<{ n: bigint }[]>`
    SELECT COUNT(DISTINCT to_char("createdAt", 'YYYY-MM'))::bigint AS n
    FROM "Claim" WHERE "organizationId"::text = ${organizationId}
  `;
  reach.monthsCovered = Number(months[0]?.n ?? 0);

  return reach;
}
