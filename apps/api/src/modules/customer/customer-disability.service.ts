import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { refusal } from '../../common/domain-refusal-codes';
import {
  CustomerDisabilityRepository,
  type CustomerDisabilityRow,
} from '../../repositories/customer-disability.repository';
import {
  DocumentRepository,
  STORED_FILE_MAX_BYTES,
} from '../../repositories/document.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { signedCopyContentType } from '../insurer/insurer-agreement.config';
import { EncryptionService } from '../security/encryption.service';
import {
  RecordDeletionService,
  REPLACED_REPORT_WORKFLOW,
} from '../record-life/record-deletion.service';
import { CustomerService } from './customer.service';
import {
  allPermanent,
  openedPayload,
  REPORT_CORRECTION_REASON_MIN,
  reportRequest,
  type DisabilityPayload,
  type ReportRequest,
  type SealedDisability,
} from './customer-disability.config';
import type { RecordDisabilityDto } from './dto/customer-disability.dto';

export interface CustomerDisabilityView extends DisabilityPayload {
  /** Null while nothing was ever recorded. */
  updatedAt: Date | null;
  reportSeenByName: string | null;
  reportSeenAt: Date | null;
  reportStoredAt: Date | null;
  reportRequest: ReportRequest;
  /** Days a report another report replaced is kept: said on the screen that replaces it. */
  replacedReportDays: number;
}

const NEVER_ASKED: DisabilityPayload = {
  answer: 'NOT_ASKED',
  kinds: [],
};

/**
 * MODULE 3 ITEM 5 — a customer's disability, behind its own permission.
 *
 * ⛔ What is recorded is never written to an audit row: the trail is read by people who may not read
 * this. It says who recorded, saw or opened, and when.
 *
 * ⛔ And an opening is audited BEFORE the file is handed over, without a `catch`: a report that cannot
 * be recorded as opened is not opened.
 */
@Injectable()
export class CustomerDisabilityService {
  constructor(
    private readonly customers: CustomerService,
    private readonly disabilities: CustomerDisabilityRepository,
    private readonly documents: DocumentRepository,
    private readonly users: UserRepository,
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
    private readonly deletions: RecordDeletionService,
  ) {}

  async read(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<CustomerDisabilityView> {
    await this.person(customerId, actor);
    return this.view(await this.disabilities.find(customerId), actor);
  }

  async record(
    customerId: string,
    dto: RecordDisabilityDto,
    actor: AuthenticatedUser,
  ): Promise<CustomerDisabilityView> {
    await this.person(customerId, actor);
    const isDisability = dto.answer === 'RECORDED';
    const kinds = dto.kinds ?? [];
    if (isDisability && kinds.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'DISABILITY_KIND_MISSING',
          'Name at least one kind of disability.',
        ),
      );
    }
    if (isDisability && kinds.some((entry) => entry.duration === undefined)) {
      throw new UnprocessableEntityException(
        refusal(
          'DISABILITY_DURATION_MISSING',
          'State for each kind whether it is permanent or temporary.',
        ),
      );
    }
    const existing = await this.disabilities.find(customerId);
    if (
      (existing?.updatedAt.toISOString() ?? null) !==
      (dto.openedAt ? new Date(dto.openedAt).toISOString() : null)
    )
      throw this.changedMeanwhile(customerId);

    const id = existing?.id ?? randomUUID();
    const payloadEnc = await this.encryption.encrypt(
      'pii',
      JSON.stringify({
        answer: dto.answer,
        kinds: isDisability
          ? kinds.map(({ kind, duration }) => ({ kind, duration }))
          : [],
      }),
      this.key(id, actor, 'payloadEnc'),
    );
    const saved = existing
      ? await this.disabilities.update(existing, {
          payloadEnc,
          recordedByUserId: actor.id,
          // A report belongs to a disability. When the answer is that there is none, or that it was
          // recorded by mistake, the customer's file no longer points at one.
          ...(isDisability
            ? {}
            : {
                reportDocumentId: null,
                reportSeenByUserId: null,
                reportSeenAt: null,
              }),
        })
      : await this.disabilities.create({
          id,
          customerId,
          payloadEnc,
          recordedByUserId: actor.id,
        });
    if (!saved) throw this.changedMeanwhile(customerId);
    await this.audit.record({
      userId: actor.id,
      action: existing ? 'UPDATE' : 'CREATE',
      entityType: 'CustomerDisability',
      entityId: id,
      afterValue: { customerId },
      isSensitiveDataAccess: true,
    });
    return this.read(customerId, actor);
  }

  /** «اطّلعت على التقرير» — under the name of whoever presses it, once. */
  async reportSeen(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<CustomerDisabilityView> {
    const { row, payload } = await this.withDisability(customerId, actor);
    if (row.reportSeenAt !== null && allPermanent(payload)) {
      throw new ConflictException(
        refusal(
          'DISABILITY_REPORT_ALREADY_SEEN',
          `Customer ${customerId}: the report of a permanent disability was already recorded as seen.`,
        ),
      );
    }
    const saved = await this.disabilities.update(row, {
      reportSeenByUserId: actor.id,
      reportSeenAt: new Date(),
    });
    if (!saved) throw this.changedMeanwhile(customerId);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'CustomerDisability',
      entityId: row.id,
      afterValue: { customerId, reportSeen: true },
      isSensitiveDataAccess: true,
    });
    return this.read(customerId, actor);
  }

  async storeReport(
    customerId: string,
    file: Express.Multer.File | undefined,
    correctionReason: string | undefined,
    actor: AuthenticatedUser,
  ): Promise<CustomerDisabilityView> {
    const { row, payload } = await this.withDisability(customerId, actor);
    const reason = correctionReason?.trim() ?? '';
    // A first copy of a report already seen on paper is the same report, not a second request.
    if (
      row.reportDocumentId !== null &&
      allPermanent(payload) &&
      reason.length < REPORT_CORRECTION_REASON_MIN
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'DISABILITY_REPORT_NOT_ASKED_AGAIN',
          `Customer ${customerId}: the report of a permanent disability is not asked for again. A wrong file is replaced with a written reason.`,
          { الأدنى: REPORT_CORRECTION_REASON_MIN },
        ),
      );
    }
    if (!file || file.buffer.byteLength === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'UPLOAD_FILE_NOT_ATTACHED',
          'Attach the report as a multipart field named "file".',
        ),
      );
    }
    if (file.buffer.byteLength > STORED_FILE_MAX_BYTES) {
      throw new UnprocessableEntityException(
        refusal(
          'MEDICAL_REPORT_TOO_LARGE',
          'The file is larger than 2 MB, which is the most a stored report may be.',
        ),
      );
    }
    const contentType = signedCopyContentType(file.buffer);
    if (contentType === null) {
      throw new UnprocessableEntityException(
        refusal(
          'MEDICAL_REPORT_NOT_PDF_OR_IMAGE',
          'A medical report must be a PDF or an image (PNG or JPEG). The file is read by its content, not by its name.',
        ),
      );
    }
    const sealed = await this.encryption.encryptBytes(
      'pii',
      file.buffer,
      this.key(row.id, actor, 'medicalReport'),
    );
    const documentId = await this.disabilities.storeReport(
      row,
      {
        bytes: sealed.bytes,
        encryptionKeyId: sealed.keyId,
        contentType,
        // ⛔ Not the sender's file name: it is stored in the clear, and it may name the illness.
        fileName: `medical-report.${EXTENSION[contentType] ?? 'bin'}`,
        uploadedByUserId: actor.id,
      },
      // «اطّلعت» was said about the previous file.
      row.reportDocumentId !== null,
    );
    if (documentId === null) throw this.changedMeanwhile(customerId);
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CustomerMedicalReport',
      entityId: documentId,
      afterValue: {
        customerId,
        ...(reason ? { replacedBecause: reason } : {}),
      },
      isSensitiveDataAccess: true,
    });
    return this.read(customerId, actor);
  }

  async openReport(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<{ bytes: Buffer; contentType: string; fileName: string }> {
    await this.person(customerId, actor);
    const row = await this.disabilities.find(customerId);
    const stored = row?.reportDocumentId
      ? await this.documents.findStoredContent(row.reportDocumentId)
      : null;
    if (!row?.reportDocumentId || !stored?.encryptionKeyId)
      throw new NotFoundException('Medical report not found');
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'CustomerMedicalReport',
      entityId: row.reportDocumentId,
      afterValue: { customerId },
      isSensitiveDataAccess: true,
    });
    const bytes = await this.encryption.decryptBytes(
      'pii',
      { keyId: stored.encryptionKeyId, bytes: stored.bytes },
      this.key(row.id, actor, 'medicalReport'),
    );
    return {
      bytes,
      contentType: stored.contentType,
      fileName: `التقرير-الطبي.${EXTENSION[stored.contentType] ?? 'bin'}`,
    };
  }

  private async person(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const customer = await this.customers.findOwnedOrVisible(customerId, actor);
    if (customer.customerType !== 'INDIVIDUAL') {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_FIELD_NOT_FOR_THIS_KIND',
          `Customer ${customerId} is a company: disability does not apply.`,
        ),
      );
    }
  }

  private async withDisability(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<{ row: CustomerDisabilityRow; payload: DisabilityPayload }> {
    await this.person(customerId, actor);
    const row = await this.disabilities.find(customerId);
    const payload = await this.open(row, actor);
    if (row === null || payload.kinds.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'DISABILITY_NOT_RECORDED',
          `Customer ${customerId}: record the disability before its report.`,
        ),
      );
    }
    return { row, payload };
  }

  private async open(
    row: CustomerDisabilityRow | null,
    actor: AuthenticatedUser,
  ): Promise<DisabilityPayload> {
    if (row === null) return NEVER_ASKED;
    return openedPayload(
      JSON.parse(
        await this.encryption.decrypt(
          'pii',
          row.payloadEnc,
          this.key(row.id, actor, 'payloadEnc'),
        ),
      ) as SealedDisability,
    );
  }

  private async view(
    row: CustomerDisabilityRow | null,
    actor: AuthenticatedUser,
  ): Promise<CustomerDisabilityView> {
    const payload = await this.open(row, actor);
    const seenBy = row?.reportSeenByUserId ?? null;
    return {
      ...payload,
      updatedAt: row?.updatedAt ?? null,
      reportSeenByName: seenBy
        ? ((await this.users.displayNamesForUserIds([seenBy])).get(seenBy) ??
          null)
        : null,
      reportSeenAt: row?.reportSeenAt ?? null,
      reportStoredAt: row?.reportDocument?.createdAt ?? null,
      reportRequest: reportRequest(payload, {
        seen: row?.reportSeenAt != null,
        stored: row?.reportDocumentId != null,
      }),
      replacedReportDays: await this.deletions.days(REPLACED_REPORT_WORKFLOW),
    };
  }

  private key(entityId: string, actor: AuthenticatedUser, field: string) {
    return {
      userId: actor.id,
      entityType: 'CustomerDisability',
      entityId,
      field,
    };
  }

  private changedMeanwhile(customerId: string): ConflictException {
    return new ConflictException(
      refusal(
        'CUSTOMER_FILE_CHANGED_MEANWHILE',
        `Customer ${customerId}: this was changed by somebody else after it was opened.`,
      ),
    );
  }
}

const EXTENSION: Readonly<Record<string, string>> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};
