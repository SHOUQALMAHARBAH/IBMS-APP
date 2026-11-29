/**
 * IS THE DISPUTED-CLAIM PICKER USABLE ON REAL ROWS? — owner decision 170.
 *
 * ## Why this measurement exists
 *
 * `typed-identifier-sources.py` carried a recorded reason for NOT building this route:
 *
 *   > "`claimId`: Claim. A claim carries a `claimNumber` that is broker-internal and OPTIONAL
 *   >  (null on 78 of 82 claims measured), so a route would have to search the customer and the
 *   >  loss date rather than a reference."
 *
 * If that still holds, a picker that displays the claim NUMBER would show a blank first column on
 * 95% of rows and be searchable only by customer name. That is the difference between a chooser and
 * a decoration, so it is measured on real rows rather than reasoned about — the recorded rule that a
 * screen's premise is checked before the screen is believed.
 *
 * ## What it reports, and what it refuses to pretend
 *
 * Per database: how many live claims there are, how many carry a number, and — the half that
 * actually decides usability — how many are findable AT ALL by what the picker matches on (its own
 * number, or its customer's legal name past the three-character floor).
 *
 * ⚠️ IT REPORTS ITS OWN VACUOUS HALVES LOUDLY. An empty claims table makes every ratio undefined,
 *   and a run over one must not read as a pass. Same for a database where every claim is numbered:
 *   the UNNUMBERED branch of the picker is then unmeasured there and the script says so, which is
 *   the message-54 §7 lesson applied before it has to be learned again.
 *
 *     npx dotenv -e .env -- npx tsx scripts/measurements/claim-picker-population.ts
 */
import { PrismaClient } from '@ibms/db';

const FLOOR = 3; // PICKER_MIN_CHARS.claim

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const claims = await prisma.claim.findMany({
      where: { discardedAt: null },
      select: {
        id: true,
        claimNumber: true,
        customer: { select: { legalName: true } },
      },
    });

    const total = claims.length;
    if (total === 0) {
      console.log(
        '⚠️  ZERO live claims on this database. Every figure below would be undefined, so this ' +
          'run measures NOTHING about the picker — it is not a pass. Seed claims and re-run.',
      );
      return;
    }

    const numbered = claims.filter((c) => c.claimNumber !== null);
    const named = claims.filter(
      (c) => c.customer.legalName.trim().length >= FLOOR,
    );
    // The question that decides usability: could a human find this row through the picker at all?
    const findable = claims.filter(
      (c) =>
        (c.claimNumber !== null && c.claimNumber.trim().length >= FLOOR) ||
        c.customer.legalName.trim().length >= FLOOR,
    );
    const unfindable = claims.filter((c) => !findable.includes(c));

    const pct = (n: number) => `${((n / total) * 100).toFixed(1)}%`;

    console.log(`live claims                          ${total}`);
    console.log(
      `  carry a claimNumber                ${numbered.length}  (${pct(numbered.length)})`,
    );
    console.log(
      `  customer name past the ${FLOOR}-char floor ${named.length}  (${pct(named.length)})`,
    );
    console.log(
      `  FINDABLE by what the picker matches ${findable.length}  (${pct(findable.length)})`,
    );
    console.log(
      `  findable by NEITHER                 ${unfindable.length}`,
    );

    if (unfindable.length > 0) {
      console.log(
        '\n🔴 Some live claims cannot be reached through this picker at all. That is a real gap: ' +
          'the complaint that disputes one of them still needs its id typed, and there is now no ' +
          'field to type it into.',
      );
      for (const c of unfindable.slice(0, 10)) {
        console.log(
          `     ${c.id}  number=${c.claimNumber ?? 'null'}  customer=${JSON.stringify(c.customer.legalName)}`,
        );
      }
    }

    // --- the vacuity report, printed on EVERY run -------------------------------------------
    if (numbered.length === total) {
      console.log(
        '\n⚠️  EVERY live claim carries a number here, so the UNNUMBERED branch of the picker ' +
          '(`entitySearchClaimUnnumbered`) is UNMEASURED on this database. Its render is covered ' +
          'by unit and Playwright assertions alone — do not read this run as covering it.',
      );
    }
    if (numbered.length === 0) {
      console.log(
        '\n⚠️  NO live claim carries a number here, so the NUMBERED branch is UNMEASURED on this ' +
          'database and every picker row would show the unnumbered state.',
      );
    }

    // --- the recorded premise this route was NOT built on, re-checked --------------------------
    console.log(
      `\nThe recorded reason for not building this route said claimNumber was "null on 78 of 82 ` +
        `claims measured". Measured now: ${total - numbered.length} of ${total} null ` +
        `(${pct(total - numbered.length)}).`,
    );

    /*
     * --- 🔴 THE QUESTION THAT DECIDES WHETHER A THIRD FIELD IS OWED -------------------------
     *
     * A picker exists to tell two entries apart. With `claimNumber` null, a row's whole visible
     * text is the unnumbered marker plus the CUSTOMER's name — so two live claims on ONE customer
     * render as two IDENTICAL options, and choosing between them is a coin toss.
     *
     * That is not a styling complaint: picking the wrong claim files a complaint against the wrong
     * loss. So the collision is counted rather than assumed away, and if it is real the picker owes
     * a third displayed field (`/claims` uses the loss date for exactly this).
     */
    const byDisplay = new Map<string, number>();
    for (const c of claims) {
      const shown = `${c.claimNumber ?? '<no number>'}|${c.customer.legalName}`;
      byDisplay.set(shown, (byDisplay.get(shown) ?? 0) + 1);
    }
    const colliding = [...byDisplay.entries()].filter(([, n]) => n > 1);
    const rowsInCollision = colliding.reduce((sum, [, n]) => sum + n, 0);

    console.log(
      `\nTWO CLAIMS THAT RENDER THE SAME OPTION TEXT  ${colliding.length} group(s), ` +
        `${rowsInCollision} of ${total} rows (${pct(rowsInCollision)})`,
    );
    if (colliding.length > 0) {
      console.log(
        '🔴 The picker cannot tell these apart. A reader choosing between them is guessing, and ' +
          'the cost of guessing wrong is a complaint filed against the wrong loss. A third ' +
          'displayed field is owed.',
      );
      for (const [shown, n] of colliding.slice(0, 10)) {
        console.log(`     x${n}  ${shown}`);
      }
    } else {
      console.log(
        '✅ Every live claim renders a distinct option on this database. ⚠️  Note this is a ' +
          'property of the DATA, not of the design: nothing stops an office logging two claims ' +
          'for one customer, so re-run this before concluding the two-field display is enough.',
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
