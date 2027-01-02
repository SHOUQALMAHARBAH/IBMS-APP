import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma, type DebtClosureDecision } from '@ibms/db';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import { PrismaService } from '../prisma/prisma.service';

const LINE = { select: { nameEn: true, nameAr: true } } as const;
const ROW = {
  customer: { select: { id: true, legalName: true, ownerUserId: true } },
  insurer: { select: INSURER_IDENTITY_SELECT },
  insuranceLine: LINE,
  officeInsuranceLine: LINE,
  request: { select: { id: true, decision: true, decisionReason: true } },
} as const satisfies Prisma.BroughtInPolicyInclude;

export type BroughtInPolicyRow = Prisma.BroughtInPolicyGetPayload<{
  include: typeof ROW;
}>;

export interface ReadPolicy {
  batchId: string;
  lineNumber: number;
  policyNumber: string;
  customerId: string;
  insurerId: string;
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
  startsOn: Date;
  endsOn: Date;
  premium: Prisma.Decimal;
  readByUserId: string;
}

/** Ready: nobody waits for its answer, and it is neither left out nor created. */
const READY = {
  policyId: null,
  leftOutAt: null,
  OR: [{ requestId: null }, { request: { is: { decision: 'REFUSED' } } }],
} as const satisfies Prisma.BroughtInPolicyWhereInput;
const WAITING = {
  policyId: null,
  request: { is: { decision: null } },
} as const satisfies Prisma.BroughtInPolicyWhereInput;

@Injectable()
export class BroughtInPolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Who already has this number: a policy of the office, or a row of a file that waits. */
  async numberIsTaken(
    policyNumber: string,
  ): Promise<'POLICY' | 'WAITING' | null> {
    const [policy, row] = await Promise.all([
      this.prisma.client.policy.findFirst({
        where: { policyNumber },
        select: { id: true },
      }),
      this.prisma.client.broughtInPolicy.findFirst({
        where: { policyNumber, policyId: null, leftOutAt: null },
        select: { id: true },
      }),
    ]);
    return policy ? 'POLICY' : row ? 'WAITING' : null;
  }

  async takenNumbers(numbers: readonly string[]): Promise<string[]> {
    const rows = await this.prisma.client.policy.findMany({
      where: { policyNumber: { in: [...numbers] } },
      select: { policyNumber: true },
      orderBy: { policyNumber: 'asc' },
    });
    return rows.flatMap((r) => r.policyNumber ?? []);
  }

  async read(row: ReadPolicy): Promise<void> {
    await this.prisma.client.broughtInPolicy.create({ data: row });
  }

  async page(batchId: string, window: { take: number; skip: number }) {
    const where = { batchId };
    const [rows, total] = await Promise.all([
      this.prisma.client.broughtInPolicy.findMany({
        where,
        include: ROW,
        orderBy: [{ lineNumber: 'asc' }, { id: 'asc' }],
        take: window.take,
        skip: window.skip,
      }),
      this.prisma.client.broughtInPolicy.count({ where }),
    ]);
    return { rows, total };
  }

  async counts(batchId: string) {
    const count = (where: Prisma.BroughtInPolicyWhereInput) =>
      this.prisma.client.broughtInPolicy.count({
        where: { batchId, ...where },
      });
    const [ready, waiting, created, leftOut] = await Promise.all([
      count(READY),
      count(WAITING),
      count({ policyId: { not: null } }),
      count({ leftOutAt: { not: null } }),
    ]);
    return { ready, waiting, created, leftOut };
  }

  readyPremium(batchId: string) {
    return this.prisma.client.broughtInPolicy
      .aggregate({ where: { batchId, ...READY }, _sum: { premium: true } })
      .then((r) => r._sum.premium);
  }

  lastRequest(batchId: string) {
    return this.prisma.client.broughtInPolicyRequest.findFirst({
      where: { batchId },
      include: { combinedDutyAct: true },
      orderBy: { requestedAt: 'desc' },
    });
  }

  findRequest(id: string) {
    return this.prisma.client.broughtInPolicyRequest.findUnique({
      where: { id },
      include: { rows: { include: ROW, orderBy: { lineNumber: 'asc' } } },
    });
  }

  findRow(id: string) {
    return this.prisma.client.broughtInPolicy.findUnique({
      where: { id },
      include: ROW,
    });
  }

  /** `null`: nothing was ready, or somebody asked for this file a moment ago. */
  async ask(
    batchId: string,
    userId: string,
  ): Promise<{ id: string; policies: number } | null> {
    try {
      return await this.prisma.client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "LegacyImportBatch" WHERE id = ${batchId} FOR UPDATE`;
        const ready = await tx.broughtInPolicy.findMany({
          where: { batchId, ...READY },
          select: { id: true },
        });
        if (ready.length === 0) return null;
        const { id } = await tx.broughtInPolicyRequest.create({
          data: {
            batchId,
            policies: ready.length,
            requestedByUserId: userId,
          },
        });
        await tx.broughtInPolicy.updateMany({
          where: { id: { in: ready.map((r) => r.id) } },
          data: { requestId: id },
        });
        return { id, policies: ready.length };
      });
    } catch (err) {
      if (isTaken(err)) return null;
      throw err;
    }
  }

  async leaveOut(id: string, userId: string): Promise<boolean> {
    const { count } = await this.prisma.client.broughtInPolicy.updateMany({
      where: { id, ...READY },
      data: { leftOutAt: new Date(), leftOutByUserId: userId },
    });
    return count === 1;
  }

  /** The answer, and with «yes» every policy of it, in one transaction: all of them or none. */
  async answer(input: {
    requestId: string;
    decision: DebtClosureDecision;
    decisionReason: string | null;
    decidedByUserId: string;
    combinedDutyActId: string | null;
  }): Promise<
    | {
        outcome: 'answered';
        created: { policyId: string; row: BroughtInPolicyRow }[];
      }
    | { outcome: 'already' }
    | { outcome: 'number_taken' }
  > {
    try {
      return await this.prisma.client.$transaction(
        async (tx) => {
          const { count } = await tx.broughtInPolicyRequest.updateMany({
            where: { id: input.requestId, decision: null },
            data: {
              decision: input.decision,
              decisionReason: input.decisionReason,
              decidedByUserId: input.decidedByUserId,
              decidedAt: new Date(),
              combinedDutyActId: input.combinedDutyActId,
            },
          });
          if (count !== 1) return { outcome: 'already' as const };
          if (input.decision !== 'APPROVED') {
            return { outcome: 'answered' as const, created: [] };
          }
          const rows = await tx.broughtInPolicy.findMany({
            where: { requestId: input.requestId },
            include: ROW,
            orderBy: { lineNumber: 'asc' },
          });
          const created = rows.map((row) => ({ policyId: randomUUID(), row }));
          await tx.policy.createMany({
            data: created.map(({ policyId, row }) => ({
              id: policyId,
              source: 'BROUGHT_IN' as const,
              status: 'ACTIVE' as const,
              customerId: row.customerId,
              insurerId: row.insurerId,
              policyNumber: row.policyNumber,
              insuranceLine: lineOf(row).nameEn,
              insuranceLineId: row.insuranceLineId,
              officeInsuranceLineId: row.officeInsuranceLineId,
              inceptionDate: row.startsOn,
              expiryDate: row.endsOn,
              issuedOn: row.startsOn,
              requestedPremium: row.premium,
              issuedPremium: row.premium,
              placedByUserId: row.readByUserId,
            })),
          });
          // ⛔ The file says nothing of the cover. It is written from the policy's own paper, on its page.
          await tx.policySchedule.createMany({
            data: created.map(({ policyId, row }) => ({
              policyId,
              effectiveFrom: row.startsOn,
              limits: {},
              sumsInsured: {},
              namedPerils: [],
              extensions: [],
            })),
          });
          await tx.$executeRaw`
            UPDATE "BroughtInPolicy" b SET "policyId" = made."policyId"
              FROM unnest(${created.map((c) => c.row.id)}::text[], ${created.map((c) => c.policyId)}::text[])
                AS made("rowId", "policyId")
             WHERE b."id" = made."rowId"`;
          return { outcome: 'answered' as const, created };
        },
        { timeout: 120_000, maxWait: 10_000 },
      );
    } catch (err) {
      if (isTaken(err)) return { outcome: 'number_taken' };
      throw err;
    }
  }
}

/** One of the two, by the table's own rule. */
export function lineOf(row: BroughtInPolicyRow): {
  nameEn: string;
  nameAr: string;
} {
  const line = row.insuranceLine ?? row.officeInsuranceLine;
  if (!line) throw new Error(`Row ${row.id} names no insurance line.`);
  return line;
}

function isTaken(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
  );
}
