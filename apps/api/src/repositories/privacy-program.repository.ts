import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { PrivacyRoundResult, PrivacySampleKind } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

const CUSTOMER = {
  select: {
    customerNumber: true,
    legalName: true,
    blockedOn: true,
    identityErasedAt: true,
  },
} satisfies Prisma.CustomerDefaultArgs;
const FORM = {
  id: true,
  serialYear: true,
  serialNumber: true,
  applicationKind: true,
  state: true,
  createdAt: true,
  createdByUserId: true,
  form: { select: { name: true } },
  customer: CUSTOMER,
  insuranceLine: { select: { nameEn: true, nameAr: true } },
  officeInsuranceLine: {
    select: INSURANCE_LINE_NAME_INCLUDE.officeInsuranceLine.select,
  },
} satisfies Prisma.FilledFormSelect;
export type SampledForm = Prisma.FilledFormGetPayload<{ select: typeof FORM }>;

const TRANSFER = {
  id: true,
  kind: true,
  channel: true,
  sentAt: true,
  sentByUserId: true,
  insurer: { select: INSURER_IDENTITY_SELECT },
  customer: CUSTOMER,
} satisfies Prisma.DataTransferRecordSelect;
export type SampledTransfer = Prisma.DataTransferRecordGetPayload<{
  select: typeof TRANSFER;
}>;

const APPROVAL = {
  id: true,
  description: true,
  classification: true,
  channel: true,
  decidedAt: true,
  requestedByUserId: true,
  vendor: { select: { name: true } },
} satisfies Prisma.DataSharingApprovalSelect;
export type SampledApproval = Prisma.DataSharingApprovalGetPayload<{
  select: typeof APPROVAL;
}>;

const SAMPLE = {
  items: { orderBy: { id: 'asc' }, include: { filledForm: { select: FORM } } },
} satisfies Prisma.PrivacySampleInclude;
export type SampleRow = Prisma.PrivacySampleGetPayload<{
  include: typeof SAMPLE;
}>;

/** One thing that may be picked: exactly one of the three, as the table asks. */
type Candidate = Pick<
  Prisma.PrivacySampleItemUncheckedCreateInput,
  'filledFormId' | 'dataTransferRecordId' | 'dataSharingApprovalId'
>;

@Injectable()
export class PrivacyProgramRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Since when each of these has been asked of this office: the day its first durations row was written. */
  async askedSince(workflows: string[]): Promise<Map<string, Date>> {
    const rows = await this.prisma.client.slaPolicy.groupBy({
      by: ['processType'],
      where: { processType: { in: workflows } },
      _min: { createdAt: true },
    });
    return new Map(
      rows.flatMap((r) =>
        r._min.createdAt ? [[r.processType, r._min.createdAt] as const] : [],
      ),
    );
  }

  branches() {
    return this.prisma.client.branch.findMany({
      select: { id: true, name: true, nameAr: true, deactivatedAt: true },
      orderBy: [{ nameAr: 'asc' }, { id: 'asc' }],
    });
  }

  departments() {
    return this.prisma.client.department.findMany({
      select: {
        id: true,
        name: true,
        nameAr: true,
        createdAt: true,
        deactivatedAt: true,
      },
      orderBy: [{ nameAr: 'asc' }, { id: 'asc' }],
    });
  }

  // ── rounds ─────────────────────────────────────────────────────────────────────────────

  /** The last round of each kind in each place. */
  lastRounds() {
    return this.prisma.client.privacyRound.findMany({
      distinct: ['kind', 'departmentId', 'place'],
      orderBy: [{ doneOn: 'desc' }, { recordedAt: 'desc' }],
    });
  }

  async rounds(
    kind: Prisma.PrivacyRoundWhereInput['kind'],
    window: { skip: number; take: number },
  ) {
    const [rows, total] = await Promise.all([
      this.prisma.client.privacyRound.findMany({
        where: { kind },
        orderBy: [{ doneOn: 'desc' }, { recordedAt: 'desc' }],
        skip: window.skip,
        take: window.take,
      }),
      this.prisma.client.privacyRound.count({ where: { kind } }),
    ]);
    return { rows, total };
  }

  recordRound(data: Prisma.PrivacyRoundUncheckedCreateInput) {
    return this.prisma.client.privacyRound.create({
      data,
      select: { id: true },
    });
  }

  // ── samples ────────────────────────────────────────────────────────────────────────────

  lastSample(kind: PrivacySampleKind) {
    return this.prisma.client.privacySample.findFirst({
      where: { kind },
      orderBy: { periodEnd: 'desc' },
      select: { periodEnd: true, drawnAt: true },
    });
  }

  async candidates(
    kind: PrivacySampleKind,
    since: Date | null,
  ): Promise<Candidate[]> {
    const after = since ? { gt: since } : undefined;
    if (kind === 'APPLICATION_FORMS') {
      const forms = await this.prisma.client.filledForm.findMany({
        where: {
          applicationKind: { not: null },
          state: { not: 'CANCELLED' },
          createdAt: after,
        },
        select: { id: true },
      });
      return forms.map((f) => ({ filledFormId: f.id }));
    }
    const [transfers, approvals] = await Promise.all([
      this.prisma.client.dataTransferRecord.findMany({
        where: { sentAt: after },
        select: { id: true },
      }),
      this.prisma.client.dataSharingApproval.findMany({
        // A declined one carries no approver: nothing was shared.
        where: { approvedByUserId: { not: null }, decidedAt: after },
        select: { id: true },
      }),
    ]);
    return [
      ...transfers.map((t) => ({ dataTransferRecordId: t.id })),
      ...approvals.map((a) => ({ dataSharingApprovalId: a.id })),
    ];
  }

  /** `null` when another draw took this period first: the period is unique in the database. */
  async draw(input: {
    kind: PrivacySampleKind;
    periodStart: Date;
    periodEnd: Date;
    from: Candidate[];
    size: number;
  }): Promise<{ id: string; picked: number } | null> {
    const left = [...input.from];
    const picked: Candidate[] = [];
    while (picked.length < input.size && left.length > 0) {
      picked.push(...left.splice(randomInt(left.length), 1));
    }
    try {
      return await this.prisma.client.$transaction(async (tx) => {
        const sample = await tx.privacySample.create({
          data: {
            kind: input.kind,
            periodStart: input.periodStart,
            periodEnd: input.periodEnd,
            outOf: input.from.length,
          },
          select: { id: true },
        });
        await tx.privacySampleItem.createMany({
          data: picked.map((one) => ({ ...one, sampleId: sample.id })),
        });
        return { id: sample.id, picked: picked.length };
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        return null;
      }
      throw err;
    }
  }

  async samples(
    kind: PrivacySampleKind,
    window: { skip: number; take: number },
  ) {
    const [rows, total] = await Promise.all([
      this.prisma.client.privacySample.findMany({
        where: { kind },
        include: SAMPLE,
        orderBy: { periodEnd: 'desc' },
        skip: window.skip,
        take: window.take,
      }),
      this.prisma.client.privacySample.count({ where: { kind } }),
    ]);
    return { rows, total };
  }

  async shares(
    transferIds: string[],
    approvalIds: string[],
  ): Promise<{ transfers: SampledTransfer[]; approvals: SampledApproval[] }> {
    const [transfers, approvals] = await Promise.all([
      this.prisma.client.dataTransferRecord.findMany({
        where: { id: { in: transferIds } },
        select: TRANSFER,
      }),
      this.prisma.client.dataSharingApproval.findMany({
        where: { id: { in: approvalIds } },
        select: APPROVAL,
      }),
    ]);
    return { transfers, approvals };
  }

  async checked(kind: PrivacySampleKind, since: Date) {
    const groups = await this.prisma.client.privacySampleItem.groupBy({
      by: ['result'],
      where: { sample: { kind }, checkedAt: { gte: since } },
      _count: { _all: true },
    });
    const count = (result: PrivacyRoundResult) =>
      groups.find((g) => g.result === result)?._count._all ?? 0;
    return { clean: count('IN_ORDER'), faults: count('FAULT_FOUND') };
  }

  waiting(kind?: PrivacySampleKind): Promise<number> {
    return this.prisma.client.privacySampleItem.count({
      where: { checkedAt: null, ...(kind ? { sample: { kind } } : {}) },
    });
  }

  async check(
    id: string,
    data: {
      result: PrivacyRoundResult;
      note: string | null;
      checkedByUserId: string;
    },
  ): Promise<boolean> {
    const { count } = await this.prisma.client.privacySampleItem.updateMany({
      where: { id, checkedAt: null },
      data: { ...data, checkedAt: new Date() },
    });
    return count === 1;
  }

  findItem(id: string) {
    return this.prisma.client.privacySampleItem.findUnique({
      where: { id },
      select: { id: true },
    });
  }
}
