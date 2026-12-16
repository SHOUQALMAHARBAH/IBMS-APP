import { Injectable } from '@nestjs/common';
import type { Prisma, RegulatoryAction } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

/**
 * An act with art. 21/b/5's scope lines attached. EMPTY `scopeLines` means the whole licence — the
 * compatibility hinge, and the reason every act written before that table keeps its meaning.
 */
export type RegulatoryActionWithScope = RegulatoryAction & {
  scopeLines: {
    insuranceLineId: string | null;
    officeInsuranceLineId: string | null;
    /*
     * 🔴 THE BRANCH'S OWN NAMES, IN THE SAME READ — owner decision 173 row 19 needs «{الفرع}».
     *
     * ⚠️ WIDENED HERE RATHER THAN FETCHED SEPARATELY, which is this file's own argument one
     * paragraph down applied to a second fact: *«a scope line fetched separately would be a second
     * read that could disagree with the first»*. A name resolved in a later query could name a
     * branch the fold did not block, and the screen would print a suspension against the wrong
     * line of business.
     *
     * NULLABLE because exactly one of the two relations is set per row — the
     * `_exactly_one_line` CHECK — so every scope line has exactly one name pair and the service
     * takes whichever is present.
     */
    insuranceLine: { nameAr: string; nameEn: string } | null;
    officeInsuranceLine: { nameAr: string; nameEn: string } | null;
  }[];
  /**
   * 🔴 ART. 21/b/6's GEOGRAPHIC scope — message 74 row 9b. EMPTY means «not limited to a
   * branch», the same compatibility hinge the lines above rest on.
   *
   * ⚠️ IN THIS READ FOR THE SAME REASON THE NAMES ABOVE ARE: a branch resolved in a later query
   * could name a branch the fold did not block, and the screen would print a suspension against
   * an office the regulator never closed.
   */
  scopeBranches: {
    branchId: string;
    /** `Branch.name` is NULLABLE, so a branch with none falls back to the clause-free sentence. */
    branch: { name: string | null } | null;
  }[];
};

/**
 * THE OFFICE'S OWN RECORD OF A REGULATOR'S DECISION — and this table's FIRST writer.
 *
 * ## THERE IS NO REGULATOR IN THIS SYSTEM
 *
 * Three organization types exist — brokerage office, insurance company, provider. The CBJ acts ON
 * the office outside this product, on paper or electronically. So every row here is the OFFICE'S
 * OWN RECORD of a letter it received: there is no regulator account, no regulator screen, and
 * nothing in this module may assume one.
 *
 * ## MEASURED: NOTHING WROTE THIS TABLE UNTIL NOW
 *
 * `RegulatoryAction` appeared in exactly ONE non-spec file — `license-standing.config.ts`, which
 * READS it — so `deriveLicenseStanding`'s suspension and cancellation branches consumed rows that
 * no code path could create. The only live way to say "the regulator stopped this office" was
 * `BrokerLicense.status = 'lapsed'`, a bare two-value flag with no basis, no date, no decision
 * reference and no document.
 *
 * That is why this repository exists before the column is dropped, and in that order:
 * `docs/deferred-register.md` entry 12 records it as **"record acts for whatever the marker was
 * standing in for, THEN drop the column — never the reverse, which would lose the fact before it
 * was recorded anywhere."** Measured first, so the precondition is known rather than assumed: dev
 * holds 3 licence terms, ALL `active`; db-test holds 4 active and 3 lapsed, every one an e2e
 * artefact. Nothing real is standing in for the marker, so there is nothing to convert — only a
 * capability to replace.
 */
@Injectable()
export class RegulatoryActionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every act recorded against this office, newest first.
   *
   * NO FILTERING HERE, deliberately. `deriveLicenseStanding` takes the whole set and folds it
   * itself, and its own header says why: *"the filtering happens here rather than in the query so
   * the caller cannot narrow it wrongly."* A `where` that dropped an expired suspension would make
   * the derivation's art. 14/c branch unreachable without anything failing.
   */
  findAll(): Promise<RegulatoryActionWithScope[]> {
    return this.prisma.client.regulatoryAction.findMany({
      /*
       * ART. 21/b/5's scope lines travel WITH the act, because the derivation cannot ask for them.
       *
       * `deriveLicenseStanding` is pure and takes the whole set at once — its own header says the
       * filtering belongs there so a caller cannot narrow it wrongly — so a scope line fetched
       * separately would be a second read that could disagree with the first. An act whose scope
       * lines were missed reads as OFFICE-WIDE by the zero-rows rule, which is the widening
       * direction: a motor-only suspension would block the whole office.
       */
      include: {
        scopeLines: {
          select: {
            insuranceLineId: true,
            officeInsuranceLineId: true,
            // The names, for decision 173 row 19. See the type's own comment for why they are in
            // THIS read and not a later one.
            insuranceLine: { select: { nameAr: true, nameEn: true } },
            officeInsuranceLine: { select: { nameAr: true, nameEn: true } },
          },
        },
        /*
         * ART. 21/b/6's geographic scope — message 74 row 9b. Same read, same instant, same
         * argument: an act whose branch scope was missed reads as NOT branch-limited by the
         * zero-rows rule, which is the widening direction — a one-branch suspension would then
         * block nothing at all rather than too much, and that is the direction this gate must
         * not take, so the rows travel with the act.
         */
        scopeBranches: {
          select: {
            branchId: true,
            branch: { select: { name: true } },
          },
        },
      },
      /*
       * A TOTAL ORDER, even though the consumer re-sorts.
       *
       * `effectiveFrom` is `@db.Date`, so it alone leaves two acts bearing one day in whatever
       * order the plan returns — which is how a suspension and its same-day reinstatement folded
       * either way and left the office's standing decided by the query plan. The fold is total now;
       * so is this, because a partial `orderBy` feeding a fold is the trap one layer down, and the
       * next consumer may not re-sort.
       */
      orderBy: [
        { effectiveFrom: 'desc' },
        { recordedAt: 'desc' },
        { id: 'desc' },
      ],
    });
  }

  create(
    data: Prisma.RegulatoryActionUncheckedCreateInput,
  ): Promise<RegulatoryAction> {
    return this.prisma.client.regulatoryAction.create({ data });
  }
}
