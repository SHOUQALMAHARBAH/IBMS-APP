import { Injectable } from '@nestjs/common';
import type { RetentionArchiveRetrievalBasis } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import {
  jordanDayBounds,
  todayInJordan,
} from '../modules/regulatory-returns/regulatory-shared';

export interface BlockedFile {
  customerId: string;
  customerNumber: number;
  erased: boolean;
}

/** The category a customer's own file is retrieved under; the nine records hang on it. */
export const CUSTOMER_FILE_CATEGORY = 'CustomerFile';

@Injectable()
export class BlockedRecordRepository {
  constructor(private readonly prisma: PrismaService) {}

  behind(ids: readonly string[]): Promise<BlockedFile[]> {
    return this.prisma.client.$queryRaw<BlockedFile[]>`
      SELECT "customerId", "customerNumber", "erased"
        FROM "blocked_customers_behind"(${[...ids]}::text[])`;
  }

  async openedToday(customerId: string, userId: string): Promise<boolean> {
    const n = await this.prisma.client.retentionArchiveRetrieval.count({
      where: {
        recordCategory: CUSTOMER_FILE_CATEGORY,
        recordId: customerId,
        retrievedByUserId: userId,
        retrievedAt: { gte: jordanDayBounds(todayInJordan()).from },
      },
    });
    return n > 0;
  }

  async openedTodayBy(
    userId: string,
    customerIds: readonly string[],
  ): Promise<Set<string>> {
    const rows = await this.prisma.client.retentionArchiveRetrieval.findMany({
      where: {
        recordCategory: CUSTOMER_FILE_CATEGORY,
        recordId: { in: [...customerIds] },
        retrievedByUserId: userId,
        retrievedAt: { gte: jordanDayBounds(todayInJordan()).from },
      },
      select: { recordId: true },
    });
    return new Set(rows.map((r) => r.recordId));
  }

  open(input: {
    customerId: string;
    basis: RetentionArchiveRetrievalBasis;
    note: string;
    userId: string;
  }): Promise<{ id: string }> {
    return this.prisma.client.retentionArchiveRetrieval.create({
      data: {
        recordCategory: CUSTOMER_FILE_CATEGORY,
        recordId: input.customerId,
        basis: input.basis,
        note: input.note,
        retrievedByUserId: input.userId,
      },
      select: { id: true },
    });
  }

  findCustomer(customerId: string) {
    return this.prisma.client.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        customerNumber: true,
        blockedOn: true,
        identityErasedAt: true,
      },
    });
  }

  async list(search: string | undefined, take: number, skip: number) {
    const number = search && /^\d{1,9}$/.test(search) ? Number(search) : null;
    const where = {
      blockedOn: { not: null },
      ...(search
        ? {
            OR: [
              ...(number === null ? [] : [{ customerNumber: number }]),
              {
                legalName: { contains: search, mode: 'insensitive' as const },
              },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.customer.findMany({
        where,
        select: {
          id: true,
          customerNumber: true,
          legalName: true,
          customerType: true,
          blockedOn: true,
          identityErasedAt: true,
        },
        orderBy: [{ blockedOn: 'desc' }, { customerNumber: 'asc' }],
        take,
        skip,
      }),
      this.prisma.client.customer.count({ where }),
    ]);
    return { rows, total };
  }

  recordReturn(customerId: string, reason: string, userId: string) {
    return this.prisma.client.customerReturn.create({
      data: { customerId, reason, recordedByUserId: userId },
      select: { id: true, recordedAt: true },
    });
  }

  /** How many files of this office are blocked now. */
  countBlocked(): Promise<number> {
    return this.prisma.client.customer.count({
      where: { blockedOn: { not: null } },
    });
  }

  /** Writes the blocked stage of every customer of this office. Answers how many changed. */
  async refresh(organizationId: string): Promise<number> {
    const [row] = await this.prisma.client.$queryRaw<{ n: number }[]>`
      SELECT "refresh_customer_blocks"(${organizationId}) AS n`;
    return row?.n ?? 0;
  }
}
