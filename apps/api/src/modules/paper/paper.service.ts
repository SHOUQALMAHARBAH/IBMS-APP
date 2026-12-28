import { Injectable, UnprocessableEntityException } from '@nestjs/common';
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
  ) {}

  async upload(
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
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
    const stored = await this.prisma.client.$transaction((tx) =>
      storeUploadedFile(tx, {
        category: 'UNFILED_PAPER',
        // Nobody has said what it is yet; the act that files it does.
        classification: 'HIGHLY_CONFIDENTIAL',
        fileName: paper.fileName,
        contentType: paper.contentType,
        bytes: sealed.bytes,
        encryptionKeyId: sealed.keyId,
        uploadedByUserId: actor.id,
      }),
    );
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
    const usable = new Set(found.map((row) => row.id));
    for (const id of ids) {
      // The same paper named twice in one act is filed once and then refused.
      if (!usable.delete(id)) throw paperNotUsable(id);
    }
  }

  /** Removes papers this person sent and never filed. Anything else is left alone. */
  async discard(ids: string[], actorId: string): Promise<{ removed: number }> {
    const where = {
      id: { in: ids },
      category: 'UNFILED_PAPER' as const,
      uploadedByUserId: actorId,
    };
    return this.prisma.client.$transaction(async (tx) => {
      const mine = await tx.document.findMany({ where, select: { id: true } });
      const mineIds = mine.map((row) => row.id);
      await tx.documentContent.deleteMany({
        where: { documentId: { in: mineIds } },
      });
      const { count } = await tx.document.deleteMany({
        where: { ...where, id: { in: mineIds } },
      });
      return { removed: count };
    });
  }

  /** The bytes of a stored document, readable, and the reading on the record before they leave. */
  async open(documentId: string, actorId: string): Promise<OpenedPaper | null> {
    const stored = await this.documents.findStoredContent(documentId);
    if (stored === null) return null;
    const { encryptionKeyId, ...plain } = stored;
    if (encryptionKeyId === null) return plain;
    await this.audit.record({
      userId: actorId,
      action: 'READ',
      entityType: 'Document',
      entityId: documentId,
      afterValue: { opened: true },
      isSensitiveDataAccess: true,
    });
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

  async keepCopy(
    paperId: string,
    category: DocumentCategory,
    actorId: string,
  ): Promise<void> {
    await this.prisma.client.document.updateMany({
      where: {
        id: paperId,
        category: 'UNFILED_PAPER',
        uploadedByUserId: actorId,
      },
      data: { category },
    });
  }
}
