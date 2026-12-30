import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { MoneyMovement } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import {
  compareMoney,
  formatMoney,
  quantizeMoney,
} from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import {
  ClaimMoneyRepository,
  type ClaimMoneyRow,
} from '../../repositories/claim-money.repository';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import { voucherNumberText } from '../../repositories/money-paper';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PaperService } from '../paper/paper.service';
import { daysBetween } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type {
  ClaimMoneyHandOverDto,
  ClaimMoneyQueryDto,
  ClaimMoneyReceivedDto,
  ClaimPaidDirectDto,
} from './dto/claim-money.dto';
import { moneyMovementAuditSnapshot } from './finance.config';
import {
  CLAIM_MONEY_TO_CUSTOMER,
  MoneyDeadlineService,
} from './money-deadline.service';
import { isoDay, moneyDay } from './money-day';
import { MoneySettingsService } from './money-settings.service';

/**
 * MODULE 8 item 12 — THE MONEY OF A CLAIM (owner decision 225/3).
 *
 * Straight from the insurer to the customer is a fact. Through the office it stands in the trust account
 * under his name, and art. 15/ي/٢ gives the office so many working days to hand it over.
 */
@Injectable()
export class ClaimMoneyService {
  constructor(
    private readonly repo: ClaimMoneyRepository,
    private readonly deadlines: MoneyDeadlineService,
    private readonly settings: MoneySettingsService,
    private readonly papers: PaperService,
    private readonly audit: AuditService,
  ) {}

  async list(query: ClaimMoneyQueryDto) {
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total, counts } = await this.repo.list({
      state: query.state ?? 'expected',
      search: query.search,
      skip: window.skip,
      take: window.take,
    });
    const items: Awaited<ReturnType<typeof this.view>>[] = [];
    for (const row of rows) items.push(await this.view(row));
    return {
      items,
      total,
      page: window.page,
      pageSize: window.pageSize,
      counts,
    };
  }

  async payDirect(
    claimId: string,
    dto: ClaimPaidDirectDto,
    actor: AuthenticatedUser,
  ) {
    const claim = await this.load(claimId);
    this.assertOpen(claim);
    const amount = positive(dto.amount);
    const paidDirectOn = this.dayAfterDecision(claim, dto.paidOn);
    await this.once(() =>
      this.repo.recordDirect({
        claimId,
        amount,
        paidDirectOn,
        recordedByUserId: actor.id,
      }),
    );
    await this.record(claim, 'CREATE', actor, {
      throughOffice: false,
      amount: formatMoney(amount),
      paidDirectOn: dto.paidOn,
    });
    return this.get(claimId);
  }

  async receive(
    claimId: string,
    dto: ClaimMoneyReceivedDto,
    actor: AuthenticatedUser,
  ) {
    const claim = await this.load(claimId);
    this.assertOpen(claim);
    const received = positive(dto.amount);
    const receivedOn = this.dayAfterDecision(claim, dto.receivedOn);
    const means = await this.settings.assertMeansUsable({
      means: dto.means,
      reference: dto.reference,
      meansParty: dto.meansParty,
      // The insurer's own cheque is in hand; the day it was received is what is recorded.
      chequeIsRecorded: true,
    });
    const handOverDueOn = await this.deadlines.lawLastDay(
      CLAIM_MONEY_TO_CUSTOMER,
      receivedOn,
    );
    const movements = await this.once(() =>
      this.repo.recordReceived({
        claim,
        decided: decidedAmount(claim),
        received,
        receivedOn,
        handOverDueOn,
        means,
        meansParty: dto.meansParty ?? null,
        reference: dto.reference ?? null,
        recordedByUserId: actor.id,
      }),
    );
    await this.record(claim, 'CREATE', actor, {
      throughOffice: true,
      amount: formatMoney(received),
      receivedOn: dto.receivedOn,
      handOverDueOn: handOverDueOn && isoDay(handOverDueOn),
    });
    await this.recordMovements(movements, actor);
    return this.get(claimId);
  }

  async handOver(
    claimId: string,
    dto: ClaimMoneyHandOverDto,
    actor: AuthenticatedUser,
  ) {
    const claim = await this.load(claimId);
    const held = claim.claimMoney;
    if (!held?.receivedOn || held.handedOverOn) throw this.notHeld();
    const handedOverOn = moneyDay(dto.handedOverOn);
    if (handedOverOn.getTime() < held.receivedOn.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_MONEY_HANDED_BEFORE_RECEIVED',
          `It was received on ${isoDay(held.receivedOn)}.`,
          { اليوم: isoDay(held.receivedOn) },
        ),
      );
    }
    const means = await this.settings.assertMeansUsable({
      means: dto.means,
      reference: dto.reference,
      outgoing: true,
    });
    await this.papers.assertUnfiled([dto.paperId], actor.id);
    const written = await this.repo.handOver({
      claim,
      amount: held.amount,
      handedOverOn,
      means,
      reference: dto.reference ?? null,
      paperId: dto.paperId,
      recordedByUserId: actor.id,
    });
    if (written.outcome === 'already') throw this.notHeld();
    if (written.outcome === 'cheque_not_written') {
      throw new UnprocessableEntityException(
        refusal(
          'OUTGOING_CHEQUE_NOT_WRITTEN',
          `No cheque of ${formatMoney(held.amount)} with this number was written to this customer.`,
          { المبلغ: formatMoney(held.amount) },
        ),
      );
    }
    await this.record(claim, 'UPDATE', actor, {
      handedOverOn: dto.handedOverOn,
      proofDocumentId: dto.paperId,
    });
    await this.recordMovements([written.movement], actor);
    return this.get(claimId);
  }

  async proof(claimId: string, actor: AuthenticatedUser) {
    const claim = await this.load(claimId);
    return this.papers.openNamed(claim.claimMoney?.proofDocumentId, actor.id);
  }

  async get(claimId: string) {
    return this.view(await this.load(claimId));
  }

  /** A period entered after the money came still gives its day: it is read where none was stored. */
  private async dueOn(claim: ClaimMoneyRow): Promise<Date | null> {
    const held = claim.claimMoney;
    if (!held?.receivedOn) return null;
    return (
      held.handOverDueOn ??
      this.deadlines.lawLastDay(CLAIM_MONEY_TO_CUSTOMER, held.receivedOn)
    );
  }

  private async view(claim: ClaimMoneyRow) {
    const insurer = resolveInsurerNamePair(claim.policy.insurer);
    const money = claim.claimMoney;
    const told = lastDecision(claim);
    const due = await this.dueOn(claim);
    return {
      claimId: claim.id,
      claimNumber: claim.claimNumber,
      insurerClaimReference: claim.insurerClaimReference,
      customerId: claim.customer.id,
      customerName: claim.customer.legalName,
      policyNumber: claim.policy.policyNumber,
      insurerName: insurer.name,
      insurerNameAr: insurer.nameAr,
      decidedAmount: told?.approvedAmount
        ? formatMoney(told.approvedAmount)
        : null,
      decidedOn: told && isoDay(told.decidedOn),
      /** The way the claims employee said it would go, or null where he said none. */
      expectedThroughOffice: told?.moneyThroughOffice ?? null,
      money: money && {
        throughOffice: money.throughOffice,
        amount: formatMoney(money.amount),
        paidDirectOn: money.paidDirectOn && isoDay(money.paidDirectOn),
        receivedOn: money.receivedOn && isoDay(money.receivedOn),
        receivedVoucherNumber:
          money.receivedVoucher && voucherNumberText(money.receivedVoucher),
        handOverDueOn: due && isoDay(due),
        daysLeft:
          due && !money.handedOverOn ? daysBetween(todayInJordan(), due) : null,
        handedOverOn: money.handedOverOn && isoDay(money.handedOverOn),
        handedOverLate:
          due !== null &&
          money.handedOverOn !== null &&
          money.handedOverOn.getTime() > due.getTime(),
        handedOverVoucherNumber:
          money.handedOverVoucher && voucherNumberText(money.handedOverVoucher),
        means: money.handedOverVoucher?.means ?? null,
        reference: money.handedOverVoucher?.reference ?? null,
        hasProof: money.proofDocumentId !== null,
      },
    };
  }

  /** The money comes after the company decided it, and the day has come. */
  private dayAfterDecision(claim: ClaimMoneyRow, text: string): Date {
    const day = moneyDay(text);
    const decidedOn = lastDecision(claim)?.decidedOn;
    if (decidedOn && day.getTime() < decidedOn.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_MONEY_BEFORE_THE_DECISION',
          `The company decided on ${isoDay(decidedOn)}.`,
          { اليوم: isoDay(decidedOn) },
        ),
      );
    }
    return day;
  }

  private assertOpen(claim: ClaimMoneyRow): void {
    if (claim.claimMoney) throw this.alreadyRecorded();
    if (compareMoney(decidedAmount(claim), '0') <= 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_HAS_NO_DECIDED_AMOUNT',
          'The company has not decided an amount for this claim.',
        ),
      );
    }
  }

  private async once<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw this.alreadyRecorded();
      }
      throw err;
    }
  }

  private alreadyRecorded() {
    return new ConflictException(
      refusal(
        'CLAIM_MONEY_ALREADY_RECORDED',
        'Which way the money of this claim went is recorded already.',
      ),
    );
  }

  private notHeld() {
    return new ConflictException(
      refusal(
        'CLAIM_MONEY_NOT_HELD',
        'The office holds no money of this claim.',
      ),
    );
  }

  private async load(claimId: string): Promise<ClaimMoneyRow> {
    const claim = await this.repo.find(claimId);
    if (!claim) throw new NotFoundException('Claim not found.');
    return claim;
  }

  private record(
    claim: ClaimMoneyRow,
    action: 'CREATE' | 'UPDATE',
    actor: AuthenticatedUser,
    afterValue: Record<string, unknown>,
  ) {
    return this.audit.record({
      userId: actor.id,
      action,
      entityType: 'ClaimMoney',
      entityId: claim.id,
      customerId: claim.customerId,
      afterValue: { claimId: claim.id, ...afterValue },
    });
  }

  private async recordMovements(
    movements: readonly MoneyMovement[],
    actor: AuthenticatedUser,
  ): Promise<void> {
    for (const movement of movements) {
      await this.audit.record({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'MoneyMovement',
        entityId: movement.id,
        afterValue: moneyMovementAuditSnapshot(movement),
      });
    }
  }
}

/** What the company decided last. The rows arrive newest first. */
function lastDecision(claim: ClaimMoneyRow) {
  const [latest] = claim.companyDecisions;
  return latest ?? null;
}

function decidedAmount(claim: ClaimMoneyRow): Prisma.Decimal {
  return quantizeMoney(lastDecision(claim)?.approvedAmount ?? '0');
}

function positive(text: string): Prisma.Decimal {
  const amount = quantizeMoney(text);
  if (compareMoney(amount, '0') <= 0) {
    throw new UnprocessableEntityException(
      refusal(
        'COLLECTION_AMOUNT_NOT_POSITIVE',
        'amount must be greater than zero.',
      ),
    );
  }
  return amount;
}
