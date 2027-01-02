import { Injectable } from '@nestjs/common';
import { customerSegmentOf, Prisma } from '@ibms/db';
import {
  insuranceLineGroupName,
  insuranceLineNameAr,
} from './insurance-line-names';
import { unanimousGroupName } from '../common/group-name.util';
import { PrismaService } from '../prisma/prisma.service';
/* `INSURER_IDENTITY_SELECT` and `insurerName` were imported here and are GONE — `no-unused-vars`
 * named them the moment `findInsurerNames` moved to `InsurerRepository`, which is also the proof
 * that nothing else in this file used either. */

export interface LineOrInsurerGroup {
  key: string;
  /** The group's ARABIC name, or `null` when its rows do not agree on one —
   *  walk finding M8. ⛔ Optional on the type so `groupByInsurerId`, whose name
   *  resolution is a separate map, is not forced to invent one. */
  keyAr?: string | null;
  policyCount: number;
  totalIssuedPremium: Prisma.Decimal | null;
}

export interface PolicyForCrossTableGrouping {
  issuedPremium: Prisma.Decimal;
  customerType: string;
  ownerUserId: string;
}

/**
 * Process 62 — owns every raw query `PortfolioAnalysisService` needs. Only
 * ISSUED policies count toward the portfolio (`issuedPremium IS NOT NULL`),
 * the same inclusion rule `kpi-dashboard.md`'s `totalIssuedPremiumJod`
 * already uses. `insuranceLine`/`insurerId` live on `Policy` itself, so
 * those two breakdowns are genuine DB-side `groupBy` calls (the #58 shape,
 * no read-limit needed — a `groupBy` result size never scales with row
 * count). Client segment (`Customer.customerType`) and geography (via
 * `Customer.ownerUserId -> User.branchId -> Branch.name`) live on a JOINED
 * table Prisma's `groupBy` cannot cross, so those two are a capped
 * `findMany` reduced in this repository's caller — the
 * `SlaDashboardRepository`/`InternalControlsService` shape instead.
 */
@Injectable()
export class PortfolioAnalysisRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 🔴 WALK FINDING M8, PATTERN ن٦ — «الأسماء إنجليزية: «Property All Risks» · «Motor Fleet» ·
   * «Group Life»».
   *
   * This was a `groupBy(['insuranceLine'])`, and `Policy.insuranceLine` is the STORED FREE TEXT —
   * which is English. `/portfolio-analysis`'s own header recorded the fix and why it could not be
   * done on the screen: ⛔ **the web may not look a line name up**, because `GET /insurance-lines`
   * is gated on five codes that `policy.read` is not among, so two roles that may read a policy
   * could not resolve its line's name.
   *
   * ⟶ So the ARABIC NAME TRAVELS WITH THE GROUP. `groupBy` cannot reach a relation, so this reads
   *   the policies and groups them here — the same limited read `findPoliciesForCrossTableGrouping`
   *   already uses, with the same truncation warning above it.
   *
   * ⚠️ AND THE GROUP'S NAME IS `unanimousGroupName`, NOT the first row's. A group whose rows
   * resolve to two different Arabic names has no single name, and picking one would put a name on
   * rows it does not describe — that helper's own header records the measurement (5 groups, each
   * resolving to exactly one name, zero rows with none).
   */
  groupByLine(limit: number): Promise<LineOrInsurerGroup[]> {
    return this.prisma.client.policy
      .findMany({
        where: { issuedPremium: { not: null } },
        select: {
          insuranceLine: true,
          issuedPremium: true,
          /* ⚠️ BOTH NAMES, because `InsuranceLineNameSources` takes the pair — it reads the
             Arabic one and the shape is shared with the callers that need the English. */
          insuranceLine_managed: { select: { nameEn: true, nameAr: true } },
          officeInsuranceLine: { select: { nameEn: true, nameAr: true } },
        },
        orderBy: [{ issuedPremium: 'desc' }, { id: 'asc' }],
        take: limit,
      })
      .then((rows) => {
        const groups = new Map<
          string,
          {
            policyCount: number;
            total: Prisma.Decimal;
            names: (string | null)[];
          }
        >();
        for (const r of rows) {
          const line = insuranceLineGroupName(r);
          const g = groups.get(line) ?? {
            policyCount: 0,
            total: new Prisma.Decimal(0),
            names: [] as (string | null)[],
          };
          g.policyCount += 1;
          g.total = g.total.plus(r.issuedPremium!);
          g.names.push(insuranceLineNameAr(r));
          groups.set(line, g);
        }
        return [...groups.entries()].map(([key, g]) => ({
          key,
          keyAr: unanimousGroupName(g.names),
          policyCount: g.policyCount,
          totalIssuedPremium: g.total,
        }));
      });
  }

  groupByInsurerId(): Promise<LineOrInsurerGroup[]> {
    return this.prisma.client.policy
      .groupBy({
        by: ['insurerId'],
        where: { issuedPremium: { not: null } },
        _count: { _all: true },
        _sum: { issuedPremium: true },
      })
      .then((rows) =>
        rows.map((r) => ({
          key: r.insurerId,
          policyCount: r._count._all,
          totalIssuedPremium: r._sum.issuedPremium,
        })),
      );
  }

  /*
   * `findInsurerNames` WAS HERE AND IS GONE — moved to `InsurerRepository.namesForInsurerIds`,
   * which is the insurer's own repository and which resolves the name through
   * `resolveInsurerCompanyFacts` rather than through `insurerName`.
   *
   * THE REASON IS A SECOND PRECEDENCE, NOT TIDINESS. `insurerName` reads the catalogue and the
   * office's own row and NEVER `insuranceCompany`, so for an insurer linked to a registered company
   * it answers the CATALOGUE name while `/insurers` answers the COMPANY name — two answers to
   * "what is this insurer called", which is what decision 63 removed from the insurer VIEW and
   * which this report had kept. `deriveInsurerView`'s own comment says so in as many words.
   *
   * MEASURED 2026-10-24, and the measurement is why this is a move rather than an emergency: NO
   * `Insurer` row on either database carries an `insuranceCompanyId` (dev 0 of 19, db-test 0 of
   * 306), because linking an insurer to a registered company is one of the capabilities batch
   * five's triage recorded as unreachable from the product. So the two resolvers agree on every row
   * that exists today and the defect is LATENT — it goes live on the first link.
   *
   * `insurerName` still has THIRTEEN other call sites, including the invoice and
   * certificate-of-insurance documents, and they are NOT touched here: see register entry 132.
   */

  /** Every issued policy's premium + its customer's segment/owner, capped
   * at `limit` — the caller reduces this into a by-customerType breakdown
   * and (via `findBranchNamesForOwners`) a by-branch breakdown, since
   * neither field lives on `Policy` itself.
   *
   * ## THE `orderBy` IS NOT DECORATION — ADDED 2026-11-06 (module 0-c batch 6)
   *
   * This was `take: limit` with NO ordering. SQL guarantees nothing about the order of an
   * unordered read, so once the book outgrew the cap, WHICH 5,000 policies were sampled was
   * decided by the query plan — and the client-segment and geography breakdowns, which are
   * reduced from exactly this set, could therefore change between two openings of the same
   * screen with no data having changed. A figure somebody acts on must not do that.
   *
   * `issuedPremium desc` rather than an arbitrary stable key, and the reason is what the cap
   * distorts: both breakdowns are PREMIUM-WEIGHTED, so if truncation bites, the honest sample is
   * the one carrying the most premium. `id asc` is the tie-break, because `issuedPremium` is not
   * unique and ordering by a non-unique column alone is not deterministic either — two policies
   * at the same premium would still be free to swap, which is the same defect one level down.
   *
   * It does NOT make a truncated figure correct — it makes it STABLE and the least distorted
   * sample available. `PortfolioAnalysisService.warnIfTruncated` is what says the figure is
   * partial, and it already existed; this is the half that was missing.
   */
  findPoliciesForCrossTableGrouping(
    limit: number,
  ): Promise<PolicyForCrossTableGrouping[]> {
    return this.prisma.client.policy
      .findMany({
        where: { issuedPremium: { not: null } },
        select: {
          issuedPremium: true,
          customer: {
            select: {
              customerType: true,
              entityKind: true,
              ownerUserId: true,
            },
          },
        },
        orderBy: [{ issuedPremium: 'desc' }, { id: 'asc' }],
        take: limit,
      })
      .then((rows) =>
        rows.map((r) => ({
          issuedPremium: r.issuedPremium!,
          customerType: customerSegmentOf(r.customer),
          ownerUserId: r.customer.ownerUserId,
        })),
      );
  }

  /** Resolves a set of customer-owning Sales Officers to their branch name
   * — the broker's own operational geography, the only structured,
   * low-cardinality location-like field anywhere in this schema (a
   * customer's own `registeredAddress` is free text, unusable for a clean
   * group-by). A owner with no `branchId` resolves to `null` — the caller
   * buckets that as an explicit "Unassigned" group, never silently drops
   * it. */
  async findBranchNamesForOwners(
    ownerUserIds: string[],
  ): Promise<Map<string, string | null>> {
    const users = await this.prisma.client.user.findMany({
      where: { id: { in: ownerUserIds } },
      select: { id: true, branchId: true },
    });
    const branchIds = [
      ...new Set(
        users.map((u) => u.branchId).filter((b): b is string => b !== null),
      ),
    ];
    const branches = await this.prisma.client.branch.findMany({
      where: { id: { in: branchIds } },
      select: { id: true, name: true },
    });
    const branchNameById = new Map(branches.map((b) => [b.id, b.name]));

    const result = new Map<string, string | null>();
    for (const user of users) {
      result.set(
        user.id,
        user.branchId ? (branchNameById.get(user.branchId) ?? null) : null,
      );
    }
    return result;
  }
}
