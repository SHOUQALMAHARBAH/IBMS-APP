import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { combinedDutyActView } from '../../common/duty-segregation.view';
import { formatMoney } from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import { StaffRepository } from '../../repositories/staff.repository';
import {
  VoucherCancellationRepository,
  type VoucherCancellationRow,
  type WhyNotCancelled,
} from '../../repositories/voucher-cancellation.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { CollectionService } from './collection.service';
import type {
  DecideVoucherCancellationDto,
  RequestVoucherCancellationDto,
  VoucherCancellationsQueryDto,
} from './dto/voucher-cancellation.dto';
import { voucherView } from './trust-account.service';

/** MODULE 14, LEFT FROM MODULE 9 (owner decision 250) — cancelling a numbered paper of money. */
@Injectable()
export class VoucherCancellationService {
  constructor(
    private readonly repo: VoucherCancellationRepository,
    private readonly dutySegregation: DutySegregationService,
    private readonly collection: CollectionService,
    private readonly staff: StaffRepository,
    private readonly audit: AuditService,
  ) {}

  async list(query: VoucherCancellationsQueryDto) {
    const window = pageWindow(query.page, query.pageSize);
    const waiting = query.state !== 'answered';
    const { rows, counts } = await this.repo.list({
      waiting,
      only: query.only,
      skip: window.skip,
      take: window.take,
    });
    return {
      items: await this.views(rows),
      total: query.only
        ? rows.length
        : waiting
          ? counts.waiting
          : counts.answered,
      page: window.page,
      pageSize: window.pageSize,
      counts,
    };
  }

  async request(
    voucherId: string,
    dto: RequestVoucherCancellationDto,
    actor: AuthenticatedUser,
  ) {
    let written: Awaited<ReturnType<VoucherCancellationRepository['request']>>;
    try {
      written = await this.repo.request({
        voucherId,
        reason: dto.reason,
        requestedByUserId: actor.id,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          refusal(
            'VOUCHER_CANCELLATION_ALREADY_ASKED',
            'Cancelling this paper was asked for already and waits for an answer.',
          ),
        );
      }
      throw err;
    }
    if (written.outcome === 'unknown') {
      throw new NotFoundException('Voucher not found.');
    }
    if (written.outcome === 'refused') throw notCancelled(written.why);
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'VoucherCancellation',
      entityId: written.row.id,
      afterValue: { voucherId, reason: dto.reason },
    });
    return this.get(written.row.id);
  }

  async decide(
    id: string,
    dto: DecideVoucherCancellationDto,
    actor: AuthenticatedUser,
  ) {
    const row = await this.load(id);
    if (row.decision !== null) throw alreadyAnswered();
    if (dto.decision === 'REFUSED' && !dto.decisionReason) {
      throw new UnprocessableEntityException(
        refusal(
          'VOUCHER_CANCELLATION_REFUSAL_NEEDS_A_REASON',
          'A refusal says why, or whoever asked does not know what to do next.',
        ),
      );
    }
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'VoucherCancellation_maker_checker_distinct',
      makerId: row.requestedByUserId,
      checkerId: actor.id,
      entityId: id,
      context: 'VoucherCancellation.decide',
      refusing: dto.decision === 'REFUSED',
      actorUserId: actor.id,
      reason: dto.combinedDutyReason,
    });
    const written = await this.repo.decide({
      id,
      voucherId: row.voucherId,
      decision: dto.decision,
      decisionReason: dto.decisionReason ?? null,
      decidedByUserId: actor.id,
      combinedDutyActId,
    });
    if (written.outcome === 'already_decided') throw alreadyAnswered();
    if (written.outcome === 'refused') throw notCancelled(written.why);
    await this.audit.record({
      userId: actor.id,
      action: dto.decision === 'APPROVED' ? 'APPROVE' : 'UPDATE',
      entityType: 'VoucherCancellation',
      entityId: id,
      customerId: row.voucher.customerId ?? undefined,
      afterValue: {
        decision: dto.decision,
        decisionReason: dto.decisionReason ?? null,
        voucherId: row.voucherId,
        amount: formatMoney(row.voucher.totalAmount),
      },
    });
    if (written.undone)
      await this.collection.afterUndone(written.undone, actor);
    return this.get(id);
  }

  private async get(id: string) {
    const [view] = await this.views([await this.load(id)]);
    return view;
  }

  private async load(id: string): Promise<VoucherCancellationRow> {
    const row = await this.repo.find(id);
    if (!row) throw new NotFoundException('Request not found.');
    return row;
  }

  private async views(rows: VoucherCancellationRow[]) {
    const names = await this.staff.userNames(
      rows.flatMap((r) =>
        r.decidedByUserId
          ? [r.requestedByUserId, r.decidedByUserId]
          : [r.requestedByUserId],
      ),
    );
    const name = (id: string | null) => (id ? (names.get(id) ?? null) : null);
    const arrived = await this.repo.confirmedByInsurer(
      rows
        .filter((r) => r.voucher.purpose === 'INSURER_TRANSFER')
        .map((r) => r.voucherId),
    );
    return rows.map((r) => ({
      id: r.id,
      voucher: voucherView(r.voucher),
      reason: r.reason,
      /** The insurer said in its portal that this money arrived: what the second person must know first. */
      insurerConfirmedOn:
        arrived.get(r.voucherId)?.toISOString().slice(0, 10) ?? null,
      requestedAt: r.requestedAt.toISOString(),
      requestedByUserId: r.requestedByUserId,
      requestedByName: name(r.requestedByUserId),
      decision: r.decision,
      decisionReason: r.decisionReason,
      decidedAt: r.decidedAt?.toISOString() ?? null,
      decidedByName: name(r.decidedByUserId),
      combinedDutyAct: combinedDutyActView(r.combinedDutyAct),
    }));
  }
}

const alreadyAnswered = () =>
  new ConflictException(
    refusal(
      'VOUCHER_CANCELLATION_ALREADY_ANSWERED',
      'This request was answered already.',
    ),
  );

function notCancelled(why: WhyNotCancelled): Error {
  switch (why) {
    case 'cancelled_already':
      return new ConflictException(
        refusal('VOUCHER_IS_CANCELLED', 'This paper is cancelled already.'),
      );
    case 'on_a_bank_statement':
      return new UnprocessableEntityException(
        refusal(
          'VOUCHER_IS_ON_A_BANK_STATEMENT',
          "The bank's statement shows this money, so the paper stands.",
        ),
      );
    case 'went_by_a_cheque':
      return new UnprocessableEntityException(
        refusal(
          'VOUCHER_WENT_BY_A_CHEQUE',
          'This money went by a cheque: record the step of the cheque instead.',
        ),
      );
    case 'used_his_balance':
      return new UnprocessableEntityException(
        refusal(
          'VOUCHER_USED_HIS_BALANCE',
          "This paper used the customer's own kept balance; no money moved at the bank.",
        ),
      );
    case 'followed_by_a_transfer':
      return new UnprocessableEntityException(
        refusal(
          'VOUCHER_FOLLOWED_BY_A_TRANSFER',
          'This premium went on already. Cancel the paper it left by first.',
        ),
      );
    case 'followed_by_a_settlement':
      return new UnprocessableEntityException(
        refusal(
          'VOUCHER_FOLLOWED_BY_A_SETTLEMENT',
          'The commission this premium earned stands on a settlement. Withdraw that settlement first.',
        ),
      );
    case 'open_difference':
      return new UnprocessableEntityException(
        refusal(
          'VOUCHER_HAS_AN_OPEN_DIFFERENCE',
          'A difference about this instalment is still open. Close it first.',
        ),
      );
    case 'debt_was_closed':
      return new UnprocessableEntityException(
        refusal(
          'VOUCHER_DEBT_WAS_CLOSED',
          'The rest of this debt was closed as never to be collected, on what this paper received.',
        ),
      );
    case 'rest_was_carried':
      return new UnprocessableEntityException(
        refusal(
          'VOUCHER_REST_WAS_CARRIED',
          'The office took the rest of this instalment on itself, or the insurer took it off the commission, on what this paper received.',
        ),
      );
    case 'money_went_on':
      return new UnprocessableEntityException(
        refusal(
          'VOUCHER_MONEY_WENT_ON',
          'What came in on this paper was paid out or kept for the customer already.',
        ),
      );
  }
}
