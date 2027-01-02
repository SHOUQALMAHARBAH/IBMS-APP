import { Injectable } from '@nestjs/common';
import { GROUP_MEDICAL_KIND_LETTER, Prisma } from '@ibms/db';
import { isGroupMedical } from '../modules/compliance-risk/group-medical.config';
import { PrismaService } from '../prisma/prisma.service';
import { stoppedLines } from './reference-row.repository';

const KIND_INCLUDE = {
  lines: {
    include: {
      insuranceLine: {
        select: { id: true, code: true, nameEn: true, nameAr: true },
      },
      officeInsuranceLine: { select: { id: true, nameEn: true, nameAr: true } },
    },
  },
} satisfies Prisma.PremiumCollectionBarredKindInclude;
export type BarredKindRow = Prisma.PremiumCollectionBarredKindGetPayload<{
  include: typeof KIND_INCLUDE;
}>;

export interface BarredLines {
  insuranceLineIds: readonly string[];
  officeInsuranceLineIds: readonly string[];
}

/** MODULE 8 items 3 and 10 — the means an office does not use, and the kinds whose premium the broker
 * does not receive (art. 16/ي/٨). */
@Injectable()
export class MoneySettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Which of these lines the provider has stopped. */
  stoppedLines(ids: readonly (string | null | undefined)[]) {
    return stoppedLines(this.prisma.client, ids);
  }

  async meansSwitchedOff(): Promise<Set<string>> {
    const rows = await this.prisma.client.paymentMeansSwitchedOff.findMany({
      select: { means: true },
    });
    return new Set(rows.map((r) => r.means));
  }

  /** Twice the same way changes nothing: the row is there once, or not at all. */
  async switchMeans(means: string, on: boolean, byUserId: string) {
    if (on) {
      const { count } =
        await this.prisma.client.paymentMeansSwitchedOff.deleteMany({
          where: { means },
        });
      return count > 0;
    }
    const { count } =
      await this.prisma.client.paymentMeansSwitchedOff.createMany({
        data: [{ means, byUserId }],
        skipDuplicates: true,
      });
    return count > 0;
  }

  barredKinds(): Promise<BarredKindRow[]> {
    return this.prisma.client.premiumCollectionBarredKind.findMany({
      include: KIND_INCLUDE,
    });
  }

  findBarredKind(id: string): Promise<BarredKindRow | null> {
    return this.prisma.client.premiumCollectionBarredKind.findUnique({
      where: { id },
      include: KIND_INCLUDE,
    });
  }

  createBarredKind(input: {
    nameAr: string;
    lines: BarredLines;
    changedByUserId: string;
  }): Promise<{ id: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const kind = await tx.premiumCollectionBarredKind.create({
        data: { nameAr: input.nameAr, changedByUserId: input.changedByUserId },
        select: { id: true },
      });
      await tx.premiumCollectionBarredLine.createMany({
        data: linesOf(kind.id, input.lines),
      });
      return kind;
    });
  }

  async updateBarredKind(
    id: string,
    input: {
      nameAr?: string;
      inForce?: boolean;
      lines?: BarredLines;
      changedByUserId: string;
    },
  ): Promise<void> {
    await this.prisma.client.$transaction(async (tx) => {
      await tx.premiumCollectionBarredKind.update({
        where: { id },
        data: {
          nameAr: input.nameAr,
          inForce: input.inForce,
          changedByUserId: input.changedByUserId,
          changedAt: new Date(),
        },
      });
      if (!input.lines) return;
      await tx.premiumCollectionBarredLine.deleteMany({
        where: { kindId: id },
      });
      await tx.premiumCollectionBarredLine.createMany({
        data: linesOf(id, input.lines),
      });
    });
  }

  /** How many of these lines the office can really see: its own, and the shared catalogue's. */
  async countLines(lines: BarredLines): Promise<number> {
    const [shared, own] = await Promise.all([
      this.prisma.client.insuranceLine.count({
        where: { id: { in: [...lines.insuranceLineIds] } },
      }),
      this.prisma.client.officeInsuranceLine.count({
        where: { id: { in: [...lines.officeInsuranceLineIds] } },
      }),
    ]);
    return shared + own;
  }

  async linesToChoose() {
    const [shared, own] = await Promise.all([
      this.prisma.client.insuranceLine.findMany({
        where: { isActive: true },
        select: { id: true, nameEn: true, nameAr: true },
        orderBy: { nameEn: 'asc' },
      }),
      this.prisma.client.officeInsuranceLine.findMany({
        select: { id: true, nameEn: true, nameAr: true },
        orderBy: { nameEn: 'asc' },
      }),
    ]);
    return { shared, own };
  }

  /**
   * The kind in force this policy falls under, where one does: by a line the office tied, or, for group
   * medical, by what the policy is (owner decision 244/5) with nobody tying anything. An office that
   * switched kind «ي» off is not asked, as for any other kind.
   */
  async barredKindOfPolicy(
    policyId: string,
  ): Promise<{ id: string; nameAr: string } | null> {
    const policy = await this.prisma.client.policy.findUnique({
      where: { id: policyId },
      select: {
        insuranceLineId: true,
        officeInsuranceLineId: true,
        insuranceLine_managed: { select: { code: true } },
        customer: { select: { customerType: true } },
      },
    });
    const named: Prisma.PremiumCollectionBarredLineWhereInput[] = [];
    if (policy?.insuranceLineId) {
      named.push({ insuranceLineId: policy.insuranceLineId });
    }
    if (policy?.officeInsuranceLineId) {
      named.push({ officeInsuranceLineId: policy.officeInsuranceLineId });
    }
    const ways: Prisma.PremiumCollectionBarredKindWhereInput[] = [];
    if (named.length > 0) ways.push({ lines: { some: { OR: named } } });
    if (
      isGroupMedical({
        lineCode: policy?.insuranceLine_managed?.code,
        customerType: policy?.customer.customerType,
      })
    ) {
      ways.push({ letter: GROUP_MEDICAL_KIND_LETTER });
    }
    if (ways.length === 0) return null;
    return this.prisma.client.premiumCollectionBarredKind.findFirst({
      where: { inForce: true, OR: ways },
      select: { id: true, nameAr: true },
      orderBy: { letter: { sort: 'asc', nulls: 'last' } },
    });
  }
}

function linesOf(kindId: string, lines: BarredLines) {
  return [
    ...[...new Set(lines.insuranceLineIds)].map((insuranceLineId) => ({
      kindId,
      insuranceLineId,
    })),
    ...[...new Set(lines.officeInsuranceLineIds)].map(
      (officeInsuranceLineId) => ({ kindId, officeInsuranceLineId }),
    ),
  ];
}
