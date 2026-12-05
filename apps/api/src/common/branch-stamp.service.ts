import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * 🔴 OWNER DECISION 124 — WHICH BRANCH A TRANSACTION IS STAMPED WITH, resolved ONCE.
 *
 * «كل معاملة تحمل فرعها وقت ما انصدرت، ويُختَم عليها ساعتها ولا يتغيّر بعدها — ولا يُستنتَج الفرع
 * من ملف الموظف، لأنّ الموظف ينتقل والتاريخ ما يصير ينتقل معه.»
 *
 * ## ONE IMPLEMENTATION, AND THAT IS THE POINT RATHER THAN TIDINESS
 *
 * Four records carry the stamp — the policy, the quote request, the recommendation and the
 * endorsement — and her decision's own reasoning says why they must agree: *«وقُرِّر مع مديولِ ١
 * بالذات … والشكلُ الذي يُبنى فيه تقرأه خمسةُ مديولاتٍ بعده. فلو انبنى على الاستنتاج، انبنى الخطأُ
 * في خمسةِ مواضعَ ودُفِع الفرقُ للأبد.»* Four copies of «which branch is this person in» is four
 * chances for one of them to answer differently, and the one that mattered would be whichever
 * record an inspector asked about.
 *
 * ## THE SOURCE IS THE EMPLOYEE'S BRANCH — HER OWN CHOICE, AND IT IS NOT WHAT MAKES IT CORRECT
 *
 * «فالختمُ يُؤخَذ اليوم من فرعِ الموظف نفسه — وهذا مقبول — والذي يجعله صحيحاً أنّه يتجمّد، لا أنّه
 * جاء من مصدرٍ آخر.»
 *
 * ⟶ So this function reads the actor's EMPLOYEE record and takes its branch. What protects the
 *   answer is the freeze trigger, not this read.
 *
 * ## ⚠️ AND IT IS THE EMPLOYEE'S BRANCH, NOT THE USER'S — THERE ARE TWO COLUMNS
 *
 * MEASURED: `branchId` exists on `Employee`, on `User` and on `SalesTarget`. `User.branchId`'s own
 * schema comment calls itself «the account-provisioning view» and says it «mirrors» the employee's
 * — so the same fact has two homes, which predates this decision and is REPORTED rather than fixed
 * here.
 *
 * ⛔ THIS READS THE EMPLOYEE'S, because that is the one her decision names, and ⛔ it does NOT fall
 * back to `User.branchId`. A fallback would be two sources for one stamp: a transaction stamped
 * from the account view and another from the org chart, with nothing saying which a given row used.
 * One source that is sometimes absent is a better record than two that can disagree.
 *
 * ## AND ABSENT IS A REAL ANSWER
 *
 * MEASURED on dev, 3 December 2026: 0 of 41 employees and 0 of 32 users carry a branch, against 5
 * branches that exist. So this returns `null` for every actor in the product today.
 *
 * Her criterion 3 permits exactly two answers — «يُرفَض أو يُسجَّل ناقصاً صريحاً» — and refusing
 * would block every policy, quote request and recommendation from the moment it shipped. ⛔ And a
 * DEFAULT is forbidden by name: «ولا يُكتَب فرعٌ افتراضيٌّ من عندِ النظام». ⟶ `null`, recorded,
 * with the screen saying so in words.
 */
@Injectable()
export class BranchStampService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The branch to stamp a record created by `actorUserId` with, or `null` if there is none.
   *
   * ⚠️ TENANT-SCOPED BY `tenantScopeExtension`, like every other read through `prisma.client` —
   * which matters here because the value becomes a FOREIGN KEY on a tenant-scoped row. A branch id
   * from another office would be refused by the composite tenant FK, but it would be refused as a
   * confusing constraint error rather than never being reachable.
   *
   * ⛔ ONE QUERY, and it is a JOIN rather than two reads: asking for the user and then for their
   * employee leaves a window in which the two disagree, and this value is written once and frozen.
   */
  async forActor(actorUserId: string): Promise<string | null> {
    const row = await this.prisma.client.user.findUnique({
      where: { id: actorUserId },
      select: {
        /*
         * The EMPLOYEE's branch — her decision's own source. ⛔ `branchId` on this `User` row is
         * deliberately NOT selected: see the header. Selecting it would put the wrong answer one
         * keystroke away from whoever edits this next.
         */
        employee: { select: { branchId: true } },
      },
    });
    return row?.employee?.branchId ?? null;
  }
}
