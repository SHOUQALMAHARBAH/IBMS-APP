import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { ScreenedOperation } from '@ibms/db';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ScreeningHoldService } from './screening-hold.service';
import type { ListAgeFinding } from './screening-list-age.config';

/**
 * MODULE 15 item 7 — BEFORE AN OPERATION, IS THE CUSTOMER'S SCREENING VALID?
 *
 * Issuing a policy, a material change to one, and a payment out each ask this. The answer
 * NEVER refuses the operation: when the screening is missing or no longer valid, a warning is
 * RECORDED with what was wrong, the operation goes on, and the person is told.
 *
 * 🔴 MEASURED BEFORE THIS WAS WRITTEN (27 December): a confirmed sanctions match blocks ONE
 * thing — approving the KYC file (`KYC_SCREENING_HOLD_STANDS`). Issuance, endorsement and
 * refund asked nothing about screening at all. The brief says a confirmed match «keeps today's
 * behaviour», so it still blocks only the approval; here it is one more recorded condition.
 *
 * The conditions are the hold's own (`screening-hold.config.ts`) plus two this module adds:
 *   NO_KYC_FILE                     the customer has no file, so nothing was ever screened;
 *   LIST_OLDER_THAN_OFFICE_ALLOWS   the last check used a list older than the office's limit.
 */
export interface OperationScreeningWarning {
  id: string;
  operation: ScreenedOperation;
  conditions: string[];
  /** What the employee wrote before going on (decision 235/3); null when nothing was sent. */
  reason: string | null;
  recordedAt: string;
}

@Injectable()
export class ScreeningOperationGateService {
  private readonly logger = new Logger(ScreeningOperationGateService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly hold: ScreeningHoldService,
    private readonly audit: AuditService,
  ) {}

  /**
   * MODULE 12 leftovers (decision 235/3) — the same question, asked BEFORE the operation by the
   * screen that is about to send it, so the employee who issues, amends or pays sees what the
   * warnings tab would only show afterwards.
   *
   * The customer is read through the tenant-scoped client first: a customer of another office
   * and one that does not exist both answer 404, so nothing is learned about either.
   *
   * ⛔ NO TIPPING OFF (art. 16/ج): the answer is `conditionsFor` and nothing else — screening
   * conditions only. Nothing here reads a suspicion report or a notice to the Unit.
   */
  async beforeOperation(customerId: string): Promise<{
    customerId: string;
    conditions: string[];
  }> {
    const customer = await this.prisma.client.customer.findUnique({
      where: { id: customerId },
      select: { id: true },
    });
    if (customer === null) throw new NotFoundException('Customer not found');
    return { customerId, conditions: await this.conditionsFor(customerId) };
  }

  /** What is wrong with this customer's screening right now; empty when nothing is. */
  async conditionsFor(customerId: string): Promise<string[]> {
    const kyc = await this.prisma.client.kYCRecord.findFirst({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (kyc === null) return ['NO_KYC_FILE'];
    const evaluation = await this.hold.evaluate(kyc.id);
    const conditions: string[] = evaluation.reasons.map(
      (reason) => reason.condition,
    );
    const latest = await this.prisma.client.screeningResult.findFirst({
      where: {
        kycRecordId: kyc.id,
        screeningType: 'SANCTIONS',
        recordedWithoutACheck: false,
      },
      orderBy: { screenedAt: 'desc' },
      select: { listAgeFindings: true },
    });
    const findings = (latest?.listAgeFindings ?? null) as
      ListAgeFinding[] | null;
    if (findings?.some((finding) => finding.state === 'OLDER')) {
      conditions.push('LIST_OLDER_THAN_OFFICE_ALLOWS');
    }
    return [...new Set<string>(conditions)];
  }

  /**
   * Called by the operation itself, after it has decided to go ahead. Returns the recorded
   * warning, or null when the screening is valid.
   *
   * ⛔ It never throws: a failure to evaluate or to record must not stop an issuance, an
   * endorsement or a payment. It is logged, and the operation proceeds unwarned — which the log
   * line says in so many words.
   */
  async check(input: {
    customerId: string;
    operation: ScreenedOperation;
    entityType: string;
    entityId: string;
    actorUserId: string;
    /**
     * Decision 235/3 — the reason the employee wrote on the operation's own confirm step, after
     * `GET /screening-coverage/:customerId/before-operation` showed what is wrong. ⛔ Its absence
     * refuses nothing: the warning is recorded with no reason and the operation has already gone.
     */
    reason?: string | null;
  }): Promise<OperationScreeningWarning | null> {
    try {
      const conditions = await this.conditionsFor(input.customerId);
      if (conditions.length === 0) return null;
      const reason = input.reason?.trim() || null;
      const row = await this.prisma.client.screeningOperationWarning.create({
        data: {
          customerId: input.customerId,
          operation: input.operation,
          entityType: input.entityType,
          entityId: input.entityId,
          conditions,
          reason,
          recordedByUserId: input.actorUserId,
        },
      });
      await this.audit.record({
        userId: input.actorUserId,
        action: 'CREATE',
        entityType: 'ScreeningOperationWarning',
        entityId: row.id,
        afterValue: {
          customerId: input.customerId,
          operation: input.operation,
          entityType: input.entityType,
          entityId: input.entityId,
          conditions,
          // Whether one was written, never its words: an audit row is read more widely than
          // the warnings tab.
          reasonGiven: reason !== null,
        },
      });
      return {
        id: row.id,
        operation: row.operation,
        conditions,
        reason,
        recordedAt: row.recordedAt.toISOString(),
      };
    } catch (err) {
      this.logger.error(
        `Screening check before ${input.operation} on ${input.entityType} ${input.entityId} could not be made or recorded (${(err as Error).message}). The operation proceeded WITHOUT a warning.`,
      );
      return null;
    }
  }

  /** The warnings recorded against one record — what its screen shows. */
  async forEntity(entityType: string, entityId: string) {
    const rows = await this.prisma.client.screeningOperationWarning.findMany({
      where: { entityType, entityId },
      orderBy: { recordedAt: 'desc' },
    });
    return rows.map((row) => ({
      id: row.id,
      operation: row.operation,
      conditions: row.conditions,
      reason: row.reason,
      recordedAt: row.recordedAt.toISOString(),
    }));
  }
}
