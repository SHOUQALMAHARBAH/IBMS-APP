import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { AuditService } from '../audit/audit.service';
import { InsurerService } from './insurer.service';
import {
  InsurerAgreementRepository,
  type InsurerAgreementTerms,
} from '../../repositories/insurer-agreement.repository';
import { VendorRepository } from '../../repositories/vendor.repository';
import { DataProcessingAgreementRepository } from '../../repositories/data-processing-agreement.repository';
import {
  EMPTY_TERMS,
  deriveAgreementView,
  deriveDpaView,
  sameTerms,
  signedCopyContentType,
  termsOf,
  type InsurerAgreementRecord,
  type InsurerDpaView,
} from './insurer-agreement.config';
import type { RecordInsurerAgreementDto } from './dto/record-insurer-agreement.dto';
import { parseCalendarDate } from '../../common/calendar-date.util';
import { refusal } from '../../common/domain-refusal-codes';
import {
  DocumentRepository,
  STORED_FILE_MAX_BYTES,
} from '../../repositories/document.repository';
import { storedFileName } from '../../common/content-disposition.util';

/**
 * MODULE 5 PART 1 — the office's agreement with one insurer (owner decision 211).
 *
 * ⛔ NOTHING IN THIS SERVICE COMPUTES A DEADLINE OR AN AMOUNT, and it imports nothing from the
 * invoice, receipt, remittance or commission modules. The terms go in as the office entered them
 * and come out the same.
 */
@Injectable()
export class InsurerAgreementService {
  constructor(
    private readonly agreements: InsurerAgreementRepository,
    private readonly insurers: InsurerService,
    private readonly vendors: VendorRepository,
    private readonly dpas: DataProcessingAgreementRepository,
    private readonly audit: AuditService,
    private readonly documents: DocumentRepository,
  ) {}

  async read(insurerId: string): Promise<InsurerAgreementRecord> {
    // 404s for an insurer this office does not hold — the tenant-scoped client cannot see another
    // office's, so «not found» is the only answer there is.
    await this.insurers.get(insurerId);
    const today = new Date();
    const chain = await this.agreements.listChain(insurerId);
    const inForce = chain.find((row) => row.effectiveTo === null) ?? null;
    // The chain is newest first, so the row a row superseded is the one AFTER it.
    const view = (row: (typeof chain)[number]) =>
      deriveAgreementView(row, today, chain[chain.indexOf(row) + 1] ?? null);
    return {
      inForce: inForce === null ? null : view(inForce),
      history: chain.filter((row) => row.effectiveTo !== null).map(view),
      dataProcessingAgreement: await this.dpaOf(insurerId),
    };
  }

  /**
   * Record a new version of the terms.
   *
   * ⚠️ THE DATA-PROCESSING AGREEMENT NEVER STOPS THIS (module 5 Part 2). Its state at the moment
   * of the save is written into the audit row — `dataProcessingAgreementState` — so «the office
   * recorded commercial terms with a company it held no data-processing agreement with» is a
   * fact somebody can later read, and the response carries the same state for the screen to warn
   * with. Refusing would be the over-tightening her standing rule forbids: the harm of a missing
   * paper is the office's own and is reversible.
   */
  async record(
    insurerId: string,
    dto: RecordInsurerAgreementDto,
    actorUserId: string,
  ): Promise<InsurerAgreementRecord> {
    await this.insurers.get(insurerId);

    const terms: InsurerAgreementTerms = {
      ...EMPTY_TERMS,
      agreementReference: dto.agreementReference?.trim() || null,
      startsOn:
        dto.startsOn === undefined
          ? null
          : parseCalendarDate(dto.startsOn, 'startsOn'),
      endsOn:
        dto.endsOn === undefined
          ? null
          : parseCalendarDate(dto.endsOn, 'endsOn'),
      signedFileRef: dto.signedFileRef?.trim() || null,
      premiumCollectionBy: dto.premiumCollectionBy ?? null,
      remittanceDays: dto.remittanceDays ?? null,
      remittanceBasis: dto.remittanceBasis ?? null,
      maxClientCreditDays: dto.maxClientCreditDays ?? null,
      quoteResponseDays: dto.quoteResponseDays ?? null,
      claimResponseDays: dto.claimResponseDays ?? null,
      commissionPaymentDays: dto.commissionPaymentDays ?? null,
      commissionSettlementCycle: dto.commissionSettlementCycle ?? null,
      commissionEarning: dto.commissionEarning ?? null,
    };

    if (
      terms.startsOn !== null &&
      terms.endsOn !== null &&
      terms.endsOn.getTime() < terms.startsOn.getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'PERIOD_END_BEFORE_START',
          'The agreement ends before it starts. Check the two dates.',
        ),
      );
    }

    const current = await this.agreements.findInForce(insurerId);

    // SAVING THE FORM UNCHANGED ADDS NO ROW — and so does saving an empty form where nothing is
    // recorded. A chain whose links repeat each other is a history nobody can read.
    if (sameTerms(terms, current === null ? EMPTY_TERMS : termsOf(current))) {
      return this.read(insurerId);
    }

    const dpa = await this.dpaOf(insurerId);

    let created: Awaited<
      ReturnType<InsurerAgreementRepository['recordVersion']>
    >;
    try {
      created = await this.agreements.recordVersion({
        insurerId,
        terms,
        changeNote: dto.changeNote?.trim() || null,
        // An ordinary change neither suspends nor lifts, and does not drop the signed copy:
        // all three are carried from the row it supersedes.
        suspended: current?.suspended ?? false,
        suspensionNote: current?.suspended ? current.suspensionNote : null,
        signedCopyDocumentId: current?.signedCopyDocumentId ?? null,
        createdByUserId: actorUserId,
        at: new Date(),
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'Another change to this agreement was recorded while yours was being saved. Reload the agreement and record your change again — yours was not stored.',
        );
      }
      throw err;
    }

    await this.audit.record({
      userId: actorUserId,
      action: current === null ? 'CREATE' : 'UPDATE',
      entityType: 'InsurerAgreement',
      entityId: created.id,
      beforeValue:
        current === null
          ? undefined
          : { supersededId: current.id, ...auditTerms(termsOf(current)) },
      afterValue: {
        insurerId,
        ...auditTerms(terms),
        changeNote: created.changeNote,
        // Recorded, never enforced — see the method's own paragraph.
        dataProcessingAgreementState: dpa.state,
      },
    });

    return this.read(insurerId);
  }

  /**
   * OWNER DECISION 217 — «موقوفة», and its lifting. EACH IS A NEW DATED ROW.
   *
   * The terms are copied untouched; only the flag and the written reason differ, so the chain
   * reads «suspended on this date, by this person, for this reason» and later «lifted…» exactly
   * as it reads any other change. ⛔ NOTHING IS BLOCKED BY IT: no route reads `suspended` to
   * refuse an act. The warning inside a new request for quotes is module 6's.
   */
  async setSuspension(
    insurerId: string,
    suspend: boolean,
    reason: string,
    actorUserId: string,
  ): Promise<InsurerAgreementRecord> {
    await this.insurers.get(insurerId);
    const current = await this.agreements.findInForce(insurerId);
    if (current === null) {
      throw new UnprocessableEntityException(
        refusal(
          'INSURER_AGREEMENT_NOT_RECORDED',
          'No agreement is recorded with this insurer yet, so there is nothing to suspend. Record the agreement first.',
        ),
      );
    }
    if (current.suspended === suspend) {
      throw new ConflictException(
        suspend
          ? refusal(
              'INSURER_AGREEMENT_ALREADY_SUSPENDED',
              'This agreement is already suspended.',
            )
          : refusal(
              'INSURER_AGREEMENT_NOT_SUSPENDED',
              'This agreement is not suspended, so there is no suspension to lift.',
            ),
      );
    }
    const created = await this.append(insurerId, {
      terms: termsOf(current),
      changeNote: null,
      suspended: suspend,
      suspensionNote: reason.trim(),
      signedCopyDocumentId: current.signedCopyDocumentId,
      createdByUserId: actorUserId,
    });
    await this.audit.record({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'InsurerAgreement',
      entityId: created.id,
      beforeValue: { supersededId: current.id, suspended: current.suspended },
      afterValue: {
        insurerId,
        // An UPDATE in a filtered trail cannot be told from an edit of terms; this names the act.
        act: suspend ? 'SUSPEND' : 'LIFT_SUSPENSION',
        suspended: suspend,
        reason: created.suspensionNote,
      },
    });
    return this.read(insurerId);
  }

  /**
   * OWNER DECISION 215 item 6 — the signed copy ITSELF, stored the way a certificate is.
   *
   * A new dated row, like every other change, pointing at the new file; the terms are the row
   * in force's, untouched (or empty, when the copy is the first thing recorded about this
   * insurer). The text line `signedFileRef` is not touched: it stays, optional.
   */
  async attachSignedCopy(
    insurerId: string,
    file: { originalname: string; buffer: Buffer } | undefined,
    actorUserId: string,
  ): Promise<InsurerAgreementRecord> {
    await this.insurers.get(insurerId);
    if (!file || file.buffer.byteLength === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'UPLOAD_FILE_NOT_ATTACHED',
          'Attach the file as a multipart field named "file".',
        ),
      );
    }
    if (file.buffer.byteLength > STORED_FILE_MAX_BYTES) {
      throw new UnprocessableEntityException(
        refusal(
          'SIGNED_COPY_FILE_TOO_LARGE',
          'The file is larger than 2 MB, which is the most a signed copy may be.',
        ),
      );
    }
    const contentType = signedCopyContentType(file.buffer);
    if (contentType === null) {
      throw new UnprocessableEntityException(
        refusal(
          'SIGNED_COPY_NOT_PDF_OR_IMAGE',
          'The signed copy must be a PDF or an image (PNG or JPEG). The file is read by its content, not by its name.',
        ),
      );
    }
    const current = await this.agreements.findInForce(insurerId);
    const fallback =
      contentType === 'application/pdf'
        ? 'agreement.pdf'
        : contentType === 'image/png'
          ? 'agreement.png'
          : 'agreement.jpg';
    const created = await this.append(insurerId, {
      terms: current === null ? EMPTY_TERMS : termsOf(current),
      changeNote: null,
      suspended: current?.suspended ?? false,
      suspensionNote: current?.suspended ? current.suspensionNote : null,
      signedCopyDocumentId: null,
      signedCopyFile: {
        fileName: storedFileName(file.originalname, fallback),
        contentType,
        bytes: file.buffer,
      },
      createdByUserId: actorUserId,
    });
    await this.audit.record({
      userId: actorUserId,
      action: current === null ? 'CREATE' : 'UPDATE',
      entityType: 'InsurerAgreement',
      entityId: created.id,
      beforeValue:
        current === null
          ? undefined
          : {
              supersededId: current.id,
              signedCopyDocumentId: current.signedCopyDocumentId,
            },
      afterValue: {
        insurerId,
        act: 'ATTACH_SIGNED_COPY',
        // The stored file by id — never its bytes, on a table nothing can edit.
        signedCopyDocumentId: created.signedCopyDocumentId,
        contentType,
        byteSize: file.buffer.byteLength,
      },
    });
    return this.read(insurerId);
  }

  /** The signed copy one row points at — for whoever may read the agreement. */
  async signedCopy(
    insurerId: string,
    rowId: string,
  ): Promise<{
    bytes: Buffer;
    contentType: string;
    byteSize: number;
    sha256: string;
    fileName: string;
  }> {
    await this.insurers.get(insurerId);
    const row = await this.agreements.findRow(insurerId, rowId);
    if (row === null || row.signedCopyDocumentId === null) {
      throw new NotFoundException('This agreement row has no signed copy.');
    }
    const [document, stored] = await Promise.all([
      this.documents.findById(row.signedCopyDocumentId),
      this.documents.findStoredContent(row.signedCopyDocumentId),
    ]);
    if (document === null || stored === null) {
      throw new NotFoundException('This agreement row has no signed copy.');
    }
    return { ...stored, fileName: document.fileName };
  }

  /** The insurers whose agreement in force is «موقوفة» — for the mark on the insurers list. */
  async suspendedInsurerIds(): Promise<{ insurerIds: string[] }> {
    return { insurerIds: await this.agreements.suspendedInsurerIds() };
  }

  /** One appended row, with the «somebody else got there first» answer every append shares. */
  private async append(
    insurerId: string,
    input: Omit<
      Parameters<InsurerAgreementRepository['recordVersion']>[0],
      'insurerId' | 'at'
    >,
  ) {
    try {
      return await this.agreements.recordVersion({
        insurerId,
        ...input,
        at: new Date(),
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'Another change to this agreement was recorded while yours was being saved. Reload the agreement and try again.',
        );
      }
      throw err;
    }
  }

  private async dpaOf(insurerId: string): Promise<InsurerDpaView> {
    const vendor = await this.vendors.findByInsurerId(insurerId);
    if (vendor === null) return deriveDpaView(null, null);
    return deriveDpaView(
      vendor,
      await this.dpas.findActiveByVendorId(vendor.id),
    );
  }
}

function auditTerms(terms: InsurerAgreementTerms): Record<string, unknown> {
  return {
    ...terms,
    startsOn: terms.startsOn?.toISOString().slice(0, 10) ?? null,
    endsOn: terms.endsOn?.toISOString().slice(0, 10) ?? null,
  };
}
