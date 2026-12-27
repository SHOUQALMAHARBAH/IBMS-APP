import { Injectable } from '@nestjs/common';
import type {
  ImportRowResolution,
  ImportSheet,
  LegacyImportIssueKind,
  Prisma,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateImportIssueInput {
  id: string;
  lineNumber: number;
  kind: LegacyImportIssueKind;
  detail: string;
  sheet: ImportSheet;
  rowName: string | null;
  reasons: Prisma.InputJsonValue;
  rowDataEnc?: string;
  customerId?: string;
  collidedWithCustomerId?: string;
}

/** What an import has done so far. */
export interface ImportCounts {
  imported: number;
  refused: number;
  screened: number;
  needsReview: number;
  incomplete: number;
  needsEmployee: number;
}

export const NOTHING_READ_YET: Readonly<ImportCounts> = {
  imported: 0,
  refused: 0,
  screened: 0,
  needsReview: 0,
  incomplete: 0,
  needsEmployee: 0,
};

/** A refused row that still waits for somebody. A row refused before the Excel template kept no cells,
 * so there is nothing in it to correct and it is not counted. */
export const OPEN_REFUSED_ROW = {
  resolvedAt: null,
  rowDataEnc: { not: null },
} as const satisfies Prisma.LegacyImportIssueWhereInput;

const REFUSED_KINDS: LegacyImportIssueKind[] = ['DUPLICATE', 'BAD_DATA'];

export type ImportRowGroup =
  'REFUSED' | 'INCOMPLETE' | 'NEEDS_EMPLOYEE' | 'REVIEW' | 'POLICIES';

/** Which issues each group of the report lists. */
export function importGroupWhere(
  group: ImportRowGroup,
): Prisma.LegacyImportIssueWhereInput {
  switch (group) {
    case 'REFUSED':
      // `sheet` is empty on a batch from before the template, and SQL answers NULL <> 'POLICIES'
      // with NULL, so both halves are said.
      return {
        kind: { in: REFUSED_KINDS },
        OR: [{ sheet: null }, { sheet: { not: 'POLICIES' } }],
      };
    case 'POLICIES':
      return { kind: { in: REFUSED_KINDS }, sheet: 'POLICIES' };
    case 'INCOMPLETE':
      return { kind: 'INCOMPLETE_FILE' };
    case 'NEEDS_EMPLOYEE':
      return { kind: 'NEEDS_RESPONSIBLE_EMPLOYEE' };
    case 'REVIEW':
      return { kind: 'IMPORTED_NEEDS_REVIEW' };
  }
}

/** The import's report: one batch, and one row per line that needs somebody's attention. */
@Injectable()
export class LegacyImportBatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Written before the first row is read, so the report can be opened while the file goes in. */
  start(input: {
    id: string;
    actorUserId: string;
    fileName: string;
    totalDataRows: number;
    policiesRead: number;
  }): Promise<{ id: string }> {
    return this.prisma.client.legacyImportBatch.create({
      data: { ...input, ...NOTHING_READ_YET },
      select: { id: true },
    });
  }

  /** The counts and the rows behind them in ONE write: a refused row is never counted and unnamed. */
  async progress(
    id: string,
    counts: ImportCounts,
    issues: readonly CreateImportIssueInput[],
    ended?: 'FINISHED' | 'STOPPED',
  ): Promise<void> {
    const at = new Date();
    await this.prisma.client.legacyImportBatch.update({
      where: { id },
      data: {
        ...counts,
        lastProgressAt: at,
        ...(ended === 'FINISHED' ? { finishedAt: at } : {}),
        ...(ended === 'STOPPED' ? { stoppedAt: at } : {}),
        issues: { create: [...issues] },
      },
      select: { id: true },
    });
  }

  listBatches(window: { take: number; skip: number }) {
    return this.prisma.client.legacyImportBatch.findMany({
      orderBy: { startedAt: 'desc' },
      ...window,
    });
  }

  countBatches(): Promise<number> {
    return this.prisma.client.legacyImportBatch.count();
  }

  findBatch(id: string) {
    return this.prisma.client.legacyImportBatch.findUnique({ where: { id } });
  }

  /** Open refused rows per batch, for a page of batches. */
  async openRefusedByBatch(
    batchIds: readonly string[],
  ): Promise<Map<string, number>> {
    const rows = await this.prisma.client.legacyImportIssue.groupBy({
      by: ['batchId'],
      where: { batchId: { in: [...batchIds] }, ...OPEN_REFUSED_ROW },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.batchId, r._count._all]));
  }

  countRows(where: Prisma.LegacyImportIssueWhereInput): Promise<number> {
    return this.prisma.client.legacyImportIssue.count({ where });
  }

  /** Waiting rows first, then the sheets in the template's own order, then the line. */
  findRows(
    where: Prisma.LegacyImportIssueWhereInput,
    window: { take: number; skip: number },
  ) {
    return this.prisma.client.legacyImportIssue.findMany({
      where,
      orderBy: [
        { resolvedAt: { sort: 'desc', nulls: 'first' } },
        { sheet: 'asc' },
        { lineNumber: 'asc' },
        { id: 'asc' },
      ],
      include: {
        customer: { select: { id: true, legalName: true, ownerUserId: true } },
      },
      ...window,
    });
  }

  findRow(id: string) {
    return this.prisma.client.legacyImportIssue.findUnique({
      where: { id },
      include: { batch: { select: { id: true, actorUserId: true } } },
    });
  }

  /**
   * Decides a refused row. FALSE when somebody else decided it first — the cells go with the decision,
   * so of two people pressing at once exactly one holds the row.
   */
  async decide(
    id: string,
    data: {
      resolution: ImportRowResolution;
      userId: string;
      at: Date;
      /** The name goes too when the row was dropped: nobody became a customer. */
      forgetName?: boolean;
    },
  ): Promise<boolean> {
    const { count } = await this.prisma.client.legacyImportIssue.updateMany({
      where: { id, ...OPEN_REFUSED_ROW },
      data: {
        resolution: data.resolution,
        resolvedAt: data.at,
        resolvedByUserId: data.userId,
        rowDataEnc: null,
        ...(data.forgetName ? { rowName: null } : {}),
      },
    });
    return count === 1;
  }

  /** Puts a row back in the list: it was claimed and could not be written after all. */
  async reopen(
    id: string,
    data: {
      rowDataEnc: string;
      rowName: string | null;
      reasons: Prisma.InputJsonValue;
      detail: string;
      kind: LegacyImportIssueKind;
      collidedWithCustomerId: string | null;
    },
  ): Promise<void> {
    await this.prisma.client.legacyImportIssue.update({
      where: { id },
      data: {
        ...data,
        resolution: null,
        resolvedAt: null,
        resolvedByUserId: null,
      },
    });
  }

  async linkLanded(
    id: string,
    customerId: string,
    rowName: string,
  ): Promise<void> {
    await this.prisma.client.legacyImportIssue.update({
      where: { id },
      data: { customerId, rowName },
    });
  }

  async addRows(
    batchId: string,
    issues: readonly CreateImportIssueInput[],
  ): Promise<void> {
    if (issues.length === 0) return;
    await this.prisma.client.legacyImportIssue.createMany({
      data: issues.map((issue) => ({ ...issue, batchId })),
    });
  }
}
