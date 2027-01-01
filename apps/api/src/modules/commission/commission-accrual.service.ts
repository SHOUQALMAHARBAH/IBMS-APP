import { Injectable, Logger } from '@nestjs/common';
import type { CommissionLedgerEntry, Prisma } from '@ibms/db';
import {
  CommissionAccrualRepository,
  type AccrualOutcome,
} from '../../repositories/commission-accrual.repository';
import { formatMoney } from '../../common/money.util';
import { AuditService } from '../audit/audit.service';
import { PartnerShareService } from './partner-share.service';

const SWEEP_PAGE = 200;

/**
 * MODULE 9 — COMMISSION IS A DEBT OF THE INSURER TO THE OFFICE, and this keeps its ledger.
 *
 * Asked after everything that changes what is owed: a payment, a premium the office carried, a debt closed, an
 * endorsement, an approved override, a rate recorded late. It reads the facts and adds what the ledger lacks,
 * so asking twice adds nothing and a call that was lost is made good the same night.
 */
@Injectable()
export class CommissionAccrualService {
  private readonly logger = new Logger(CommissionAccrualService.name);

  constructor(
    private readonly accrual: CommissionAccrualRepository,
    private readonly shares: PartnerShareService,
    private readonly audit: AuditService,
  ) {}

  /** The rate the policy was issued under, or null: «غير مسجّلة». */
  async rateOf(policyId: string) {
    const policy = await this.accrual.findRatedPolicy(policyId);
    return policy ? this.accrual.rateOnIssue(policy) : null;
  }

  shareOfReturn(
    policyId: string,
    premium: Prisma.Decimal,
  ): Promise<Prisma.Decimal | null> {
    return this.accrual.shareOfReturn(policyId, premium);
  }

  async bring(
    policyId: string,
    byUserId: string,
    options: { open?: boolean } = {},
  ): Promise<AccrualOutcome> {
    const done = await this.accrual.bring(policyId, {
      byUserId,
      open: options.open ?? false,
    });
    if (done.outcome === 'counted') await this.record(done, byUserId);
    // MODULE 13 part 2 — another broker's part of what was received follows it. ⛔ It changes nothing of it.
    await this.shares.bringQuietly(policyId, byUserId);
    return done;
  }

  /** A corrected version of the policy came from its company: its commission is the one of what it says now. */
  async reissued(policyId: string, byUserId: string): Promise<void> {
    const done = await this.accrual.bring(policyId, {
      byUserId,
      open: false,
      reissued: true,
    });
    if (done.outcome === 'counted') await this.record(done, byUserId);
    await this.shares.bringQuietly(policyId, byUserId);
  }

  /** The same, after an act that is saved already: it never fails the act. The nightly run makes it good. */
  async bringQuietly(
    policyId: string | null | undefined,
    byUserId: string,
  ): Promise<void> {
    if (!policyId) return;
    try {
      await this.bring(policyId, byUserId);
    } catch (err) {
      this.logger.error(
        `The commission ledger of policy ${policyId} was not brought up to date: ${(err as Error).message}`,
      );
    }
  }

  /** Every policy of the office, one by one. One that fails is named and the rest go on. */
  async bringAll(
    byUserId: string,
  ): Promise<{ counted: number; lines: number }> {
    let after: string | null = null;
    let counted = 0;
    let lines = 0;
    for (;;) {
      const page: { id: string }[] = await this.accrual.policiesToCount(
        after,
        SWEEP_PAGE,
      );
      for (const { id } of page) {
        try {
          const done = await this.bring(id, byUserId);
          if (done.outcome === 'counted') {
            counted += 1;
            lines += done.written.length;
          }
        } catch (err) {
          this.logger.error(
            `The commission ledger of policy ${id} was not brought up to date: ${(err as Error).message}`,
          );
        }
      }
      if (page.length < SWEEP_PAGE) return { counted, lines };
      after = page[page.length - 1].id;
    }
  }

  private async record(
    done: Extract<AccrualOutcome, { outcome: 'counted' }>,
    userId: string,
  ): Promise<void> {
    try {
      if (done.opened) {
        await this.audit.record({
          userId,
          action: 'CREATE',
          entityType: 'CommissionLedgerEntry',
          entityId: done.entry.id,
          afterValue: entrySnapshot(done.entry),
        });
      }
      for (const m of done.written) {
        await this.audit.record({
          userId,
          action: 'CREATE',
          entityType: 'CommissionMovement',
          entityId: m.id,
          afterValue: {
            commissionMovementId: m.id,
            policyId: m.policyId,
            insurerId: m.insurerId,
            kind: m.kind,
            series: m.series,
            year: m.year,
            number: m.number,
            amount: formatMoney(m.amount),
            taxAmount: formatMoney(m.taxAmount),
            instalmentId: m.instalmentId,
            endorsementId: m.endorsementId,
            originalId: m.originalId,
          },
        });
      }
    } catch (err) {
      this.logger.error(
        `Commission-ledger audit of policy ${done.entry.policyId} failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}

function entrySnapshot(entry: CommissionLedgerEntry): Prisma.InputJsonObject {
  return {
    entryId: entry.id,
    policyId: entry.policyId,
    commissionAgreementId: entry.commissionAgreementId,
    ratePercentApplied: entry.ratePercent?.toFixed(2) ?? null,
    vatRatePercentApplied: entry.vatRatePercent.toFixed(2),
    amount: formatMoney(entry.amount),
    vatAmount: formatMoney(entry.vatAmount),
    earning: entry.earning,
    status: entry.status,
  };
}
