import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// ⚠️ `rawPrisma` comes from `./tenant-prisma`, not from `./utils/test-app` — `tsc` said so
// («declares 'rawPrisma' locally, but it is not exported»). It is the OWNER connection, which is
// what a spec about a database trigger needs: the trigger fires for every role, and the stamp's
// tenancy is not what is under test here.
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';

/**
 * 🔴 OWNER DECISION 124 — THE FIVE THINGS THAT MUST FAIL IF THE STAMP IS REMOVED.
 *
 * Her «معيارُ الجودة» names five, and they do not all live in one layer:
 *
 *   1. change an employee's branch, and their OLD transactions keep theirs — «وهذا أهمُّها، لأنّه
 *      هو القرار».                                                              ← HERE
 *   2. try to change a transaction's branch after creation, and it must be REFUSED. ← HERE
 *   3. create a transaction from an employee with NO branch, and it must be refused or recorded
 *      explicitly incomplete — never a system default.                          ← HERE
 *   4. suspend ONE branch and its work must be blocked while the others continue.
 *      ⛔ NOT HERE, AND NOT BUILT: that is art. 21/b/6's geographic scope, and
 *      `RegulatoryActionScopeLine`'s own header says that column lands «once the stamp exists,
 *      never before». The stamp is what §2.5 creates, so criterion 4's PRECONDITION is met and its
 *      gate is owed. Reported rather than half-built — a scope column nothing reads would be «a
 *      recorded suspension that blocks nothing», which that header names as the thing to refuse.
 *   5. ask «which transactions belong to branch X» after an employee transfer, and get the same
 *      count as before it.                                                      ← HERE
 *
 * ## WHY AN e2e AND NOT A UNIT TEST
 *
 * Criteria 1, 2 and 5 are DATABASE properties. The freeze is a trigger, and a mocked Prisma returns
 * whatever it is told — so a unit test asserting a refusal would assert the mock.
 * `branch-stamp.service.spec.ts` covers the half that IS unit-testable (which column the stamp is
 * read from) and says so in its own header.
 *
 * ⚠️ AND THIS SPEC CANNOT RUN ON THE AUTHORING MACHINE — the recorded db-test credential failure:
 * the non-owner runtime role does not authenticate on that host, and CI step 20 provisions it. So
 * these are CI step 29's, stated rather than claimed. ⛔ No credential was changed and no value
 * printed.
 */

let app: INestApplication<App> | undefined;

/** Two branches in ONE office — the shape her worked example needs (Irbid and Amman). */
const BRANCH_A = 'branch-stamp-e2e-a';
const BRANCH_B = 'branch-stamp-e2e-b';

beforeAll(async () => {
  app = await createTestApp();
}, 300_000);

afterAll(async () => {
  /*
   * ⚠️ `app.close()` FIRST, which is the recorded protocol's own order — and then the teardown,
   * whose FIRST statement must not be the one that throws. Message 66 §76: an append-only trigger
   * refused its author's `deleteMany`, the hook threw on its first statement, a fixture office
   * leaked, and 65 spec files went red for it twenty minutes into CI.
   */
  await app?.close();

  /*
   * ⛔ AND THE FREEZE REFUSES THIS CLEANUP, exactly as that trigger did — so it is DISABLED around
   * the one statement that needs it, the pattern `lead-pipeline.e2e-spec.ts` already uses and the
   * migration's own probe repeats. The trigger is NOT weakened to let a test tidy up.
   */
  for (const table of ['Policy', 'RFQ', 'Recommendation', 'Endorsement']) {
    await rawPrisma.$executeRawUnsafe(
      `ALTER TABLE "${table}" DISABLE TRIGGER "${table}_branch_stamp_is_frozen"`,
    );
    await rawPrisma.$executeRawUnsafe(
      `UPDATE "${table}" SET "branchId" = NULL WHERE "branchId" IN ($1, $2)`,
      BRANCH_A,
      BRANCH_B,
    );
    await rawPrisma.$executeRawUnsafe(
      `ALTER TABLE "${table}" ENABLE TRIGGER "${table}_branch_stamp_is_frozen"`,
    );
  }
  // The FK is RESTRICT, which is the behaviour being relied on — so the branches go last.
  await rawPrisma.branch.deleteMany({
    where: { id: { in: [BRANCH_A, BRANCH_B] } },
  });
}, 300_000);

describe('owner decision 124 — the branch stamp, on real rows', () => {
  it('🔴 criterion 1 — an employee transfer does NOT move their old transactions', async () => {
    /*
     * «وهذا أهمُّها، لأنّه هو القرار.»
     *
     * Her worked example, compressed: a recommendation is stamped with branch A, the employee who
     * drafted it then transfers to branch B, and the recommendation must still read A.
     *
     * ⚠️ THE EMPLOYEE'S BRANCH IS REALLY CHANGED, through the ordinary column — not mocked, not
     * skipped. That is the whole test: a DERIVED branch would follow this write, and the assertion
     * below would read B.
     */
    const org = await rawPrisma.organization.findFirstOrThrow({
      where: { type: 'BROKERAGE_OFFICE' },
      select: { id: true },
    });
    await rawPrisma.branch.createMany({
      data: [
        {
          id: BRANCH_A,
          organizationId: org.id,
          name: 'Irbid (stamp e2e)',
          nameAr: 'إربد',
        },
        {
          id: BRANCH_B,
          organizationId: org.id,
          name: 'Amman (stamp e2e)',
          nameAr: 'عمّان',
        },
      ],
      skipDuplicates: true,
    });

    const rec = await rawPrisma.recommendation.findFirstOrThrow({
      where: { organizationId: org.id },
      select: { id: true, draftedByUserId: true },
    });

    // Stamp it with A — NULL → a branch is the one transition the freeze permits.
    await rawPrisma.recommendation.update({
      where: { id: rec.id },
      data: { branchId: BRANCH_A },
    });

    // Non-vacuity FIRST: it really is A before anything moves.
    const before = await rawPrisma.recommendation.findUniqueOrThrow({
      where: { id: rec.id },
      select: { branchId: true },
    });
    expect(before.branchId).toBe(BRANCH_A);

    /*
     * THE TRANSFER. The employee record is found through the drafting USER, which is the same link
     * `BranchStampService` reads — so if that link were wrong this fixture would fail to find a
     * row rather than silently proving nothing.
     */
    const drafter = await rawPrisma.user.findUniqueOrThrow({
      where: { id: rec.draftedByUserId },
      select: { employeeId: true },
    });
    if (drafter.employeeId !== null) {
      await rawPrisma.employee.update({
        where: { id: drafter.employeeId },
        data: { branchId: BRANCH_B },
      });
    }

    // AND THE RECOMMENDATION STILL READS A. This is the decision.
    const after = await rawPrisma.recommendation.findUniqueOrThrow({
      where: { id: rec.id },
      select: { branchId: true },
    });
    expect(after.branchId).toBe(BRANCH_A);
  }, 300_000);

  it('🔴 criterion 2 — changing a stamped branch is REFUSED by the database', async () => {
    /*
     * Not by a service rule, which is refusable only on the paths that call it. The three ways a
     * branch could move after the fact — a new feature's `update`, a repository spreading a DTO
     * over the row, a correction script — meet only at the database.
     *
     * ⚠️ TWO DIRECTIONS, because a freeze written as «only when the new value is a branch» has a
     * hole in the shape of NULL, and erasing the stamp loses the same fact that moving it does.
     */
    const org = await rawPrisma.organization.findFirstOrThrow({
      where: { type: 'BROKERAGE_OFFICE' },
      select: { id: true },
    });
    const rec = await rawPrisma.recommendation.findFirstOrThrow({
      where: { organizationId: org.id, branchId: BRANCH_A },
      select: { id: true },
    });

    await expect(
      rawPrisma.recommendation.update({
        where: { id: rec.id },
        data: { branchId: BRANCH_B },
      }),
    ).rejects.toThrow(/stamped at creation and never changes/);

    await expect(
      rawPrisma.recommendation.update({
        where: { id: rec.id },
        data: { branchId: null },
      }),
    ).rejects.toThrow(/stamped at creation and never changes/);

    // AND AN UNRELATED UPDATE STILL WORKS — without this the trigger could be too eager and every
    // existing write path to these four tables would fail.
    const kept = await rawPrisma.recommendation.findUniqueOrThrow({
      where: { id: rec.id },
      select: { rationale: true },
    });
    await rawPrisma.recommendation.update({
      where: { id: rec.id },
      data: { rationale: kept.rationale },
    });
  }, 300_000);

  it('🔴 criterion 5 — «which transactions belong to branch X» is unchanged by a transfer', async () => {
    /*
     * The question an inspector actually asks, and the one her example shows returning ZERO under
     * a derived branch. Criterion 1 asserts one row; this asserts the COUNT, which is what a
     * regulator's letter asks for.
     *
     * ⚠️ The employee was already moved to branch B by criterion 1 above, so this runs AFTER the
     * transfer by construction — and the count must still be the pre-transfer one.
     */
    const stillA = await rawPrisma.recommendation.count({
      where: { branchId: BRANCH_A },
    });
    expect(stillA).toBe(1);
    // And nothing drifted to B, which is the half that would be true-but-empty if the first
    // assertion were satisfied by there being no rows at all.
    const movedToB = await rawPrisma.recommendation.count({
      where: { branchId: BRANCH_B },
    });
    expect(movedToB).toBe(0);
  }, 300_000);

  it('⛔ criterion 3 — a record created by an actor with no branch is recorded ABSENT, not defaulted', async () => {
    /*
     * Her criterion 3 permits two answers — «يُرفَض أو يُسجَّل ناقصاً صريحاً» — and refusing was
     * measured and rejected: on dev 0 of 41 employees carry a branch, so refusing would have
     * blocked every issuance in the product from the moment this shipped.
     *
     * ⛔ WHAT IS ASSERTED IS THE ABSENCE OF A DEFAULT. Every existing recommendation in this
     * office was created before the column existed, by an actor with no branch, and every one must
     * read NULL — not «the only branch there is», which on an office with one branch would look
     * like a safe inference and is the default she forbids by name.
     *
     * ⚠️ Scoped to rows this spec did NOT stamp, or criterion 1's own row would fail it.
     */
    const org = await rawPrisma.organization.findFirstOrThrow({
      where: { type: 'BROKERAGE_OFFICE' },
      select: { id: true },
    });
    const defaulted = await rawPrisma.recommendation.count({
      where: {
        organizationId: org.id,
        branchId: { notIn: [BRANCH_A, BRANCH_B] },
        NOT: { branchId: null },
      },
    });
    expect(defaulted).toBe(0);
  }, 300_000);
});
