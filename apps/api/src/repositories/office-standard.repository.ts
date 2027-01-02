import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

const ISSUED = {
  id: true,
  paperKey: true,
  version: true,
  issuedOn: true,
  nextReviewOn: true,
  approvers: true,
  publishedAt: true,
} satisfies Prisma.OfficeStandardSelect;

export type IssuedRow = Prisma.OfficeStandardGetPayload<{
  select: typeof ISSUED;
}>;

@Injectable()
export class OfficeStandardRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Every version of every paper the office issued, in order. */
  issued(paperKey?: string): Promise<IssuedRow[]> {
    return this.prisma.client.officeStandard.findMany({
      where: { paperKey },
      select: ISSUED,
      orderBy: [{ paperKey: 'asc' }, { version: 'asc' }],
    });
  }

  acknowledgements(standardIds: readonly string[]): Promise<
    {
      standardId: string;
      userId: string;
      acknowledgedAt: Date;
      user: { fullName: string };
    }[]
  > {
    return this.prisma.client.officeStandardAcknowledgement.findMany({
      where: { standardId: { in: [...standardIds] } },
      select: {
        standardId: true,
        userId: true,
        acknowledgedAt: true,
        user: { select: { fullName: true } },
      },
      orderBy: { acknowledgedAt: 'asc' },
    });
  }

  /** The versions in force that this reader has not acknowledged yet. */
  async waitingFor(userId: string): Promise<number> {
    const latest = await this.prisma.client.officeStandard.findMany({
      distinct: ['paperKey'],
      orderBy: [{ paperKey: 'asc' }, { version: 'desc' }],
      select: {
        acknowledgements: { where: { userId }, select: { id: true } },
      },
    });
    return latest.filter((row) => row.acknowledgements.length === 0).length;
  }

  async lastReviewOn(): Promise<Date | null> {
    const round = await this.prisma.client.privacyRound.findFirst({
      where: { kind: 'STANDARDS_REVIEW' },
      orderBy: { doneOn: 'desc' },
      select: { doneOn: true },
    });
    return round?.doneOn ?? null;
  }

  /** All of them or none: the next version of each is taken by one issue only. */
  issue(
    rows: readonly Omit<Prisma.OfficeStandardUncheckedCreateInput, 'id'>[],
  ): Promise<IssuedRow[]> {
    return this.prisma.client.officeStandard.createManyAndReturn({
      data: [...rows],
      select: ISSUED,
    });
  }

  acknowledge(standardId: string, userId: string) {
    return this.prisma.client.officeStandardAcknowledgement.upsert({
      where: { standardId_userId: { standardId, userId } },
      create: { standardId, userId },
      update: {},
      select: { id: true, acknowledgedAt: true },
    });
  }
}
