import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { DocumentCategory } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { recordPaperFrom } from '../../common/record-paper.util';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DocumentRepository,
  storeUploadedFile,
} from '../../repositories/document.repository';
import { createHash } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { EncryptionService } from '../security/encryption.service';
import {
  releaseUnsavedPaper,
  UnsavedPaperRepository,
} from '../../repositories/unsaved-paper.repository';
import { paperNotUsable } from './file-paper';

export interface OpenedPaper {
  bytes: Buffer;
  contentType: string;
  byteSize: number;
  sha256: string;
}

/** A paper as it is stored, for the one act that copies it into another organization. */
export interface SealedPaper {
  id: string;
  fileName: string;
  contentType: string;
  bytes: Buffer;
  encryptionKeyId?: string;
}

/**
 * PAPERS ARE UPLOADED, ENCRYPTED, AND THEN FILED BY THE ACT THEY BELONG TO.
 *
 * Seven screens asked for a typed «storage reference», so an identity card was a sentence somebody
 * wrote and nobody could open. A paper is sent here first and answered with its id; the act that
 * follows (`filePaper`) names it. Two steps because the wizard's customer does not exist until its
 * last button, and because an upload route takes ONE file.
 */
@Injectable()
export class PaperService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentRepository,
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
    private readonly unsaved: UnsavedPaperRepository,
  ) {}

  /**
   * `from` is the form the paper was chosen in and the box (owner decision 241/5). Every paper sent
   * here is on the list of unsaved papers from this moment until an act files it; one sent without an
   * address is reminded about all the same, and only cannot be opened from the bell.
   */
  async upload(
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
    from: { formPath?: string; boxName?: string } = {},
  ): Promise<{ id: string; fileName: string }> {
    const paper = recordPaperFrom(file, 'paper');
    if (paper === null) {
      throw new UnprocessableEntityException(
        refusal(
          'UPLOAD_FILE_NOT_ATTACHED',
          'Attach the paper as a multipart field named "file".',
        ),
      );
    }
    const sealed = await this.encryption.encryptBytes('pii', paper.bytes, {
      userId: actor.id,
      entityType: 'Document',
      entityId: actor.id,
      field: 'uploadedPaper',
    });
    const stored = await this.prisma.client.$transaction(async (tx) => {
      const document = await storeUploadedFile(tx, {
        category: 'UNFILED_PAPER',
        // Nobody has said what it is yet; the act that files it does.
        classification: 'HIGHLY_CONFIDENTIAL',
        fileName: paper.fileName,
        contentType: paper.contentType,
        bytes: sealed.bytes,
        encryptionKeyId: sealed.keyId,
        uploadedByUserId: actor.id,
      });
      await tx.unsavedPaper.create({
        data: {
          paperId: document.id,
          uploadedByUserId: actor.id,
          formPath: from.formPath ?? null,
          boxName: from.boxName ?? null,
        },
      });
      return document;
    });
    // ⛔ Not the file's name: it may name the person, and this trail is never corrected.
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Document',
      entityId: stored.id,
      afterValue: { uploaded: true },
      isSensitiveDataAccess: true,
    });
    return { id: stored.id, fileName: stored.fileName };
  }

  /** Refuses before an act that cannot be undone, rather than after it. */
  async assertUnfiled(ids: string[], actorId: string): Promise<void> {
    if (ids.length === 0) return;
    const found = await this.prisma.client.document.findMany({
      where: {
        id: { in: ids },
        category: 'UNFILED_PAPER',
        uploadedByUserId: actorId,
      },
      select: { id: true },
    });
    // One the seven days emptied still reads as unfiled, and holds nothing.
    const deleted = await this.unsaved.deletedAmong(ids);
    const usable = new Set(
      found.map((row) => row.id).filter((id) => !deleted.has(id)),
    );
    for (const id of ids) {
      // The same paper named twice in one act is filed once and then refused.
      if (!usable.delete(id)) throw paperNotUsable(id);
    }
  }

  /** Removes papers this person sent and never filed. Anything else is left alone. */
  async discard(ids: string[], actorId: string): Promise<{ removed: number }> {
    if (ids.length === 0) return { removed: 0 };
    const removed = await this.prisma.client.$transaction(async (tx) => {
      // Locked first: an act filing the same paper at this moment either finds it gone, or keeps it whole.
      const mine = await tx.$queryRaw<{ id: string }[]>`
        SELECT d.id FROM "Document" d
         WHERE d.id = ANY(${ids})
           AND d.category = 'UNFILED_PAPER'
           AND d."uploadedByUserId" = ${actorId}
           -- One the seven days emptied is a record that it was deleted, and stays.
           AND NOT EXISTS (SELECT 1 FROM "UnsavedPaper" u
                            WHERE u."paperId" = d.id AND u."deletedAt" IS NOT NULL)
           FOR UPDATE OF d`;
      const mineIds = mine.map((row) => row.id);
      await tx.unsavedPaper.deleteMany({ where: { paperId: { in: mineIds } } });
      await tx.documentContent.deleteMany({
        where: { documentId: { in: mineIds } },
      });
      await tx.document.deleteMany({ where: { id: { in: mineIds } } });
      return mineIds;
    });
    for (const id of removed) {
      await this.audit.record({
        userId: actorId,
        action: 'DELETE',
        entityType: 'Document',
        entityId: id,
        beforeValue: { uploaded: true, filed: false },
        isSensitiveDataAccess: true,
      });
    }
    return { removed: removed.length };
  }

  /**
   * The bytes of a stored document, readable, and the reading on the record before they leave.
   *
   * `drillDown` is the written reason a paper is opened for (an identity card, a passport — owner
   * decision 241/6). Such an opening has its row whether or not the file was stored encrypted.
   */
  async open(
    documentId: string,
    actorId: string,
    drillDown?: { reason: string },
  ): Promise<OpenedPaper | null> {
    const stored = await this.documents.findStoredContent(documentId);
    if (stored === null) return null;
    const { encryptionKeyId, ...plain } = stored;
    if (encryptionKeyId === null && !drillDown) return plain;
    await this.audit.record({
      userId: actorId,
      action: 'READ',
      entityType: 'Document',
      entityId: documentId,
      afterValue: drillDown
        ? { opened: true, drillDown: true, reason: drillDown.reason }
        : { opened: true },
      isSensitiveDataAccess: true,
    });
    if (encryptionKeyId === null) return plain;
    const bytes = await this.encryption.decryptBytes(
      'pii',
      { keyId: encryptionKeyId, bytes: stored.bytes },
      {
        userId: actorId,
        entityType: 'Document',
        entityId: documentId,
        field: 'uploadedPaper',
      },
    );
    return {
      bytes,
      contentType: stored.contentType,
      byteSize: bytes.byteLength,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
  }

  /** The same, under the name it was sent with, for a route that serves the file. */
  async openNamed(
    documentId: string | null | undefined,
    actorId: string,
  ): Promise<OpenedPaper & { fileName: string }> {
    const document = documentId
      ? await this.documents.findById(documentId)
      : null;
    const opened = document && (await this.open(document.id, actorId));
    if (!opened) {
      throw new NotFoundException('No paper is stored on this record.');
    }
    return { ...opened, fileName: document.fileName };
  }

  /**
   * An unfiled paper as it is stored. The provider uploads a certificate before the organization
   * it belongs to exists, so registering COPIES it into the new one; the provider's own copy is
   * then filed with `keepCopy`, which also stops one paper serving two registrations.
   */
  async sealed(paperId: string, actorId: string): Promise<SealedPaper> {
    await this.assertUnfiled([paperId], actorId);
    const [document, content] = await Promise.all([
      this.documents.findById(paperId),
      this.documents.findStoredContent(paperId),
    ]);
    if (document === null || content === null) throw paperNotUsable(paperId);
    return {
      id: paperId,
      fileName: document.fileName,
      contentType: content.contentType,
      bytes: content.bytes,
      encryptionKeyId: content.encryptionKeyId ?? undefined,
    };
  }

  /**
   * MODULE 19, PART 2 — a paper that reached this organization through the insurer's portal, kept in its own
   * store as this person's unfiled paper. The act that follows files it like any other.
   */
  async take(
    paper: {
      fileName: string;
      contentType: string;
      bytes: Uint8Array;
      encryptionKeyId: string;
    },
    actorId: string,
  ): Promise<string> {
    const stored = await this.prisma.client.$transaction((tx) =>
      storeUploadedFile(tx, {
        category: 'UNFILED_PAPER',
        classification: 'HIGHLY_CONFIDENTIAL',
        fileName: paper.fileName,
        contentType: paper.contentType,
        bytes: Buffer.from(paper.bytes),
        encryptionKeyId: paper.encryptionKeyId,
        uploadedByUserId: actorId,
      }),
    );
    return stored.id;
  }

  async keepCopy(
    paperId: string,
    category: DocumentCategory,
    actorId: string,
  ): Promise<void> {
    await this.prisma.client.$transaction(async (tx) => {
      // Kept is saved: `sealed` has already refused one the seven days emptied.
      await releaseUnsavedPaper(tx, paperId, actorId);
      await tx.document.updateMany({
        where: {
          id: paperId,
          category: 'UNFILED_PAPER',
          uploadedByUserId: actorId,
        },
        data: { category },
      });
    });
  }

  /**
   * The papers a form was opened with from the bell: which of them this person may still save, and in
   * which box each was chosen. One that is not his, that was saved since, or that is gone is simply not
   * among them, and the caller is told nothing more about it.
   */
  async unsavedOfMine(
    ids: string[],
    actorId: string,
  ): Promise<{
    waiting: { id: string; fileName: string; boxName: string | null }[];
    gone: string[];
  }> {
    const waiting = await this.unsaved.mine(actorId, ids);
    const found = new Set(waiting.map((paper) => paper.id));
    return { waiting, gone: ids.filter((id) => !found.has(id)) };
  }
}
