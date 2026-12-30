import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { BcpDrPlan } from '@ibms/db';
import {
  BcpDrPlanRepository,
  type PlanDocumentName,
} from '../../repositories/bcp-dr-plan.repository';
import { PaperService, type OpenedPaper } from '../paper/paper.service';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import {
  computeScenarioCoverage,
  type ScenarioCoverageView,
} from './bcp-dr-plan.config';
import type { CreateBcpDrPlanDto } from './dto/create-bcp-dr-plan.dto';
import type { UpdateBcpDrPlanDto } from './dto/update-bcp-dr-plan.dto';
import type { ListBcpDrPlansQueryDto } from './dto/list-bcp-dr-plans-query.dto';
import type { RecordBcpDrPlanTestDto } from './dto/record-bcp-dr-plan-test.dto';

/** Process 72-73 — the foundational `BcpDrPlan` CRUD + the scenario
 * coverage gap-check. See `bcp-dr-plan.config.ts` for the full design and
 * `ibms-brain/meta/context/bcp-dr-planning.md`. */
/**
 * A plan as the screen is sent it (OWNER DECISION 242): the row, and its document by NAME — with
 * `storageRef`, which is how a screen tells a file this system holds from a reference typed by
 * hand before uploading was possible. `null` where the plan has no document.
 */
export type BcpDrPlanView = BcpDrPlan & {
  planDocument: PlanDocumentName | null;
};

@Injectable()
export class BcpDrPlanService {
  private readonly logger = new Logger(BcpDrPlanService.name);

  constructor(
    private readonly plans: BcpDrPlanRepository,
    private readonly papers: PaperService,
    private readonly audit: AuditService,
  ) {}

  /** Each plan with its document's name: one read for the page, not one per plan. */
  private async withDocuments(plans: BcpDrPlan[]): Promise<BcpDrPlanView[]> {
    const documents = await this.plans.findPlanDocuments(
      plans.flatMap((plan) =>
        plan.planDocumentId === null ? [] : [plan.planDocumentId],
      ),
    );
    const byId = new Map(documents.map((d) => [d.id, d]));
    return plans.map((plan) => ({
      ...plan,
      planDocument:
        plan.planDocumentId === null
          ? null
          : (byId.get(plan.planDocumentId) ?? null),
    }));
  }

  private async withDocument(plan: BcpDrPlan): Promise<BcpDrPlanView> {
    const [view] = await this.withDocuments([plan]);
    return view;
  }

  async create(
    dto: CreateBcpDrPlanDto,
    actorUserId: string,
  ): Promise<BcpDrPlanView> {
    // A paper that is not this person's, or is already filed, is refused by the store itself
    // (`PAPER_NOT_UPLOADED_OR_ALREADY_FILED`) inside the transaction, and no plan is written.
    const plan = await this.plans.create({
      scenario: dto.scenario,
      planPaper: dto.planPaperId
        ? { paperId: dto.planPaperId, uploadedByUserId: actorUserId }
        : null,
      rtoHours: dto.rtoHours ?? null,
      rpoHours: dto.rpoHours ?? null,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'BcpDrPlan',
      entityId: plan.id,
      afterValue: {
        scenario: plan.scenario,
        planDocumentId: plan.planDocumentId,
        rtoHours: plan.rtoHours,
        rpoHours: plan.rpoHours,
      },
    });

    return this.withDocument(plan);
  }

  async list(query: ListBcpDrPlansQueryDto): Promise<BcpDrPlanView[]> {
    return this.withDocuments(
      await this.plans.findMany({ scenario: query.scenario }),
    );
  }

  async get(id: string): Promise<BcpDrPlanView> {
    const plan = await this.plans.findById(id);
    if (!plan) throw new NotFoundException('BCP/DR plan not found');
    return this.withDocument(plan);
  }

  /**
   * OWNER DECISION 242 — the plan's document, for whoever may read the plan.
   *
   * Reached only through the plan that points at it, so the id of another record's paper opens
   * nothing here. The store writes the READ row before the bytes leave (`PaperService.open`).
   * A plan with no document, and one whose document is a reference typed before uploading was
   * possible, answer the same 404: there is no file to send.
   */
  async openDocument(
    id: string,
    actorUserId: string,
  ): Promise<OpenedPaper & { fileName: string }> {
    const plan = await this.get(id);
    const opened =
      plan.planDocument === null
        ? null
        : await this.papers.open(plan.planDocument.id, actorUserId);
    if (plan.planDocument === null || opened === null) {
      throw new NotFoundException('No file is stored for this plan.');
    }
    return { ...opened, fileName: plan.planDocument.fileName };
  }

  /** Backlog #72-73 checkbox 1 — a genuine coverage/gap check across all
   * five named scenarios, not just a list a caller must eyeball. */
  /**
   * OWNER DECISION 242 — the rows carry their document's name: this is the read the screen
   * draws from, so a plan's document is shown, or said to be missing, on the plan's own row.
   */
  async coverage(): Promise<ScenarioCoverageView<BcpDrPlanView>[]> {
    const all = await this.withDocuments(await this.plans.findMany({}));
    return computeScenarioCoverage(all);
  }

  async update(
    id: string,
    dto: UpdateBcpDrPlanDto,
    actorUserId: string,
  ): Promise<BcpDrPlanView> {
    const existing = await this.plans.findById(id);
    if (!existing) throw new NotFoundException('BCP/DR plan not found');

    const updated = await this.plans.update(id, {
      planPaper: dto.planPaperId
        ? { paperId: dto.planPaperId, uploadedByUserId: actorUserId }
        : undefined,
      rtoHours: dto.rtoHours,
      rpoHours: dto.rpoHours,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'BcpDrPlan',
      entityId: id,
      afterValue: {
        planDocumentId: updated.planDocumentId,
        rtoHours: updated.rtoHours,
        rpoHours: updated.rpoHours,
      },
    });

    return this.withDocument(updated);
  }

  /** Backlog #72-73 checkbox 2 — records a completed test + the
   * next-test-due date, both stated explicitly by the caller (no sourced
   * cadence to auto-compute from). */
  async recordTest(
    id: string,
    dto: RecordBcpDrPlanTestDto,
    actorUserId: string,
  ): Promise<BcpDrPlanView> {
    const existing = await this.plans.findById(id);
    if (!existing) throw new NotFoundException('BCP/DR plan not found');

    const testedAt = dto.testedAt ? new Date(dto.testedAt) : new Date();
    const nextTestDueAt = new Date(dto.nextTestDueAt);
    const updated = await this.plans.recordTest(id, testedAt, nextTestDueAt);

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'BcpDrPlan',
      entityId: id,
      afterValue: {
        lastTestedAt: testedAt.toISOString(),
        nextTestDueAt: nextTestDueAt.toISOString(),
      },
    });

    return this.withDocument(updated);
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `BcpDrPlan audit (${input.action} ${input.entityId}) failed: ${(err as Error).message}`,
      );
    }
  }
}
