import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type {
  ErasureCase,
  ErasureRefusal,
} from '../modules/record-life/erasure.service';

export interface DueCustomer {
  customerId: string;
  customerNumber: number;
  legalName: string;
  customerType: string;
  endedOn: Date;
}

const ITEM_SELECT = {
  id: true,
  customerId: true,
  customer: {
    select: { customerNumber: true, legalName: true, identityErasedAt: true },
  },
  cancelledAt: true,
  cancelledByUserId: true,
  cancelReason: true,
  executedAt: true,
  executedSummary: true,
  oldAuditRowsRemaining: true,
} as const;

@Injectable()
export class ErasureRepository {
  constructor(private readonly prisma: PrismaService) {}

  async eraseUnderRule(
    what: ErasureCase,
    id: string,
  ): Promise<{ erased?: boolean; refused?: ErasureRefusal }> {
    // In a transaction, because the function reads the office from the session's own setting.
    return this.prisma.client.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<
        { answer: { erased?: boolean; refused?: ErasureRefusal } }[]
      >`SELECT "erase_under_rule"(${what}, ${id}) AS answer`;
      return row.answer;
    });
  }

  /** Who is due today. A customer who is not due is neither listed nor counted, and no reason is given. */
  dueForErasure(organizationId: string): Promise<DueCustomer[]> {
    return this.prisma.client.$queryRaw<DueCustomer[]>`
      SELECT d."customerId", c."customerNumber", c."legalName",
             c."customerType"::text AS "customerType", d."endedOn"
        FROM "customers_due_for_erasure"(${organizationId}) d
        JOIN "Customer" c ON c."id" = d."customerId"
       WHERE NOT EXISTS (
               SELECT 1 FROM "DisposalBatchItem" i
                WHERE i."customerId" = d."customerId" AND i."cancelledAt" IS NULL)
       ORDER BY d."endedOn", c."customerNumber"`;
  }

  /** Orders of a court that name nobody and no kind the system can place: while one stands, nobody is due. */
  async holdsOnEveryone(organizationId: string): Promise<number> {
    const [row] = await this.prisma.client.$queryRaw<{ n: number }[]>`
      SELECT "holds_that_stop_everyone"(${organizationId}) AS n`;
    return row.n;
  }

  /** How many of these a batch already names and has not let go of. */
  countNamed(customerIds: readonly string[]): Promise<number> {
    return this.prisma.client.disposalBatchItem.count({
      where: { customerId: { in: [...customerIds] }, cancelledAt: null },
    });
  }

  itemsOf(batchIds: readonly string[]) {
    return this.prisma.client.disposalBatchItem.findMany({
      where: { disposalBatchId: { in: [...batchIds] } },
      select: { ...ITEM_SELECT, disposalBatchId: true },
      orderBy: { customer: { customerNumber: 'asc' } },
    });
  }

  findItem(id: string) {
    return this.prisma.client.disposalBatchItem.findUnique({
      where: { id },
      select: {
        ...ITEM_SELECT,
        disposalBatchId: true,
        disposalBatch: { select: { status: true, dpoApprovedAt: true } },
      },
    });
  }

  /** Conditional on the item still being open, so a cancellation and the nightly job cannot both win. */
  async cancelItem(
    id: string,
    userId: string,
    reason: string,
  ): Promise<boolean> {
    const { count } = await this.prisma.client.disposalBatchItem.updateMany({
      where: { id, cancelledAt: null, executedAt: null },
      data: {
        cancelledAt: new Date(),
        cancelledByUserId: userId,
        cancelReason: reason,
      },
    });
    return count === 1;
  }

  /** The approved batches of this office that still have a record waiting. */
  approvedBatchesWithOpenItems() {
    return this.prisma.client.disposalBatch.findMany({
      where: {
        status: 'DPO_APPROVED',
        items: { some: { executedAt: null, cancelledAt: null } },
      },
      select: { id: true, dpoApprovedAt: true, dpoApprovedByUserId: true },
      orderBy: { dpoApprovedAt: 'asc' },
    });
  }

  /** The bell of decision 240/2: customers whose erasure is approved and may still be stopped. */
  async waitingErasures(
    userId: string,
    managesDisposal: boolean,
  ): Promise<number> {
    return this.prisma.client.disposalBatchItem.count({
      where: {
        executedAt: null,
        cancelledAt: null,
        disposalBatch: {
          status: 'DPO_APPROVED',
          ...(managesDisposal ? {} : { dpoApprovedByUserId: userId }),
        },
      },
    });
  }

  erasedRecords() {
    return this.prisma.client.erasedRecord.findMany({
      select: {
        id: true,
        organizationId: true,
        kind: true,
        recordId: true,
        erasedAt: true,
        ledgeredAt: true,
      },
      orderBy: { erasedAt: 'asc' },
    });
  }

  async markLedgered(ids: readonly string[]): Promise<void> {
    await this.prisma.client.erasedRecord.updateMany({
      where: { id: { in: [...ids] } },
      data: { ledgeredAt: new Date() },
    });
  }
}
