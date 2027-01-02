import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import { compareMoney, formatMoney, toMoney } from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import { GatePolicyRepository } from '../../repositories/gate-policy.repository';
import {
  GateTransferRepository,
  type GateTransferRow,
} from '../../repositories/gate-transfer.repository';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import { voucherNumberText } from '../../repositories/money-paper';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { GateCompanyService } from '../insurer-gate/gate-company.service';
import { GateLandingService } from '../insurer-gate/gate-landing.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type {
  AnswerTransferDto,
  TransfersQueryDto,
} from './dto/gate-policy.dto';
import { dayText } from './gate-issue.config';
import { companyMoney } from './gate-money.config';

/** Why the receipts of a transfer stand no more when its cheque came back. */
const CAME_BACK = 'رجع الشيك الذي دُفع به التحويل.';
/** And when the office cancelled the paper it was written on. */
const PAPER_CANCELLED = 'ألغى المكتب سند التحويل.';
/** Why the earlier receipts of a transfer stand no more when its day is corrected. */
const CONFIRMED_AGAIN = 'أُعيد تأكيد وصول التحويل بيوم آخر.';

/**
 * MODULE 17 (owner decision 247/2) — THE ONE THING OF THE OFFICE'S MONEY THAT AN INSURER SEES: the transfer
 * made to it. Its amount, reference, day, and what it covers, each in premium, tax and fees.
 *
 * ⛔ NOTHING IS COMPUTED HERE. The amounts are copied from the office's numbered paper after it stands; the
 * company's «it arrived» writes the company's own receipts, and its «it differs» is a difference in the
 * office's list until a person there closes it. No invoice, movement or balance is touched by either.
 */
@Injectable()
export class GateTransferService {
  private readonly logger = new Logger(GateTransferService.name);

  constructor(
    private readonly transfers: GateTransferRepository,
    private readonly policies: GatePolicyRepository,
    private readonly company: GateCompanyService,
    private readonly landing: GateLandingService,
    private readonly organizations: OrganizationRepository,
    private readonly audit: AuditService,
  ) {}

  // ── in the office's context ──────────────────────────────────────────────────────────────

  /** Both directions, each once however often it runs: papers go out, answers come in. */
  async exchange(officeOrganizationId: string): Promise<void> {
    const papers = await this.transfers.papersToSend();
    if (papers.length > 0) {
      const office = await this.organizations.findById(officeOrganizationId);
      for (const voucherId of papers) {
        try {
          await this.transfers.send(voucherId, {
            nameAr: office?.legalNameAr ?? null,
            nameEn: office?.legalName ?? null,
          });
        } catch (err) {
          // Two reads sent it at the same moment: one paper is one transfer.
          if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === 'P2002'
          ) {
            continue;
          }
          this.logger.warn(
            `Transfer ${voucherId} did not reach its insurer and is tried again on the next read: ${(err as Error).name}`,
          );
        }
      }
    }
    const returns = await this.transfers.returnsToSend();
    if (returns.length > 0) await this.transfers.sendReturns(returns);
    const answers = await this.transfers.answersToLand(officeOrganizationId);
    if (answers.length === 0) return;
    const system = await this.policies.officeSystemUserId();
    for (const answer of answers) {
      await this.transfers.landAnswer(answer, system);
    }
  }

  async ofOffice(query: TransfersQueryDto, actor: AuthenticatedUser) {
    await this.landing.land(actor.organizationId);
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total, counts } = await this.transfers.ofOffice(
      actor.organizationId,
      { state: query.state, skip: window.skip, take: window.take },
    );
    const papers = await this.transfers.insurersOf(rows.map((r) => r.id));
    return {
      items: rows.map((row) => {
        const paper = papers.get(row.id);
        const insurer = paper?.insurer
          ? resolveInsurerNamePair(paper.insurer)
          : null;
        return {
          ...transferView(row),
          insurerName: insurer?.name ?? null,
          insurerNameAr: insurer?.nameAr ?? null,
          voucherSeries: paper?.series ?? null,
          voucherNumber: paper ? voucherNumberText(paper) : null,
        };
      }),
      total,
      counts,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  // ── the company ──────────────────────────────────────────────────────────────────────────

  /** What was written as received from a transfer whose cheque came back, or that was cancelled, is received
   * no more. */
  async takeBackWhatCameBack(): Promise<void> {
    const lines = await this.transfers.linesReceivedAndReturned();
    if (lines.length === 0) return;
    const userId = await this.policies.officeSystemUserId();
    // ⛔ Never passed over: the policy would go on saying that the money was received.
    if (userId === null) {
      throw new Error('This company has no system account to record it by.');
    }
    await this.transfers.transaction(async (tx) => {
      for (const paperCancelled of [false, true]) {
        const lineIds = lines
          .filter((l) => l.paperCancelled === paperCancelled)
          .map((l) => l.id);
        if (lineIds.length === 0) continue;
        await this.transfers.withdrawItsReceipts(tx, lineIds, {
          userId,
          reason: paperCancelled ? PAPER_CANCELLED : CAME_BACK,
        });
      }
    });
  }

  async ofCompany(query: TransfersQueryDto, actor: AuthenticatedUser) {
    await this.company.company(actor);
    await this.takeBackWhatCameBack();
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total, counts } = await this.transfers.ofCompany(
      actor.organizationId,
      { state: query.state, skip: window.skip, take: window.take },
    );
    return {
      items: rows.map((row) => ({
        ...transferView(row),
        officeNameAr: row.officeNameAr,
        officeNameEn: row.officeNameEn,
      })),
      total,
      counts,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  async answer(id: string, dto: AnswerTransferDto, actor: AuthenticatedUser) {
    await this.company.company(actor);
    const name = await this.company.nameOf(actor);
    const transfer = await this.transfers.transaction(async (tx) => {
      const row = await this.transfers.forAnswer(tx, id, actor.organizationId);
      if (row === null) throw new NotFoundException('Transfer not found');
      if (row.cameBack !== null) {
        throw new ConflictException(
          row.cameBack.paperCancelled
            ? refusal(
                'GATE_TRANSFER_WAS_CANCELLED',
                'The office cancelled this transfer, so there is nothing to confirm.',
              )
            : refusal(
                'GATE_TRANSFER_CAME_BACK',
                'The cheque that paid this transfer came back, so there is nothing to confirm.',
              ),
        );
      }
      const data =
        dto.answer === 'ARRIVED' ? this.arrived(dto, row) : this.differs(dto);
      const last = row.answers[0];
      if (
        last?.kind === dto.answer &&
        last.arrivedOn?.getTime() === data.arrivedOn?.getTime() &&
        last.note === data.note &&
        (last.arrivedAmount === null) === (data.arrivedAmount === null) &&
        (last.arrivedAmount === null ||
          compareMoney(last.arrivedAmount, data.arrivedAmount ?? '0') === 0)
      ) {
        throw new ConflictException(
          refusal(
            'GATE_TRANSFER_ANSWER_ALREADY_STANDS',
            'This is already what your company said about this transfer.',
          ),
        );
      }
      await this.transfers.writeAnswer(tx, row, {
        ...data,
        kind: dto.answer,
        answeredByUserId: actor.id,
        answeredByName: name,
      });
      await this.transfers.withdrawItsReceipts(
        tx,
        row.lines.map((l) => l.id),
        { userId: actor.id, reason: data.note ?? CONFIRMED_AGAIN },
      );
      if (data.arrivedOn !== null) {
        await this.policies.createReceiptsOfTransfer(
          tx,
          row.lines,
          {
            receivedOn: data.arrivedOn,
            reference: row.reference,
            recordedByUserId: actor.id,
          },
          ({ amount, policy, already }) => {
            const standing = already.filter((r) => r.withdrawnAt === null);
            const typed = standing.some((r) => r.gateTransferLineId === null);
            const { open } = companyMoney(
              policy.total,
              policy.changes,
              standing,
            );
            // Money that arrived is written down; only the same money written twice is refused.
            if (typed && compareMoney(amount, open) > 0) {
              throw new UnprocessableEntityException(
                refusal(
                  'GATE_TRANSFER_ALREADY_WRITTEN_BY_HAND',
                  `An amount typed by hand on policy ${policy.policyNumber} already covers this. Withdraw it first, then confirm.`,
                  { الرقم: policy.policyNumber },
                ),
              );
            }
          },
        );
      }
      return row;
    });
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'GateTransfer',
      entityId: id,
      afterValue: { answer: dto.answer },
    });
    await this.landing.land(transfer.officeOrganizationId);
    return this.ofCompany({}, actor);
  }

  private arrived(dto: AnswerTransferDto, row: GateTransferRow) {
    const arrivedOn = new Date(`${dto.arrivedOn!.slice(0, 10)}T00:00:00.000Z`);
    if (arrivedOn > todayInJordan()) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_TRANSFER_ARRIVES_IN_THE_FUTURE',
          'A transfer is confirmed once it arrived: today or before.',
        ),
      );
    }
    if (arrivedOn < row.transferredOn) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_TRANSFER_ARRIVED_BEFORE_IT_LEFT',
          `The office transferred it on ${dayText(row.transferredOn)}: it did not arrive before that day.`,
          { اليوم: dayText(row.transferredOn) },
        ),
      );
    }
    return { arrivedOn, arrivedAmount: null, note: null };
  }

  private differs(dto: AnswerTransferDto) {
    return {
      arrivedOn: null,
      arrivedAmount: toMoney(dto.arrivedAmount!),
      note: dto.note!,
    };
  }
}

/** What both sides read. ⛔ No customer, no payment of his, no commission: there is none on the row. */
function transferView(row: GateTransferRow) {
  return {
    id: row.id,
    state: row.cameBack === null ? row.state : ('RETURNED' as const),
    returnedOn: row.cameBack === null ? null : dayText(row.cameBack.returnedOn),
    /** It came back because the office cancelled its paper, and not because a cheque was returned. */
    paperCancelled: row.cameBack?.paperCancelled ?? false,
    reference: row.reference,
    transferredOn: dayText(row.transferredOn),
    premium: formatMoney(row.premium),
    taxes: formatMoney(row.taxes),
    fees: formatMoney(row.fees),
    total: formatMoney(row.total),
    /** What reached the company's bank, where that was not dinars. */
    otherCurrency: row.currencyAmount && {
      currency: row.currency,
      amount: formatMoney(row.currencyAmount),
      exchangeRate: row.exchangeRate?.toString() ?? null,
    },
    lines: row.lines.map((l) => ({
      id: l.id,
      policyNumber: l.policyNumber,
      insuranceLineNameAr: l.insuranceLineNameAr,
      insuranceLineNameEn: l.insuranceLineNameEn,
      instalmentNumber: l.instalmentNumber,
      instalmentCount: l.instalmentCount,
      ofEndorsement: l.ofEndorsement,
      endorsementNumber: l.endorsementNumber,
      premium: formatMoney(l.premium),
      taxes: formatMoney(l.taxes),
      fees: formatMoney(l.fees),
      total: formatMoney(l.total),
    })),
    answers: row.answers.map((a) => ({
      id: a.id,
      kind: a.kind,
      arrivedOn: a.arrivedOn === null ? null : dayText(a.arrivedOn),
      arrivedAmount:
        a.arrivedAmount === null ? null : formatMoney(a.arrivedAmount),
      note: a.note,
      answeredAt: a.answeredAt.toISOString(),
      answeredByName: a.answeredByName,
    })),
  };
}
