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
  dpiaMissing,
  type DpiaAssessmentRow,
  type DpiaAssessmentView,
} from './dpia-assessment.config';
import { renderDpiaForm } from './dpia-form.template';
import {
  DPIA_OFFICIAL_FORM,
  DPIA_ROWS_WITH_NOTES,
  DPIA_SIGNATURE_ROWS,
} from './dpia-official-form.config';
import type {
  CreateDpiaAssessmentDto,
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
    };
  }

  /** The new form starts with the office's own name and the officer it has recorded. */
  async create(dto: CreateDpiaAssessmentDto, actor: AuthenticatedUser) {
    const { office, officer } = await this.repo.officeAndOfficer(
      actor.organizationId,
    );
    const row = await this.repo.create({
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
      const nameShown =
        (await this.users.displayNameForUserId(actor.id)) ?? actor.email;
      const signedBefore = now.signatures.some(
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

  /** The form as it is printed, filled with what this record holds today. */
  async sheet(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{ bytes: Buffer; fileName: string }> {
    const row = await this.load(id);
    const bytes = await this.pdf.renderHtmlToPdf(renderDpiaForm(row));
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

  private async view(row: DpiaAssessmentRow): Promise<DpiaAssessmentView> {
    return dpiaAssessmentView(
      row,
      await this.users.displayNamesForUserIds([row.createdByUserId]),
    );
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
