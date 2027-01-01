import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { CommissionAccrualService } from './commission-accrual.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { CommissionRepository } from '../../repositories/commission.repository';
import { PolicyRepository } from '../../repositories/policy.repository';
import {
  compareMoney,
  formatMoney,
  quantizeMoney,
} from '../../common/money.util';
import {
  COMMISSION_MAX_RATE_PERCENT,
  computeCommissionVat,
  deriveLedgerEntryView,
  overrideAuditSnapshot,
  overrideProposalMatches,
  type CommissionLedgerEntryView,
} from './commission.config';
import type { CalculateCommissionDto } from './dto/calculate-commission.dto';
import type { ListCommissionEntriesQueryDto } from './dto/list-commission-entries-query.dto';
import type { RaiseCommissionOverrideDto } from './dto/raise-commission-override.dto';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { refusal } from '../../common/domain-refusal-codes';

/** Cap on a book-wide commission-ledger read (the #30 / #33 precedent). */
export const COMMISSION_LEDGER_READ_LIMIT = 5000;

/**
 * Process 35 — the commission ledger (`CommissionLedgerEntry`).
 *
 * `calculate` opens a policy's commission at the rate in force on the day it was
 * issued — single-actor Finance work (`commission.calculate`), no maker/checker,
 * once per policy. An invoiced policy is opened by its invoice without being asked.
 * What is owed, line by line, is `CommissionAccrualService`'s.
 *
 * A **manual override** (`raiseOverride` → `approveOverride`) IS a maker/checker
 * pair: the raiser (`commission-override.raise` / Finance) proposes an amount +
 * a mandatory reason; a distinct `commission-override.approve` holder (Manager)
 * approves it. `assertDifferentActors` + the `CommissionLedgerEntry_maker_
 * checker_distinct` CHECK are the two backstops. A pending override leaves
 * `amount` (the governed figure) untouched; approval copies `overrideAmount`
 * into `amount`.
 */
@Injectable()
export class CommissionLedgerService {
  private readonly logger = new Logger(CommissionLedgerService.name);

  constructor(
    private readonly commission: CommissionRepository,
    private readonly policies: PolicyRepository,
    private readonly accrual: CommissionAccrualService,
    private readonly audit: AuditService,
    private readonly dutySegregation: DutySegregationService,
  ) {}

  // --- 1. calculate (governed) ------------------------------------------

  async calculate(
    dto: CalculateCommissionDto,
    actorId: string,
  ): Promise<CommissionLedgerEntryView> {
    const policy = await this.policies.findById(dto.policyId);
    if (!policy) {
      throw new NotFoundException(`Policy ${dto.policyId} not found.`);
    }

    const existing = await this.commission.findLedgerEntryByPolicyId(
      dto.policyId,
    );
    if (existing) {
      // Its rate stands; what was paid or given back since is counted.
      await this.accrual.bring(dto.policyId, actorId, { open: false });
      return deriveLedgerEntryView(
        (await this.commission.findLedgerEntryByPolicyId(dto.policyId)) ??
          existing,
      );
    }

    if (policy.issuedPremium == null) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_POLICY_HAS_NO_PREMIUM',
          `Policy ${dto.policyId} has no issued premium yet — issue the policy (Process 19) before calculating commission.`,
        ),
      );
    }
    const governed = await this.accrual.rateOf(dto.policyId);
    if (!governed) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_NO_AGREEMENT_IN_FORCE',
          `No commission agreement in force for insurer ${policy.insurerId} / line "${policy.insuranceLine}" on the day the policy was issued — record its rate first.`,
        ),
      );
    }
    if (
      governed.ratePercent.lessThan(0) ||
      governed.ratePercent.greaterThan(COMMISSION_MAX_RATE_PERCENT)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_GOVERNED_RATE_OUT_OF_RANGE',
          `The governed commission rate (${governed.ratePercent.toFixed(2)}%) is outside 0..${COMMISSION_MAX_RATE_PERCENT} — the entry cannot be composed.`,
        ),
      );
    }
    await this.accrual.bring(dto.policyId, actorId, { open: true });
    const opened = await this.commission.findLedgerEntryByPolicyId(
      dto.policyId,
    );
    return deriveLedgerEntryView(opened!);
  }

  // --- 2. raise a manual override ------------------------------------

  async raiseOverride(
    entryId: string,
    dto: RaiseCommissionOverrideDto,
    actorId: string,
  ): Promise<CommissionLedgerEntryView> {
    const entry = await this.loadEntry(entryId);
    if (entry.status !== 'outstanding') {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_ENTRY_NOT_OUTSTANDING',
          `Commission entry ${entryId} is ${entry.status}; only an outstanding entry can be overridden.`,
        ),
      );
    }

    const overrideAmount = quantizeMoney(dto.overrideAmount);
    const reason = dto.reason.trim();
    if (overrideAmount.lessThan(0)) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_OVERRIDE_NEGATIVE',
          'overrideAmount cannot be negative.',
        ),
      );
    }
    const policy = await this.policies.findById(entry.policyId);
    if (!policy || policy.issuedPremium == null) {
      // A commission entry cannot exist without an issued-premium policy —
      // treat the impossible state as not-found rather than silently dropping
      // the `overrideAmount <= premium` bound.
      throw new NotFoundException(
        `Commission entry ${entryId}: its policy is missing or not issued.`,
      );
    }
    if (compareMoney(overrideAmount, policy.issuedPremium) > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_OVERRIDE_ABOVE_PREMIUM',
          `overrideAmount (${formatMoney(overrideAmount)}) exceeds the premium (${formatMoney(
            policy.issuedPremium,
          )}).`,
        ),
      );
    }

    if (entry.isManualOverride && entry.overrideApprovedByUserId !== null) {
      // An approved override is write-once — byte-identical is an idempotent
      // resume, anything else is a 409.
      if (overrideProposalMatches(entry, { overrideAmount, reason })) {
        return deriveLedgerEntryView(entry);
      }
      throw new ConflictException(
        `Commission entry ${entryId} already has an approved override; a further change needs a new correction path.`,
      );
    }

    // No override, or a still-pending one (Finance may revise freely until a
    // Manager approves).
    const res = await this.commission.recordOverrideRaise(entryId, {
      overrideAmount,
      overrideReason: reason,
      overrideRequestedByUserId: actorId,
    });
    if (res.count === 0) {
      // status flipped out from under us (paid/reversed) or got approved
      // concurrently.
      throw new ConflictException(
        `Commission entry ${entryId} could not accept the override — reload and retry.`,
      );
    }

    const after = await this.loadEntry(entryId);
    await this.safeAudit({
      userId: actorId,
      action: 'UPDATE',
      entityType: 'CommissionLedgerEntry',
      entityId: entryId,
      afterValue: overrideAuditSnapshot({
        entryId,
        policyId: entry.policyId,
        overrideAmount,
        overrideReason: reason,
        overrideRequestedByUserId: actorId,
        overrideApprovedByUserId: null,
        amountAfter: after.amount,
      }),
    });

    return deriveLedgerEntryView(after);
  }

  // --- 3. approve the override (maker/checker) -----------------------

  async approveOverride(
    entryId: string,
    actorId: string,
    /** Part 4 — present only when the checker is also the maker in an office that declared COMBINED. */
    combinedDutyReason?: string,
  ): Promise<CommissionLedgerEntryView> {
    const entry = await this.loadEntry(entryId);
    if (!entry.isManualOverride || entry.overrideAmount === null) {
      throw new UnprocessableEntityException(
        refusal(
          'COMMISSION_NO_OVERRIDE_PENDING',
          `Commission entry ${entryId} has no override pending.`,
        ),
      );
    }
    if (entry.overrideApprovedByUserId !== null) {
      if (entry.overrideApprovedByUserId === actorId) {
        return deriveLedgerEntryView(entry); // idempotent
      }
      throw new ConflictException(
        `Commission entry ${entryId}'s override was already approved by a different user.`,
      );
    }
    if (entry.overrideRequestedByUserId === null) {
      // A pending override always carries its requester; a null one is
      // malformed and must not slip past the maker/checker guard on a `''`
      // coalesce (the #28 fix).
      throw new ConflictException(
        `Commission entry ${entryId}'s override has no recorded requester — it cannot be approved.`,
      );
    }
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'CommissionLedgerEntry_maker_checker_distinct',
      makerId: entry.overrideRequestedByUserId,
      checkerId: actorId,
      entityId: entryId,
      context: 'CommissionLedgerEntry.approveOverride',
      actorUserId: actorId,
      reason: combinedDutyReason,
    });

    // The `where` re-asserts the exact requester `assertDifferentActors` was
    // checked against and the exact amount being copied in, so a concurrent
    // `raiseOverride` (which could change either) turns this into a clean
    // 0-row → 409 rather than a DB-CHECK 500 or a stale-amount write. `vatAmount`
    // is recomputed from `overrideAmount × the entry's frozen vatRatePercent`
    // so the `vatAmount == amount × vatRatePercent%` invariant survives the
    // override (Process 36).
    const res = await this.commission.recordOverrideApproval(
      entryId,
      actorId,
      {
        requestedByUserId: entry.overrideRequestedByUserId,
        overrideAmount: entry.overrideAmount,
        vatAmount: computeCommissionVat(
          entry.overrideAmount,
          entry.vatRatePercent,
        ),
        increasesAmount: entry.increasesAmount,
      },
      combinedDutyActId,
    );
    if (res.count === 0) {
      const now = await this.loadEntry(entryId);
      if (now.overrideApprovedByUserId === actorId) {
        return deriveLedgerEntryView(now);
      }
      throw new ConflictException(
        `Commission entry ${entryId}'s override changed or was approved concurrently — reload and retry.`,
      );
    }

    const after = await this.loadEntry(entryId);
    await this.safeAudit({
      userId: actorId,
      action: 'APPROVE',
      entityType: 'CommissionLedgerEntry',
      entityId: entryId,
      afterValue: overrideAuditSnapshot({
        entryId,
        policyId: after.policyId,
        overrideAmount: entry.overrideAmount,
        overrideReason: after.overrideReason ?? '',
        overrideRequestedByUserId: entry.overrideRequestedByUserId,
        overrideApprovedByUserId: actorId,
        amountAfter: after.amount,
      }),
    });
    // What was earned already is corrected by a line beside it, never in place.
    await this.accrual.bringQuietly(after.policyId, actorId);

    return deriveLedgerEntryView(after);
  }

  // --- reads ----------------------------------------------------------

  async get(id: string): Promise<CommissionLedgerEntryView> {
    return deriveLedgerEntryView(await this.loadEntry(id));
  }

  async list(
    query: ListCommissionEntriesQueryDto,
  ): Promise<CommissionLedgerEntryView[]> {
    const rows = await this.commission.findLedgerEntries(
      { policyId: query.policyId, insurerId: query.insurerId },
      COMMISSION_LEDGER_READ_LIMIT,
    );
    if (rows.length >= COMMISSION_LEDGER_READ_LIMIT) {
      this.logger.warn(
        `Commission ledger read truncated at ${COMMISSION_LEDGER_READ_LIMIT} rows — narrow with policyId / insurerId.`,
      );
    }
    return rows.map(deriveLedgerEntryView);
  }

  private async loadEntry(id: string) {
    const entry = await this.commission.findLedgerEntryById(id);
    if (!entry) {
      throw new NotFoundException(`Commission entry ${id} not found.`);
    }
    return entry;
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Commission-ledger audit (${input.action} ${input.entityType} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}
