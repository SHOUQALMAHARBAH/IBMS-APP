import { ServiceRequestRepository } from '../../repositories/service-request.repository';
import { EncryptionService } from '../security/encryption.service';
import { decryptEntityFields } from '../security/encrypted-fields';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { LEGAL_VALUE_NAME_AR } from '../compliance-risk/legal-value-names.config';
import { Prisma, type ClaimStatus } from '@ibms/db';
import type { AuthenticatedUser } from '../auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { businessDayOptionsFor } from '../calendar/working-calendar.config';
import { LegalValueService } from '../compliance-risk/legal-value.service';
import { LossRatioService } from '../loss-ratio/loss-ratio.service';
import {
  handPackage,
  plainFileName,
  type HandedPackage,
} from '../../common/protected-zip';
import { buildPlainDocx } from '../insurer/word-form/word-form-writer';
import { signedCopyContentType } from '../insurer/insurer-agreement.config';
import { refusal } from '../../common/domain-refusal-codes';
import { discardedRefusal } from '../../common/discard.config';
import { uploadedName } from '../../common/content-disposition.util';
import { quantizeMoney } from '../../common/money.util';
import {
  ClaimFollowRepository,
  type StoredPaperInput,
} from '../../repositories/claim-follow.repository';
import {
  DocumentRepository,
  STORED_FILE_MAX_BYTES,
} from '../../repositories/document.repository';
import type { ClaimWithContext } from '../../repositories/claim.repository';
import { ClaimService, type ClaimView } from './claim.service';
import { classifyInsuranceLine, isClaimFollowUpDue } from './claim.config';
import {
  adjusterLicenceExpired,
  calendarDaysBetween,
  CLAIM_COMPANY_DECISION_DAYS_CODE,
  CLAIM_CUSTOMER_INFORM,
  CLAIM_LINE_FAMILIES,
  CLAIM_MEDICAL_DOCUMENT_READ,
  CLAIM_NOTICE_CHANNELS_NOT_APPROVED,
  CLAIM_REASON_MIN_LENGTH,
  companyDecisionAuditSnapshot,
  companyDecisionPeriod,
  customerNoticeAuditSnapshot,
  isClaimStale,
  MOTOR_CLAIM_REFERENCE_CODES,
  type CompanyDecisionPeriodView,
} from './claim-follow.config';
import type {
  ClaimPapersAskedDto,
  ClaimPapersCompleteDto,
  CreateClaimRequiredPaperDto,
  HandOverClaimsDto,
  ReassignClaimDto,
  RecordClaimAdjusterDto,
  RecordCompanyDecisionDto,
  ReopenClaimDto,
  SendClaimToCompanyDto,
  TellClaimCustomerDto,
  UploadClaimPaperDto,
} from './dto/claim-follow.dto';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

export interface ClaimPaperView {
  id: string;
  title: string;
  fileName: string;
  isMedical: boolean;
  /** False for a paper noted before module 10, which carries a reference and no stored file. */
  hasFile: boolean;
  /** False for a medical paper when this reader does not hold its code: the row is shown, the
   *  file is not offered. */
  canOpen: boolean;
  requiredPaperId: string | null;
  uploadedAt: Date;
}

export interface ClaimFileView {
  claim: ClaimView;
  /** Item 9 — the company's 14 days, counted only from the day it held the papers complete. */
  decisionPeriod: CompanyDecisionPeriodView & {
    /** The legal-values row the figure was read from; null when none is in force. */
    sourceReference: string | null;
    /**
     * False for every line but MOTOR. The figure's only source is the vehicle-claims
     * instructions; counting it on a medical or property claim would state a legal period
     * nobody has cited for that line. The papers-complete date is still recorded on every claim.
     */
    applies: boolean;
  };
  /** «راكد» — the office's own limit (decision 188); null limit ⟶ never marked. */
  stale: { limitDays: number | null; isStale: boolean };
  papers: {
    lineFamily: string;
    required: {
      id: string;
      title: string;
      isMedical: boolean;
      received: boolean;
    }[];
    missing: number;
    uploaded: ClaimPaperView[];
  };
  adjuster: {
    name: string;
    firm: string | null;
    licenceNumber: string | null;
    licenceExpiresOn: string | null;
    /** Declared, never blocked. */
    licenceExpired: boolean;
  } | null;
  /** Item 10 — shown as reference beside a MOTOR claim; null for every other line. */
  /**
   * Decision 229 answer 11 — the customer's phone and e-mail, for the employee who must tell
   * him. `null` for a reader who does not hold `claim.customer.inform`: he is not sent them.
   */
  customerContact: { phone: string | null; email: string | null } | null;
  motorReference:
    | {
        code: string;
        /** The figure's Arabic name from the register's own name map; null when it has none. */
        name: string | null;
        kind: string;
        value: string | null;
        sourceReference: string | null;
      }[]
    | null;
}

/** What one e-mail carries at the large mail services once its attachment is coded as text. */
const CLAIM_PACKAGE_MAX_BYTES = 15 * 1024 * 1024;
const paperExtension = (contentType: string) =>
  contentType === 'application/pdf'
    ? 'pdf'
    : contentType === 'image/png'
      ? 'png'
      : 'jpg';

const today = () => new Date();
const dayOf = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const isoDay = (d: Date) => d.toISOString().split('T')[0];

/**
 * MODULE 10 — FOLLOWING A CLAIM («قرارات ٩ تشرين الأول» رقم ٤٣: «تُسجَّل، تُربط بالوثيقة، يُسجَّل قرار الشركة،
 * ويُختم تبليغ العميل بوقته، وتُرفق المستندات»).
 *
 * Every state change goes through `WorkflowTransitionService`, and the row that EARNS the change
 * (the decision, the stamp of telling the customer, the papers event, the history row) is written
 * inside that transition's transaction: there is no «customer told» without its stamp, by
 * construction here and by a deferred trigger in the database.
 *
 * ⛔ What is NOT here, by decision: no reserve, no assessment, no approval path, no settlement.
 */
@Injectable()
export class ClaimFollowService {
  private readonly logger = new Logger(ClaimFollowService.name);

  constructor(
    private readonly claims: ClaimService,
    private readonly follow: ClaimFollowRepository,
    private readonly documents: DocumentRepository,
    private readonly workflow: WorkflowTransitionService,
    private readonly audit: AuditService,
    private readonly calendars: WorkingCalendarService,
    private readonly legalValues: LegalValueService,
    private readonly lossRatio: LossRatioService,
    private readonly encryption: EncryptionService,
    private readonly requests: ServiceRequestRepository,
  ) {}

  // ─── Shared refusals ─────────────────────────────────────────────────────────────────────

  private refuseClosed(claim: ClaimWithContext): void {
    if (claim.status === 'CLOSED') {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_CLOSED_TAKES_NO_CHANGE',
          `Claim ${claim.id} is closed; a closed claim takes no change.`,
        ),
      );
    }
  }

  /** A recorded day is never tomorrow and never before the loss. */
  private assertDay(
    claim: ClaimWithContext,
    value: Date,
    notBefore: Date | null,
  ): void {
    if (calendarDaysBetween(today(), value) > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_DATE_IN_FUTURE',
          `The date ${isoDay(value)} is after today; record what has already happened.`,
        ),
      );
    }
    const floor = notBefore ?? claim.lossDate;
    if (calendarDaysBetween(floor, value) < 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_DATE_BEFORE_PREVIOUS_STEP',
          `The date ${isoDay(value)} is before ${isoDay(floor)}, the day of the step that came before it.`,
        ),
      );
    }
  }

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Claim follow: audit row for ${input.entityType} ${input.entityId} failed: ${(err as Error).message}`,
      );
    }
  }

  private paperFrom(
    file: Express.Multer.File | undefined,
    fallbackStem: string,
  ): StoredPaperInput | null {
    if (!file || file.buffer.byteLength === 0) return null;
    if (file.buffer.byteLength > STORED_FILE_MAX_BYTES) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_PAPER_FILE_TOO_LARGE',
          'The file is larger than 2 MB, which is the most a stored claim paper may be.',
        ),
      );
    }
    const contentType = signedCopyContentType(file.buffer);
    if (contentType === null) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_PAPER_NOT_PDF_OR_IMAGE',
          'A claim paper must be a PDF or an image (PNG or JPEG). The file is read by its content, not by its name.',
        ),
      );
    }
    return {
      fileName:
        uploadedName(file.originalname) ||
        `${fallbackStem}.${paperExtension(contentType)}`,
      contentType,
      bytes: file.buffer,
    };
  }

  // ─── Sent to the company ─────────────────────────────────────────────────────────────────

  /**
   * The claim an ACT is about to change. A claim withdrawn as raised in error is still READ —
   * seeing that it was raised and withdrawn is why the row is kept — and takes no act at all.
   */
  private async liveClaim(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ClaimWithContext> {
    const claim = await this.claims.visibleClaim(id, actor);
    if (claim.discardedAt !== null) {
      throw new UnprocessableEntityException(
        refusal('RECORD_IS_DISCARDED', discardedRefusal('Claim', id)),
      );
    }
    return claim;
  }

  async sendToCompany(
    id: string,
    dto: SendClaimToCompanyDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.liveClaim(id, actor);
    this.refuseClosed(claim);
    if (claim.status !== 'REPORTED') {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_ALREADY_SENT_TO_COMPANY',
          `Claim ${id} was already sent to the company.`,
        ),
      );
    }
    const sentOn = dto.sentOn ? dayOf(dto.sentOn) : dayOf(isoDay(today()));
    this.assertDay(claim, sentOn, null);
    const reference = dto.insurerClaimReference?.trim() || null;
    await this.workflow.transition({
      entityType: 'Claim',
      entityId: id,
      toStatus: 'SENT_TO_COMPANY',
      actorUserId: actor.id,
      data: {
        sentToCompanyOn: sentOn,
        ...(reference ? { insurerClaimReference: reference } : {}),
      },
      inTransaction: async (tx) => {
        await this.follow.historyRow(tx, {
          claimId: id,
          fromStatus: 'REPORTED',
          toStatus: 'SENT_TO_COMPANY',
          changedByUserId: actor.id,
        });
      },
    });
    return this.claims.viewAfter(id, actor, 'claim-sent-to-company');
  }

  // ─── Papers ──────────────────────────────────────────────────────────────────────────────

  async papersAsked(
    id: string,
    dto: ClaimPapersAskedDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.liveClaim(id, actor);
    this.refuseClosed(claim);
    const note = dto.note?.trim() ?? '';
    if (note.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_PAPERS_ASKED_NEEDS_WHAT',
          'Write which papers the company asked for.',
        ),
      );
    }
    const askedOn = dto.askedOn ? dayOf(dto.askedOn) : dayOf(isoDay(today()));
    this.assertDay(claim, askedOn, claim.sentToCompanyOn);
    const event = {
      claimId: id,
      kind: 'COMPANY_ASKED' as const,
      onDate: askedOn,
      note,
      recordedByUserId: actor.id,
    };
    if (claim.status === 'SENT_TO_COMPANY') {
      await this.workflow.transition({
        entityType: 'Claim',
        entityId: id,
        toStatus: 'COMPANY_ASKED_FOR_PAPERS',
        actorUserId: actor.id,
        // The company has answered: nobody is late towards it, and the papers are not complete.
        data: { papersCompleteOn: null, lateSince: null },
        inTransaction: async (tx) => {
          await this.follow.historyRow(tx, {
            claimId: id,
            fromStatus: 'SENT_TO_COMPANY',
            toStatus: 'COMPANY_ASKED_FOR_PAPERS',
            changedByUserId: actor.id,
          });
          await this.follow.papersEvent(tx, event);
        },
      });
    } else if (claim.status === 'COMPANY_ASKED_FOR_PAPERS') {
      // A second request while the first is still open: recorded, no state to move.
      if (!(await this.follow.papersEventInPlace(event))) {
        throw new ConflictException(
          `Claim ${id}: its state changed while the request was being recorded.`,
        );
      }
    } else {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_NOT_WITH_COMPANY',
          `Claim ${id} is not with the company now, so the company cannot be asking for papers on it.`,
        ),
      );
    }
    return this.claims.viewAfter(id, actor, 'claim-papers-asked');
  }

  async papersComplete(
    id: string,
    dto: ClaimPapersCompleteDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.liveClaim(id, actor);
    this.refuseClosed(claim);
    const completeOn = dto.completeOn
      ? dayOf(dto.completeOn)
      : dayOf(isoDay(today()));
    this.assertDay(claim, completeOn, claim.sentToCompanyOn);
    const event = {
      claimId: id,
      kind: 'COMPLETE' as const,
      onDate: completeOn,
      note: dto.note?.trim() || null,
      recordedByUserId: actor.id,
    };
    if (claim.status === 'COMPANY_ASKED_FOR_PAPERS') {
      await this.workflow.transition({
        entityType: 'Claim',
        entityId: id,
        toStatus: 'SENT_TO_COMPANY',
        actorUserId: actor.id,
        data: { papersCompleteOn: completeOn, lateSince: null },
        inTransaction: async (tx) => {
          await this.follow.historyRow(tx, {
            claimId: id,
            fromStatus: 'COMPANY_ASKED_FOR_PAPERS',
            toStatus: 'SENT_TO_COMPANY',
            changedByUserId: actor.id,
          });
          await this.follow.papersEvent(tx, event);
        },
      });
    } else if (claim.status === 'SENT_TO_COMPANY') {
      // The company held everything without having to ask: the date is recorded on its own.
      if (!(await this.follow.papersEventInPlace(event))) {
        throw new ConflictException(
          `Claim ${id}: its state changed while the date was being recorded.`,
        );
      }
    } else {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_NOT_WITH_COMPANY',
          `Claim ${id} is not with the company now, so there is no day on which the company held its papers complete to record.`,
        ),
      );
    }
    return this.claims.viewAfter(id, actor, 'claim-papers-complete');
  }

  async uploadPaper(
    id: string,
    dto: UploadClaimPaperDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ): Promise<ClaimPaperView> {
    const claim = await this.liveClaim(id, actor);
    this.refuseClosed(claim);
    const required = dto.requiredPaperId
      ? await this.follow.findRequiredPaper(dto.requiredPaperId)
      : null;
    if (dto.requiredPaperId && required === null) {
      throw new NotFoundException('Required paper not found');
    }
    const title = required?.title ?? dto.title?.trim() ?? '';
    if (title.length === 0) {
      throw new UnprocessableEntityException(
        refusal('CLAIM_PAPER_NEEDS_TITLE', 'Name the paper being attached.'),
      );
    }
    const stored = this.paperFrom(file, 'claim-paper');
    if (stored === null) {
      throw new UnprocessableEntityException(
        refusal(
          'UPLOAD_FILE_NOT_ATTACHED',
          'Attach the paper as a multipart field named "file".',
        ),
      );
    }
    const isMedical = required?.isMedical ?? dto.isMedical === true;
    const link = await this.follow.storePaper({
      claimId: id,
      docType: title,
      requiredPaperId: required?.id ?? null,
      isMedical,
      uploadedByUserId: actor.id,
      file: stored,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'ClaimDocument',
      entityId: link.id,
      afterValue: {
        claimId: id,
        documentId: link.document.id,
        category: link.document.category,
        classification: link.document.classification,
        requiredPaperId: link.requiredPaperId,
      },
    });
    return this.paperView(link, actor);
  }

  private paperView(
    link: ClaimWithContext['documents'][number],
    actor: AuthenticatedUser,
  ): ClaimPaperView {
    const isMedical =
      link.document.category === 'CLAIM_MEDICAL_PAPER' ||
      link.document.classification === 'HIGHLY_CONFIDENTIAL';
    const hasFile = link.document.storageRef.startsWith('db:documentContent/');
    return {
      id: link.id,
      title: link.docType,
      fileName: link.document.fileName,
      isMedical,
      hasFile,
      canOpen:
        hasFile &&
        (!isMedical || actor.permissions.has(CLAIM_MEDICAL_DOCUMENT_READ)),
      requiredPaperId: link.requiredPaperId,
      uploadedAt: link.document.createdAt,
    };
  }

  /** The stored bytes of one paper of one claim. A medical paper needs its own code. */
  /**
   * ط٢٠٢ — the papers the employee sends to the company by hand, in one locked zip. The names in a
   * zip stay readable, so a paper travels under its number and the list of titles is a locked file
   * beside them: a title can name an illness.
   */
  async companyPackage(
    id: string,
    paperIds: readonly string[],
    actor: AuthenticatedUser,
  ): Promise<HandedPackage> {
    const claim = await this.liveClaim(id, actor);
    const wanted = [...new Set(paperIds)];
    if (wanted.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_PACKAGE_NEEDS_A_PAPER',
          'Choose at least one paper to send to the company.',
        ),
      );
    }
    const files = new Map<string, Buffer>();
    const titles: [string, string][] = [];
    let size = 0;
    for (const paperId of wanted) {
      const paper = await this.readPaper(id, paperId, actor);
      size += paper.bytes.byteLength;
      if (size > CLAIM_PACKAGE_MAX_BYTES) {
        throw new UnprocessableEntityException(
          refusal(
            'CLAIM_PACKAGE_TOO_LARGE',
            'The chosen papers are larger than an e-mail carries; send them in two packages.',
          ),
        );
      }
      const name = `ورقة ${files.size + 1}.${paperExtension(paper.contentType)}`;
      files.set(name, paper.bytes);
      titles.push([name, paper.title]);
    }
    const about = claim.policy.policyNumber ?? 'غير مسجّل';
    files.set(
      'قائمة الأوراق.docx',
      buildPlainDocx({
        title: 'أوراق مطالبة',
        paragraphs: [`رقم الوثيقة: ${about}`],
        rows: titles,
      }),
    );
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'Claim',
      entityId: id,
      isSensitiveDataAccess: true,
      afterValue: { packageDownloaded: true, papers: titles.length },
    });
    return handPackage(plainFileName(`أوراق مطالبة - ${about}.zip`), files);
  }

  async paperFile(id: string, paperId: string, actor: AuthenticatedUser) {
    await this.claims.visibleClaim(id, actor);
    return this.readPaper(id, paperId, actor);
  }

  /** One stored paper of a claim the reader was already shown to reach. */
  private async readPaper(
    id: string,
    paperId: string,
    actor: AuthenticatedUser,
  ) {
    const link = await this.follow.findClaimPaper(paperId);
    if (link === null || link.claimId !== id) {
      throw new NotFoundException('Claim paper not found');
    }
    const isMedical =
      link.document.category === 'CLAIM_MEDICAL_PAPER' ||
      link.document.classification === 'HIGHLY_CONFIDENTIAL';
    if (isMedical && !actor.permissions.has(CLAIM_MEDICAL_DOCUMENT_READ)) {
      throw new ForbiddenException(
        refusal(
          'CLAIM_MEDICAL_PAPER_NEEDS_ITS_CODE',
          'A medical paper of a claim is opened only by whoever holds the permission for it.',
        ),
      );
    }
    const stored = await this.documents.findStoredContent(link.documentId);
    if (stored === null) throw new NotFoundException('Claim paper not found');
    await this.safeAudit({
      userId: actor.id,
      action: 'READ',
      entityType: 'ClaimDocument',
      entityId: link.id,
      isSensitiveDataAccess: true,
      afterValue: { claimId: id, documentId: link.documentId, isMedical },
    });
    return { ...stored, fileName: link.document.fileName, title: link.docType };
  }

  async decisionPaperFile(
    id: string,
    decisionId: string,
    actor: AuthenticatedUser,
  ) {
    await this.claims.visibleClaim(id, actor);
    const decision = await this.follow.findDecision(decisionId);
    if (
      decision === null ||
      decision.claimId !== id ||
      decision.documentId === null
    ) {
      throw new NotFoundException('Decision paper not found');
    }
    // A decision paper marked medical when it was uploaded is opened only by whoever holds the
    // medical code — the same test, in the same words, as any other paper of the claim.
    const isMedical =
      decision.document?.category === 'CLAIM_MEDICAL_PAPER' ||
      decision.document?.classification === 'HIGHLY_CONFIDENTIAL';
    if (isMedical && !actor.permissions.has(CLAIM_MEDICAL_DOCUMENT_READ)) {
      throw new ForbiddenException(
        refusal(
          'CLAIM_MEDICAL_PAPER_NEEDS_ITS_CODE',
          'A medical paper of a claim is opened only by whoever holds the permission for it.',
        ),
      );
    }
    const stored = await this.documents.findStoredContent(decision.documentId);
    if (stored === null)
      throw new NotFoundException('Decision paper not found');
    // Audited exactly as the claim's other papers are.
    await this.safeAudit({
      userId: actor.id,
      action: 'READ',
      entityType: 'ClaimCompanyDecision',
      entityId: decision.id,
      isSensitiveDataAccess: true,
      afterValue: { claimId: id, documentId: decision.documentId, isMedical },
    });
    return {
      ...stored,
      fileName: decision.document?.fileName ?? 'company-decision',
    };
  }

  // ─── The company's decision, as it arrived ───────────────────────────────────────────────

  async recordDecision(
    id: string,
    dto: RecordCompanyDecisionDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.liveClaim(id, actor);
    this.refuseClosed(claim);
    if (claim.status === 'REPORTED') {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_NOT_SENT_YET',
          `Claim ${id} has not been sent to the company, so the company has decided nothing on it. Record that it was sent first.`,
        ),
      );
    }
    if (!dto.decision) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_DECISION_NEEDS_KIND',
          'Choose what the company decided: approved, partly approved or refused.',
        ),
      );
    }
    if (!dto.decidedOn) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_DECISION_NEEDS_DATE',
          'Enter the date of the company’s decision.',
        ),
      );
    }
    const decidedOn = dayOf(dto.decidedOn);
    this.assertDay(claim, decidedOn, claim.sentToCompanyOn);

    let approvedAmount: Prisma.Decimal | null = null;
    if (dto.decision === 'REFUSED') {
      if (dto.approvedAmount) {
        throw new UnprocessableEntityException(
          refusal(
            'CLAIM_REFUSAL_HAS_NO_AMOUNT',
            'A refused claim has no approved amount. Leave the amount empty.',
          ),
        );
      }
    } else {
      approvedAmount = dto.approvedAmount
        ? quantizeMoney(dto.approvedAmount)
        : null;
      if (approvedAmount === null || approvedAmount.lessThanOrEqualTo(0)) {
        throw new UnprocessableEntityException(
          refusal(
            'CLAIM_DECISION_NEEDS_AMOUNT',
            'Enter the amount the company approved, greater than zero.',
          ),
        );
      }
      // Decision 225/3 — unanswered, the mandate to collect would never be asked for.
      if (dto.moneyThroughOffice === undefined) {
        throw new UnprocessableEntityException(
          refusal(
            'CLAIM_DECISION_NEEDS_MONEY_ROUTE',
            'Say whether the approved amount passes through the office or goes to the customer directly.',
          ),
        );
      }
    }
    const companyReason = dto.companyReason?.trim() || null;
    if (
      dto.decision !== 'APPROVED' &&
      (companyReason === null || companyReason.length < CLAIM_REASON_MIN_LENGTH)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_DECISION_NEEDS_COMPANY_REASON',
          `A refusal or a partial approval is recorded with the company’s own reason, at least ${CLAIM_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }

    const inForce = await this.follow.decisionInForce(id);
    let correctsDecisionId: string | null = null;
    let correctionReason: string | null = null;
    if (inForce !== null) {
      // A decision already stands: this one CORRECTS it. The first stays, marked by the pointer.
      if (dto.correctsDecisionId && dto.correctsDecisionId !== inForce.id) {
        throw new ConflictException(
          refusal(
            'CLAIM_DECISION_ALREADY_CORRECTED',
            'The decision being corrected is no longer the one in force. Open the claim again and correct the decision it shows.',
          ),
        );
      }
      correctionReason = dto.correctionReason?.trim() || null;
      if (
        correctionReason === null ||
        correctionReason.length < CLAIM_REASON_MIN_LENGTH
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'CLAIM_DECISION_CORRECTION_NEEDS_REASON',
            `A decision is already recorded on this claim. Recording another corrects it and needs a written reason of at least ${CLAIM_REASON_MIN_LENGTH} characters; the first decision stays.`,
          ),
        );
      }
      correctsDecisionId = inForce.id;
    }

    const input = {
      claimId: id,
      decision: dto.decision,
      decidedOn,
      approvedAmount,
      moneyThroughOffice:
        dto.decision === 'REFUSED' ? null : (dto.moneyThroughOffice ?? null),
      companyReason,
      correctsDecisionId,
      correctionReason,
      recordedByUserId: actor.id,
      paper: this.paperFrom(file, 'company-decision'),
      paperIsMedical: dto.paperIsMedical === true,
    };

    let createdId: string | null = null;
    try {
      if (claim.status === 'COMPANY_DECIDED') {
        // No state changes (a correction before the customer was told, or the first decision
        // recorded «as it arrived» on a claim the migration found already decided).
        const row = await this.follow.createDecisionInPlace(input);
        if (row === null) {
          throw new ConflictException(
            `Claim ${id}: its state changed while the decision was being recorded.`,
          );
        }
        createdId = row.id;
      } else {
        await this.workflow.transition({
          entityType: 'Claim',
          entityId: id,
          toStatus: 'COMPANY_DECIDED',
          actorUserId: actor.id,
          data: { lateSince: null },
          inTransaction: async (tx) => {
            await this.follow.historyRow(tx, {
              claimId: id,
              fromStatus: claim.status,
              toStatus: 'COMPANY_DECIDED',
              changedByUserId: actor.id,
            });
            createdId = (await this.follow.createDecision(tx, input)).id;
          },
        });
      }
    } catch (err) {
      // Two people correcting one decision at once: the UNIQUE on `correctsDecisionId` lets one in.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          refusal(
            'CLAIM_DECISION_ALREADY_CORRECTED',
            'Somebody else corrected this decision a moment ago. Open the claim again.',
          ),
        );
      }
      throw err;
    }

    if (createdId !== null) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'ClaimCompanyDecision',
        entityId: createdId,
        afterValue: companyDecisionAuditSnapshot({
          id: createdId,
          claimId: id,
          decision: dto.decision,
          decidedOn,
          approvedAmount,
          hasReason: companyReason !== null,
          hasPaper: input.paper !== null,
          correctsDecisionId,
        }),
      });
    }
    // The figures read the amount the company approved from the moment it is on record.
    try {
      await this.lossRatio.recomputeForPolicy(
        claim.policyId,
        { reason: 'claim-closed', claimId: id },
        actor.id,
      );
    } catch (err) {
      this.logger.warn(
        `Claim ${id}: decision recorded, but the loss ratio of policy ${claim.policyId} was not recomputed: ${(err as Error).message}`,
      );
    }
    return this.claims.viewAfter(id, actor, 'claim-company-decision');
  }

  // ─── Reopening a closed claim (decision 231) ─────────────────────────────────────────────

  /**
   * The customer objects, the company answers a second time a month later — and the claim was
   * closed. It is opened again with a WRITTEN REASON by whoever may close: back to «company
   * decided» when a decision stands (the new decision then corrects it and the customer is told
   * again), else to where the follow-up had reached. The closure and its reason are copied onto
   * the reopening row in the same transaction, so nothing of the closure is lost.
   */
  async reopen(
    id: string,
    dto: ReopenClaimDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.liveClaim(id, actor);
    if (claim.status !== 'CLOSED') {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_REOPEN_NOT_CLOSED',
          `Claim ${id} is not closed, so there is nothing to open again.`,
        ),
      );
    }
    const reason = dto.reason?.trim() ?? '';
    if (reason.length < CLAIM_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_REOPEN_NEEDS_REASON',
          `Opening a closed claim again needs a written reason of at least ${CLAIM_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }
    const decision = await this.follow.decisionInForce(id);
    const returnedToStatus: ClaimStatus =
      decision !== null
        ? 'COMPANY_DECIDED'
        : claim.sentToCompanyOn !== null
          ? 'SENT_TO_COMPANY'
          : 'REPORTED';
    let reopeningId: string | null = null;
    await this.workflow.transition({
      entityType: 'Claim',
      entityId: id,
      toStatus: returnedToStatus,
      actorUserId: actor.id,
      // The closure's two facts leave the claim and stay on the reopening row.
      data: { closedReason: null, closedWithoutTellingCustomer: false },
      inTransaction: async (tx) => {
        await this.follow.historyRow(tx, {
          claimId: id,
          fromStatus: 'CLOSED',
          toStatus: returnedToStatus,
          changedByUserId: actor.id,
        });
        reopeningId = (
          await this.follow.createReopening(tx, {
            claimId: id,
            reason,
            closedReason: claim.closedReason,
            closedWithoutTellingCustomer: claim.closedWithoutTellingCustomer,
            returnedToStatus,
            reopenedByUserId: actor.id,
          })
        ).id;
      },
    });
    if (reopeningId !== null) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'ClaimReopening',
        entityId: reopeningId,
        afterValue: { claimId: id, returnedToStatus },
      });
    }
    return this.claims.viewAfter(id, actor, 'claim-reopened');
  }

  // ─── Telling the customer, stamped ───────────────────────────────────────────────────────

  async tellCustomer(
    id: string,
    dto: TellClaimCustomerDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.liveClaim(id, actor);
    this.refuseClosed(claim);
    const decision = await this.follow.decisionInForce(id);
    if (claim.status !== 'COMPANY_DECIDED' || decision === null) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_CUSTOMER_TOLD_NEEDS_DECISION',
          claim.status === 'CUSTOMER_TOLD'
            ? `Claim ${id}: the customer was already told of the decision in force.`
            : `Claim ${id} has no company decision on record to tell the customer of. Record the company’s decision as it arrived first.`,
        ),
      );
    }
    // ⛔ NO STAMP, NO «CUSTOMER TOLD». Each of the three is refused by name, under its own box.
    if (!dto.toldAt) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_NOTICE_NEEDS_TIME',
          'Enter when the customer was told, by date and time.',
        ),
      );
    }
    if (!dto.channel) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_NOTICE_NEEDS_CHANNEL',
          'Choose how the customer was told.',
        ),
      );
    }
    if (CLAIM_NOTICE_CHANNELS_NOT_APPROVED.includes(dto.channel)) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_NOTICE_CHANNEL_NOT_APPROVED',
          'WhatsApp is not an approved means of telling a customer. Choose another means.',
        ),
      );
    }
    const whatWasTold = dto.whatWasTold?.trim() ?? '';
    if (whatWasTold.length < CLAIM_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_NOTICE_NEEDS_WHAT_WAS_TOLD',
          `Write what the customer was told, at least ${CLAIM_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }
    const toldAt = new Date(dto.toldAt);
    if (toldAt.getTime() > Date.now() + 60_000) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_DATE_IN_FUTURE',
          'The time the customer was told is in the future; record what has already happened.',
        ),
      );
    }
    if (calendarDaysBetween(decision.decidedOn, todayInJordan(toldAt)) < 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_DATE_BEFORE_PREVIOUS_STEP',
          `The customer cannot have been told before ${isoDay(decision.decidedOn)}, the day of the company’s decision.`,
        ),
      );
    }
    const toldByUserId = dto.toldByUserId ?? actor.id;
    if (
      toldByUserId !== actor.id &&
      (await this.follow.findActiveUser(toldByUserId)) === null
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_REASSIGN_EMPLOYEE_NOT_ACTIVE',
          'The employee named is not an active user of this office.',
        ),
      );
    }

    let noticeId: string | null = null;
    await this.workflow.transition({
      entityType: 'Claim',
      entityId: id,
      toStatus: 'CUSTOMER_TOLD',
      actorUserId: actor.id,
      inTransaction: async (tx) => {
        await this.follow.historyRow(tx, {
          claimId: id,
          fromStatus: 'COMPANY_DECIDED',
          toStatus: 'CUSTOMER_TOLD',
          changedByUserId: actor.id,
        });
        noticeId = (
          await this.follow.createNotice(tx, {
            claimId: id,
            decisionId: decision.id,
            toldByUserId,
            toldAt,
            channel: dto.channel as NonNullable<typeof dto.channel>,
            whatWasTold,
            recordedByUserId: actor.id,
          })
        ).id;
      },
    });
    if (noticeId !== null) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'ClaimCustomerNotice',
        entityId: noticeId,
        afterValue: customerNoticeAuditSnapshot({
          id: noticeId,
          claimId: id,
          decisionId: decision.id,
          toldByUserId,
          toldAt,
          channel: dto.channel,
        }),
      });
    }
    return this.claims.viewAfter(id, actor, 'claim-customer-told');
  }

  // ─── The responsible employee ────────────────────────────────────────────────────────────

  private async reassignInputs(
    dto: ReassignClaimDto,
  ): Promise<{ toUserId: string; reason: string }> {
    if (!dto.toUserId) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_REASSIGN_NEEDS_EMPLOYEE',
          'Choose the employee the claim passes to.',
        ),
      );
    }
    const reason = dto.reason?.trim() ?? '';
    if (reason.length < CLAIM_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_REASSIGN_NEEDS_REASON',
          `Write why the claim passes to another employee, at least ${CLAIM_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }
    if ((await this.follow.findActiveUser(dto.toUserId)) === null) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_REASSIGN_EMPLOYEE_NOT_ACTIVE',
          'The employee named is not an active user of this office.',
        ),
      );
    }
    return { toUserId: dto.toUserId, reason };
  }

  async reassign(
    id: string,
    dto: ReassignClaimDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.liveClaim(id, actor);
    this.refuseClosed(claim);
    const { toUserId, reason } = await this.reassignInputs(dto);
    if (claim.responsibleUserId === toUserId) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_ALREADY_WITH_THAT_EMPLOYEE',
          'This employee is already responsible for the claim.',
        ),
      );
    }
    const moved = await this.follow.reassign({
      claimId: id,
      fromUserId: claim.responsibleUserId,
      toUserId,
      reason,
      changedByUserId: actor.id,
    });
    if (!moved) {
      throw new ConflictException(
        `Claim ${id}: somebody else reassigned it a moment ago. Open the claim again.`,
      );
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Claim',
      entityId: id,
      beforeValue: { responsibleUserId: claim.responsibleUserId },
      afterValue: { responsibleUserId: toUserId },
    });
    return this.claims.viewAfter(id, actor, 'claim-reassigned');
  }

  /**
   * AN EMPLOYEE WHO LEAVES PASSES HIS OPEN CLAIMS ON — every open claim he is responsible for,
   * to one employee, with one reason, each as its own change row.
   */
  async handOver(
    dto: HandOverClaimsDto,
    actor: AuthenticatedUser,
  ): Promise<{
    moved: number;
    remaining: number;
    requestsMoved: number;
    requestsRemaining: number;
  }> {
    if (!dto.fromUserId) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_HANDOVER_NEEDS_FROM',
          'Choose the employee whose open claims pass on.',
        ),
      );
    }
    const { toUserId, reason } = await this.reassignInputs(dto);
    if (toUserId === dto.fromUserId) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_ALREADY_WITH_THAT_EMPLOYEE',
          'Choose a different employee to pass the claims to.',
        ),
      );
    }
    const open = await this.follow.openClaimIdsOf(dto.fromUserId);
    let moved = 0;
    for (const { id } of open) {
      const done = await this.follow.reassign({
        claimId: id,
        fromUserId: dto.fromUserId,
        toUserId,
        reason,
        changedByUserId: actor.id,
      });
      if (done) {
        moved += 1;
        await this.safeAudit({
          userId: actor.id,
          action: 'UPDATE',
          entityType: 'Claim',
          entityId: id,
          beforeValue: { responsibleUserId: dto.fromUserId },
          afterValue: { responsibleUserId: toUserId },
        });
      }
    }
    // Decision 236 (م١٢ / ٩) — «تُسلَّم طلبات عملائه المفتوحة مع مطالباته»: the same act, each
    // request keeping its own row of who passed it, to whom and why.
    let requestsMoved = 0;
    for (const { id } of await this.requests.openIdsOf(dto.fromUserId)) {
      const { count } = await this.requests.recordAssignment({
        id,
        fromUserId: dto.fromUserId,
        toUserId,
        reason,
        actorUserId: actor.id,
      });
      if (count === 0) continue;
      requestsMoved += 1;
      await this.safeAudit({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'ServiceRequest',
        entityId: id,
        beforeValue: { assignedToUserId: dto.fromUserId },
        afterValue: { assignedToUserId: toUserId },
      });
    }
    return {
      moved,
      remaining: await this.follow.countOpenClaimsOf(dto.fromUserId),
      requestsMoved,
      requestsRemaining: (await this.requests.openIdsOf(dto.fromUserId)).length,
    };
  }

  async assignableUsers(): Promise<
    { id: string; fullName: string; openClaims: number }[]
  > {
    const users = await this.follow.activeUsers();
    const counts = await Promise.all(
      users.map((u) => this.follow.countOpenClaimsOf(u.id)),
    );
    return users.map((u, i) => ({ ...u, openClaims: counts[i] }));
  }

  /** Everyone holding an open claim or customer request, inactive employees FIRST: theirs are the ones to pass on. */
  async openClaimHolders(): Promise<
    {
      id: string;
      fullName: string;
      isActive: boolean;
      openClaims: number;
      openRequests: number;
    }[]
  > {
    const [claims, requests] = await Promise.all([
      this.follow.openClaimHolders(),
      this.requests.openHolders(),
    ]);
    const people = new Map<
      string,
      {
        id: string;
        fullName: string;
        isActive: boolean;
        openClaims: number;
        openRequests: number;
      }
    >(claims.map((c) => [c.id, { ...c, openRequests: 0 }]));
    for (const { openRequests, ...person } of requests) {
      people.set(person.id, {
        ...person,
        openClaims: people.get(person.id)?.openClaims ?? 0,
        openRequests,
      });
    }
    return [...people.values()].sort(
      (a, b) =>
        Number(a.isActive) - Number(b.isActive) ||
        a.fullName.localeCompare(b.fullName, 'ar') ||
        a.id.localeCompare(b.id),
    );
  }

  // ─── The loss adjuster — a light record ──────────────────────────────────────────────────

  async recordAdjuster(
    id: string,
    dto: RecordClaimAdjusterDto,
    actor: AuthenticatedUser,
  ): Promise<ClaimView> {
    const claim = await this.liveClaim(id, actor);
    this.refuseClosed(claim);
    const name = dto.name?.trim() ?? '';
    if (name.length === 0) {
      throw new UnprocessableEntityException(
        refusal('CLAIM_ADJUSTER_NEEDS_NAME', 'Enter the loss adjuster’s name.'),
      );
    }
    // ⛔ An expired licence is DECLARED on the screen and never refused here (item 12).
    const row = await this.follow.upsertAdjuster({
      claimId: id,
      name,
      firm: dto.firm?.trim() || null,
      licenceNumber: dto.licenceNumber?.trim() || null,
      licenceExpiresOn: dto.licenceExpiresOn
        ? dayOf(dto.licenceExpiresOn)
        : null,
    });
    await this.safeAudit({
      userId: actor.id,
      action: claim.adjuster === null ? 'CREATE' : 'UPDATE',
      entityType: 'Adjuster',
      entityId: row.id,
      afterValue: {
        claimId: id,
        hasLicenceNumber: row.licenceNumber !== null,
        licenceExpiresOn: row.licenceExpiresOn
          ? isoDay(row.licenceExpiresOn)
          : null,
      },
    });
    return this.claims.viewAfter(id, actor, 'claim-adjuster');
  }

  // ─── The office's list of required papers ────────────────────────────────────────────────

  async requiredPapers() {
    const rows = await this.follow.allRequiredPapers();
    return CLAIM_LINE_FAMILIES.map((lineFamily) => ({
      lineFamily,
      papers: rows
        .filter((r) => r.lineFamily === lineFamily && r.retiredAt === null)
        .map((r) => ({ id: r.id, title: r.title, isMedical: r.isMedical })),
    }));
  }

  async addRequiredPaper(
    dto: CreateClaimRequiredPaperDto,
    actor: AuthenticatedUser,
  ) {
    if (!dto.lineFamily) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_REQUIRED_PAPER_NEEDS_LINE',
          'Choose the line of insurance the paper is required for.',
        ),
      );
    }
    const title = dto.title?.trim() ?? '';
    if (title.length === 0) {
      throw new UnprocessableEntityException(
        refusal('CLAIM_PAPER_NEEDS_TITLE', 'Name the required paper.'),
      );
    }
    const existing = await this.follow.requiredPapers(dto.lineFamily);
    if (existing.some((r) => r.title.trim() === title)) {
      throw new ConflictException(
        refusal(
          'CLAIM_REQUIRED_PAPER_DUPLICATE',
          'This paper is already on the list for this line.',
        ),
      );
    }
    const row = await this.follow.createRequiredPaper({
      lineFamily: dto.lineFamily,
      title,
      isMedical: dto.isMedical === true,
      createdByUserId: actor.id,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'ClaimRequiredPaper',
      entityId: row.id,
      afterValue: { lineFamily: row.lineFamily, isMedical: row.isMedical },
    });
    return { id: row.id, title: row.title, isMedical: row.isMedical };
  }

  /** Taken off the list, never deleted: a paper already received against it keeps its link. */
  async retireRequiredPaper(id: string, actor: AuthenticatedUser) {
    const row = await this.follow.findRequiredPaper(id);
    if (row === null) throw new NotFoundException('Required paper not found');
    if (await this.follow.retireRequiredPaper(id)) {
      await this.safeAudit({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'ClaimRequiredPaper',
        entityId: id,
        afterValue: { retired: true },
      });
    }
    return { id };
  }

  // ─── «راكد» — the office's own limit ─────────────────────────────────────────────────────

  async staleLimit(actor: AuthenticatedUser) {
    return { days: await this.follow.officeStaleDays(actor.organizationId) };
  }

  async setStaleLimit(days: number | null, actor: AuthenticatedUser) {
    const before = await this.follow.officeStaleDays(actor.organizationId);
    const row = await this.follow.setOfficeStaleDays(
      actor.organizationId,
      days,
    );
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Organization',
      entityId: actor.organizationId,
      beforeValue: { claimStaleDays: before },
      afterValue: { claimStaleDays: row.claimStaleDays },
    });
    return { days: row.claimStaleDays };
  }

  // ─── The claim record, on one page ───────────────────────────────────────────────────────

  /**
   * «لم يتم الرد في الوقت المحدد», read LIVE for one claim — the nightly sweep stamps the same
   * fact, and a claim opened between two sweeps must not wait for the next one to say so.
   */
  private async refreshLateness(claim: ClaimWithContext): Promise<void> {
    if (claim.status !== 'SENT_TO_COMPANY' || claim.sentToCompanyOn === null) {
      return;
    }
    const start =
      claim.papersCompleteOn !== null &&
      claim.papersCompleteOn.getTime() > claim.sentToCompanyOn.getTime()
        ? claim.papersCompleteOn
        : claim.sentToCompanyOn;
    const now = today();
    const calendar = businessDayOptionsFor(
      await this.calendars.forCounterparty(claim.policy.insurerId, now),
    );
    const due = isClaimFollowUpDue(
      start,
      claim.followUpAlertThresholdDays,
      now,
      calendar,
    );
    if (due && claim.lateSince === null) {
      await this.follow.markLate(claim.id, now);
    } else if (!due && claim.lateSince !== null) {
      await this.follow.clearLate(claim.id);
    }
  }

  /**
   * DECISION 229 ANSWER 11. The claims employee opens no customer file and is granted nothing;
   * he must still reach the customer to tell him. So a holder of `claim.customer.inform` is
   * sent the phone and the e-mail WITH the claim — decrypted from the customer's own row for
   * this answer, never stored on the claim — and every such read is an audited access to the
   * customer's sensitive fields, under the reader's own name.
   *
   * ⛔ A reader without the code is sent `null`: hiding them on screen is not enough.
   */
  private async customerContactFor(
    claim: ClaimWithContext,
    actor: AuthenticatedUser,
  ): Promise<{ phone: string | null; email: string | null } | null> {
    if (!actor.permissions.has(CLAIM_CUSTOMER_INFORM)) return null;
    const row = await this.follow.customerContactEnc(claim.customerId);
    if (!row) return { phone: null, email: null };
    const plain = await decryptEntityFields(
      this.encryption,
      'Customer',
      {
        contactPhoneEnc: row.contactPhoneEnc,
        contactEmailEnc: row.contactEmailEnc,
      },
      { userId: actor.id, entityType: 'Customer', entityId: claim.customerId },
    );
    await this.safeAudit({
      userId: actor.id,
      action: 'READ',
      entityType: 'Customer',
      entityId: claim.customerId,
      afterValue: {
        view: 'claim-customer-contact',
        claimId: claim.id,
        fields: ['contactPhone', 'contactEmail'],
      },
    });
    return {
      phone: plain.contactPhoneEnc ?? null,
      email: plain.contactEmailEnc ?? null,
    };
  }

  async file(id: string, actor: AuthenticatedUser): Promise<ClaimFileView> {
    const first = await this.claims.visibleClaim(id, actor);
    await this.refreshLateness(first);
    // A READ: a withdrawn claim's file still opens. Only the nine writes refuse it.
    const claim = await this.claims.visibleClaim(id, actor);
    const view = await this.claims.viewAfter(id, actor, 'claim-file');
    const now = today();

    const inForce = await this.legalValues.listInForce(now);
    // The PROVIDER's rows only: a reference figure is never answered from an office's row.
    const byCode = new Map(
      inForce.filter((v) => v.organizationId === null).map((v) => [v.code, v]),
    );
    const decisionRow = byCode.get(CLAIM_COMPANY_DECISION_DAYS_CODE) ?? null;
    const decisionDays =
      decisionRow?.numericValue != null
        ? Number(decisionRow.numericValue)
        : null;

    const lineFamily = classifyInsuranceLine(claim.policy.insuranceLine);
    const required = await this.follow.requiredPapers(lineFamily);
    const uploaded = claim.documents.map((d) => this.paperView(d, actor));
    const receivedIds = new Set(
      uploaded.map((u) => u.requiredPaperId).filter((x) => x !== null),
    );
    const requiredView = required.map((r) => ({
      id: r.id,
      title: r.title,
      isMedical: r.isMedical,
      received: receivedIds.has(r.id),
    }));

    const limitDays = await this.follow.officeStaleDays(actor.organizationId);
    const customerContact = await this.customerContactFor(claim, actor);

    return {
      claim: view,
      decisionPeriod: {
        ...companyDecisionPeriod({
          days:
            lineFamily === 'motor' &&
            decisionDays !== null &&
            Number.isFinite(decisionDays)
              ? decisionDays
              : null,
          papersCompleteOn: claim.papersCompleteOn,
          decided: view.follow.decisionInForce !== null,
          today: now,
        }),
        sourceReference: decisionRow?.sourceReference ?? null,
        applies: lineFamily === 'motor',
      },
      stale: {
        limitDays,
        isStale: isClaimStale({
          status: claim.status,
          daysInState: view.daysInStage,
          officeLimitDays: limitDays,
        }),
      },
      papers: {
        lineFamily,
        required: requiredView,
        missing: requiredView.filter((r) => !r.received).length,
        uploaded,
      },
      adjuster: claim.adjuster
        ? {
            name: claim.adjuster.name,
            firm: claim.adjuster.firm,
            licenceNumber: claim.adjuster.licenceNumber,
            licenceExpiresOn: claim.adjuster.licenceExpiresOn
              ? isoDay(claim.adjuster.licenceExpiresOn)
              : null,
            licenceExpired: adjusterLicenceExpired(
              claim.adjuster.licenceExpiresOn,
              now,
            ),
          }
        : null,
      customerContact,
      motorReference:
        lineFamily === 'motor'
          ? MOTOR_CLAIM_REFERENCE_CODES.map((code) => {
              const row = byCode.get(code) ?? null;
              return {
                code,
                name: LEGAL_VALUE_NAME_AR[code] ?? null,
                kind: row?.kind ?? 'UNKNOWN',
                value:
                  row?.numericValue != null
                    ? row.numericValue.toString()
                    : null,
                sourceReference: row?.sourceReference ?? null,
              };
            })
          : null,
    };
  }
}
