import { createHash } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { GateActorSide, GateDocumentPurpose } from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import type { TenantTransactionClient } from '../../prisma/tenant-scope.extension';
import {
  InsurerGateRepository,
  type GateParties,
} from '../../repositories/insurer-gate.repository';
import { RfqService } from '../rfq/rfq.service';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PaperService, type OpenedPaper } from '../paper/paper.service';
import { EncryptionService } from '../security/encryption.service';
import { GATE_CODES } from './insurer-gate.config';

/** A paper ready to cross, encrypted, with the fingerprint of what it says. */
export interface GatePaper {
  paperId: string;
  fileName: string;
  contentType: string;
  byteSize: number;
  sha256: string;
  bytes: Uint8Array<ArrayBuffer>;
  encryptionKeyId: string;
}

export interface GatePaperPlace {
  purpose: GateDocumentPurpose;
  label: string;
  isMedical?: boolean;
  gatePolicyId?: string;
  gateInformationRequestId?: string;
  gateChangeId?: string;
  gateCompanyNoticeId?: string;
}

/** Who opens a medical paper of a request: a code of the company, and a code of the office. */
export const MEDICAL_PAPER_CODE = {
  COMPANY: GATE_CODES.medical,
  OFFICE: 'claim.medical-document.read',
} as const;

const fingerprint = (plain: Buffer): string =>
  createHash('sha256').update(plain).digest('hex');

/**
 * MODULE 19, PART 2, ITEM 9 — PAPERS THAT CROSS BETWEEN AN OFFICE AND A COMPANY.
 *
 * A paper is uploaded where every paper is (`POST /papers`: the same encrypted store, the same limits) and
 * the act that sends it COPIES it here, still encrypted. The sender's own unfiled copy is then removed, so
 * one paper stands in one place, and that place is a record both sides read.
 */
@Injectable()
export class GateDocumentService {
  constructor(
    private readonly gate: InsurerGateRepository,
    private readonly papers: PaperService,
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
    private readonly rfqs: RfqService,
  ) {}

  /** Read before the act, so a paper that cannot be used refuses it whole. `actor` is who uploaded it. */
  async ready(
    paperId: string,
    actor: Pick<AuthenticatedUser, 'id'>,
  ): Promise<GatePaper> {
    const sealed = await this.papers.sealed(paperId, actor.id);
    return this.asGatePaper(paperId, sealed, actor.id);
  }

  async asGatePaper(
    paperId: string,
    stored: {
      fileName: string;
      contentType: string;
      bytes: Uint8Array;
      encryptionKeyId?: string | null;
    },
    actorId: string,
  ): Promise<GatePaper> {
    const context = {
      userId: actorId,
      entityType: 'Document',
      entityId: paperId,
      field: 'uploadedPaper',
    };
    const held = Buffer.from(stored.bytes);
    // Every paper uploaded since module 7 is encrypted; an older one is encrypted before it leaves.
    const plain = stored.encryptionKeyId
      ? await this.encryption.decryptBytes(
          'pii',
          { keyId: stored.encryptionKeyId, bytes: held },
          context,
        )
      : held;
    const sealed = stored.encryptionKeyId
      ? { keyId: stored.encryptionKeyId, bytes: held }
      : await this.encryption.encryptBytes('pii', plain, context);
    return {
      paperId,
      fileName: stored.fileName,
      contentType: stored.contentType,
      byteSize: plain.byteLength,
      sha256: fingerprint(plain),
      bytes: new Uint8Array(sealed.bytes),
      encryptionKeyId: sealed.keyId,
    };
  }

  async send(
    tx: TenantTransactionClient,
    parties: GateParties,
    paper: GatePaper,
    place: GatePaperPlace,
    by: { side: Exclude<GateActorSide, 'SYSTEM'>; id: string; name: string },
  ): Promise<string> {
    const { fileName, contentType, byteSize, sha256, bytes, encryptionKeyId } =
      paper;
    const row = await tx.gateDocument.create({
      data: {
        officeOrganizationId: parties.officeOrganizationId,
        companyOrganizationId: parties.companyOrganizationId,
        gateRequestId: parties.id,
        ...place,
        fileName,
        contentType,
        byteSize,
        sha256,
        bytes,
        encryptionKeyId,
        uploadedBySide: by.side,
        uploadedByUserId: by.id,
        uploadedByName: by.name,
      },
      select: { id: true },
    });
    return row.id;
  }

  /** The last file of a policy as it was sent, to be sent once more. */
  async sentBefore(documentId: string): Promise<GatePaper | null> {
    const row = await this.gate.documentWithBytes(documentId);
    if (row === null) return null;
    return { ...row, paperId: documentId, bytes: new Uint8Array(row.bytes) };
  }

  /** The sender's own copies, once the act has kept its own. */
  async letGo(
    paperIds: string[],
    actor: Pick<AuthenticatedUser, 'id'>,
  ): Promise<void> {
    await this.papers.discard(paperIds, actor.id);
  }

  /** Reads a stored paper back and says whether it is the one that was sent. */
  async readsWhole(
    row: {
      id: string;
      bytes: Uint8Array;
      encryptionKeyId: string;
      sha256: string;
    },
    actorId: string,
  ): Promise<boolean> {
    const plain = await this.encryption.decryptBytes(
      'pii',
      { keyId: row.encryptionKeyId, bytes: Buffer.from(row.bytes) },
      {
        userId: actorId,
        entityType: 'GateDocument',
        entityId: row.id,
        field: 'bytes',
      },
    );
    return fingerprint(plain) === row.sha256;
  }

  /**
   * Opens one, for either side. A medical paper is LISTED for everyone who reads the request and opened
   * only by whoever holds the code for it; the opening is written down before the bytes leave.
   */
  async open(
    id: string,
    side: 'OFFICE' | 'COMPANY',
    actor: AuthenticatedUser,
    /** Of a company's notice, whose policy the caller already found to be this reader's (module 17). */
    ofNoticeId?: string,
  ): Promise<OpenedPaper & { fileName: string }> {
    const row = await this.gate.documentWithBytes(id);
    const mine =
      side === 'COMPANY'
        ? row?.companyOrganizationId
        : row?.officeOrganizationId;
    if (
      row === null ||
      mine !== actor.organizationId ||
      (ofNoticeId !== undefined && row.gateCompanyNoticeId !== ofNoticeId)
    ) {
      throw new NotFoundException('Paper not found');
    }
    // In the office it is a paper of a customer: whoever may not open him, or a file closed since, does not.
    if (side === 'OFFICE' && ofNoticeId === undefined) {
      await this.rfqs.findVisibleSubmission(
        row.gateRequest.rfqInsurerId,
        actor,
      );
    }
    const code = MEDICAL_PAPER_CODE[side];
    if (row.isMedical && !actor.permissions.has(code)) {
      throw new ForbiddenException(
        refusal(
          'GATE_MEDICAL_PAPER_NEEDS_ITS_CODE',
          `A medical paper is opened only by a holder of ${code}.`,
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'GateDocument',
      entityId: id,
      afterValue: { opened: true, isMedical: row.isMedical },
      isSensitiveDataAccess: true,
    });
    const bytes = await this.encryption.decryptBytes(
      'pii',
      { keyId: row.encryptionKeyId, bytes: Buffer.from(row.bytes) },
      {
        userId: actor.id,
        entityType: 'GateDocument',
        entityId: id,
        field: 'bytes',
      },
    );
    return {
      bytes,
      fileName: row.fileName,
      contentType: row.contentType,
      byteSize: bytes.byteLength,
      sha256: row.sha256,
    };
  }
}
