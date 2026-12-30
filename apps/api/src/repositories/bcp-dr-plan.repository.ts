import { Injectable } from '@nestjs/common';
import type { BcpDrPlan } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { filePaper } from '../modules/paper/file-paper';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';

/**
 * OWNER DECISION 242 — the plan's document is an UPLOADED PAPER, named by the id `POST /papers`
 * answered with and filed here, in the transaction that writes the plan.
 */
export interface PlanPaper {
  paperId: string;
  uploadedByUserId: string;
}

export interface CreateBcpDrPlanInput {
  scenario: string;
  planPaper: PlanPaper | null;
  rtoHours: number | null;
  rpoHours: number | null;
}

export interface UpdateBcpDrPlanInput {
  /** Left out: the plan keeps the document it has. */
  planPaper?: PlanPaper;
  rtoHours?: number | null;
  rpoHours?: number | null;
}

/** What a screen needs in order to name a plan's document and to know whether a file is held. */
export interface PlanDocumentName {
  id: string;
  fileName: string;
  storageRef: string;
}

/**
 * The plan's document takes its place in the store: a paper of the office's regulatory records,
 * served only from the plan's own route (`SERVED_BY_THEIR_OWN_ROUTES`), never from `/documents`.
 * CONFIDENTIAL: a continuity plan names people and how to reach them.
 */
function filePlanPaper(tx: TenantTransactionClient, paper: PlanPaper) {
  return filePaper(tx, {
    ...paper,
    category: 'REGULATORY_RECORD_PAPER',
    classification: 'CONFIDENTIAL',
  });
}

export interface BcpDrPlanFilter {
  scenario?: string;
}

/**
 * Process 72-73 (backlog Part C #72-73, Domain H) — `BcpDrPlan` pre-exists
 * in the core schema with zero prior application code. First real writer.
 */
@Injectable()
export class BcpDrPlanRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The plan AND its document, in ONE transaction: a paper that cannot be filed (another person's,
   * or one already filed) leaves no plan behind, and a plan that cannot be written leaves the
   * paper unfiled, to be named again.
   */
  create(input: CreateBcpDrPlanInput): Promise<BcpDrPlan> {
    return this.prisma.client.$transaction(async (tx) => {
      const document = input.planPaper
        ? await filePlanPaper(tx, input.planPaper)
        : null;
      return tx.bcpDrPlan.create({
        data: {
          scenario: input.scenario,
          planDocumentId: document?.id ?? null,
          rtoHours: input.rtoHours,
          rpoHours: input.rpoHours,
        },
      });
    });
  }

  /** The names of these plans' documents, for the list and the single plan alike. */
  findPlanDocuments(ids: readonly string[]): Promise<PlanDocumentName[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.client.document.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, fileName: true, storageRef: true },
    });
  }

  findById(id: string): Promise<BcpDrPlan | null> {
    return this.prisma.client.bcpDrPlan.findUnique({ where: { id } });
  }

  findMany(filter: BcpDrPlanFilter): Promise<BcpDrPlan[]> {
    return this.prisma.client.bcpDrPlan.findMany({
      where: { scenario: filter.scenario },
    });
  }

  /**
   * A new document takes the place of the one the plan pointed at, in the same transaction as the
   * figures. ⛔ The earlier document's row and file are not deleted: it was the office's plan for
   * a time, and nothing here erases a record.
   */
  update(id: string, input: UpdateBcpDrPlanInput): Promise<BcpDrPlan> {
    return this.prisma.client.$transaction(async (tx) => {
      const document = input.planPaper
        ? await filePlanPaper(tx, input.planPaper)
        : null;
      return tx.bcpDrPlan.update({
        where: { id },
        data: {
          ...(document ? { planDocumentId: document.id } : {}),
          rtoHours: input.rtoHours,
          rpoHours: input.rpoHours,
        },
      });
    });
  }

  recordTest(
    id: string,
    testedAt: Date,
    nextTestDueAt: Date,
  ): Promise<BcpDrPlan> {
    return this.prisma.client.bcpDrPlan.update({
      where: { id },
      data: { lastTestedAt: testedAt, nextTestDueAt },
    });
  }
}
