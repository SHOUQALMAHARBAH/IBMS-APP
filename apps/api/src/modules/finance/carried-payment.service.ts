import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { formatMoney } from '../../common/money.util';
import { isUniqueViolation } from '../../common/unique-violation.util';
import {
  CarriedPaymentRepository,
  type CarriedPaymentRow,
  type WhyNotPaid,
} from '../../repositories/carried-payment.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { CollectionService } from './collection.service';
import type {
  DecideCarriedPaymentDto,
  PayCarriedPremiumDto,
  RequestCarriedPaymentDto,
} from './dto/carried-payment.dto';
import { moneyDay } from './money-day';
import { MoneySettingsService } from './money-settings.service';
import { UnpaidPremiumService } from './unpaid-premium.service';

/** OWNER DECISION 252/8 — the office pays the insurer a premium it carried (art. 19/أ/٣). */
@Injectable()
export class CarriedPaymentService {
  constructor(
    private readonly repo: CarriedPaymentRepository,
    private readonly unpaid: UnpaidPremiumService,
    private readonly collection: CollectionService,
    private readonly settings: MoneySettingsService,
    private readonly dutySegregation: DutySegregationService,
    private readonly audit: AuditService,
  ) {}

  async ask(
    instalmentId: string,
    dto: RequestCarriedPaymentDto,
    actor: AuthenticatedUser,
  ) {
    const { customerId } = await this.unpaid.get(instalmentId);
    let written: Awaited<ReturnType<CarriedPaymentRepository['request']>>;
    try {
      written = await this.repo.request({
        instalmentId,
        reason: dto.reason,
        requestedByUserId: actor.id,
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          refusal(
            'CARRIED_PAYMENT_ALREADY_ASKED',
            'Paying this premium was asked for already, and that request is still open.',
          ),
        );
      }
      throw err;
    }
    if (written.outcome === 'refused') throw notPaid(written.why);
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CarriedPremiumPayment',
      entityId: written.id,
      customerId,
      afterValue: {
        instalmentId,
        amount: formatMoney(written.amount),
        reason: dto.reason,
      },
    });
    return this.unpaid.get(instalmentId);
  }

  async decide(
    id: string,
    dto: DecideCarriedPaymentDto,
    actor: AuthenticatedUser,
  ) {
    const row = await this.load(id);
    if (row.decision !== null) throw alreadyAnswered();
    if (dto.decision === 'REFUSED' && !dto.decisionReason) {
      throw new UnprocessableEntityException(
        refusal(
          'CARRIED_PAYMENT_REFUSAL_NEEDS_A_REASON',
          'A refusal says why, or whoever asked does not know what to do next.',
        ),
      );
    }
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'CarriedPremiumPayment_maker_checker_distinct',
      makerId: row.requestedByUserId,
      checkerId: actor.id,
      entityId: id,
      context: 'CarriedPremiumPayment.decide',
      refusing: dto.decision === 'REFUSED',
      actorUserId: actor.id,
      reason: dto.combinedDutyReason,
    });
    const { instalmentId } = row.carried;
    const written = await this.repo.decide({
      id,
      instalmentId,
      decision: dto.decision,
      decisionReason: dto.decisionReason ?? null,
      decidedByUserId: actor.id,
      combinedDutyActId,
    });
    if (written === 'already_decided') throw alreadyAnswered();
    if (written !== 'decided') throw notPaid(written);
    const view = await this.unpaid.get(instalmentId);
    await this.audit.record({
      userId: actor.id,
      action: dto.decision === 'APPROVED' ? 'APPROVE' : 'UPDATE',
      entityType: 'CarriedPremiumPayment',
      entityId: id,
      customerId: view.customerId,
      afterValue: {
        decision: dto.decision,
        decisionReason: dto.decisionReason ?? null,
        amount: formatMoney(row.amount),
      },
    });
    return view;
  }

  async pay(id: string, dto: PayCarriedPremiumDto, actor: AuthenticatedUser) {
    const row = await this.load(id);
    const occurredOn = moneyDay(dto.occurredOn);
    await this.settings.assertMeansUsable({
      means: dto.means,
      reference: dto.reference,
      meansParty: dto.meansParty,
      outgoing: true,
    });
    const { instalmentId } = row.carried;
    const write = () =>
      this.repo.pay({
        id,
        instalmentId,
        occurredOn,
        means: dto.means,
        meansParty: dto.meansParty ?? null,
        reference: dto.reference,
        recordedByUserId: actor.id,
      });
    let written: Awaited<ReturnType<typeof write>>;
    try {
      written = await write();
    } catch (err) {
      // The same reference at the same moment, for another premium: the second finds the first.
      if (!isUniqueViolation(err)) throw err;
      written = await write();
    }
    switch (written.outcome) {
      case 'not_approved':
        throw new UnprocessableEntityException(
          refusal(
            'CARRIED_PAYMENT_NEEDS_APPROVAL',
            'A second person approves this payment before the money leaves.',
          ),
        );
      case 'already_paid':
        throw new ConflictException(
          refusal(
            'CARRIED_PAYMENT_ALREADY_PAID',
            'This payment is recorded already.',
          ),
        );
      case 'before_it_was_carried':
        throw new UnprocessableEntityException(
          refusal(
            'CARRIED_PAYMENT_BEFORE_IT_WAS_CARRIED',
            `The office took this premium on itself after ${dto.occurredOn}.`,
          ),
        );
      case 'reference_taken':
        throw new ConflictException(
          refusal(
            'REMITTANCE_REFERENCE_TAKEN',
            'A transfer to this insurer carries this reference already.',
          ),
        );
      case 'cheque_not_written':
        throw new UnprocessableEntityException(
          refusal(
            'OUTGOING_CHEQUE_NOT_WRITTEN',
            `No cheque of ${formatMoney(written.amount)} with this number was written to this insurer.`,
            { المبلغ: formatMoney(written.amount) },
          ),
        );
      case 'refused':
        throw notPaid(written.why);
      case 'recorded':
        break;
    }
    const view = await this.unpaid.get(instalmentId);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'CarriedPremiumPayment',
      entityId: id,
      customerId: view.customerId,
      afterValue: {
        voucherId: written.voucher.id,
        amount: formatMoney(written.voucher.totalAmount),
      },
    });
    await this.collection.afterPaidByOffice(written.movement, actor);
    return view;
  }

  private async load(id: string): Promise<CarriedPaymentRow> {
    const row = await this.repo.find(id);
    if (!row) throw new NotFoundException('Request not found.');
    return row;
  }
}

const alreadyAnswered = () =>
  new ConflictException(
    refusal(
      'CARRIED_PAYMENT_ALREADY_ANSWERED',
      'This request was answered already.',
    ),
  );

function notPaid(why: WhyNotPaid): Error {
  switch (why) {
    case 'not_carried':
      return new UnprocessableEntityException(
        refusal(
          'CARRIED_PAYMENT_NEEDS_A_CARRIED_PREMIUM',
          "The office did not take this premium on itself as the customer's debt.",
        ),
      );
    case 'cancelled':
      return new UnprocessableEntityException(
        refusal('INVOICE_IS_CANCELLED', 'The invoice is cancelled.'),
      );
    case 'foreign_currency':
      return new UnprocessableEntityException(
        refusal(
          'CARRIED_PAYMENT_IS_IN_DINARS',
          'The invoice is not in dinars, and what the office pays of it is recorded in dinars.',
        ),
      );
    case 'no_insurer':
      return new UnprocessableEntityException(
        refusal(
          'INSTALMENT_NAMES_NO_INSURER',
          'This opening balance names no insurer, so there is none to pay.',
        ),
      );
    case 'nothing_left':
      return new UnprocessableEntityException(
        refusal(
          'CARRIED_PAYMENT_NOTHING_LEFT',
          'Nothing of this premium is left for the office to pay: the insurer has it, or the customer paid and his money goes from the trust account.',
        ),
      );
  }
}
