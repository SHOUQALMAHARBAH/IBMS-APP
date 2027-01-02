import { Injectable } from '@nestjs/common';
import type { DeletionNoticeKind } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { OPEN_REFUSED_ROW } from './legacy-import-batch.repository';

export interface LoosePaper {
  id: string;
  documentId: string;
  fileName: string;
  customerId: string;
  customerNumber: number;
  customerName: string;
  uploadedByUserId: string;
  uploadedAt: Date;
  noticeWrittenAt: Date | null;
}

/** Which of its columns a notice names its record in. One for each kind, so a new kind cannot fall into another's. */
const NOTICE_NAMES: Record<
  DeletionNoticeKind,
  (recordId: string) => {
    coBrokeragePaperId?: string;
    importIssueId?: string;
    unsavedPaperId?: string;
  }
> = {
  CO_BROKERAGE_PAPER: (coBrokeragePaperId) => ({ coBrokeragePaperId }),
  IMPORT_ROW: (importIssueId) => ({ importIssueId }),
  UNSAVED_PAPER: (unsavedPaperId) => ({ unsavedPaperId }),
};

/**
 * MODULE 11 — the three things that are deleted after some days, and the notice two of them wait for
 * (owner decisions 233/2, 234/9 and 234/17). What is due and what is told; the deletion of a file is
 * `erase_under_rule`'s.
 */
@Injectable()
export class RecordDeletionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Papers of a co-brokerage case that no record names. `uploadedBy` narrows it to one person's own. */
  loosePapers(uploadedBy: string | null): Promise<LoosePaper[]> {
    return this.prisma.client.$queryRaw<LoosePaper[]>`
      SELECT p."id", p."documentId", d."fileName", p."customerId", c."customerNumber",
             c."legalName" AS "customerName", p."uploadedByUserId", p."uploadedAt",
             n."writtenAt" AS "noticeWrittenAt"
        FROM "CoBrokeragePaper" p
        JOIN "Document" d ON d."id" = p."documentId"
        JOIN "Customer" c ON c."id" = p."customerId"
        LEFT JOIN "RecordDeletionNotice" n ON n."coBrokeragePaperId" = p."id"
       WHERE p."deletedAt" IS NULL
         AND (${uploadedBy}::text IS NULL OR p."uploadedByUserId" = ${uploadedBy})
         AND NOT "co_brokerage_paper_is_attached"(p."documentId")
       ORDER BY p."uploadedAt", p."id"`;
  }

  async activeUserIds(ids: readonly string[]): Promise<Set<string>> {
    const rows = await this.prisma.client.user.findMany({
      where: { id: { in: [...ids] }, isActive: true },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id));
  }

  /** One notice a record, whoever runs first. The moment it carries is the database's own. */
  async writeNotice(
    kind: DeletionNoticeKind,
    recordId: string,
    notifiedUserId: string | null,
  ): Promise<void> {
    await this.prisma.client.recordDeletionNotice.createMany({
      data: [
        {
          kind,
          notifiedUserId,
          ...NOTICE_NAMES[kind](recordId),
        },
      ],
      skipDuplicates: true,
    });
  }

  replacedReports(replacedBefore: Date) {
    return this.prisma.client.replacedMedicalReport.findMany({
      where: { deletedAt: null, replacedAt: { lte: replacedBefore } },
      select: {
        id: true,
        customerId: true,
        documentId: true,
        replacedAt: true,
      },
      orderBy: { replacedAt: 'asc' },
    });
  }

  /**
   * OWNER DECISION 242/3 — the office's own copies whose last day was before `today` (the office's
   * day) and whose sealed file still stands. One that stopped before its end holds sealed parts too,
   * so it is answered with the finished ones.
   */
  officeCopiesPastTheirPeriod(today: Date) {
    return this.prisma.client.officeDataExport.findMany({
      where: { fileDeletedAt: null, availableUntil: { lt: today } },
      select: { id: true },
      orderBy: [{ availableUntil: 'asc' }, { id: 'asc' }],
    });
  }

  /** Refused rows nobody corrected, of files brought in before this moment, still holding their cells. */
  refusedRows(broughtInBefore: Date) {
    return this.prisma.client.legacyImportIssue.findMany({
      where: {
        ...OPEN_REFUSED_ROW,
        batch: { startedAt: { lte: broughtInBefore } },
      },
      select: {
        id: true,
        batchId: true,
        batch: { select: { actorUserId: true, startedAt: true } },
        deletionNotice: { select: { writtenAt: true } },
      },
    });
  }

  /**
   * The cells and the name go; the line, its reasons and the report's counts stay. The notice is in the
   * condition of the write itself, so a row nobody was told about cannot be emptied.
   */
  async emptyRefusedRow(id: string, noticeBefore: Date): Promise<boolean> {
    const { count } = await this.prisma.client.legacyImportIssue.updateMany({
      where: {
        id,
        ...OPEN_REFUSED_ROW,
        deletionNotice: { is: { writtenAt: { lte: noticeBefore } } },
      },
      data: { rowDataEnc: null, rowName: null, cellsDeletedAt: new Date() },
    });
    return count === 1;
  }

  /**
   * The bell: what this person was told is about to be deleted. A paper goes to its uploader, and to
   * the holders of `co-brokerage.manage` when his account is closed; a refused row goes to its importer
   * and to whoever may correct it. Ids only, so that the notice can open the very paper.
   */
  async noticesFor(
    userId: string,
    holds: { coBrokerage: boolean; importCorrection: boolean },
  ): Promise<{ papers: string[]; importBatchIds: string[]; rows: number }> {
    const [papers, rows] = await Promise.all([
      this.prisma.client.$queryRaw<{ id: string }[]>`
        SELECT p."id"
          FROM "RecordDeletionNotice" n
          JOIN "CoBrokeragePaper" p ON p."id" = n."coBrokeragePaperId"
          JOIN "User" u ON u."id" = p."uploadedByUserId"
         WHERE p."deletedAt" IS NULL
           AND (u."id" = ${userId} OR (${holds.coBrokerage} AND NOT u."isActive"))
           AND NOT "co_brokerage_paper_is_attached"(p."documentId")
         ORDER BY n."writtenAt"`,
      this.prisma.client.legacyImportIssue.groupBy({
        by: ['batchId'],
        where: {
          ...OPEN_REFUSED_ROW,
          deletionNotice: { isNot: null },
          ...(holds.importCorrection ? {} : { batch: { actorUserId: userId } }),
        },
        _count: { _all: true },
      }),
    ]);
    return {
      papers: papers.map((p) => p.id),
      importBatchIds: rows.map((r) => r.batchId),
      rows: rows.reduce((sum, r) => sum + r._count._all, 0),
    };
  }
}
