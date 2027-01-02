import { Injectable } from '@nestjs/common';
import { Prisma, type InsuranceLineCategory } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { stoppedLines } from './reference-row.repository';

/**
 * The insurance-line vocabulary — the managed standard list and an office's own
 * additions.
 *
 * Two tables on purpose, and the asymmetry is the whole design:
 *
 *  - `InsuranceLine` is GLOBAL and this repository has **no write method for it**.
 *    Not "a write method nobody calls" — none exists, so there is no code path to
 *    audit, guard or accidentally expose. The 32 rows arrive from `prisma/seed.ts`
 *    and change only in a release, which is what keeps the permission-grid invariant
 *    (no code has an effect outside the granting office) true without copying the
 *    list into every office.
 *  - `OfficeInsuranceLine` is tenant-scoped like any other table, so every read and
 *    write below is filtered by `tenantScopeExtension` and backed by RLS. An
 *    addition one office makes is invisible to another; the directory is what
 *    aggregates them later, by canonical name.
 */

/** What a caller needs to render a line in either language. */
export const INSURANCE_LINE_SELECT = {
  id: true,
  code: true,
  nameEn: true,
  nameAr: true,
  category: true,
  displayOrder: true,
  isActive: true,
} as const satisfies Prisma.InsuranceLineSelect;

export const OFFICE_INSURANCE_LINE_SELECT = {
  id: true,
  nameEn: true,
  nameAr: true,
  category: true,
  canonicalEn: true,
  canonicalAr: true,
  createdAt: true,
} as const satisfies Prisma.OfficeInsuranceLineSelect;

export type StandardLineRow = Prisma.InsuranceLineGetPayload<{
  select: typeof INSURANCE_LINE_SELECT;
}>;
export type OfficeLineRow = Prisma.OfficeInsuranceLineGetPayload<{
  select: typeof OFFICE_INSURANCE_LINE_SELECT;
}>;

@Injectable()
export class InsuranceLineRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Which of these lines the provider has stopped. */
  stoppedLines(ids: readonly (string | null | undefined)[]) {
    return stoppedLines(this.prisma.client, ids);
  }

  /** The standard 32, in the order the market names them. */
  listStandard(): Promise<StandardLineRow[]> {
    return this.prisma.client.insuranceLine.findMany({
      select: INSURANCE_LINE_SELECT,
      orderBy: [{ category: 'asc' }, { displayOrder: 'asc' }],
    });
  }

  /** This office's own additions, newest last so they read as an appendix to the
   *  standard list rather than jumping to the top of a picker. */
  listOfficeAdditions(): Promise<OfficeLineRow[]> {
    return this.prisma.client.officeInsuranceLine.findMany({
      select: OFFICE_INSURANCE_LINE_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * One standard line by its platform CODE.
   *
   * Keyed on the code and not the uuid deliberately, and the model's own comment says why:
   * each database seeds its own rows, so the uuid differs between them while the code does
   * not. A caller naming a line across a boundary — a URL, a saved filter, a report — must
   * name it by code, and the directory's line filter is exactly that kind of caller.
   */
  findStandardByCode(code: string): Promise<StandardLineRow | null> {
    return this.prisma.client.insuranceLine.findUnique({
      where: { code },
      select: INSURANCE_LINE_SELECT,
    });
  }

  findStandardByIds(ids: readonly string[]): Promise<StandardLineRow[]> {
    return this.prisma.client.insuranceLine.findMany({
      where: { id: { in: [...ids] } },
      select: INSURANCE_LINE_SELECT,
    });
  }

  findOfficeByIds(ids: readonly string[]): Promise<OfficeLineRow[]> {
    return this.prisma.client.officeInsuranceLine.findMany({
      where: { id: { in: [...ids] } },
      select: OFFICE_INSURANCE_LINE_SELECT,
    });
  }

  findOfficeLineById(id: string): Promise<OfficeLineRow | null> {
    return this.prisma.client.officeInsuranceLine.findUnique({
      where: { id },
      select: OFFICE_INSURANCE_LINE_SELECT,
    });
  }

  createOfficeLine(input: {
    nameEn: string;
    nameAr: string;
    category: InsuranceLineCategory;
    canonicalEn: string;
    canonicalAr: string;
    createdByUserId: string;
  }): Promise<OfficeLineRow> {
    // No `organizationId`: the extension stamps it. See `insurer.repository.ts`.
    return this.prisma.client.officeInsuranceLine.create({
      data: input,
      select: OFFICE_INSURANCE_LINE_SELECT,
    });
  }

  updateOfficeLine(
    id: string,
    patch: {
      nameEn?: string;
      nameAr?: string;
      category?: InsuranceLineCategory;
      canonicalEn?: string;
      canonicalAr?: string;
    },
  ): Promise<OfficeLineRow> {
    return this.prisma.client.officeInsuranceLine.update({
      where: { id },
      data: patch,
      select: OFFICE_INSURANCE_LINE_SELECT,
    });
  }

  /** How many insurers already say they offer this office-added line. Read before a
   *  rename only to report it; a rename is allowed either way, since the line is the
   *  same line under a corrected name. */
  /**
   * MODULE 0 ITEM (h) — the CATEGORY of one branch, whichever catalogue it came from.
   *
   * Here rather than on a consuming module's repository because this is the catalogue's own
   * question, and item (h)'s role-scope decision needs it at four write surfaces that would
   * otherwise each resolve it their own way.
   *
   * Tenant-scoped by the extension on the office half, so another office's bespoke line reads as
   * ABSENT rather than as a line this office may write business in.
   *
   * NOTE — `BrokerLicenseScopeRepository.findCandidateCategory` asks the same question from the
   * licence module and is deliberately left alone. Two READERS of a catalogue column are not the
   * drift class this repo guards against; what must have one home is the role-scope DECISION, and
   * `role-scope.inventory.spec.ts` is what holds that.
   */
  async findCategory(
    insuranceLineId: string | null,
    officeInsuranceLineId: string | null,
  ): Promise<InsuranceLineCategory | null> {
    if (insuranceLineId) {
      const line = await this.prisma.client.insuranceLine.findUnique({
        where: { id: insuranceLineId },
        select: { category: true },
      });
      return line?.category ?? null;
    }
    if (officeInsuranceLineId) {
      const line = await this.prisma.client.officeInsuranceLine.findUnique({
        where: { id: officeInsuranceLineId },
        select: { category: true },
      });
      return line?.category ?? null;
    }
    return null;
  }

  /**
   * THE STANDARD LINE'S OWN `code` — what art. 15/d's exemptions are decided against.
   *
   * ⚠️ NULL FOR AN OFFICE-DEFINED LINE, and that is the answer rather than a gap.
   * `OfficeInsuranceLine` is a line the office invented; it has no place in the 32-row standard
   * catalogue, so no `code` of that vocabulary names it. Art. 15/d's exemptions 1, 2 and 4 are
   * gated on specific standard codes (`MEDICAL_HEALTH`, the four motor/medical/transit ones), and
   * `availableExemptions(null)` correctly offers only the two that are ungated.
   *
   * ⛔ Falling back to the office line's own name would be worse than returning null: a line an
   * office happened to call "Motor" would start qualifying for a statutory premium exemption on
   * a string match, which is the same widening-by-substring trap `MONEY` is excluded from.
   */
  async findStandardCode(
    insuranceLineId: string | null,
  ): Promise<string | null> {
    if (!insuranceLineId) return null;
    const line = await this.prisma.client.insuranceLine.findUnique({
      where: { id: insuranceLineId },
      select: { code: true },
    });
    return line?.code ?? null;
  }

  countInsurersOffering(officeInsuranceLineId: string): Promise<number> {
    return this.prisma.client.insurerOfferedLine.count({
      where: { officeInsuranceLineId },
    });
  }
}
