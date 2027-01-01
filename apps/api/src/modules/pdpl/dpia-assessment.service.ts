import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { pageWindow, PIPELINE_PAGE_SIZE } from '../../common/pagination';
import { DpiaAssessmentRepository } from '../../repositories/dpia-assessment.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import {
  DPIA_SECOND_ROW_ACT,
  DPIA_STAGES,
  DPIA_TEXT_FIELDS,
  dpiaAssessmentView,
  dpiaAuditSnapshot,
  dpiaListItem,
  dpiaLinkView,
  dpiaMissing,
  signedInOwnName,
  type DpiaAssessmentRow,
  type DpiaAssessmentView,
} from './dpia-assessment.config';
import { PaperService, type OpenedPaper } from '../paper/paper.service';
import { renderDpiaForm } from './dpia-form.template';
import {
  DPIA_OFFICIAL_FORM,
  DPIA_ROWS_WITH_NOTES,
  DPIA_SIGNATURE_ROWS,
} from './dpia-official-form.config';
import type {
  CreateDpiaAssessmentDto,
  DpiaOfficerPaperDto,
  ListDpiaAssessmentsQuery,
  SignDpiaAssessmentDto,
  UpdateDpiaAssessmentDto,
} from './dto/dpia-assessment.dto';

/**
 * MODULE 11 item 9 — the full data-protection impact assessment on the directorate's own form.
 *
 * Written section by section, closed, then signed row by row. What the form asks is the form's
 * (`dpia-official-form.config.ts`); this file only keeps what was written in it.
 */
@Injectable()
export class DpiaAssessmentService {
  private readonly logger = new Logger(DpiaAssessmentService.name);

  constructor(
    private readonly repo: DpiaAssessmentRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
    private readonly dutySegregation: DutySegregationService,
    private readonly pdf: PdfRendererService,
    /** Owner decision 242/5 — the papers store, for opening the paper an outside officer signed. */
    private readonly papers: PaperService,
  ) {}

  officialForm() {
    return { ...DPIA_OFFICIAL_FORM, signatureRows: DPIA_SIGNATURE_ROWS };
  }

  async list(query: ListDpiaAssessmentsQuery) {
    const window = pageWindow(query.page, query.pageSize ?? PIPELINE_PAGE_SIZE);
    const { stage, search } = query;
    const [rows, total, ...perStage] = await Promise.all([
      this.repo.findPage(
        { stage, search },
        { take: window.take, skip: window.skip },
      ),
      this.repo.count({ stage, search }),
      ...DPIA_STAGES.map((s) => this.repo.count({ stage: s, search })),
    ]);
    const names = await this.users.displayNamesForUserIds(
      rows.map((r) => r.createdByUserId),
    );
    return {
      items: rows.map((r) => dpiaListItem(r, names)),
      total,
      page: window.page,
      pageSize: window.pageSize,
      stageCounts: Object.fromEntries(
        DPIA_STAGES.map((s, i) => [s, perStage[i]]),
      ),
    };
  }

  async get(id: string, actor: AuthenticatedUser) {
    const row = await this.load(id);
    await this.safeAudit({
      userId: actor.id,
      action: 'READ',
      entityType: 'DpiaAssessment',
      entityId: id,
      isSensitiveDataAccess: true,
    });
    return {
      assessment: await this.view(row),
      // What the reader's own signature would say, so that the job is offered and not guessed.
      signer: {
        nameShown: await this.users.displayNameForUserId(actor.id),
        jobShown: await this.repo.jobTitleOf(actor.id),
      },
      // OWNER DECISION 242/5 — whose the officer's row is, so that the screen offers this reader
      // the one act that is his: to sign it, to upload the paper, or to be told who signs.
      officer: await this.officerFor(actor),
    };
  }

  /** The serving officer as this reader meets him. Null: the office has recorded none. */
  private async officerFor(actor: AuthenticatedUser) {
    const officer = await this.repo.servingOfficer();
    return (
      officer && {
        placement: officer.placement,
        fullName: officer.fullName,
        hasAccount: officer.userId !== null,
        isReader: officer.userId === actor.id,
      }
    );
  }

  /** The new form starts with the office's own name and the officer it has recorded. */
  async create(dto: CreateDpiaAssessmentDto, actor: AuthenticatedUser) {
    const { office, officer } = await this.repo.officeAndOfficer(
      actor.organizationId,
    );
    // The short screening it is opened from is stored, so that each names the other.
    if (
      dto.screeningId !== undefined &&
      (await this.repo.screeningDay(dto.screeningId)) === null
    ) {
      throw new NotFoundException('Screening not found');
    }
    const row = await this.repo.create({
      screeningId: dto.screeningId ?? null,
      subject: dto.subject,
      controllerName: office?.legalNameAr || office?.legalName || '',
      officerName:
        officer?.fullName ?? office?.dataProtectionOfficerName ?? null,
      officerPhones: officer?.phone ?? null,
      officerEmail: officer?.email ?? null,
      createdByUserId: actor.id,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'DpiaAssessment',
      entityId: row.id,
      afterValue: dpiaAuditSnapshot(row),
    });
    return this.view(row);
  }

  async update(
    id: string,
    dto: UpdateDpiaAssessmentDto,
    actor: AuthenticatedUser,
  ): Promise<DpiaAssessmentView> {
    const before = await this.load(id);
    this.refuseClosed(before);
    const { openedAt, risks, measures, controllerName, subject } = dto;
    const saved = await this.repo.saveIfUnchanged(
      id,
      new Date(openedAt),
      {
        ...(controllerName === undefined ? {} : { controllerName }),
        ...(subject === undefined ? {} : { subject }),
        // A section sends its own boxes only. An empty box it sent is cleared.
        ...Object.fromEntries(
          DPIA_TEXT_FIELDS.filter((f) => dto[f] !== undefined).map((f) => [
            f,
            dto[f] || null,
          ]),
        ),
      },
      {
        risks: risks?.map(({ description, likelihood, severity, result }) => ({
          description,
          likelihood,
          severity,
          result,
        })),
        measures: measures?.map(
          ({
            riskNature,
            measures: taken,
            effect,
            residualRisk,
            approved,
          }) => ({
            riskNature,
            measures: taken,
            effect,
            residualRisk,
            approved,
          }),
        ),
      },
    );
    if (!saved) throw this.changedSinceOpened();
    return this.reloaded(id, actor, before);
  }

  /**
   * OWNER DECISION 242/6 — «تقييم جديد من هذا». A closed assessment stays as it was signed; what
   * is wrong in it is put right in a NEW one that begins with its content and no signature.
   */
  async copy(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<DpiaAssessmentView> {
    const source = await this.load(id);
    if (source.completedAt === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DPIA_COPY_NEEDS_A_CLOSED_ONE',
          'This assessment is still being written: change it where it is. A new one is begun from a closed assessment only.',
        ),
      );
    }
    const made = await this.repo.copyOf(id, actor.id);
    if (made === null) throw new NotFoundException('Assessment not found');
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'DpiaAssessment',
      entityId: made.id,
      afterValue: { ...dpiaAuditSnapshot(made), copiedFromId: id },
    });
    return this.view(made);
  }

  /** Close it for signature. From here its text does not change, for anybody. */
  async complete(
    id: string,
    openedAt: string,
    actor: AuthenticatedUser,
  ): Promise<DpiaAssessmentView> {
    const before = await this.load(id);
    this.refuseClosed(before);
    const missing = dpiaMissing(before);
    if (missing.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'DPIA_BOXES_STILL_EMPTY',
          `The assessment cannot be closed for signature: ${missing.join(', ')} still empty.`,
          { العدد: missing.length },
        ),
      );
    }
    const saved = await this.repo.saveIfUnchanged(
      id,
      new Date(openedAt),
      { completedAt: new Date() },
      {},
    );
    if (!saved) throw this.changedSinceOpened();
    return this.reloaded(id, actor, before);
  }

  /**
   * Sign one row, in the signer's own name.
   *
   * The whole decision stands under one lock per assessment: «has this person signed another row»
   * is a read followed by a write, and two windows of one person would both be told no.
   */
  async sign(
    id: string,
    dto: SignDpiaAssessmentDto,
    actor: AuthenticatedUser,
  ): Promise<DpiaAssessmentView> {
    const notes = dto.notes || null;
    const summary = dto.summary || null;
    this.refuseMisplacedText(dto.row, notes, summary);
    const before = await this.load(id);
    await this.users.withCapabilityLocked(`dpia-assessment:${id}`, async () => {
      const now = await this.load(id);
      this.refuseUnsignable(now, dto.row);
      if (dto.row === 'OFFICER_RECOMMENDATION') {
        await this.refuseUnlessTheOfficer(actor);
      }
      const nameShown =
        (await this.users.displayNameForUserId(actor.id)) ?? actor.email;
      // A paper he uploaded for the officer is the officer's signature, not his.
      const signedBefore = signedInOwnName(now.signatures).some(
        (s) => s.signedByUserId === actor.id,
      );
      const combinedDutyActId = signedBefore
        ? await this.dutySegregation.resolveSecondRow({
            entity: 'DpiaAssessment',
            entityId: id,
            actName: DPIA_SECOND_ROW_ACT,
            checkerPermission: 'dpia-assessment.sign',
            context: 'DpiaAssessment.sign',
            actorUserId: actor.id,
            organizationId: actor.organizationId,
            reason: dto.combinedDutyReason,
            refuse: () => {
              throw new UnprocessableEntityException(
                refusal(
                  'DPIA_SIGNER_ALREADY_SIGNED',
                  'You already signed another row of this assessment. The rows are signed by separate people unless the office declares combined duties.',
                ),
              );
            },
          })
        : null;
      try {
        await this.repo.sign({
          assessmentId: id,
          row: dto.row,
          signedByUserId: actor.id,
          nameShown,
          jobShown: dto.jobShown,
          notes,
          summary,
          combinedDutyActId,
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          throw this.rowAlreadySigned();
        }
        throw err;
      }
    });
    const after = await this.load(id);
    await this.safeAudit({
      userId: actor.id,
      action: 'APPROVE',
      entityType: 'DpiaAssessment',
      entityId: id,
      beforeValue: { signedRows: before.signatures.map((s) => s.row) },
      afterValue: { signedRows: after.signatures.map((s) => s.row) },
    });
    return this.view(after);
  }

  /**
   * OWNER DECISION 242/5 — the officer's row is signed ONLY by the person the office recorded as
   * its officer. The five other rows are untouched by this.
   */
  private async refuseUnlessTheOfficer(
    actor: AuthenticatedUser,
  ): Promise<void> {
    const officer = await this.repo.servingOfficer();
    if (officer === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DPIA_NO_OFFICER_RECORDED',
          'The office has recorded no data-protection officer. Record the officer first: his row is signed by him alone.',
        ),
      );
    }
    if (officer.placement === 'OUTSIDE') {
      throw new UnprocessableEntityException(
        refusal(
          'DPIA_OFFICER_SIGNS_ON_PAPER',
          'The officer is from outside the office and has no account. Upload the paper he signed.',
        ),
      );
    }
    if (officer.userId === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DPIA_OFFICER_HAS_NO_ACCOUNT',
          'The officer’s record names no account. Link his account on the officer’s record; then he signs his row.',
        ),
      );
    }
    if (officer.userId !== actor.id) {
      throw new UnprocessableEntityException(
        refusal(
          'DPIA_OFFICER_ROW_IS_THE_OFFICERS',
          'This row is signed by the data-protection officer the office recorded, and by nobody else.',
        ),
      );
    }
  }

  /**
   * OWNER DECISION 242/5 — the officer is from OUTSIDE the office: he signed on paper, and whoever
   * may sign uploads that paper. The row carries the officer's own name, the paper, who uploaded
   * it and when; the upload is not the uploader's signature, so it asks no second-row declaration
   * and does not stop him signing a row of his own.
   */
  async signOfficerRowOnPaper(
    id: string,
    dto: DpiaOfficerPaperDto,
    actor: AuthenticatedUser,
  ): Promise<DpiaAssessmentView> {
    const row = 'OFFICER_RECOMMENDATION' as const;
    const notes = dto.notes || null;
    const summary = dto.summary || null;
    this.refuseMisplacedText(row, notes, summary);
    const before = await this.load(id);
    await this.users.withCapabilityLocked(`dpia-assessment:${id}`, async () => {
      this.refuseUnsignable(await this.load(id), row);
      const officer = await this.repo.servingOfficer();
      if (officer === null) {
        throw new UnprocessableEntityException(
          refusal(
            'DPIA_NO_OFFICER_RECORDED',
            'The office has recorded no data-protection officer. Record the officer first: the paper is his.',
          ),
        );
      }
      if (officer.placement !== 'OUTSIDE') {
        throw new UnprocessableEntityException(
          refusal(
            'DPIA_OFFICER_SIGNS_HIMSELF',
            'The officer is from inside the office: he signs his row himself. A paper is uploaded only for an officer from outside.',
          ),
        );
      }
      try {
        await this.repo.signOnPaper(
          {
            assessmentId: id,
            row,
            signedByUserId: actor.id,
            nameShown: officer.fullName,
            jobShown: dto.jobShown,
            notes,
            summary,
            combinedDutyActId: null,
          },
          dto.paperId,
        );
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          throw this.rowAlreadySigned();
        }
        throw err;
      }
    });
    const after = await this.load(id);
    await this.safeAudit({
      userId: actor.id,
      action: 'APPROVE',
      entityType: 'DpiaAssessment',
      entityId: id,
      beforeValue: { signedRows: before.signatures.map((s) => s.row) },
      afterValue: {
        signedRows: after.signatures.map((s) => s.row),
        officerSignedOnPaper: true,
      },
    });
    return this.view(after);
  }

  /** The paper the officer signed, for whoever may read the assessment. The opening is recorded. */
  async openOfficerPaper(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<OpenedPaper & { fileName: string }> {
    await this.load(id);
    const paper = await this.repo.officerPaperOf(id);
    const noPaper = () =>
      new NotFoundException('This assessment holds no paper of the officer.');
    if (paper === null) throw noPaper();
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'DpiaAssessment',
      entityId: id,
      afterValue: { officerPaperOpened: true },
      isSensitiveDataAccess: true,
    });
    const opened = await this.papers.open(paper.documentId, actor.id);
    if (opened === null) throw noPaper();
    return { ...opened, fileName: paper.fileName };
  }

  /** The form as it is printed, filled with what this record holds today. */
  async sheet(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{ bytes: Buffer; fileName: string }> {
    const row = await this.load(id);
    const bytes = await this.pdf.renderHtmlToPdf(
      renderDpiaForm(row, await this.namesOn(row)),
      'IMPACT_ASSESSMENT',
    );
    await this.safeAudit({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'DpiaAssessment',
      entityId: id,
      isSensitiveDataAccess: true,
    });
    return { bytes, fileName: 'dpia.pdf' };
  }

  private refuseClosed(row: DpiaAssessmentRow): void {
    if (row.completedAt === null) return;
    throw new ConflictException(
      refusal(
        'DPIA_IS_CLOSED',
        'This assessment is closed for signature and its text no longer changes.',
      ),
    );
  }

  private refuseUnsignable(
    row: DpiaAssessmentRow,
    asked: SignDpiaAssessmentDto['row'],
  ): void {
    if (row.completedAt === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DPIA_NOT_CLOSED_YET',
          'The assessment is still being written. Close it for signature first.',
        ),
      );
    }
    const signed = new Set(row.signatures.map((s) => s.row));
    if (signed.has(asked)) throw this.rowAlreadySigned();
    if (
      asked === 'RECOMMENDATION_ADOPTED' &&
      !signed.has('OFFICER_RECOMMENDATION')
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'DPIA_NO_RECOMMENDATION_YET',
          'There is no recommendation to adopt yet. The officer writes it first.',
        ),
      );
    }
  }

  /** The form has «ملاحظات» under three rows and one summary. Nothing else has a place to stand. */
  private refuseMisplacedText(
    row: SignDpiaAssessmentDto['row'],
    notes: string | null,
    summary: string | null,
  ): void {
    if (row === 'OFFICER_RECOMMENDATION' && summary === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DPIA_RECOMMENDATION_REQUIRED',
          'The officer’s row carries a written summary of the recommendation.',
        ),
      );
    }
    if (
      (notes !== null && !DPIA_ROWS_WITH_NOTES.includes(row)) ||
      (summary !== null && row !== 'OFFICER_RECOMMENDATION')
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'DPIA_ROW_TAKES_NO_TEXT',
          'The form has no place for this text beside the row being signed.',
        ),
      );
    }
  }

  private rowAlreadySigned(): ConflictException {
    return new ConflictException(
      refusal(
        'DPIA_ROW_ALREADY_SIGNED',
        'This row was signed already. A signature is never replaced.',
      ),
    );
  }

  private changedSinceOpened(): ConflictException {
    return new ConflictException(
      refusal(
        'DPIA_CHANGED_SINCE_OPENED',
        'Somebody else saved this assessment after you opened it. Nothing of yours was saved.',
      ),
    );
  }

  private async load(id: string): Promise<DpiaAssessmentRow> {
    const row = await this.repo.findById(id);
    if (row === null) throw new NotFoundException('Assessment not found');
    return row;
  }

  /** Who began it, and who uploaded a paper the officer signed. */
  private namesOn(row: DpiaAssessmentRow): Promise<Map<string, string>> {
    return this.users.displayNamesForUserIds([
      row.createdByUserId,
      ...row.signatures
        .filter((s) => s.paperDocumentId !== null)
        .map((s) => s.signedByUserId),
    ]);
  }

  private async view(row: DpiaAssessmentRow): Promise<DpiaAssessmentView> {
    const [names, links, screening] = await Promise.all([
      this.namesOn(row),
      this.repo.copyLinks(row),
      row.screeningId === null ? null : this.repo.screeningDay(row.screeningId),
    ]);
    return dpiaAssessmentView(row, names, {
      copiedFrom: links.copiedFrom && dpiaLinkView(links.copiedFrom),
      copies: links.copies.map(dpiaLinkView),
      screening: screening && {
        id: screening.id,
        createdAt: screening.createdAt.toISOString(),
      },
    });
  }

  private async reloaded(
    id: string,
    actor: AuthenticatedUser,
    before: DpiaAssessmentRow,
  ): Promise<DpiaAssessmentView> {
    const after = await this.load(id);
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'DpiaAssessment',
      entityId: id,
      beforeValue: dpiaAuditSnapshot(before),
      afterValue: dpiaAuditSnapshot(after),
    });
    return this.view(after);
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `DPIA audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}
