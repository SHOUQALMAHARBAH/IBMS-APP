import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';

/** A paper that waits for the form it was uploaded in, as the nightly sweep and the list see it. */
export interface WaitingUnsavedPaper {
  id: string;
  paperId: string;
  uploadedByUserId: string;
  uploadedAt: Date;
  noticeWrittenAt: Date | null;
}

/** The same, for the bell of the person who may still save it or of whoever reads the office's records. */
export interface UnsavedPaperForBell {
  /** The paper's own id: what the form is opened with, and what its box then holds. */
  id: string;
  formPath: string | null;
  mine: boolean;
  noticed: boolean;
  /** Old enough that the form it was chosen in is taken to be closed. */
  leftBehind: boolean;
}

export interface UnsavedPaperOfMine {
  id: string;
  fileName: string;
  boxName: string | null;
}

/**
 * OWNER DECISION 241/5 — the rows that say a paper was uploaded and is not saved yet.
 *
 * «Unsaved» is read off the paper itself each time (`Document.category = 'UNFILED_PAPER'`, its bytes
 * still there), so an act that files a paper by any way makes it saved. The row is removed with the
 * filing or with the uploader's own removal; a row the rule deleted stays and says so.
 */
@Injectable()
export class UnsavedPaperRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Unsaved papers that nothing keeps: not filed, named by no record and by no kept draft.
   * ⛔ The condition is the erasure's own, read here only so that no notice is written about a paper
   * that would then be refused.
   */
  waiting(): Promise<WaitingUnsavedPaper[]> {
    return this.prisma.client.$queryRaw<WaitingUnsavedPaper[]>`
      SELECT u."id", u."paperId", u."uploadedByUserId", u."uploadedAt", n."writtenAt" AS "noticeWrittenAt"
        FROM "UnsavedPaper" u
        JOIN "Document" d ON d."id" = u."paperId"
        JOIN "DocumentContent" b ON b."documentId" = d."id"
        LEFT JOIN "RecordDeletionNotice" n ON n."unsavedPaperId" = u."id"
       WHERE u."deletedAt" IS NULL AND u."keptByDraftId" IS NULL
         AND d."category" = 'UNFILED_PAPER' AND d."policyId" IS NULL AND d."customerId" IS NULL
         AND b."erasedAt" IS NULL
         AND NOT "unsaved_paper_is_named"(u."paperId")
       ORDER BY u."uploadedAt", u."id"`;
  }

  /**
   * The bell. A paper rings for its uploader; one whose uploader's account is closed, and that was
   * told about, rings for whoever reads the office's records, since nobody else can save it.
   */
  forBell(
    userId: string,
    readsOfficeRecords: boolean,
    ringsAfterMinutes: number,
  ): Promise<UnsavedPaperForBell[]> {
    return this.prisma.client.$queryRaw<UnsavedPaperForBell[]>`
      SELECT u."paperId" AS "id", u."formPath", (u."uploadedByUserId" = ${userId}) AS "mine",
             (n."id" IS NOT NULL) AS "noticed",
             (u."uploadedAt" <= (now() AT TIME ZONE 'UTC') - make_interval(mins => ${ringsAfterMinutes}::int)) AS "leftBehind"
        FROM "UnsavedPaper" u
        JOIN "Document" d ON d."id" = u."paperId"
        JOIN "DocumentContent" b ON b."documentId" = d."id"
        JOIN "User" w ON w."id" = u."uploadedByUserId"
        LEFT JOIN "RecordDeletionNotice" n ON n."unsavedPaperId" = u."id"
       WHERE u."deletedAt" IS NULL AND u."keptByDraftId" IS NULL
         AND d."category" = 'UNFILED_PAPER' AND b."erasedAt" IS NULL
         AND (u."uploadedByUserId" = ${userId}
              OR (${readsOfficeRecords} AND NOT w."isActive" AND n."id" IS NOT NULL))
         -- The bell does not say what the deletion would not count: a paper a record names stays.
         AND NOT "unsaved_paper_is_named"(u."paperId")
       ORDER BY u."uploadedAt", u."id"`;
  }

  /** Of the papers asked for, those this person uploaded and may still save. */
  mine(userId: string, ids: readonly string[]): Promise<UnsavedPaperOfMine[]> {
    return this.prisma.client.$queryRaw<UnsavedPaperOfMine[]>`
      SELECT d."id", d."fileName", u."boxName"
        FROM "UnsavedPaper" u
        JOIN "Document" d ON d."id" = u."paperId"
        JOIN "DocumentContent" b ON b."documentId" = d."id"
       WHERE u."paperId" = ANY(${[...ids]}) AND u."uploadedByUserId" = ${userId}
         AND u."deletedAt" IS NULL AND d."category" = 'UNFILED_PAPER' AND b."erasedAt" IS NULL`;
  }

  /** What «مستندات بلا سجل» needs to say how long each of these has. */
  async standingOf(paperIds: readonly string[]) {
    return this.prisma.client.unsavedPaper.findMany({
      where: { paperId: { in: [...paperIds] }, deletedAt: null },
      select: {
        paperId: true,
        uploadedAt: true,
        keptByDraftId: true,
        notice: { select: { writtenAt: true } },
      },
    });
  }

  /** Papers the rule already emptied: their rows still read as unfiled, and they are usable by nobody. */
  async deletedAmong(paperIds: readonly string[]): Promise<Set<string>> {
    const rows = await this.prisma.client.unsavedPaper.findMany({
      where: { paperId: { in: [...paperIds] }, deletedAt: { not: null } },
      select: { paperId: true },
    });
    return new Set(rows.map((row) => row.paperId));
  }
}

/**
 * A paper stops being «unsaved» in the act that files it. Refuses one the rule already emptied: its
 * row still reads as unfiled, and filing it would put an empty file on a record.
 *
 * Its own write comes first, so of this act and the nightly deletion one waits for the other.
 */
export async function releaseUnsavedPaper(
  tx: TenantTransactionClient,
  paperId: string,
  uploadedByUserId: string,
): Promise<'released' | 'not-tracked' | 'deleted-by-the-rule'> {
  const { count } = await tx.unsavedPaper.deleteMany({
    where: { paperId, uploadedByUserId, deletedAt: null },
  });
  if (count > 0) return 'released';
  const deleted = await tx.unsavedPaper.count({
    where: { paperId, deletedAt: { not: null } },
  });
  return deleted > 0 ? 'deleted-by-the-rule' : 'not-tracked';
}
