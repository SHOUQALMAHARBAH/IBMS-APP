import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { Vendor } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { expandSearchTerms } from '../common/name-transliteration.config';
import { filePrivacyPaper } from './vendor-relationship.repository';

export interface CreateVendorInput {
  name: string;
  vendorType: string;
  /** MODULE 5 PART 2 — the insurer record this vendor row IS, when it is one. */
  insurerId?: string;
}

export interface UpdateVendorInput {
  name?: string;
  vendorType?: string;
}

export interface VendorFilter {
  vendorType?: string;
  /** Part F item #6 — pre-resolved ids from a full-text search
   * (searchIds()); undefined means no search filter is active. */
  id?: string[];
}

/**
 * WHAT A VENDOR PICKER MAY MATCH ON — the data-sharing chooser behind `GET /vendors/search`.
 *
 * ## A PURE FUNCTION, and that is the point rather than a tidiness
 *
 * Inlined inside the `findMany` below, this clause would be reachable only through a real Prisma
 * client, which means only through an api e2e — and an api e2e does not run on the authoring machine
 * (recorded: the db-test credentials fail here). Extracted, every branch is provable locally by
 * `vendor-search-where.spec.ts`. The same move `buildClaimSearchWhere` and `buildInvoiceListWhere`
 * made, for the same reason.
 *
 * ## It matches a SUBSET of what the picker displays
 *
 * The picker shows the vendor's NAME and its TYPE. It matches on the name alone, deliberately:
 * `vendorType` is a stored machine value (`it_cloud`, `marketing_call_centre`) that the SCREEN maps
 * to a word, so matching it would answer a term nobody typed in the language they typed it in — and
 * the type is there to tell two vendors of similar name apart, not to be searched. That is the claim
 * picker's own rule one entity over: match on a subset of what you show, never on more.
 *
 * ## ⛔ THERE IS NO OWNER FILTER, AND THAT IS THE SCHEMA RATHER THAN A DECISION
 *
 * `Vendor` carries `organizationId` and NO `ownerUserId` — a vendor is a counterparty of the OFFICE,
 * not of an employee, so there is no per-user book to scope to. Tenant isolation is
 * `tenantScopeExtension`'s, exactly as it is for every other read in this repository. ⚠️ So unlike
 * the claim, customer and policy pickers there is no second predicate here to get wrong, and
 * nothing that could hand a gated caller an empty list.
 */
export interface VendorSearchFilter {
  /** Matched against the vendor's name — the field displayed. */
  term: string;
}

export function buildVendorSearchWhere(
  filter: VendorSearchFilter,
): Prisma.VendorWhereInput {
  return {
    name: { contains: filter.term, mode: 'insensitive' },
  };
}

/**
 * Process 67 (backlog Part C #67, Domain H) built the foundational `Vendor`
 * CRUD; Process 71 (backlog Part C #71) extends the SAME repository with
 * risk tiering, the annual-review reschedule, and the two termination
 * fields — see `vendor.config.ts` for the full design.
 */
@Injectable()
export class VendorRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateVendorInput): Promise<Vendor> {
    return this.prisma.client.vendor.create({ data: input });
  }

  findById(id: string): Promise<Vendor | null> {
    return this.prisma.client.vendor.findUnique({ where: { id } });
  }

  /**
   * MODULE 5 PART 2 — the vendor row through which an insurer's data-processing agreement is
   * recorded. At most one (`Vendor_one_per_insurer`), so this is a single answer, not a list.
   */
  findByInsurerId(insurerId: string): Promise<Vendor | null> {
    return this.prisma.client.vendor.findFirst({ where: { insurerId } });
  }

  /** Does THIS OFFICE hold an insurer record with this id? Tenant-scoped, so another office's
   * record answers false — the same answer as one that does not exist. */
  async insurerExists(insurerId: string): Promise<boolean> {
    return (
      (await this.prisma.client.insurer.count({ where: { id: insurerId } })) > 0
    );
  }

  /**
   * THE DATA-SHARING VENDOR PICKER's source — `GET /vendors/search`, owner decision 170.
   *
   * THREE COLUMNS, and the SELECT is the enforcement rather than the service's projection. A
   * `Vendor` row carries `riskTier` — the office's own risk assessment of a counterparty — plus
   * `annualReviewDueAt`, `accessRevokedAt` and `terminationDataReturnConfirmedAt`. Decision 170
   * ruling 3 bounds a widened route to what the picker displays, so nothing else is read from the
   * database at all: `vendor-search-narrowness.inventory.spec.ts` fails if a column is added here,
   * which a request test could not catch (a new column can be selected and simply be null in the
   * fixture).
   *
   * ⛔ NOT `findMany`, which returns the whole `Vendor` row. That method exists for the vendor
   *   register at `/vendors`, whose readers hold `vendor.read`; this route admits four roles that do
   *   not, and it is a chooser rather than a register.
   *
   * `orderBy` is TOTAL — `name` is not unique, so it cannot carry one alone, and an unstable
   * secondary order puts a row on two pages or none (message 48 §3).
   */
  searchForPicker(
    filter: VendorSearchFilter,
    take: number,
  ): Promise<{ id: string; name: string; vendorType: string }[]> {
    return this.prisma.client.vendor.findMany({
      where: buildVendorSearchWhere(filter),
      select: { id: true, name: true, vendorType: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  findMany(filter: VendorFilter): Promise<Vendor[]> {
    return this.prisma.client.vendor.findMany({
      where: {
        vendorType: filter.vendorType,
        id: filter.id ? { in: filter.id } : undefined,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Part F item #6 — bilingual full-text search over name. See
   * CustomerRepository.searchIds()'s own comment for the full
   * mechanism/safety rationale (identical here, including the Part F item
   * #6 remainder fuzzy-transliteration-variant expansion). */
  async searchIds(term: string): Promise<string[]> {
    const terms = [term, ...expandSearchTerms(term)];
    const rows = await this.prisma.client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Vendor"
      WHERE (${Prisma.join(
        terms.map(
          (t) => Prisma.sql`"searchVector" @@ (
            websearch_to_tsquery('arabic', ${t}) ||
            websearch_to_tsquery('english', ${t})
          )`,
        ),
        ' OR ',
      )})
    `;
    return rows.map((r) => r.id);
  }

  update(id: string, input: UpdateVendorInput): Promise<Vendor> {
    return this.prisma.client.vendor.update({ where: { id }, data: input });
  }

  setRiskTier(id: string, riskTier: string): Promise<Vendor> {
    return this.prisma.client.vendor.update({
      where: { id },
      data: { riskTier },
    });
  }

  scheduleAnnualReview(id: string, dueAt: Date): Promise<Vendor> {
    return this.prisma.client.vendor.update({
      where: { id },
      data: { annualReviewDueAt: dueAt },
    });
  }

  /** Status-conditional: only stamps a vendor that has not already been
   * terminated (race-safe-invariants.md) — returns `null` if 0 rows
   * matched (already terminated). */
  async terminate(
    id: string,
    confirmedAt: Date,
    proof: { paperId: string; userId: string } | null,
  ): Promise<Vendor | null> {
    const ended = await this.prisma.client.$transaction(async (tx) => {
      const { count } = await tx.vendor.updateMany({
        where: { id, terminationDataReturnConfirmedAt: null },
        data: { terminationDataReturnConfirmedAt: confirmedAt },
      });
      if (count === 0) return false;
      if (proof) {
        const returnProofDocumentId = await filePrivacyPaper(
          tx,
          proof.paperId,
          proof.userId,
        );
        await tx.vendor.update({
          where: { id },
          data: { returnProofDocumentId },
        });
      }
      return true;
    });
    return ended ? this.findById(id) : null;
  }

  /** Status-conditional: only stamps a vendor whose access has not already
   * been revoked. Returns `null` if 0 rows matched. */
  async revokeAccess(id: string, revokedAt: Date): Promise<Vendor | null> {
    const result = await this.prisma.client.vendor.updateMany({
      where: { id, accessRevokedAt: null },
      data: { accessRevokedAt: revokedAt },
    });
    if (result.count === 0) return null;
    return this.findById(id);
  }
}
