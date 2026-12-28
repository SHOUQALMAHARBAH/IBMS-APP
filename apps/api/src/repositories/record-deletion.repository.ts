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
          ...(kind === 'CO_BROKERAGE_PAPER'
            ? { coBrokeragePaperId: recordId }
            : { importIssueId: recordId }),
        },
      ],
      skipDuplicates: true,
    });
  }

  replacedReports(replacedBefore: Date) {
    return this.prisma.client.replacedMedicalReport.findMany({
      where: { deletedAt: null, replacedAt: { lte: replacedBefore } },
      select: { id: true, customerId: true, documentId: true },
      orderBy: { replacedAt: 'asc' },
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

  /** The bell: what this person was told is about to be deleted. */
  async noticesFor(
    userId: string,
    holds: { coBrokerage: boolean; importCorrection: boolean },
  ): Promise<{ papers: string[]; importBatchIds: string[]; rows: number }> {
    const loose = await this.loosePapers(null);
    const told = loose.filter((p) => p.noticeWrittenAt !== null);
    const active = await this.activeUserIds(
      told.map((p) => p.uploadedByUserId),
    );
    const papers = told
      .filter(
        (p) =>
          p.uploadedByUserId === userId ||
          (holds.coBrokerage && !active.has(p.uploadedByUserId)),
      )
      .map((p) => p.id);
    const rows = await this.prisma.client.legacyImportIssue.findMany({
      where: {
        ...OPEN_REFUSED_ROW,
        deletionNotice: { isNot: null },
        ...(holds.importCorrection ? {} : { batch: { actorUserId: userId } }),
      },
      select: { batchId: true },
    });
    return {
      papers,
      importBatchIds: [...new Set(rows.map((r) => r.batchId))],
      rows: rows.length,
    };
  }
}
