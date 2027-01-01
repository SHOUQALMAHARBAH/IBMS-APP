import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { legalValueNameAr } from '../compliance-risk/legal-value-names.config';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { AuthenticatedUser } from '../auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { refusal } from '../../common/domain-refusal-codes';
import { DocumentRepository } from '../../repositories/document.repository';
import {
  AmlProgramRepository,
  type AssessmentRow,
  type OfficerRow,
} from '../../repositories/aml-program.repository';
import {
  AML_PROGRAM_MANAGE,
  ASSESSMENT_ALERT_DAYS,
  dayOrNull,
  isoDay,
  nextAssessmentDue,
  officerEndMissingFacts,
  officerMissingFacts,
  startOfDay,
} from './aml-program.config';
import { storedPaperFrom } from './aml-program-paper';
import type {
  DesignateOfficerDto,
  RecordAssessmentDto,
  RecordAssessmentSubmissionDto,
  UpdateOfficerDto,
} from './dto/aml-program.dto';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

function dayOf(value: string | undefined): Date | null {
  return value === undefined ? null : startOfDay(new Date(value));
}

/**
 * MODULE 15 items 12 and 15 — the notification officer and his deputy (art. 15 as amended), and
 * the yearly risk assessment (art. 13/د).
 *
 * ⛔ IT RECORDS AND DECLARES; IT BLOCKS NOTHING. An office with no officer, no deputy, no
 * non-objection or no assessment is told so on the screen with the next step, and no other route
 * of the system asks this service whether it may proceed.
 */
@Injectable()
export class AmlProgramService {
  private readonly logger = new Logger(AmlProgramService.name);

  constructor(
    private readonly rows: AmlProgramRepository,
    private readonly documents: DocumentRepository,
    private readonly audit: AuditService,
    private readonly legalValues: LegalValueRepository,
  ) {}

  /**
   * MODULE 15 item 9 — the figures the AML instructions state, shown to the office and edited by
   * nobody here. They are rows of the legal-values register the PROVIDER keeps
   * (`organizationId` null); an office reads them on this screen's own codes, because
   * `legal-value.read` is held by no role (decision 131) and a figure the officer may not see is
   * not «shown». ⛔ Nothing is computed from them on this route and no write exists beside it.
   */
  async instructionFigures() {
    const rows = await this.legalValues.findAllInForce(new Date());
    return rows
      .filter(
        (row) => row.organizationId === null && row.code.startsWith('AML_'),
      )
      .map((row) => ({
        code: row.code,
        nameAr: legalValueNameAr(row.code, row.sourceArticle),
        kind: row.kind,
        value: row.numericValue === null ? null : row.numericValue.toString(),
        article: row.sourceArticle,
        instrument: row.sourceInstrument,
        effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10),
        note: row.note,
      }));
  }

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `AML programme: audit row for ${input.entityType} ${input.entityId} failed: ${(err as Error).message}`,
      );
    }
  }

  private notInFuture(values: readonly (Date | null)[], now: Date): void {
    const today = todayInJordan(now);
    if (values.some((value) => value !== null && value > today)) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_PROGRAM_DATE_IN_FUTURE',
          'This date has not come yet. Record what has already happened.',
        ),
      );
    }
  }

  private changedSinceOpened(): ConflictException {
    return new ConflictException(
      refusal(
        'AML_OFFICER_CHANGED_SINCE_OPENED',
        'This designation was changed by somebody else after you opened it. Nothing of yours was saved. Open it again to see the change, then save.',
      ),
    );
  }

  private async servedPaper(
    documentId: string,
    entityType: string,
    entityId: string,
    actor: AuthenticatedUser,
  ) {
    const [document, stored] = await Promise.all([
      this.documents.findById(documentId),
      this.documents.findStoredContent(documentId),
    ]);
    if (document === null || stored === null) {
      throw new NotFoundException('Paper not found');
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'READ',
      entityType,
      entityId,
      isSensitiveDataAccess: true,
      afterValue: { documentId },
    });
    return { ...stored, fileName: document.fileName };
  }

  // ─── Item 12 — the notification officer and his deputy ───────────────────────────────────

  private officerView(
    row: OfficerRow,
    names: Map<string, string>,
    papers: Map<string, string>,
  ) {
    return {
      id: row.id,
      role: row.role,
      user: { id: row.userId, name: names.get(row.userId) ?? null },
      startedOn: isoDay(row.startedOn),
      cbjNonObjectionOn: dayOrNull(row.cbjNonObjectionOn),
      nonObjectionPaper:
        row.nonObjectionDocumentId === null
          ? null
          : {
              documentId: row.nonObjectionDocumentId,
              fileName: papers.get(row.nonObjectionDocumentId) ?? null,
            },
      unitNotifiedOn: dayOrNull(row.unitNotifiedOn),
      cbjNotifiedOn: dayOrNull(row.cbjNotifiedOn),
      endedOn: dayOrNull(row.endedOn),
      endNonObjectionOn: dayOrNull(row.endNonObjectionOn),
      endUnitNotifiedOn: dayOrNull(row.endUnitNotifiedOn),
      endCbjNotifiedOn: dayOrNull(row.endCbjNotifiedOn),
      /** What is not recorded yet about the appointment — declared, never a gate. */
      missing: officerMissingFacts(row),
      /** What is not recorded yet about the END of the appointment. Empty while in post. */
      endMissing: officerEndMissingFacts(row),
      recordedByName: names.get(row.recordedByUserId) ?? null,
      recordedAt: row.recordedAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async officers(actor: AuthenticatedUser) {
    const all = await this.rows.officers();
    const [names, documents] = await Promise.all([
      this.rows.userNames(all.flatMap((r) => [r.userId, r.recordedByUserId])),
      this.rows.documentNames(
        all.flatMap((r) =>
          r.nonObjectionDocumentId === null ? [] : [r.nonObjectionDocumentId],
        ),
      ),
    ]);
    const papers = new Map(documents.map((d) => [d.id, d.fileName]));
    const views = all.map((row) => this.officerView(row, names, papers));
    const officer =
      views.find((v) => v.role === 'OFFICER' && v.endedOn === null) ?? null;
    const deputy =
      views.find((v) => v.role === 'DEPUTY' && v.endedOn === null) ?? null;
    const mayManage = actor.permissions.has(AML_PROGRAM_MANAGE);
    return {
      mayManage,
      inPost: { officer, deputy },
      /** Who held either role before, newest first. Nothing is ever removed from it. */
      history: views.filter((v) => v.endedOn !== null),
      /** The roles nobody holds today — declared on the screen; ⛔ they block nothing. */
      missing: [
        ...(officer === null ? (['NO_OFFICER'] as const) : []),
        ...(deputy === null ? (['NO_DEPUTY'] as const) : []),
      ],
    };
  }

  /** Who may be named — asked only by somebody who may name them. */
  assignableUsers() {
    return this.rows.activeUsers();
  }

  async designate(
    dto: DesignateOfficerDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    const now = new Date();
    const startedOn = startOfDay(new Date(dto.startedOn));
    const cbjNonObjectionOn = dayOf(dto.cbjNonObjectionOn);
    const unitNotifiedOn = dayOf(dto.unitNotifiedOn);
    const cbjNotifiedOn = dayOf(dto.cbjNotifiedOn);
    this.notInFuture(
      [startedOn, cbjNonObjectionOn, unitNotifiedOn, cbjNotifiedOn],
      now,
    );
    if (!(await this.rows.isActiveUser(dto.userId))) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_OFFICER_USER_UNKNOWN',
          'The chosen person is not an active user of this office.',
        ),
      );
    }
    const otherRole = dto.role === 'OFFICER' ? 'DEPUTY' : 'OFFICER';
    const [current, other] = await Promise.all([
      this.rows.inPost(dto.role),
      this.rows.inPost(otherRole),
    ]);
    if (current !== null && current.userId === dto.userId) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_OFFICER_ALREADY_IN_POST',
          'This person already holds this role. To record a later fact about the appointment, edit it.',
        ),
      );
    }
    if (other !== null && other.userId === dto.userId) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_OFFICER_AND_DEPUTY_SAME_PERSON',
          'The notification officer and his deputy are two different people. Choose somebody else for this role.',
        ),
      );
    }
    if (current !== null && startedOn < current.startedOn) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_OFFICER_START_BEFORE_CURRENT',
          'The start date is before the start date of the person who holds this role today.',
        ),
      );
    }
    const stored = storedPaperFrom(file, 'non-objection');
    let result: Awaited<ReturnType<AmlProgramRepository['designate']>>;
    try {
      result = await this.rows.designate({
        role: dto.role,
        userId: dto.userId,
        startedOn,
        cbjNonObjectionOn,
        unitNotifiedOn,
        cbjNotifiedOn,
        file: stored,
        recordedByUserId: actor.id,
      });
    } catch (err) {
      // Two people naming somebody for one role at once: the one-in-post index lets one in.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw this.changedSinceOpened();
      }
      throw err;
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'AmlOfficerDesignation',
      entityId: result.created.id,
      afterValue: {
        role: result.created.role,
        userId: result.created.userId,
        startedOn: isoDay(result.created.startedOn),
        cbjNonObjectionOn: dayOrNull(result.created.cbjNonObjectionOn),
        nonObjectionDocumentId: result.created.nonObjectionDocumentId,
        endedDesignationId: result.endedId,
      },
    });
    return this.officers(actor);
  }

  async updateOfficer(
    id: string,
    dto: UpdateOfficerDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.rows.findOfficer(id);
    if (existing === null) {
      throw new NotFoundException('Designation not found');
    }
    const openedAt = new Date(dto.expectedUpdatedAt);
    if (existing.updatedAt.getTime() !== openedAt.getTime()) {
      throw this.changedSinceOpened();
    }
    const now = new Date();
    const sent = {
      cbjNonObjectionOn: dayOf(dto.cbjNonObjectionOn),
      unitNotifiedOn: dayOf(dto.unitNotifiedOn),
      cbjNotifiedOn: dayOf(dto.cbjNotifiedOn),
      endedOn: dayOf(dto.endedOn),
      endNonObjectionOn: dayOf(dto.endNonObjectionOn),
      endUnitNotifiedOn: dayOf(dto.endUnitNotifiedOn),
      endCbjNotifiedOn: dayOf(dto.endCbjNotifiedOn),
    };
    this.notInFuture(Object.values(sent), now);
    if (sent.endedOn !== null && existing.endedOn !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_OFFICER_ALREADY_ENDED',
          'This appointment has already ended, and its end date is not changed afterwards.',
        ),
      );
    }
    if (sent.endedOn !== null && sent.endedOn < existing.startedOn) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_OFFICER_END_BEFORE_START',
          'The end date is before the date this appointment started.',
        ),
      );
    }
    const endsNow = existing.endedOn !== null || sent.endedOn !== null;
    const endFactSent =
      sent.endNonObjectionOn !== null ||
      sent.endUnitNotifiedOn !== null ||
      sent.endCbjNotifiedOn !== null;
    if (endFactSent && !endsNow) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_OFFICER_END_FACTS_NEED_END',
          'This person still holds the role. The non-objection to ending the appointment and its notices are recorded after the appointment has ended.',
        ),
      );
    }
    const stored = storedPaperFrom(file, 'non-objection');
    const data = Object.fromEntries(
      Object.entries(sent).filter(([, value]) => value !== null),
    );
    const changed = [
      ...Object.keys(data),
      ...(stored ? ['nonObjectionDocumentId'] : []),
    ];
    if (changed.length === 0) return this.officers(actor);
    const written = await this.rows.updateOfficerIfUnchanged(
      id,
      existing.updatedAt,
      data,
      stored ? { ...stored, uploadedByUserId: actor.id } : null,
    );
    if (written === null) throw this.changedSinceOpened();
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'AmlOfficerDesignation',
      entityId: id,
      // Which facts were recorded and their dates — a date is not a personal detail.
      afterValue: {
        changed,
        ...Object.fromEntries(
          Object.entries(data).map(([key, value]) => [
            key,
            isoDay(value as Date),
          ]),
        ),
      },
    });
    return this.officers(actor);
  }

  async officerPaper(id: string, actor: AuthenticatedUser) {
    const row = await this.rows.findOfficer(id);
    if (row === null || row.nonObjectionDocumentId === null) {
      throw new NotFoundException('Paper not found');
    }
    return this.servedPaper(
      row.nonObjectionDocumentId,
      'AmlOfficerDesignation',
      id,
      actor,
    );
  }

  // ─── Item 15 — the yearly risk assessment (art. 13/د) ────────────────────────────────────

  private assessmentView(
    row: AssessmentRow,
    names: Map<string, string>,
    papers: Map<string, string>,
  ) {
    return {
      id: row.id,
      periodFrom: isoDay(row.periodFrom),
      periodTo: isoDay(row.periodTo),
      paper: {
        documentId: row.documentId,
        fileName: papers.get(row.documentId) ?? null,
      },
      approvedByName: row.approvedByName,
      approvedOn: isoDay(row.approvedOn),
      /** `null` is «not submitted yet» — shown as that, never as a date. */
      submittedOn: dayOrNull(row.submittedOn),
      recordedByName: names.get(row.recordedByUserId) ?? null,
      recordedAt: row.recordedAt.toISOString(),
    };
  }

  async assessments(actor: AuthenticatedUser) {
    const all = await this.rows.assessments();
    const [names, documents] = await Promise.all([
      this.rows.userNames(all.map((r) => r.recordedByUserId)),
      this.rows.documentNames(all.map((r) => r.documentId)),
    ]);
    const papers = new Map(documents.map((d) => [d.id, d.fileName]));
    // `all` is ordered by the end of the period, newest first.
    const next = nextAssessmentDue(all[0]?.periodTo ?? null, new Date());
    return {
      mayManage: actor.permissions.has(AML_PROGRAM_MANAGE),
      items: all.map((row) => this.assessmentView(row, names, papers)),
      next,
      alertDays: ASSESSMENT_ALERT_DAYS,
    };
  }

  private submittedAfterApproval(submittedOn: Date, approvedOn: Date): void {
    if (submittedOn < approvedOn) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_ASSESSMENT_SUBMITTED_BEFORE_APPROVAL',
          'The submission date is before the date the assessment was approved.',
        ),
      );
    }
  }

  async recordAssessment(
    dto: RecordAssessmentDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    const now = new Date();
    const periodFrom = startOfDay(new Date(dto.periodFrom));
    const periodTo = startOfDay(new Date(dto.periodTo));
    const approvedOn = startOfDay(new Date(dto.approvedOn));
    const submittedOn = dayOf(dto.submittedOn);
    if (periodTo < periodFrom) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_ASSESSMENT_PERIOD_OUT_OF_ORDER',
          'The period ends before it starts.',
        ),
      );
    }
    this.notInFuture([approvedOn, submittedOn], now);
    if (submittedOn !== null)
      this.submittedAfterApproval(submittedOn, approvedOn);
    const stored = storedPaperFrom(file, 'aml-risk-assessment');
    if (stored === null) {
      throw new UnprocessableEntityException(
        refusal(
          'AML_ASSESSMENT_FILE_REQUIRED',
          "Attach the assessment's own file. An assessment is recorded with its file.",
        ),
      );
    }
    const row = await this.rows.createAssessment({
      periodFrom,
      periodTo,
      approvedByName: dto.approvedByName,
      approvedOn,
      submittedOn,
      file: stored,
      recordedByUserId: actor.id,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'AmlRiskAssessment',
      entityId: row.id,
      afterValue: {
        periodFrom: isoDay(row.periodFrom),
        periodTo: isoDay(row.periodTo),
        documentId: row.documentId,
        approvedOn: isoDay(row.approvedOn),
        submittedOn: dayOrNull(row.submittedOn),
      },
    });
    return this.assessments(actor);
  }

  async recordSubmission(
    id: string,
    dto: RecordAssessmentSubmissionDto,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.rows.findAssessment(id);
    if (existing === null) {
      throw new NotFoundException('Assessment not found');
    }
    const submittedOn = startOfDay(new Date(dto.submittedOn));
    this.notInFuture([submittedOn], new Date());
    this.submittedAfterApproval(submittedOn, existing.approvedOn);
    // Written once, and the write itself is conditional — two people cannot both record it.
    if (!(await this.rows.recordSubmission(id, submittedOn))) {
      throw new ConflictException(
        refusal(
          'AML_ASSESSMENT_ALREADY_SUBMITTED',
          'A submission date is already recorded for this assessment.',
        ),
      );
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'AmlRiskAssessment',
      entityId: id,
      afterValue: { submittedOn: isoDay(submittedOn) },
    });
    return this.assessments(actor);
  }

  async assessmentPaper(id: string, actor: AuthenticatedUser) {
    const row = await this.rows.findAssessment(id);
    if (row === null) throw new NotFoundException('Paper not found');
    return this.servedPaper(row.documentId, 'AmlRiskAssessment', id, actor);
  }
}
