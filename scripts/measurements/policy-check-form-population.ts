/**
 * CAN THE POLICY-CHECK FORM BE A PREFILLED TABLE ON REAL ROWS? — message 60 §1.
 *
 * ## Why this measurement exists
 *
 * The owner's instruction is a structured table, "one row per item the check compares (read the
 * input type), **prefilled from the accepted quotation**". Two halves of that are claims about
 * data, not about a screen, and both decide whether the table is a chooser or a decoration:
 *
 *   1. ARE THERE ROWS AT ALL? The row set is the keys the check compares. If the issued coverage
 *      schedule carries no `limits` / `sumsInsured` keys, a table rendered from them is an empty
 *      box and the officer has nothing to edit — strictly worse than the textarea it replaced.
 *
 *   2. IS THERE ANYTHING TO PREFILL WITH? The accepted quotation is reached from the policy through
 *      `Opportunity -> Recommendation -> recommendedQuotation`. A policy whose chain is incomplete,
 *      or whose quotation carries no `limits`, can be prefilled with nothing.
 *
 * ## The structural finding this script exists to keep honest
 *
 * `Quotation` carries `limits` and NOTHING ELSE of the four dimensions the check compares. Measured
 * over `schema.prisma`: `sumsInsured`, `namedPerils` and `extensions` occur on `PolicySchedule` and
 * on no other model in the database. So "prefilled from the accepted quotation" can fill ONE of the
 * four dimensions by right, and the other three have no source anywhere — not a screen decision, a
 * schema fact. This script ASSERTS that rather than restating it, so the day a column is added the
 * warning fires and whoever added it is told the prefill can now go wider.
 *
 * ## What it refuses to pretend
 *
 * IT REPORTS ITS OWN VACUOUS HALVES LOUDLY. Zero checkable policies makes every ratio below
 *   undefined, and a run over none must not read as a pass. Same where every policy's quotation
 *   carries limits: the NO-PREFILL branch of the form is then unmeasured here and it says so — the
 *   message-54 7 lesson applied before it has to be learned again.
 *
 *     npx dotenv -e .env      -- npx tsx scripts/measurements/policy-check-form-population.ts
 *     npx dotenv -e .env.test -- npx tsx scripts/measurements/policy-check-form-population.ts
 */
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@ibms/db';

/** The statuses `PolicyCheckingBlock` renders for — its own `CHECKABLE_STATES`. */
const CHECKABLE = ['ISSUED', 'DISCREPANCY', 'CHECKING_IN_PROGRESS'] as const;

const COVERAGE_COLUMNS = ['limits', 'sumsInsured', 'namedPerils', 'extensions'];

/**
 * Proves the prefill ceiling from the schema rather than asserting it in prose. `limits` on TWO
 * models (the quotation and the schedule) is what makes it the one prefillable dimension; the other
 * three on the schedule alone is what caps the prefill at one quarter of the form.
 */
function reportPrefillCeiling(): void {
  const schema = readFileSync('packages/db/prisma/schema.prisma', 'utf8');
  const lines = schema.split('\n');

  const ownersOf = (column: string): string[] => {
    const owners: string[] = [];
    let model = '(outside any model)';
    const declares = new RegExp('^\\s+' + column + '\\s+\\S');
    for (const line of lines) {
      const header = /^model\s+(\w+)\s/.exec(line);
      if (header) model = header[1];
      if (declares.test(line)) owners.push(model);
    }
    return owners;
  };

  console.log('--- THE PREFILL CEILING, READ OUT OF schema.prisma ---');
  const owners: Record<string, string[]> = {};
  for (const column of COVERAGE_COLUMNS) {
    owners[column] = ownersOf(column);
    const where = owners[column].join(', ') || '(NOWHERE)';
    console.log('  ' + column.padEnd(12) + ' lives on: ' + where);
  }

  if (!owners.limits.includes('Quotation')) {
    throw new Error(
      'Quotation no longer carries `limits`. The prefill this script measures cannot work at all; ' +
        'fix the form before trusting this run.',
    );
  }
  for (const column of ['sumsInsured', 'namedPerils', 'extensions']) {
    if (owners[column].includes('Quotation')) {
      console.log(
        '  WARNING: Quotation NOW CARRIES `' +
          column +
          '` - the prefill can go wider than one dimension. Widen `acceptedCoverage` on the policy ' +
          'payload and delete this warning.',
      );
    }
  }
  console.log('');
}

function keysOf(value: unknown): string[] {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.keys(value as Record<string, unknown>)
    : [];
}

async function main(): Promise<void> {
  reportPrefillCeiling();

  const prisma = new PrismaClient();
  try {
    const policies = await prisma.policy.findMany({
      where: { status: { in: [...CHECKABLE] }, discardedAt: null },
      select: {
        id: true,
        policyNumber: true,
        opportunityId: true,
        status: true,
        schedules: {
          where: { effectiveTo: null },
          select: {
            limits: true,
            sumsInsured: true,
            namedPerils: true,
            extensions: true,
          },
        },
      },
    });

    const total = policies.length;
    if (total === 0) {
      console.log(
        'WARNING: ZERO checkable policies on this database (none ISSUED / DISCREPANCY / ' +
          'CHECKING_IN_PROGRESS). Every figure below would be undefined, so this run measures ' +
          'NOTHING about the form - it is NOT a pass. Seed an issued policy and re-run.',
      );
      return;
    }

    let withOpenSchedule = 0;
    let withAnyRow = 0;
    let rowTotal = 0;
    let rowMin = Number.POSITIVE_INFINITY;
    let rowMax = 0;
    let prefillable = 0;
    let prefilledKeysTotal = 0;
    let chainMissing = 0;
    let quotationNoLimits = 0;

    for (const policy of policies) {
      const schedule = policy.schedules[0] ?? null;
      if (!schedule) continue;
      withOpenSchedule += 1;

      const limitKeys = keysOf(schedule.limits);
      const sumKeys = keysOf(schedule.sumsInsured);
      const rows =
        limitKeys.length +
        sumKeys.length +
        schedule.namedPerils.length +
        schedule.extensions.length;
      rowTotal += rows;
      rowMin = Math.min(rowMin, rows);
      rowMax = Math.max(rowMax, rows);
      if (rows > 0) withAnyRow += 1;

      // The prefill chain, exactly as the server walks it: the LIVE recommendation that was
      // actually sent to the client, and the quotation it named.
      const recommendation = await prisma.recommendation.findFirst({
        where: {
          opportunityId: policy.opportunityId,
          discardedAt: null,
          sentToClientAt: { not: null },
        },
        select: { recommendedQuotation: { select: { limits: true } } },
      });
      if (!recommendation) {
        chainMissing += 1;
        continue;
      }
      const quoted = keysOf(recommendation.recommendedQuotation.limits);
      if (quoted.length === 0) {
        quotationNoLimits += 1;
        continue;
      }
      prefillable += 1;
      // Only a key the ISSUED schedule also carries becomes a PREFILLED row. A quoted key the
      // policy does not mention still gets a row (the check compares the UNION of both sides), but
      // it is the intersection that measures how much typing the prefill actually removes.
      prefilledKeysTotal += quoted.filter((key) => limitKeys.includes(key)).length;
    }

    console.log('--- CHECKABLE POLICIES ON THIS DATABASE: ' + total + ' ---');
    console.log(
      '  with an open coverage schedule : ' + withOpenSchedule + ' of ' + total,
    );
    console.log(
      '  with AT LEAST ONE table row    : ' + withAnyRow + ' of ' + withOpenSchedule,
    );
    if (withOpenSchedule > 0) {
      const min = rowMin === Number.POSITIVE_INFINITY ? 0 : rowMin;
      console.log(
        '  rows per policy                : min ' +
          min +
          ', max ' +
          rowMax +
          ', mean ' +
          (rowTotal / withOpenSchedule).toFixed(1),
      );
    }
    console.log('');
    console.log('--- THE PREFILL, WALKED AS THE SERVER WALKS IT ---');
    console.log(
      '  accepted quotation has limits  : ' + prefillable + ' of ' + withOpenSchedule,
    );
    console.log('  no sent live recommendation    : ' + chainMissing);
    console.log('  quotation carries no limits    : ' + quotationNoLimits);
    console.log('  prefilled rows (quoted+issued) : ' + prefilledKeysTotal);
    console.log('');

    if (withAnyRow === 0) {
      console.log(
        'WARNING: NOT ONE checkable policy carries a single comparable item. A table rendered from ' +
          'the issued schedule would be an EMPTY BOX on every row of this database - the form would ' +
          'be worse than the textarea. This is a BLOCKING finding, not a passing run.',
      );
    }
    if (prefillable === 0) {
      console.log(
        'WARNING: NOTHING on this database can be prefilled from an accepted quotation. The ' +
          'PREFILLED branch of the form is UNMEASURED here, so this run says nothing about it.',
      );
    }
    if (prefillable === withOpenSchedule && withOpenSchedule > 0) {
      console.log(
        'WARNING: EVERY policy here can be prefilled, so the EMPTY-PREFILL branch (a policy placed ' +
          'without a sent recommendation, or a quotation with no limits) is UNMEASURED on this ' +
          'database. Do not read this run as covering it.',
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
