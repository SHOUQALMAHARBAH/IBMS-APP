import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { MoneyMovement } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { combinedDutyActView } from '../../common/duty-segregation.view';
import {
  compareMoney,
  formatMoney,
  subtractMoney,
  sumMoney,
} from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import {
  claimMoneyStanding,
  ClaimMoneyRepository,
  type ClaimMoneyEntry,
  type ClaimMoneyPart,
  type ClaimMoneyRow,
} from '../../repositories/claim-money.repository';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import { voucherNumberText } from '../../repositories/money-paper';
import { StaffRepository } from '../../repositories/staff.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { PaperService } from '../paper/paper.service';
import { daysBetween } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type {
  ClaimMoneyHandOverDto,
  ClaimMoneyQueryDto,
  ClaimMoneyReceivedDto,
  ClaimPaidDirectDto,
  DecideClaimMoneyAboveDto,
} from './dto/claim-money.dto';
import { moneyMovementAuditSnapshot } from './finance.config';
import {
  CLAIM_MONEY_TO_CUSTOMER,
  MoneyDeadlineService,
} from './money-deadline.service';
import { positive } from './money-amount';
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
    private readonly dutySegregation: DutySegregationService,
    private readonly staff: StaffRepository,
    private readonly audit: AuditService,
  ) {}

  async list(query: ClaimMoneyQueryDto) {
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total, counts } = await this.repo.list({
      state: query.state ?? 'expected',
      search: query.search,
      only: query.only,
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
    this.assertDecided(claim);
    const amount = positive(dto.amount);
    const paidDirectOn = this.dayAfterDecision(claim, dto.paidOn);
    return this.entered(
      claim,
      {
        claimId,
        throughOffice: false,
        amount,
        movedOn: paidDirectOn,
        recordedByUserId: actor.id,
      },
      actor,
    );
  }

  async receive(
    claimId: string,
    dto: ClaimMoneyReceivedDto,
    actor: AuthenticatedUser,
  ) {
    const claim = await this.load(claimId);
    this.assertDecided(claim);
    const received = positive(dto.amount);
    const receivedOn = this.dayAfterDecision(claim, dto.receivedOn);
    const means = await this.settings.assertMeansUsable({
      means: dto.means,
      reference: dto.reference,
      meansParty: dto.meansParty,
      fromInsurer: true,
    });
    const handOverDueOn = await this.deadlines.lawLastDay(
      CLAIM_MONEY_TO_CUSTOMER,
      receivedOn,
    );
    return this.entered(
      claim,
      {
        claimId,
        throughOffice: true,
        amount: received,
        movedOn: receivedOn,
        handOverDueOn,
        means,
        meansParty: dto.meansParty ?? null,
        reference: dto.reference ?? null,
        recordedByUserId: actor.id,
      },
      actor,
    );
  }

  private async entered(
    claim: ClaimMoneyRow,
    entry: ClaimMoneyEntry,
    actor: AuthenticatedUser,
  ) {
    const written = await this.repo.record(entry);
    switch (written.outcome) {
      case 'repeated':
        throw this.alreadyRecorded();
      case 'above_waiting':
        throw new ConflictException(
          refusal(
            'CLAIM_MONEY_ABOVE_DECISION_WAITS',
            'Money above the decision of this claim waits for a second person. Nothing else is recorded on it until he answers.',
          ),
        );
      case 'above':
        await this.audit.record({
          userId: actor.id,
          action: 'CREATE',
          entityType: 'ClaimMoneyAboveDecision',
          entityId: written.requestId,
          customerId: claim.customerId,
          afterValue: {
            claimId: claim.id,
            throughOffice: entry.throughOffice,
            amount: formatMoney(entry.amount),
            decidedAmount: formatMoney(claimMoneyStanding(claim).decided),
          },
        });
        break;
      case 'recorded':
        await this.recordEntry(claim, entry, actor);
        await this.recordMovements(written.movements, actor);
    }
    return this.get(claim.id);
  }

  /** ط٢٣٥ — the second person's answer to money above the company's decision. Either answer says why. */
  async decideAbove(
    requestId: string,
    dto: DecideClaimMoneyAboveDto,
    actor: AuthenticatedUser,
  ) {
    const claim = await this.repo.findByAboveRequest(requestId);
    const asked = claim?.moneyAboveDecision.find((r) => r.id === requestId);
    if (!claim || !asked) throw new NotFoundException('Request not found.');
    if (asked.decision !== null) throw alreadyAnswered();
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'ClaimMoneyAboveDecision_maker_checker_distinct',
      makerId: asked.requestedByUserId,
      checkerId: actor.id,
      entityId: requestId,
      context: 'ClaimMoneyAboveDecision.decide',
      refusing: dto.decision === 'REFUSED',
      actorUserId: actor.id,
      reason: dto.combinedDutyReason,
    });
    const written = await this.repo.decideAbove({
      requestId,
      claimId: claim.id,
      decision: dto.decision,
      decisionReason: dto.decisionReason,
      decidedByUserId: actor.id,
      combinedDutyActId,
      // The office's working days run from the day the money came, however long the answer took.
      handOverDueOn: asked.throughOffice
        ? await this.deadlines.lawLastDay(
            CLAIM_MONEY_TO_CUSTOMER,
            asked.movedOn,
          )
        : null,
    });
    if (written.outcome === 'repeated') throw this.alreadyRecorded();
    if (written.outcome === 'changed') {
      throw new ConflictException(
        refusal(
          'CLAIM_MONEY_ABOVE_DECISION_CHANGED',
          'The company changed its decision after this was asked. Refuse it, and the money is entered again.',
        ),
      );
    }
    if (written.outcome !== 'answered') throw alreadyAnswered();
    await this.audit.record({
      userId: actor.id,
      action: dto.decision === 'APPROVED' ? 'APPROVE' : 'UPDATE',
      entityType: 'ClaimMoneyAboveDecision',
      entityId: requestId,
      customerId: claim.customerId,
      afterValue: {
        decision: dto.decision,
        decisionReason: dto.decisionReason,
        amount: formatMoney(asked.amount),
        decidedAmount: formatMoney(asked.decidedAmount),
      },
    });
    await this.recordMovements(written.movements, actor);
    return this.get(claim.id);
  }

  async handOver(
    claimId: string,
    dto: ClaimMoneyHandOverDto,
    actor: AuthenticatedUser,
  ) {
    const claim = await this.load(claimId);
    const held = this.partHeld(claim, dto.partId);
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
      partId: held.id,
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
      partId: held.id,
      amount: formatMoney(held.amount),
      handedOverOn: dto.handedOverOn,
      proofDocumentId: dto.paperId,
    });
    await this.recordMovements([written.movement], actor);
    return this.get(claimId);
  }

  /** The proof he signed for one part; for the only one that has any where none is named. */
  async proof(
    claimId: string,
    partId: string | undefined,
    actor: AuthenticatedUser,
  ) {
    const claim = await this.load(claimId);
    const signed = claim.claimMoney.filter(
      (part) =>
        part.proofDocumentId !== null && (!partId || part.id === partId),
    );
    return this.papers.openNamed(
      signed.length === 1 ? signed[0].proofDocumentId : null,
      actor.id,
    );
  }

  async get(claimId: string) {
    return this.view(await this.load(claimId));
  }

  /** A period entered after the money came still gives its day: it is read where none was stored. */
  private async dueOn(part: ClaimMoneyPart): Promise<Date | null> {
    if (!part.receivedOn) return null;
    return (
      part.handOverDueOn ??
      this.deadlines.lawLastDay(CLAIM_MONEY_TO_CUSTOMER, part.receivedOn)
    );
  }

  private async view(claim: ClaimMoneyRow) {
    const insurer = resolveInsurerNamePair(claim.policy.insurer);
    const told = lastDecision(claim);
    const standing = claimMoneyStanding(claim);
    const parts: Awaited<ReturnType<typeof this.partView>>[] = [];
    for (const part of claim.claimMoney) parts.push(await this.partView(part));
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
      /** What came of it so far, straight to him or through the office, and what is still to come. */
      movedAmount: formatMoney(standing.moved),
      leftAmount: formatMoney(standing.left),
      /** Above the company's last word: never hidden, whatever came first. */
      overAmount:
        compareMoney(standing.over, '0') > 0
          ? formatMoney(standing.over)
          : null,
      parts,
      above: await this.aboveView(claim),
    };
  }

  /** What stopped above the company's decision, with both figures, who recorded it and what he was answered. */
  private async aboveView(claim: ClaimMoneyRow) {
    const rows = claim.moneyAboveDecision;
    if (rows.length === 0) return [];
    const names = await this.staff.userNames(
      rows.flatMap((r) =>
        [r.requestedByUserId, r.decidedByUserId].filter((id) => id !== null),
      ),
    );
    return rows.map((r) => ({
      id: r.id,
      throughOffice: r.throughOffice,
      amount: formatMoney(r.amount),
      movedOn: isoDay(r.movedOn),
      means: r.means,
      reference: r.reference,
      decidedAmount: formatMoney(r.decidedAmount),
      cameBefore: formatMoney(r.cameBefore),
      above: formatMoney(
        subtractMoney(sumMoney([r.cameBefore, r.amount]), r.decidedAmount),
      ),
      requestedByUserId: r.requestedByUserId,
      requestedByName: names.get(r.requestedByUserId) ?? null,
      requestedAt: r.requestedAt.toISOString(),
      decision: r.decision,
      decisionReason: r.decisionReason,
      decidedByName:
        r.decidedByUserId === null
          ? null
          : (names.get(r.decidedByUserId) ?? null),
      decidedAt: r.decidedAt?.toISOString() ?? null,
      combinedDutyAct: combinedDutyActView(r.combinedDutyAct),
    }));
  }

  private async partView(money: ClaimMoneyPart) {
    const due = await this.dueOn(money);
    return {
      id: money.id,
      throughOffice: money.throughOffice,
      amount: formatMoney(money.amount),
      paidDirectOn: money.paidDirectOn && isoDay(money.paidDirectOn),
      receivedOn: money.receivedOn && isoDay(money.receivedOn),
      receivedVoucherId: money.receivedVoucher?.id ?? null,
      receivedVoucherNumber:
        money.receivedVoucher && voucherNumberText(money.receivedVoucher),
      handOverDueOn: due && isoDay(due),
      extendedByOfficeHoliday:
        due !== null &&
        money.receivedOn !== null &&
        (await this.deadlines.wasExtended(
          CLAIM_MONEY_TO_CUSTOMER,
          money.receivedOn,
          due,
        )),
      daysLeft:
        due && !money.handedOverOn ? daysBetween(todayInJordan(), due) : null,
      handedOverOn: money.handedOverOn && isoDay(money.handedOverOn),
      handedOverLate:
        due !== null &&
        money.handedOverOn !== null &&
        money.handedOverOn.getTime() > due.getTime(),
      handedOverVoucherId: money.handedOverVoucher?.id ?? null,
      handedOverVoucherNumber:
        money.handedOverVoucher && voucherNumberText(money.handedOverVoucher),
      means: money.handedOverVoucher?.means ?? null,
      reference: money.handedOverVoucher?.reference ?? null,
      hasProof: money.proofDocumentId !== null,
    };
  }

  /** The part to hand over: the one named, or the only one the office holds. */
  private partHeld(claim: ClaimMoneyRow, partId: string | undefined) {
    const held = claim.claimMoney.filter(
      (part) =>
        part.receivedOn !== null &&
        part.handedOverOn === null &&
        (!partId || part.id === partId),
    );
    if (held.length > 1) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_MONEY_SAY_WHICH_PART',
          'The office holds more than one part of this money: say which one is handed over.',
        ),
      );
    }
    const [part] = held;
    if (!part?.receivedOn) throw this.notHeld();
    return { ...part, receivedOn: part.receivedOn };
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

  private assertDecided(claim: ClaimMoneyRow): void {
    if (compareMoney(claimMoneyStanding(claim).decided, '0') <= 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CLAIM_HAS_NO_DECIDED_AMOUNT',
          'The company has not decided an amount for this claim.',
        ),
      );
    }
  }

  private alreadyRecorded() {
    return new ConflictException(
      refusal(
        'CLAIM_MONEY_ALREADY_RECORDED',
        'This part of the money of the claim is recorded already.',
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

  private recordEntry(
    claim: ClaimMoneyRow,
    entry: ClaimMoneyEntry,
    actor: AuthenticatedUser,
  ) {
    return this.record(claim, 'CREATE', actor, {
      throughOffice: entry.throughOffice,
      amount: formatMoney(entry.amount),
      ...(entry.throughOffice
        ? {
            receivedOn: isoDay(entry.movedOn),
            handOverDueOn: entry.handOverDueOn && isoDay(entry.handOverDueOn),
          }
        : { paidDirectOn: isoDay(entry.movedOn) }),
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

const alreadyAnswered = () =>
  new ConflictException(
    refusal(
      'CLAIM_MONEY_ABOVE_DECISION_ANSWERED',
      'This money above the decision was answered already.',
    ),
  );

/** What the company decided last. The rows arrive newest first. */
function lastDecision(claim: ClaimMoneyRow) {
  const [latest] = claim.companyDecisions;
  return latest ?? null;
}
