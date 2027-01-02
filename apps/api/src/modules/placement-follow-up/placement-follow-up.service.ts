import { workScope, type WorkScope } from '../../common/work-cover';
import {
  insurerNamePair,
  insurerPrintedName,
} from '../../repositories/insurer-identity';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import { canReadAllCustomerFileOwners } from '../../common/rbac-visibility.util';
import { uploadedName } from '../../common/content-disposition.util';
import {
  PlacementFollowUpRepository,
  type ApplicationWithContext,
  type CoverNoteWithContext,
} from '../../repositories/placement-follow-up.repository';
import {
  DocumentRepository,
  STORED_FILE_MAX_BYTES,
} from '../../repositories/document.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { QuotationService } from '../quotation/quotation.service';
import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { LegalValueService } from '../compliance-risk/legal-value.service';
import { UserRepository } from '../../repositories/user.repository';
import { addBusinessDaysOn } from '../calendar/working-calendar.config';
import { signedCopyContentType } from '../insurer/insurer-agreement.config';
import { buildPlainDocx } from '../insurer/word-form/word-form-writer';
import {
  CORRECTION_REASON_MIN_LENGTH,
  DEEMED_ACCEPTANCE_ARTICLE,
  DEEMED_ACCEPTANCE_LEGAL_VALUE_CODE,
  deemedAcceptanceRuleFrom,
  type DeemedAcceptanceRule,
  deriveApplicationStanding,
  effectiveReceiptDate,
  withdrawnResponseIds,
  deriveCoverNoteStanding,
  LETTER_BODY,
  type ApplicationStanding,
  type CoverNoteStanding,
} from './placement-follow-up.config';
import type {
  IssueLetterDto,
  CorrectReceiptDateDto,
  RecordApplicationDto,
  RecordApplicationResponseDto,
  WithdrawApplicationResponseDto,
  RecordCoverNoteDto,
} from './dto/placement-follow-up.dto';

const day = (date: Date): string => date.toISOString().slice(0, 10);
const atMidnight = (iso: string): Date =>
  new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);

export interface ApplicationView extends ApplicationStanding {
  id: string;
  quotationId: string;
  opportunityId: string;
  rfqId: string;
  requestNumber: string;
  applicationReference: string | null;
  /** The date IN FORCE — the latest correction's, or the one first recorded. */
  receivedByInsurerOn: string;
  /** The date first typed. Differs from the one above only after a correction. */
  receivedByInsurerOnAsFirstRecorded: string;
  /** Part 0 item 5 — every correction, oldest first: what, who, when, why. */
  corrections: {
    id: string;
    kind: 'RECEIPT_DATE' | 'RESPONSE_WITHDRAWN';
    previousReceivedOn: string | null;
    correctedReceivedOn: string | null;
    responseId: string | null;
    reason: string;
    correctedByUserId: string;
    correctedByName: string | null;
    correctedAt: string;
  }[];
  insurer: { id: string; legalName: string | null; legalNameAr: string | null };
  customer: { id: string; legalName: string };
  /** The article «مقبول حكماً» is shown with. */
  article: string;
  /** NULL when the application was received before the law applied. */
  workingDays: number | null;
  /**
   * `YYYY-MM-DD` — set ONLY when the company received the application before the law applied:
   * the day the law applies from, so the screen can say why there is no period.
   */
  lawAppliesFrom: string | null;
  responses: {
    id: string;
    kind: 'ACCEPTED' | 'REFUSED';
    respondedOn: string;
    inWriting: boolean;
    note: string | null;
    /** True when a correction withdrew it: it stays on the record and the standing ignores it. */
    withdrawn: boolean;
  }[];
  recordedByUserId: string | null;
  createdAt: string;
}

export interface LetterView {
  id: string;
  quotationId: string;
  kind: 'ACCEPTANCE' | 'APOLOGY';
  bodyText: string;
  issuedAt: string;
  issuedByUserId: string | null;
}

export interface CoverNoteView {
  id: string;
  quotationId: string | null;
  opportunityId: string | null;
  requestNumber: string | null;
  coverNoteNumber: string | null;
  startsAt: string;
  endsAt: string;
  standing: CoverNoteStanding;
  fileName: string | null;
  insurer: { legalName: string | null; legalNameAr: string | null } | null;
  customer: { id: string; legalName: string } | null;
  /** True once a policy exists and the note has been linked to it. */
  hasPolicy: boolean;
}

/**
 * MODULE 6, PART 3 — the formal application to the chosen company, the two letters of owner
 * decision 212, and the cover note. Every act here stands on ONE fact read from the database:
 * the customer accepted, and accepted THIS quotation.
 */
@Injectable()
export class PlacementFollowUpService {
  private readonly logger = new Logger(PlacementFollowUpService.name);

  constructor(
    private readonly repo: PlacementFollowUpRepository,
    private readonly quotations: QuotationService,
    private readonly calendars: WorkingCalendarService,
    private readonly documents: DocumentRepository,
    private readonly audit: AuditService,
    private readonly legalValues: LegalValueService,
    private readonly users: UserRepository,
  ) {}

  /**
   * 🔴 PART 0 ITEM 4 — the working days are READ from the legal-values register, at the day the
   * company received the application: an old application is counted with the figure in force on
   * its own day. A missing row refuses, naming the code.
   */
  private async deemedAcceptanceRule(
    receivedOn: string,
  ): Promise<DeemedAcceptanceRule> {
    // 🔴 ITEM 3 — a date BEFORE the law applied is not a missing row: it is an application with
    // no deemed acceptance under this law, and it is recorded and shown. See the config.
    return deemedAcceptanceRuleFrom(
      await this.legalValues.listInForce(atMidnight(receivedOn)),
      await this.legalValues.history(DEEMED_ACCEPTANCE_LEGAL_VALUE_CODE),
      receivedOn,
    );
  }

  private ownerScope(actor: AuthenticatedUser): WorkScope | null {
    return canReadAllCustomerFileOwners(actor)
      ? null
      : workScope(actor, 'customers');
  }

  /** 404 unless the actor may see the quotation's customer; then the acceptance facts. */
  private async factsFor(quotationId: string, actor: AuthenticatedUser) {
    await this.quotations.get(quotationId, actor);
    const facts = await this.repo.acceptanceFacts(quotationId);
    if (facts === null) throw new NotFoundException('Quotation not found');
    return facts;
  }

  // ─────────────────────────── the application ───────────────────────────

  private async applicationView(
    row: ApplicationWithContext,
    today: string,
  ): Promise<ApplicationView> {
    // The COMPANY's week: the fourteen working days are the company's to answer in.
    /*
     * 🔴 PART 0 ITEM 5. The date the count runs from is the LATEST CORRECTION's, and the last
     * day is recomputed from it here — every read, so nothing stored can go stale. A withdrawn
     * answer is shown, struck, and left OUT of the standing.
     */
    const facts = row.corrections.map((c) => ({
      responseId: c.responseId,
      correctedReceivedOn:
        c.correctedReceivedOn === null ? null : day(c.correctedReceivedOn),
      createdAt: c.createdAt,
    }));
    const firstRecorded = day(row.receivedByInsurerOn);
    const receivedOn = effectiveReceiptDate(firstRecorded, facts);
    const received = atMidnight(receivedOn);
    const withdrawn = withdrawnResponseIds(facts);
    const rule = await this.deemedAcceptanceRule(receivedOn);
    const workingDays = rule.applies ? rule.workingDays : null;
    const lastDay =
      workingDays === null
        ? null
        : day(
            addBusinessDaysOn(
              received,
              workingDays,
              await this.calendars.forCounterparty(row.insurerId, received),
            ),
          );
    const responses = row.responses.map((r) => ({
      id: r.id,
      kind: r.kind,
      respondedOn: day(r.respondedOn),
      inWriting: r.inWriting,
      note: r.note,
      withdrawn: withdrawn.has(r.id),
    }));
    const names = await this.users.displayNamesForUserIds(
      row.corrections.map((c) => c.correctedByUserId),
    );
    return {
      id: row.id,
      quotationId: row.quotationId,
      opportunityId: row.opportunityId,
      rfqId: row.quotation.rfqId,
      requestNumber: row.quotation.rfq.requestNumber,
      applicationReference: row.applicationReference,
      receivedByInsurerOn: receivedOn,
      receivedByInsurerOnAsFirstRecorded: firstRecorded,
      corrections: row.corrections.map((c) => ({
        id: c.id,
        kind: c.responseId === null ? 'RECEIPT_DATE' : 'RESPONSE_WITHDRAWN',
        previousReceivedOn:
          c.previousReceivedOn === null ? null : day(c.previousReceivedOn),
        correctedReceivedOn:
          c.correctedReceivedOn === null ? null : day(c.correctedReceivedOn),
        responseId: c.responseId,
        reason: c.reason,
        correctedByUserId: c.correctedByUserId,
        correctedByName: names.get(c.correctedByUserId) ?? null,
        correctedAt: c.createdAt.toISOString(),
      })),
      insurer: { id: row.insurerId, ...insurerNamePair(row.insurer) },
      customer: row.quotation.rfq.opportunity.customer,
      article: DEEMED_ACCEPTANCE_ARTICLE,
      workingDays,
      lawAppliesFrom: rule.applies ? null : rule.lawAppliesFrom,
      ...deriveApplicationStanding(
        lastDay,
        responses.filter((r) => !r.withdrawn),
        today,
      ),
      responses,
      recordedByUserId: row.recordedByUserId,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async recordApplication(
    dto: RecordApplicationDto,
    actor: AuthenticatedUser,
  ): Promise<ApplicationView> {
    const facts = await this.factsFor(dto.quotationId, actor);
    if (!facts.isTheAcceptedOne) {
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_NEEDS_CUSTOMER_ACCEPTANCE',
          'The formal application goes to the company whose quotation the customer accepted. Record the customer’s acceptance first, and apply to that company.',
        ),
      );
    }
    const received = atMidnight(dto.receivedByInsurerOn);
    if (day(received) > day(new Date())) {
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_DATE_IN_FUTURE',
          'The date the company received the application cannot be in the future.',
        ),
      );
    }
    // The figure in force on THAT day is read BEFORE anything is written: a date no row covers
    // refuses here, by the register's own code, rather than leaving a record nobody can open.
    await this.deemedAcceptanceRule(day(received));
    let created: { id: string };
    try {
      created = await this.repo.createApplication({
        quotationId: dto.quotationId,
        insurerId: facts.quotation.insurerId,
        opportunityId: facts.quotation.opportunityId,
        applicationReference: dto.applicationReference?.trim() || null,
        receivedByInsurerOn: received,
        recordedByUserId: actor.id,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          refusal(
            'APPLICATION_ALREADY_RECORDED',
            'An application is already recorded for this quotation.',
          ),
        );
      }
      throw err;
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'InsuranceApplication',
      entityId: created.id,
      afterValue: {
        quotationId: dto.quotationId,
        receivedByInsurerOn: day(received),
      },
    });
    return this.getApplication(created.id, actor);
  }

  async getApplication(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ApplicationView> {
    const row = await this.repo.findApplication(id);
    if (row === null) throw new NotFoundException('Application not found');
    await this.quotations.get(row.quotationId, actor);
    return this.applicationView(row, day(new Date()));
  }

  /**
   * What the opportunity's screen needs to OFFER the next step: did the customer accept, which
   * company's quotation is the accepted one, and which companies quoted and were not chosen.
   * It decides nothing — every act re-checks the same facts on the server.
   */
  async choiceFor(
    opportunityId: string,
    actor: AuthenticatedUser,
  ): Promise<{
    customerAccepted: boolean;
    quotations: {
      quotationId: string;
      insurerId: string;
      insurerName: string | null;
      insurerNameAr: string | null;
      isTheAcceptedOne: boolean;
    }[];
  }> {
    const chains = await this.quotations.list({ opportunityId }, actor);
    const quotations = await Promise.all(
      chains.map(async (chain) => {
        const facts = await this.repo.acceptanceFacts(chain.current.id);
        return {
          quotationId: chain.current.id,
          insurerId: chain.insurerId,
          insurerName: chain.insurer.name,
          insurerNameAr: chain.insurer.nameAr,
          customerAccepted: facts?.customerAccepted ?? false,
          isTheAcceptedOne: facts?.isTheAcceptedOne ?? false,
        };
      }),
    );
    return {
      customerAccepted: quotations.some((q) => q.customerAccepted),
      quotations: quotations.map((q) => ({
        quotationId: q.quotationId,
        insurerId: q.insurerId,
        insurerName: q.insurerName,
        insurerNameAr: q.insurerNameAr,
        isTheAcceptedOne: q.isTheAcceptedOne,
      })),
    };
  }

  async listApplications(
    filter: { opportunityId?: string },
    actor: AuthenticatedUser,
  ): Promise<ApplicationView[]> {
    const rows = await this.repo.listApplications({
      ...filter,
      ownerUserId: this.ownerScope(actor),
    });
    const today = day(new Date());
    return Promise.all(rows.map((row) => this.applicationView(row, today)));
  }

  /**
   * The company's answer. ⛔ APPEND-ONLY: a refusal that arrives after the acceptance was deemed
   * is a NEW row beside what already stands — nothing is overwritten, and the standing is
   * derived from all of them every time it is read.
   */
  async recordResponse(
    applicationId: string,
    dto: RecordApplicationResponseDto,
    actor: AuthenticatedUser,
  ): Promise<ApplicationView> {
    const before = await this.getApplication(applicationId, actor);
    const responded = atMidnight(dto.respondedOn);
    if (
      day(responded) > day(new Date()) ||
      day(responded) < before.receivedByInsurerOn
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_DATE_IN_FUTURE',
          'The date of the company’s answer must be on or after the day it received the application, and not in the future.',
        ),
      );
    }
    const row = await this.repo.createResponse({
      applicationId,
      kind: dto.kind,
      respondedOn: responded,
      inWriting: dto.inWriting,
      note: dto.note?.trim() || null,
      recordedByUserId: actor.id,
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'InsuranceApplicationResponse',
      entityId: row.id,
      afterValue: {
        applicationId,
        kind: dto.kind,
        respondedOn: day(responded),
        inWriting: dto.inWriting,
        standingBefore: before.state,
      },
    });
    return this.getApplication(applicationId, actor);
  }

  /**
   * The daily sweep. For each application whose last day has passed with no written refusal and
   * no acceptance: stamp the notice ONCE, so the employee who recorded it is told. ⛔ It issues
   * nothing — no policy, no cover, no letter.
   */
  private correctionReason(raw: string): string {
    const reason = raw.trim();
    if (reason.length < CORRECTION_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_CORRECTION_NEEDS_REASON',
          'A correction states its reason in at least ten characters: the earlier value stays on the record beside it, and the reason is what explains the difference.',
        ),
      );
    }
    return reason.slice(0, 1000);
  }

  /**
   * 🔴 PART 0 ITEM 5 — a mistyped receipt date. The earlier date stays, with who changed it and
   * why; the last day to refuse is recomputed from the new one on every read.
   */
  async correctReceiptDate(
    applicationId: string,
    dto: CorrectReceiptDateDto,
    actor: AuthenticatedUser,
  ): Promise<ApplicationView> {
    const before = await this.getApplication(applicationId, actor);
    const reason = this.correctionReason(dto.reason);
    const corrected = atMidnight(dto.receivedByInsurerOn);
    if (day(corrected) > day(new Date())) {
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_DATE_IN_FUTURE',
          'The date the company received the application cannot be in the future.',
        ),
      );
    }
    if (day(corrected) === before.receivedByInsurerOn) {
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_CORRECTION_CHANGES_NOTHING',
          'The corrected date is the date already in force; there is nothing to correct.',
        ),
      );
    }
    const earliestAnswer = before.responses
      .filter((r) => !r.withdrawn)
      .map((r) => r.respondedOn)
      .sort()[0];
    if (earliestAnswer !== undefined && day(corrected) > earliestAnswer) {
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_RECEIPT_AFTER_ANSWER',
          'The company cannot have answered before it received the application. Correct the answer first, or choose a receipt date on or before the answer.',
        ),
      );
    }
    // As at recording: a date no row of the register covers refuses BEFORE the correction is
    // written — a correction is permanent, and one that made the record unreadable would be too.
    await this.deemedAcceptanceRule(day(corrected));
    const row = await this.repo.createCorrection({
      applicationId,
      responseId: null,
      previousReceivedOn: atMidnight(before.receivedByInsurerOn),
      correctedReceivedOn: corrected,
      reason,
      correctedByUserId: actor.id,
    });
    const after = await this.getApplication(applicationId, actor);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'InsuranceApplication',
      entityId: applicationId,
      beforeValue: {
        receivedByInsurerOn: before.receivedByInsurerOn,
        lastDayToRefuse: before.lastDayToRefuse,
        state: before.state,
      },
      afterValue: {
        correctionId: row.id,
        receivedByInsurerOn: after.receivedByInsurerOn,
        lastDayToRefuse: after.lastDayToRefuse,
        state: after.state,
      },
    });
    return after;
  }

  /**
   * A mistyped company ANSWER. The answer is withdrawn — it stays on the record, struck, with the
   * reason — and the right one is recorded as a new answer by the ordinary route.
   */
  async withdrawResponse(
    applicationId: string,
    responseId: string,
    dto: WithdrawApplicationResponseDto,
    actor: AuthenticatedUser,
  ): Promise<ApplicationView> {
    const before = await this.getApplication(applicationId, actor);
    const target = before.responses.find((r) => r.id === responseId);
    if (target === undefined) {
      throw new NotFoundException('Application response not found');
    }
    const reason = this.correctionReason(dto.reason);
    if (target.withdrawn) {
      throw new ConflictException(
        refusal(
          'APPLICATION_RESPONSE_ALREADY_WITHDRAWN',
          'This answer has already been withdrawn.',
        ),
      );
    }
    let row: { id: string };
    try {
      row = await this.repo.createCorrection({
        applicationId,
        responseId,
        previousReceivedOn: null,
        correctedReceivedOn: null,
        reason,
        correctedByUserId: actor.id,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          refusal(
            'APPLICATION_RESPONSE_ALREADY_WITHDRAWN',
            'This answer has already been withdrawn.',
          ),
        );
      }
      throw err;
    }
    const after = await this.getApplication(applicationId, actor);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'InsuranceApplicationResponse',
      entityId: responseId,
      beforeValue: { withdrawn: false, state: before.state },
      afterValue: { withdrawn: true, correctionId: row.id, state: after.state },
    });
    return after;
  }

  async runDeemedAcceptanceSweep(
    actorUserId: string,
    now: Date = new Date(),
  ): Promise<{ candidates: number; notified: number }> {
    const rows = await this.repo.findApplicationsAwaitingNotice();
    const today = day(now);
    let notified = 0;
    for (const row of rows) {
      try {
        const view = await this.applicationView(row, today);
        if (view.state !== 'DEEMED_ACCEPTED') continue;
        if ((await this.repo.stampDeemedNotice(row.id, now)) !== 1) continue;
        notified += 1;
        await this.audit.record({
          userId: actorUserId,
          action: 'UPDATE',
          entityType: 'InsuranceApplication',
          entityId: row.id,
          afterValue: {
            deemedAcceptanceNotice: true,
            lastDayToRefuse: view.lastDayToRefuse,
          },
        });
      } catch (err) {
        this.logger.error(
          `Deemed-acceptance sweep: application ${row.id} failed (${(err as Error).message}) — continuing; the next run retries.`,
        );
      }
    }
    return { candidates: rows.length, notified };
  }

  // ─────────────────────────── the two letters ───────────────────────────

  async issueLetter(
    dto: IssueLetterDto,
    actor: AuthenticatedUser,
  ): Promise<LetterView> {
    const facts = await this.factsFor(dto.quotationId, actor);
    /*
     * 🔴 OWNER DECISION 212 — «بعد موافقة العميل على العرض، لا عند اختيار الموظف». The employee
     * picking a quotation, or recommending it, sends nothing: only the customer's recorded
     * acceptance does.
     */
    if (!facts.customerAccepted) {
      throw new UnprocessableEntityException(
        refusal(
          'LETTER_NEEDS_CUSTOMER_ACCEPTANCE',
          'The acceptance and apology letters go out only after the customer has accepted a quotation (owner decision 212).',
        ),
      );
    }
    const fits =
      dto.kind === 'ACCEPTANCE'
        ? facts.isTheAcceptedOne
        : !facts.isTheAcceptedOne;
    if (!fits) {
      throw new UnprocessableEntityException(
        refusal(
          'LETTER_KIND_DOES_NOT_FIT',
          'The acceptance letter goes to the company whose quotation the customer accepted, and the apology letter to the others.',
        ),
      );
    }
    const existing = (await this.repo.listLetters([dto.quotationId])).find(
      (letter) => letter.kind === dto.kind,
    );
    if (existing !== undefined) return letterView(existing);
    let created: Awaited<
      ReturnType<PlacementFollowUpRepository['createLetter']>
    >;
    try {
      created = await this.repo.createLetter({
        quotationId: dto.quotationId,
        kind: dto.kind,
        bodyText: LETTER_BODY[dto.kind],
        issuedByUserId: actor.id,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        const raced = (await this.repo.listLetters([dto.quotationId])).find(
          (letter) => letter.kind === dto.kind,
        );
        if (raced !== undefined) return letterView(raced);
      }
      throw err;
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'QuotationLetter',
      entityId: created.id,
      afterValue: { quotationId: dto.quotationId, kind: dto.kind },
    });
    return letterView(created);
  }

  async listLetters(
    opportunityId: string,
    actor: AuthenticatedUser,
  ): Promise<LetterView[]> {
    const chains = await this.quotations.list({ opportunityId }, actor);
    const rows = await this.repo.listLetters(
      chains.flatMap((chain) => chain.versions.map((v) => v.id)),
    );
    return rows.map(letterView);
  }

  /** The letter as a Word file the employee sends: the company's name, and the owner's sentence. */
  async letterFile(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{ bytes: Buffer; fileName: string }> {
    const letter = await this.repo.findLetter(id);
    if (letter === null) throw new NotFoundException('Letter not found');
    await this.quotations.get(letter.quotationId, actor);
    const insurer = insurerPrintedName(letter.quotation.insurer);
    return {
      bytes: buildPlainDocx({
        title: insurer,
        paragraphs: [
          letter.quotation.rfq.requestNumber,
          letter.bodyText,
          day(letter.issuedAt),
        ],
        rows: [],
      }),
      fileName: `${letter.quotation.rfq.requestNumber} - ${
        letter.kind === 'ACCEPTANCE' ? 'acceptance' : 'apology'
      } - ${insurer}.docx`,
    };
  }

  // ─────────────────────────── the cover note ───────────────────────────

  async recordCoverNote(
    dto: RecordCoverNoteDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ): Promise<CoverNoteView> {
    const facts = await this.factsFor(dto.quotationId, actor);
    if (!facts.isTheAcceptedOne) {
      throw new UnprocessableEntityException(
        refusal(
          'COVER_NOTE_NEEDS_ACCEPTED_QUOTATION',
          'A cover note is linked to the quotation the customer accepted. Record the customer’s acceptance first.',
        ),
      );
    }
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt.getTime() <= startsAt.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'COVER_NOTE_ENDS_BEFORE_IT_STARTS',
          'The cover note must end after it starts. Enter both by date, hour and minute.',
        ),
      );
    }
    if (!file || file.buffer.byteLength === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'UPLOAD_FILE_NOT_ATTACHED',
          'Attach the stamped cover note as a multipart field named "file".',
        ),
      );
    }
    if (file.buffer.byteLength > STORED_FILE_MAX_BYTES) {
      throw new UnprocessableEntityException(
        refusal(
          'COVER_NOTE_FILE_TOO_LARGE',
          'The file is larger than 2 MB, which is the most a stored cover note may be.',
        ),
      );
    }
    const contentType = signedCopyContentType(file.buffer);
    if (contentType === null) {
      throw new UnprocessableEntityException(
        refusal(
          'COVER_NOTE_NOT_PDF_OR_IMAGE',
          'The cover note must be a PDF or an image (PNG or JPEG). The file is read by its content, not by its name.',
        ),
      );
    }
    const fallback =
      contentType === 'application/pdf'
        ? 'cover-note.pdf'
        : contentType === 'image/png'
          ? 'cover-note.png'
          : 'cover-note.jpg';
    const created = await this.repo.createCoverNote({
      quotationId: dto.quotationId,
      coverNoteNumber: dto.coverNoteNumber?.trim() || null,
      issuedAt: startsAt,
      expiresAt: endsAt,
      recordedByUserId: actor.id,
      file: {
        fileName: uploadedName(file.originalname) || fallback,
        contentType,
        bytes: file.buffer,
      },
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CoverNote',
      entityId: created.id,
      afterValue: {
        quotationId: dto.quotationId,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      },
    });
    const row = await this.repo.findCoverNote(created.id);
    return coverNoteView(
      row as CoverNoteWithContext,
      new Date(),
      await this.repo.coverNoteAlertHours(actor.organizationId),
    );
  }

  async listCoverNotes(
    filter: { opportunityId?: string },
    actor: AuthenticatedUser,
  ): Promise<CoverNoteView[]> {
    const rows = await this.repo.listCoverNotes({
      ...filter,
      ownerUserId: this.ownerScope(actor),
    });
    const now = new Date();
    // Decision 221/2 — this office's own hours, read once for the list.
    const alertHours = await this.repo.coverNoteAlertHours(
      actor.organizationId,
    );
    return rows.map((row) => coverNoteView(row, now, alertHours));
  }

  async coverNoteFile(id: string, actor: AuthenticatedUser) {
    const row = await this.repo.findCoverNote(id);
    if (row === null || row.documentId === null || row.quotationId === null) {
      throw new NotFoundException('Cover note not found');
    }
    await this.quotations.get(row.quotationId, actor);
    const stored = await this.documents.findStoredContent(row.documentId);
    if (stored === null) throw new NotFoundException('Cover note not found');
    return { ...stored, fileName: row.document?.fileName ?? 'cover-note' };
  }
}

function letterView(row: {
  id: string;
  quotationId: string;
  kind: 'ACCEPTANCE' | 'APOLOGY';
  bodyText: string;
  issuedAt: Date;
  issuedByUserId: string | null;
}): LetterView {
  return {
    id: row.id,
    quotationId: row.quotationId,
    kind: row.kind,
    bodyText: row.bodyText,
    issuedAt: row.issuedAt.toISOString(),
    issuedByUserId: row.issuedByUserId,
  };
}

function coverNoteView(
  row: CoverNoteWithContext,
  now: Date,
  alertHours: number,
): CoverNoteView {
  return {
    id: row.id,
    quotationId: row.quotationId,
    opportunityId: row.quotation?.rfq.opportunityId ?? null,
    requestNumber: row.quotation?.rfq.requestNumber ?? null,
    coverNoteNumber: row.coverNoteNumber,
    startsAt: row.issuedAt.toISOString(),
    endsAt: row.expiresAt.toISOString(),
    standing: deriveCoverNoteStanding(row, now, alertHours),
    fileName: row.document?.fileName ?? null,
    insurer: row.quotation ? insurerNamePair(row.quotation.insurer) : null,
    customer: row.quotation?.rfq.opportunity.customer ?? null,
    hasPolicy: row.policyId !== null,
  };
}
