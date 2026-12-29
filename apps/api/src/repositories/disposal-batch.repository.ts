import { Injectable } from '@nestjs/common';
import type {
  CertificateOfDestruction,
  DisposalBatchStatus,
  Prisma,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

export interface DisposalBatchFilter {
  retentionScheduleItemId?: string;
  status?: DisposalBatchStatus;
}

export interface CreateCertificateInput {
  disposalBatchId: string;
  issuedByUserId: string;
}

/** M06 — owns `DisposalBatch`/`CertificateOfDestruction` reads and the two
 * writes that are NOT a `status` transition (`create`/certificate issuance
 * — `WorkflowTransitionService` owns every `status` move,
 * `ibms-brain/meta/lex/workflow-state-transitions.md`). */
/**
 * The combined-duty act, on every read and write that returns a batch.
 *
 * `DisposalBatch_maker_checker_distinct` requires that whoever NOMINATES records for destruction is not
 * whoever approves it (`nominatedByUserId` / `dpoApprovedByUserId`, checker permission
 * `retention.dispose.approve`). This is the pair that authorises **irreversible destruction of personal
 * data** — there is no undo behind it, and a certificate of destruction is issued afterwards.
 *
 * Part 4 step 5: on the record, not only in the report at `/internal-controls`.
 */
const DISPOSAL_INCLUDE = { combinedDutyAct: true } as const;

export type DisposalBatchWithAct = Prisma.DisposalBatchGetPayload<{
  include: typeof DISPOSAL_INCLUDE;
}>;

@Injectable()
export class DisposalBatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The batch and the records it names, together or not at all.
   *
   * OWNER DECISION 242/1 — a line names a customer or a lead. The batch hangs on the customer file's
   * period only when it names a customer: a lead has no row of the retention table, and what stops his
   * erasure (an order of a court on everyone) is read by `erase_under_rule` itself.
   */
  createNaming(
    customerIds: readonly string[],
    leadIds: readonly string[],
    nominatedByUserId: string,
  ): Promise<DisposalBatchWithAct> {
    return this.prisma.client.$transaction(async (tx) => {
      const category =
        customerIds.length === 0
          ? null
          : await tx.retentionScheduleItem.findFirst({
              where: { recordCategory: 'CustomerFile' },
              select: { id: true },
            });
      const batch = await tx.disposalBatch.create({
        data: {
          nominatedByUserId,
          retentionScheduleItemId: category?.id ?? null,
        },
        include: DISPOSAL_INCLUDE,
      });
      await tx.disposalBatchItem.createMany({
        data: [
          ...customerIds.map((customerId) => ({
            disposalBatchId: batch.id,
            customerId,
          })),
          ...leadIds.map((leadId) => ({ disposalBatchId: batch.id, leadId })),
        ],
      });
      return batch;
    });
  }

  findById(id: string): Promise<DisposalBatchWithAct | null> {
    return this.prisma.client.disposalBatch.findUnique({
      where: { id },
      include: DISPOSAL_INCLUDE,
    });
  }

  findMany(filter: DisposalBatchFilter): Promise<DisposalBatchWithAct[]> {
    return this.prisma.client.disposalBatch.findMany({
      include: DISPOSAL_INCLUDE,
      where: {
        retentionScheduleItemId: filter.retentionScheduleItemId,
        status: filter.status,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  findCertificateByBatchId(
    disposalBatchId: string,
  ): Promise<CertificateOfDestruction | null> {
    return this.prisma.client.certificateOfDestruction.findUnique({
      where: { disposalBatchId },
    });
  }

  /** The `disposalBatchId @unique` constraint is the real backstop against
   * a double-issue — a second call for the same batch surfaces as an
   * ordinary `P2002`, the same shape `RetentionScheduleService.create`
   * relies on for a duplicate `recordCategory`. */
  createCertificate(
    input: CreateCertificateInput,
  ): Promise<CertificateOfDestruction> {
    return this.prisma.client.certificateOfDestruction.create({
      data: input,
    });
  }
}
