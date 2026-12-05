import { describe, expect, it, vi } from 'vitest';
import { BranchStampService } from './branch-stamp.service';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * 🔴 OWNER DECISION 124 — WHERE THE STAMP COMES FROM, AND THE ONE THING THIS LAYER CAN GET WRONG.
 *
 * ## WHAT THIS SPEC DOES AND DOES NOT COVER, STATED FIRST
 *
 * Her decision has two halves and they live in two layers:
 *
 *   * «يُؤخَذ من فرعِ الموظف» — WHERE the value comes from. That is this file.
 *   * «ويُختَم عليها ساعتها ولا يتغيّر بعدها» — that it FREEZES, which is the decision itself and is
 *     enforced by `transaction_branch_stamp_is_frozen`. ⛔ NOT testable here and not pretended to
 *     be: a mocked Prisma returns whatever it is told, so a unit test asserting a database refusal
 *     would assert the mock. It is proven in migration `20270103100000`'s own DO block (NULL → a
 *     branch permitted, a move REFUSED, an erase REFUSED, an unrelated UPDATE still permitted) and
 *     on real rows by `branch-stamp.e2e-spec.ts`, which is CI's.
 *
 * ⚠️ AND HER OWN SENTENCE SAYS WHICH HALF MATTERS MORE: «الإصلاح مش من وين تجي القيمة. الإصلاح إنها
 * تبطّل تتغيّر.» So this file is about the lesser half — and it is still worth a spec, because
 * reading the WRONG one of two columns would stamp every record in the product with an answer from
 * the account-provisioning view rather than the org chart, and nothing would fail.
 */

/** A Prisma double whose `user.findUnique` returns `row`, recording the arguments it was given. */
function prismaWith(row: unknown) {
  /*
   * ⚠️ THE ARGUMENT TYPE IS DECLARED ON `vi.fn` ITSELF, and `tsc` said why it has to be
   * declared somewhere: with a bare `vi.fn(() => …)` the mock's `calls` tuple is typed `[]`, so
   * `calls[0]?.[0]` is «no element at index 0» and the assertion about the `select` could not be
   * written at all. A double that takes no arguments cannot be asked what it was given.
   *
   * ⚠️ AS A GENERIC RATHER THAN A `_args` PARAMETER, which CI step 7 refused: the api's
   * `no-unused-vars` is an ERROR and does not honour the underscore prefix, and a declared-unused
   * parameter is what that rule is for. `http-retry.util.spec.ts`'s `vi.fn<FetchLike>()` is the
   * house form — the type without the binding.
   */
  const findUnique = vi.fn<
    (args: { where: unknown; select: unknown }) => Promise<unknown>
  >(() => Promise.resolve(row));
  return {
    prisma: { client: { user: { findUnique } } } as unknown as PrismaService,
    findUnique,
  };
}

describe('BranchStampService — owner decision 124', () => {
  it("takes the EMPLOYEE's branch", async () => {
    const { prisma } = prismaWith({ employee: { branchId: 'branch-irbid' } });
    await expect(
      new BranchStampService(prisma).forActor('user-1'),
    ).resolves.toBe('branch-irbid');
  });

  it('🔴 does NOT select `User.branchId`, which is a second home for the same fact', async () => {
    /*
     * THE ONE MISTAKE THIS LAYER CAN MAKE SILENTLY.
     *
     * MEASURED: `branchId` exists on `Employee`, on `User` and on `SalesTarget`. `User.branchId`'s
     * own schema comment calls itself «the account-provisioning view» and says it «mirrors» the
     * employee's — so the same fact has two homes, which predates this decision.
     *
     * ⛔ Reading the User's, or falling back to it, would mean two sources for one stamp: a
     * transaction stamped from the account view and another from the org chart, with nothing on
     * either row saying which it used. One source that is sometimes absent is a better record than
     * two that can disagree.
     *
     * ⚠️ ASSERTED ON THE `select`, not on the returned value — because a fallback would be
     * invisible in the value whenever the two columns happened to agree, which on a real office
     * they usually would. This is the assertion that cannot be satisfied by luck.
     */
    const { prisma, findUnique } = prismaWith({
      employee: { branchId: 'branch-irbid' },
    });
    await new BranchStampService(prisma).forActor('user-1');

    expect(findUnique).toHaveBeenCalledTimes(1);
    const args = findUnique.mock.calls[0]?.[0] as unknown as {
      where: { id: string };
      select: Record<string, unknown>;
    };
    expect(args.where).toEqual({ id: 'user-1' });
    // The employee's branch, and NOTHING else.
    expect(Object.keys(args.select)).toEqual(['employee']);
    expect(args.select).toEqual({ employee: { select: { branchId: true } } });
  });

  it('⛔ returns null for an actor with no employee record — and never a default', async () => {
    /*
     * Her criterion 3: «أنشئ معاملةً من موظفٍ بلا فرع، ولازم يُرفَض أو يُسجَّل ناقصاً صريحاً — ولا
     * يُكتَب فرعٌ افتراضيٌّ من عندِ النظام.»
     *
     * This is the common case today rather than an edge: a platform operator, a system account, and
     * any user an office created without linking an employee record.
     */
    const { prisma } = prismaWith({ employee: null });
    await expect(
      new BranchStampService(prisma).forActor('user-1'),
    ).resolves.toBeNull();
  });

  it('⛔ returns null for an employee whose branch is unset — THE CURRENT STATE OF THE PRODUCT', async () => {
    /*
     * MEASURED on dev, 3 December 2026: 0 of 41 employees and 0 of 32 users carry a branch, against
     * 5 branches that exist. So this is not a corner — it is what every actor in the product
     * resolves to today, and it is why the column is nullable rather than refusing.
     *
     * ⚠️ Her criterion 3 permits REFUSING, and refusing was measured and rejected: with the source
     * empty it would have blocked every policy, quote request, recommendation and endorsement from
     * the moment this shipped.
     */
    const { prisma } = prismaWith({ employee: { branchId: null } });
    await expect(
      new BranchStampService(prisma).forActor('user-1'),
    ).resolves.toBeNull();
  });

  it('⛔ returns null for a user that does not exist, rather than throwing', async () => {
    /*
     * A create path has already authenticated its actor, so this is unreachable through the product.
     * It answers `null` rather than throwing because the alternative is worse in the direction that
     * matters: a throw here would turn a stamp resolution into a failed ISSUANCE, and the stamp is
     * the record of an act rather than a precondition for it.
     */
    const { prisma } = prismaWith(null);
    await expect(
      new BranchStampService(prisma).forActor('ghost'),
    ).resolves.toBeNull();
  });

  it('⛔ reads ONCE, as a join rather than two queries', async () => {
    /*
     * Two reads — the user, then their employee — leave a window in which the two disagree, and
     * this value is written once and then frozen for the life of the record. One query, one answer.
     */
    const { prisma, findUnique } = prismaWith({
      employee: { branchId: 'branch-amman' },
    });
    await new BranchStampService(prisma).forActor('user-1');
    expect(findUnique).toHaveBeenCalledTimes(1);
  });
});
