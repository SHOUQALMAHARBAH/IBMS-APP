import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { SlaHoliday, SlaPolicy, SlaPolicyStatus } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { linkOn } from '../modules/sla/duration-chain.config';

const SLA_POLICY_INCLUDE = {
  escalations: { orderBy: { stageOrder: 'asc' } },
} as const;

export type SlaPolicyWithEscalations = Prisma.SlaPolicyGetPayload<{
  include: typeof SLA_POLICY_INCLUDE;
}>;

/** A console listing, capped like every other unbounded read here. */
export const SLA_POLICY_PAGE_SIZE = 200;

/**
 * Owns `SlaPolicy`, `SlaPolicyEscalation` and `SlaHoliday` — the configurable
 * replacement for the hard-coded `SLA_REGISTRY` const as the RUNTIME source of
 * SLA durations.
 */
@Injectable()
export class SlaPolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every link of a process's durations, closed ones included (owner decision 137 rule 5). For a
   * caller that asks about many matters at once; a caller with one asks `findActiveFor`.
   */
  linksOf(processType: string): Promise<SlaPolicyWithEscalations[]> {
    return this.prisma.client.slaPolicy.findMany({
      where: { processType, status: { not: 'DRAFT' } },
      include: SLA_POLICY_INCLUDE,
    });
  }

  /**
   * THE ROW IN FORCE ON A DAY — the one way a duration is read. `at` is when the matter began: a
   * duration changed since then does not touch it. Without `at`, today's.
   *
   * A state-specific policy wins over a whole-process one, which is what makes "different SLA per
   * workflow state where necessary" work without a second table.
   *
   * Exactly one answers: two partial UNIQUEs hold "at most one ACTIVE per (process, state)", and the
   * closed links end where the next one begins (trigger `SlaPolicy_keeps_its_chain`).
   */
  async findActiveFor(
    processType: string,
    workflowState: string | null,
    at?: Date,
  ): Promise<SlaPolicyWithEscalations | null> {
    const now = new Date();
    const links = await this.linksOf(processType);
    const asked = at ?? now;
    // A state's own figure is no older than the day it was written: a matter from before it went by
    // the whole process's.
    const ofState = workflowState
      ? linkOn(
          links.filter(
            (l) =>
              l.workflowState === workflowState && l.effectiveFrom <= asked,
          ),
          asked,
          now,
        )
      : null;
    return (
      ofState ??
      linkOn(
        links.filter((l) => l.workflowState === null),
        asked,
        now,
      )
    );
  }

  findById(id: string): Promise<SlaPolicyWithEscalations | null> {
    return this.prisma.client.slaPolicy.findUnique({
      where: { id },
      include: SLA_POLICY_INCLUDE,
    });
  }

  /** The closed links of these codes, oldest first. */
  closedLinks(policyCodes: readonly string[]) {
    return this.prisma.client.slaPolicy.findMany({
      where: { policyCode: { in: [...policyCodes] }, status: 'SUPERSEDED' },
      orderBy: [{ effectiveTo: 'asc' }, { id: 'asc' }],
    });
  }

  findMany(filter: {
    processType?: string;
    status?: SlaPolicyStatus;
  }): Promise<SlaPolicyWithEscalations[]> {
    return this.prisma.client.slaPolicy.findMany({
      where: {
        processType: filter.processType,
        // A closed link is shown under the row it belongs to, never as a row of its own.
        status: filter.status ?? { not: 'SUPERSEDED' },
      },
      include: SLA_POLICY_INCLUDE,
      orderBy: [{ processType: 'asc' }, { policyCode: 'asc' }],
      take: SLA_POLICY_PAGE_SIZE,
    });
  }

  create(
    data: Prisma.SlaPolicyUncheckedCreateInput,
    escalations: readonly {
      stageOrder: number;
      offsetValue: number;
      offsetUnit: Prisma.SlaPolicyEscalationUncheckedCreateInput['offsetUnit'];
      escalateTo: string | null;
    }[],
  ): Promise<SlaPolicyWithEscalations> {
    return this.prisma.client.slaPolicy.create({
      data: {
        ...data,
        escalations: { create: escalations.map((e) => ({ ...e })) },
      },
      include: SLA_POLICY_INCLUDE,
    });
  }

  /** The row keeps its id; what it was becomes a closed link, written by the database itself. */
  update(
    id: string,
    data: Prisma.SlaPolicyUncheckedUpdateInput,
  ): Promise<SlaPolicyWithEscalations> {
    return this.prisma.client.slaPolicy.update({
      where: { id },
      data,
      include: SLA_POLICY_INCLUDE,
    });
  }

  /**
   * Activation, as a status-conditional write inside a transaction that first
   * retires whatever else is ACTIVE for the same slot.
   *
   * Without the retire step the partial UNIQUE would simply reject the
   * activation, which is correct but useless: "activate this policy" plainly
   * means "and stand the previous one down". Doing both in one transaction is
   * what stops a window where a process has NO active SLA at all.
   */
  activate(
    id: string,
    processType: string,
    workflowState: string | null,
    actorUserId: string,
  ): Promise<SlaPolicyWithEscalations | null> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.slaPolicy.updateMany({
        where: {
          processType,
          workflowState,
          status: 'ACTIVE',
          id: { not: id },
        },
        data: { status: 'INACTIVE', updatedByUserId: actorUserId },
      });
      // Conditional on the row still being the one we read — a concurrent
      // activation of the same policy is a no-op rather than a double write.
      const { count } = await tx.slaPolicy.updateMany({
        where: { id, status: { not: 'ACTIVE' } },
        data: { status: 'ACTIVE', updatedByUserId: actorUserId },
      });
      if (count === 0) return null;
      return tx.slaPolicy.findUnique({
        where: { id },
        include: SLA_POLICY_INCLUDE,
      });
    });
  }

  deactivate(id: string, actorUserId: string): Promise<{ count: number }> {
    return this.prisma.client.slaPolicy.updateMany({
      where: { id, status: 'ACTIVE' },
      data: { status: 'INACTIVE', updatedByUserId: actorUserId },
    });
  }

  countByProcess(processType: string): Promise<number> {
    return this.prisma.client.slaPolicy.count({ where: { processType } });
  }

  // --- holidays ------------------------------------------------------------

  findHolidays(): Promise<SlaHoliday[]> {
    return this.prisma.client.slaHoliday.findMany({
      orderBy: { observedOn: 'asc' },
    });
  }

  createHoliday(data: {
    observedOn: Date;
    name: string;
    calendarType?: SlaPolicy['calendarType'] | null;
    createdByUserId: string;
  }): Promise<SlaHoliday> {
    return this.prisma.client.slaHoliday.create({
      data: {
        observedOn: data.observedOn,
        name: data.name,
        calendarType: data.calendarType ?? null,
        createdByUserId: data.createdByUserId,
      },
    });
  }

  deleteHoliday(id: string): Promise<{ count: number }> {
    return this.prisma.client.slaHoliday.deleteMany({ where: { id } });
  }
}
