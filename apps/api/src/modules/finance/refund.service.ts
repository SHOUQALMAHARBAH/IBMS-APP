import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
  Optional,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { ScreeningOperationGateService } from '../customer/screening-operation-gate.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import type { MoneyMovement } from '@ibms/db';
import {
  RefundMoneyRepository,
  refundStanding,
  type RefundMoneyRow,
} from '../../repositories/refund-money.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  compareMoney,
  formatMoney,
  quantizeMoney,
  sumMoney,
} from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import {
  leftOf,
  UnpaidPremiumRepository,
} from '../../repositories/unpaid-premium.repository';
import { InvoiceRepository } from '../../repositories/invoice.repository';
import { voucherNumberText } from '../../repositories/money-paper';
import { PaperService } from '../paper/paper.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { noonInJordan } from './cheque.service';
import { CollectionService } from './collection.service';
import type {
  DisburseRefundDto,
  InsurerCreditDto,
  KeepRefundDto,
  RefundsQueryDto,
  UseBalanceDto,
} from './dto/refund-money.dto';
import { moneyDay, isoDay } from './money-day';
import { MoneyDeclarationService } from './money-declaration.service';
import { OtherCurrencyService } from './other-currency.service';
import { MoneySettingsService } from './money-settings.service';
import { refundNeedsApproval } from '../endorsement/endorsement.config';
import { invoiceNumberOf, moneyMovementAuditSnapshot } from './finance.config';
import { refusal } from '../../common/domain-refusal-codes';

export interface RefundDisbursementView {
  id: string;
  endorsementId: string;
  amount: string;
  paidAt: string;
  moneyMovementId: string;
}

/**
 * Process 37 — refund disbursement (`IMPROVEMENTS.md` §3.2: "`Refund.paidAt`
 * is never written — there is no disbursement step").
 *
 * A `Refund` is minted (maker side) by a negative/cancellation `Endorsement`
 * in `POST /endorsements/:id/calculate-adjustment` and approved (checker
 * side) in `POST /refunds/:id/approve` — both Process 22. This is the third
 * and final step: the money actually leaves the client-funds account.
 *
 * Three controls make that safe, and all three are load-bearing:
 *
 *  1. **The approval gate is re-derived from live data**, never trusted from
 *     the endorsement flow's own snapshot — `refundNeedsApproval(amount)` is
 *     recomputed here and an at/above-threshold refund with no
 *     `approvedByUserId` is refused. Without it this endpoint would be a
 *     maker/checker bypass: real money out with nobody having approved it.
 *     (The #22 `applyCore` "re-check the approval structurally at the write"
 *     rule, applied to the payment step.)
 *  2. **The endorsement must actually have been applied.** A refund whose
 *     endorsement never reached APPLIED describes a premium adjustment that
 *     was never made to the policy — paying it would return premium the
 *     client is still being charged.
 *  3. **The stamp and the movement of money are one transaction**, under a lock on the refund's own
 *     row, so two people cannot both pay it.
 *
 * MODULE 8 item 11: what the insurer gives back is recorded first as its own credit states it, the
 * customer may ask the office to keep it, and paying him carries the means, the reference and the real day.
 */
@Injectable()
export class RefundService {
  private readonly logger = new Logger(RefundService.name);

  constructor(
    private readonly refunds: RefundMoneyRepository,
    private readonly settings: MoneySettingsService,
    private readonly collection: CollectionService,
    private readonly papers: PaperService,
    private readonly unpaid: UnpaidPremiumRepository,
    private readonly audit: AuditService,
    private readonly declarations: MoneyDeclarationService,
    private readonly invoices: InvoiceRepository,
    private readonly currencies: OtherCurrencyService,
    @Optional() private readonly screeningGate?: ScreeningOperationGateService,
  ) {}

  /** Finance's own list: what is to be paid out, what the customer asked to keep, what was paid. */
  async list(query: RefundsQueryDto) {
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total, counts } = await this.refunds.list({
      state: query.state ?? 'to_pay',
      search: query.search,
      only: query.only,
      skip: window.skip,
      take: window.take,
    });
    return {
      items: rows.map(refundMoneyView),
      total,
      page: window.page,
      pageSize: window.pageSize,
      counts,
    };
  }

  async get(refundId: string) {
    return refundMoneyView(await this.load(refundId));
  }

  /** What the insurer gave back, copied from its own credit (owner decision 241/1). */
  async recordCredit(
    refundId: string,
    dto: InsurerCreditDto,
    actor: AuthenticatedUser,
  ) {
    const refund = await this.load(refundId);
    this.assertApplied(refund);
    const credit = {
      premium: quantizeMoney(dto.premium),
      tax: quantizeMoney(dto.tax),
      fees: quantizeMoney(dto.fees),
    };
    if (compareMoney(sumMoney(Object.values(credit)), '0') <= 0) {
      throw new UnprocessableEntityException(
        refusal(
          'COLLECTION_AMOUNT_NOT_POSITIVE',
          'The credit must be more than zero.',
        ),
      );
    }
    const means = await this.settings.assertMeansUsable({
      means: dto.means,
      reference: dto.reference,
      meansParty: dto.meansParty,
      fromInsurer: true,
    });
    const other = await this.currencies.read(dto);
    this.currencies.assertDifferenceSeen(
      other,
      sumMoney(Object.values(credit)),
      dto.exchangeDifferenceSeen,
    );
    const written = await this.refunds.recordCredit({
      refundId,
      credit,
      other,
      occurredOn: moneyDay(dto.occurredOn),
      means,
      reference: dto.reference ?? null,
      meansParty: dto.meansParty ?? null,
      needsApproval: refundNeedsApproval,
      recordedByUserId: actor.id,
    });
    if (written.outcome === 'already_credited') {
      throw new ConflictException(
        refusal(
          'REFUND_ALREADY_CREDITED',
          'What the insurer gave back on this refund is recorded already.',
        ),
      );
    }
    await this.auditRefund(refund, actor, {
      creditPremium: formatMoney(credit.premium),
      creditTax: formatMoney(credit.tax),
      creditFees: formatMoney(credit.fees),
      occurredOn: dto.occurredOn,
      approvalAskedAgain: written.approvalAskedAgain,
    });
    await this.auditMovement(written.movement, actor);
    return this.get(refundId);
  }

  /** Decision 225/4 — kept for him, on his consent. */
  async keep(refundId: string, dto: KeepRefundDto, actor: AuthenticatedUser) {
    const refund = await this.load(refundId);
    this.assertApplied(refund);
    if (!refundStanding(refund).isCredited) {
      throw new UnprocessableEntityException(
        refusal(
          'REFUND_NOT_WITH_THE_OFFICE_YET',
          'The insurer has not given this money back yet, so there is nothing to keep.',
        ),
      );
    }
    this.assertApproved(refund);
    await this.papers.assertUnfiled([dto.paperId], actor.id);
    const kept = await this.refunds.keep({
      refundId,
      paperId: dto.paperId,
      keptByUserId: actor.id,
    });
    if (!kept) throw this.changedMeanwhile();
    await this.auditRefund(refund, actor, {
      keptAsBalance: true,
      keptConsentDocumentId: dto.paperId,
    });
    return this.get(refundId);
  }

  /** Later he pays an instalment with it: out to him, and in from him, each on its own paper. */
  async useBalance(
    refundId: string,
    dto: UseBalanceDto,
    actor: AuthenticatedUser,
    networkAddress: string | null = null,
  ) {
    const refund = await this.load(refundId);
    const amount = quantizeMoney(dto.amount);
    if (compareMoney(amount, '0') <= 0) {
      throw new UnprocessableEntityException(
        refusal(
          'COLLECTION_AMOUNT_NOT_POSITIVE',
          'amount must be greater than zero.',
        ),
      );
    }
    // Art. 16/ي/٨ — his balance pays a premium as any other money does, so the same question is asked.
    const invoice = await this.invoices.findById(dto.invoiceId);
    if (invoice?.customerId !== refund.endorsement.policy.customerId) {
      throw new NotFoundException('Instalment not found.');
    }
    const declaration = await this.declarations.forCollecting(
      invoice.policyId,
      {
        reason: dto.declarationReason,
        acknowledged: dto.declarationAcknowledged,
        networkAddress,
      },
      actor,
    );
    const at = new Date();
    const written = await this.refunds.useBalance({
      refundId,
      invoiceId: dto.invoiceId,
      instalmentId: dto.instalmentId,
      amount,
      at,
      occurredOn: todayInJordan(at),
      anotherPayment: dto.anotherPayment ?? false,
      declared: declaration
        ? await this.declarations.row(declaration, actor)
        : null,
      recordedByUserId: actor.id,
    });
    switch (written.outcome) {
      case 'another_currency':
        throw new UnprocessableEntityException(
          refusal(
            'BALANCE_PAYS_DINARS_ONLY',
            'His balance is in dinars and this invoice is in another currency.',
          ),
        );
      case 'not_kept':
        throw this.changedMeanwhile();
      case 'not_his_instalment':
        throw new NotFoundException('Instalment not found.');
      case 'more_than_the_balance':
        throw new UnprocessableEntityException(
          refusal(
            'BALANCE_HOLDS_LESS',
            `His balance is ${formatMoney(written.left)}.`,
            { الموجود: formatMoney(written.left) },
          ),
        );
      case 'receipt_refused':
        if (written.receipt.outcome === 'looks_repeated') {
          throw new ConflictException(
            refusal(
              'RECEIPT_LOOKS_REPEATED',
              'The same amount was received on this instalment on the same day. Say it is another payment, or leave it.',
            ),
          );
        }
        if (written.receipt.outcome === 'cheque_waiting') {
          throw new ConflictException(
            refusal(
              'INSTALMENT_WAITS_FOR_A_CHEQUE',
              'A cheque in hand covers this instalment.',
            ),
          );
        }
        throw new UnprocessableEntityException(
          refusal(
            'BALANCE_DOES_NOT_FIT_THE_INSTALMENT',
            'This instalment cannot take that amount: it is paid, cancelled, or less is left of it.',
          ),
        );
    }
    await this.auditRefund(refund, actor, {
      usedOnInstalmentId: dto.instalmentId,
      usedAmount: formatMoney(amount),
    });
    await this.auditMovement(written.out, actor);
    await this.collection.afterReceiptOn(
      dto.invoiceId,
      dto.instalmentId,
      written.receipt,
      actor,
    );
    return this.get(refundId);
  }

  /** What this customer still owes, instalment by instalment, whichever policy it is on. */
  async instalmentsHeOwes(refundId: string) {
    const refund = await this.load(refundId);
    const rows = await this.unpaid.owedBy(refund.endorsement.policy.customerId);
    return rows.map((n) => ({
      instalmentId: n.id,
      invoiceId: n.invoice.id,
      invoiceNumber: invoiceNumberOf(n.invoice),
      policyNumber: n.invoice.policy?.policyNumber ?? null,
      sequence: n.sequence,
      instalmentCount: n.invoice._count.instalments,
      dueDate: isoDay(n.dueDate),
      left: formatMoney(leftOf(n)),
    }));
  }

  async consentPaper(refundId: string, actor: AuthenticatedUser) {
    const refund = await this.load(refundId);
    return this.papers.openNamed(refund.keptConsentDocumentId, actor.id);
  }

  async disburse(
    refundId: string,
    dto: DisburseRefundDto,
    actor: AuthenticatedUser,
  ): Promise<RefundDisbursementView> {
    const refund = await this.load(refundId);
    const { left } = refundStanding(refund);
    if (compareMoney(left, '0') <= 0) {
      throw new ConflictException(
        refusal(
          'REFUND_ALREADY_PAID',
          'Nothing is left to pay of this refund.',
        ),
      );
    }
    this.assertApplied(refund);
    this.assertApproved(refund);
    const occurredOn = moneyDay(dto.paidOn);
    const means = await this.settings.assertMeansUsable({
      means: dto.means,
      reference: dto.reference,
      outgoing: true,
    });
    const other = await this.currencies.read(dto);
    this.currencies.assertDifferenceSeen(
      other,
      left,
      dto.exchangeDifferenceSeen,
    );
    const result = await this.refunds.payOut({
      refundId,
      left,
      other,
      // Read again under the lock, so a refund cannot be paid against an approval that changed.
      approvedByUserId: refund.approvedByUserId,
      paidAt: noonInJordan(occurredOn),
      occurredOn,
      means,
      reference: dto.reference ?? null,
      recordedByUserId: actor.id,
    });
    if (result.outcome === 'changed') throw this.changedMeanwhile();
    if (result.outcome === 'cheque_not_written') {
      throw new UnprocessableEntityException(
        refusal(
          'OUTGOING_CHEQUE_NOT_WRITTEN',
          `No cheque of ${formatMoney(left)} with this number was written to this customer.`,
          { المبلغ: formatMoney(left) },
        ),
      );
    }

    // MODULE 15 item 7 — a payment out asks whether the customer's sanctions screening is valid.
    // A warning is recorded with what was wrong; the payment is never refused by it.
    await this.screeningGate?.check({
      customerId: refund.endorsement.policy.customerId,
      operation: 'PAYMENT_OUT',
      entityType: 'Refund',
      entityId: refundId,
      actorUserId: actor.id,
      reason: dto.screeningWarningReason,
    });
    await this.auditRefund(refund, actor, {
      amount: formatMoney(left),
      paidAt: result.paidAt.toISOString(),
      moneyMovementId: result.movement.id,
    });
    await this.auditMovement(result.movement, actor);
    return {
      id: refundId,
      endorsementId: refund.endorsementId,
      amount: formatMoney(left),
      paidAt: result.paidAt.toISOString(),
      moneyMovementId: result.movement.id,
    };
  }

  private assertApplied(refund: RefundMoneyRow): void {
    const { status, id } = refund.endorsement;
    if (status !== 'APPLIED' && status !== 'CLIENT_NOTIFIED') {
      throw new UnprocessableEntityException(
        refusal(
          'REFUND_NEEDS_AN_APPLIED_ENDORSEMENT',
          `Endorsement ${id} is ${status}; a refund is disbursed only once its premium adjustment has been APPLIED to the policy.`,
        ),
      );
    }
  }

  private assertApproved(refund: RefundMoneyRow): void {
    if (
      refundNeedsApproval(refund.amount) &&
      refund.approvedByUserId === null
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'REFUND_NEEDS_APPROVAL',
          `Refund ${refund.id} (${formatMoney(refund.amount)}) is at or above the approval threshold and has not been approved. Approve it via POST /refunds/${refund.id}/approve first (maker/checker: never the raiser).`,
        ),
      );
    }
  }

  private changedMeanwhile() {
    return new ConflictException(
      refusal(
        'REFUND_CHANGED_MEANWHILE',
        'This refund changed a moment ago. Open it again.',
      ),
    );
  }

  private async load(id: string): Promise<RefundMoneyRow> {
    const refund = await this.refunds.find(id);
    if (!refund) throw new NotFoundException(`Refund ${id} not found.`);
    return refund;
  }

  private auditRefund(
    refund: RefundMoneyRow,
    actor: AuthenticatedUser,
    afterValue: Record<string, unknown>,
  ) {
    const { policy } = refund.endorsement;
    return this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Refund',
      entityId: refund.id,
      customerId: policy.customerId,
      afterValue: {
        refundId: refund.id,
        endorsementId: refund.endorsementId,
        policyId: policy.id,
        customerId: policy.customerId,
        raisedByUserId: refund.raisedByUserId,
        approvedByUserId: refund.approvedByUserId,
        approvalThresholdMatrixLevel: refund.approvalThresholdMatrixLevel,
        ...afterValue,
      },
    });
  }

  private auditMovement(movement: MoneyMovement, actor: AuthenticatedUser) {
    return this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'MoneyMovement',
      entityId: movement.id,
      afterValue: moneyMovementAuditSnapshot(movement),
    });
  }

  /** Audit failures never fail the request — the write has already committed
   * (same pattern as `PolicyService.safeAudit` / `InvoiceService.safeAudit`). */
  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Refund audit record (${input.action} ${input.entityType} ${input.entityId}) failed after the operation already committed: ${(err as Error).message}`,
      );
    }
  }
}

export function refundMoneyView(row: RefundMoneyRow) {
  const { policy } = row.endorsement;
  const insurer = resolveInsurerNamePair(policy.insurer);
  const standing = refundStanding(row);
  return {
    id: row.id,
    amount: formatMoney(row.amount),
    /** What is still the customer's of it. */
    left: formatMoney(standing.left),
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    endorsementStatus: row.endorsement.status,
    ready:
      row.endorsement.status === 'APPLIED' ||
      row.endorsement.status === 'CLIENT_NOTIFIED',
    needsApproval:
      refundNeedsApproval(row.amount) && row.approvedByUserId === null,
    customerId: policy.customer.id,
    customerName: policy.customer.legalName,
    policyId: policy.id,
    policyNumber: policy.policyNumber,
    insuranceLine: policy.insuranceLine,
    insuranceLineAr: insuranceLineNameAr(policy),
    insurerName: insurer.name,
    insurerNameAr: insurer.nameAr,
    credit: row.creditPremium && {
      premium: formatMoney(row.creditPremium),
      tax: formatMoney(row.creditTax ?? '0'),
      fees: formatMoney(row.creditFees ?? '0'),
    },
    creditedAmount: standing.isCredited ? formatMoney(standing.credited) : null,
    keptAsBalanceAt: row.keptAsBalanceAt?.toISOString() ?? null,
    paidAt: row.paidAt?.toISOString() ?? null,
    movements: row.moneyMovements.map((m) => ({
      id: m.id,
      kind: m.kind,
      amount: formatMoney(m.amount),
      occurredOn: isoDay(m.occurredAt),
      voucherId: m.voucherId,
      voucherNumber: m.voucher ? voucherNumberText(m.voucher) : null,
      means: m.voucher?.means ?? null,
      reference: m.voucher?.reference ?? null,
      fromBalance: m.voucher?.nonBank ?? false,
    })),
  };
}
