import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { combinedDutyActView } from '../../common/duty-segregation.view';
import { formatMoney, sumMoney } from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { voucherNumberText } from '../../repositories/money-paper';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import { StaffRepository } from '../../repositories/staff.repository';
import {
  leftOf,
  UnpaidPremiumRepository,
  type UnpaidInstalmentRow,
} from '../../repositories/unpaid-premium.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { PaperService } from '../paper/paper.service';
import { daysBetween } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { CollectionService } from './collection.service';
import type {
  CarryUnpaidDto,
  DecideDebtClosureDto,
  DirectPaymentDto,
  NonPaymentNoticeDto,
  RequestDebtClosureDto,
  UnpaidPremiumsQueryDto,
} from './dto/unpaid-premium.dto';
import { invoiceNumberOf } from './finance.config';
import { MoneyDeclarationService } from './money-declaration.service';
import { paidToInsurerTwice, payableByOffice } from './insurer-share';
import { positive } from './money-amount';
import { isoDay, moneyDay } from './money-day';

/**
 * MODULE 8 items 2, 9, 10 and 15 — what happens to an instalment the office received nothing for.
 */
@Injectable()
export class UnpaidPremiumService {
  constructor(
    private readonly repo: UnpaidPremiumRepository,
    private readonly collection: CollectionService,
    private readonly declarations: MoneyDeclarationService,
    private readonly dutySegregation: DutySegregationService,
    private readonly papers: PaperService,
    private readonly staff: StaffRepository,
    private readonly audit: AuditService,
  ) {}

  async list(query: UnpaidPremiumsQueryDto) {
    const window = pageWindow(query.page, query.pageSize);
    const today = todayInJordan();
    const { rows, total, counts, closedTotal } = await this.repo.list({
      state: query.state ?? 'owed',
      search: query.search,
      only: query.only,
      today,
      skip: window.skip,
      take: window.take,
    });
    return {
      items: await this.views(rows, today),
      total,
      page: window.page,
      pageSize: window.pageSize,
      counts,
      closedUncollectedTotal: formatMoney(closedTotal),
    };
  }

  async get(instalmentId: string) {
    const [view] = await this.views(
      [await this.load(instalmentId)],
      todayInJordan(),
    );
    return view;
  }

  async payDirect(
    instalmentId: string,
    dto: DirectPaymentDto,
    actor: AuthenticatedUser,
  ) {
    const n = await this.load(instalmentId);
    const paidOn = moneyDay(dto.paidOn);
    if (dto.paperId) await this.papers.assertUnfiled([dto.paperId], actor.id);
    const written = await this.repo.recordDirectPayment({
      instalmentId,
      invoiceId: n.invoice.id,
      amount: dto.amount === undefined ? null : positive(dto.amount),
      paidOn,
      reference: dto.reference ?? null,
      paperId: dto.paperId ?? null,
      recordedByUserId: actor.id,
    });
    switch (written.outcome) {
      case 'recorded':
        break;
      case 'cancelled':
        throw new UnprocessableEntityException(
          refusal('INVOICE_IS_CANCELLED', 'The invoice is cancelled.'),
        );
      case 'nothing_owed':
        throw this.nothingOwed();
      case 'cheque_waiting':
        throw new UnprocessableEntityException(
          refusal(
            'DIRECT_PAYMENT_WAITS_FOR_A_CHEQUE',
            'A cheque the bank has not answered covers what is left of this instalment.',
          ),
        );
      case 'repeated':
        throw new ConflictException(
          refusal(
            'DIRECT_PAYMENT_LOOKS_REPEATED',
            'The same payment to the insurer, on the same day, is recorded already.',
          ),
        );
      case 'more_than_left':
        throw new UnprocessableEntityException(
          refusal(
            'DIRECT_PAYMENT_MORE_THAN_LEFT',
            `Only ${formatMoney(written.left)} of this instalment is left to pay.`,
            { المتبقي: formatMoney(written.left) },
          ),
        );
    }
    await this.record(n, 'CREATE', 'DirectPremiumPayment', actor, {
      paidOn: dto.paidOn,
      amount: formatMoney(written.payment.amount),
      proofDocumentId: dto.paperId ?? null,
    });
    await this.collection.catchUp(n.invoice.id, actor);
    return this.get(instalmentId);
  }

  async tellInsurer(
    instalmentId: string,
    dto: NonPaymentNoticeDto,
    actor: AuthenticatedUser,
  ) {
    const n = await this.load(instalmentId);
    const insurerId = insurerOf(n);
    if (insurerId === null) {
      throw new UnprocessableEntityException(
        refusal(
          'INSTALMENT_NAMES_NO_INSURER',
          'This opening balance names no insurer, so there is none to tell.',
        ),
      );
    }
    this.assertOwed(n);
    const toldOn = moneyDay(dto.toldOn);
    if (toldOn.getTime() < n.dueDate.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'NOTICE_BEFORE_THE_DUE_DAY',
          `The instalment is due on ${isoDay(n.dueDate)}; it is unpaid only from that day.`,
          { اليوم: isoDay(n.dueDate) },
        ),
      );
    }
    await this.papers.assertUnfiled([dto.paperId], actor.id);
    await this.repo.recordNotice({
      instalmentId,
      insurerId,
      toldOn,
      paperId: dto.paperId,
      customerId: n.invoice.customerId,
      policyId: n.invoice.policyId,
      recordedByUserId: actor.id,
    });
    await this.record(n, 'CREATE', 'InsurerNonPaymentNotice', actor, {
      toldOn: dto.toldOn,
      insurerId,
      noticeDocumentId: dto.paperId,
    });
    return this.get(instalmentId);
  }

  async carry(
    instalmentId: string,
    dto: CarryUnpaidDto,
    actor: AuthenticatedUser,
    networkAddress: string | null,
  ) {
    const n = await this.load(instalmentId);
    this.assertOwed(n);
    // A balance from the office's old books names no policy, so no ledger of commission could take it off.
    if (dto.way === 'SET_AGAINST_COMMISSION' && n.invoice.policyId === null) {
      throw new UnprocessableEntityException(
        refusal(
          'SET_OFF_NEEDS_A_POLICY',
          'An opening balance names no policy, so no commission stands against it.',
        ),
      );
    }
    const occurredOn = moneyDay(dto.occurredOn);
    const declaration = await this.declarations.ready(
      'unpaid-premium',
      {
        reason: dto.declarationReason,
        acknowledged: dto.declarationAcknowledged,
        networkAddress,
      },
      actor,
    );
    const number = invoiceNumberOf(n.invoice);
    const written = await this.repo.carry({
      instalmentId,
      invoiceId: n.invoice.id,
      way: dto.way,
      occurredOn,
      declared: await this.declarations.row(declaration, actor),
      transactionRef: number
        ? `فاتورة ${number.year}/${number.sequence} · دفعة ${n.sequence}`
        : `رصيد افتتاحي · دفعة ${n.sequence}`,
      recordedByUserId: actor.id,
    });
    if (written === 'already') {
      throw new ConflictException(
        refusal(
          'INSTALMENT_ALREADY_CARRIED',
          'The office carried this instalment already.',
        ),
      );
    }
    if (written === 'nothing_owed') throw this.nothingOwed();
    await this.record(n, 'CREATE', 'UnpaidPremiumCarriedByOffice', actor, {
      way: dto.way,
      occurredOn: dto.occurredOn,
    });
    await this.collection.countCommission(n.invoice.id, actor);
    return this.get(instalmentId);
  }

  async askToClose(
    instalmentId: string,
    dto: RequestDebtClosureDto,
    actor: AuthenticatedUser,
  ) {
    const n = await this.load(instalmentId);
    let written: Awaited<ReturnType<UnpaidPremiumRepository['requestClosure']>>;
    try {
      written = await this.repo.requestClosure({
        instalmentId,
        invoiceId: n.invoice.id,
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
            'DEBT_CLOSURE_ALREADY_ASKED',
            'Closing this debt was asked for already and waits for an answer.',
          ),
        );
      }
      throw err;
    }
    if (written === 'nothing_owed') throw this.nothingOwed();
    if (written === 'cheque_waiting') {
      throw new UnprocessableEntityException(
        refusal(
          'DEBT_HAS_A_CHEQUE_WAITING',
          'A cheque received for this instalment still waits at the bank.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'UncollectedDebtClosure',
      entityId: written.id,
      customerId: n.invoice.customerId,
      afterValue: {
        instalmentId,
        amount: formatMoney(written.amount),
        reason: dto.reason,
      },
    });
    return this.get(instalmentId);
  }

  async decide(
    closureId: string,
    dto: DecideDebtClosureDto,
    actor: AuthenticatedUser,
  ) {
    const row = await this.repo.findClosure(closureId);
    if (!row) throw new NotFoundException('Request not found.');
    if (row.decision !== null) throw alreadyAnswered();
    if (dto.decision === 'REFUSED' && !dto.decisionReason) {
      throw new UnprocessableEntityException(
        refusal(
          'DEBT_REFUSAL_NEEDS_A_REASON',
          'A refusal says why, or whoever asked does not know what to do next.',
        ),
      );
    }
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'UncollectedDebtClosure_maker_checker_distinct',
      makerId: row.requestedByUserId,
      checkerId: actor.id,
      entityId: closureId,
      context: 'UncollectedDebtClosure.decide',
      refusing: dto.decision === 'REFUSED',
      actorUserId: actor.id,
      reason: dto.combinedDutyReason,
    });
    const written = await this.repo.decideClosure({
      id: closureId,
      instalmentId: row.instalmentId,
      invoiceId: row.instalment.invoice.id,
      decision: dto.decision,
      decisionReason: dto.decisionReason ?? null,
      decidedByUserId: actor.id,
      combinedDutyActId,
    });
    if (written === 'already_decided') throw alreadyAnswered();
    if (written === 'debt_changed') {
      throw new ConflictException(
        refusal(
          'DEBT_CHANGED_SINCE_ASKED',
          'Money or a cheque came for this debt after the request. Refuse it, and ask again for what is left.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: dto.decision === 'APPROVED' ? 'APPROVE' : 'UPDATE',
      entityType: 'UncollectedDebtClosure',
      entityId: closureId,
      customerId: row.instalment.invoice.customerId,
      afterValue: {
        decision: dto.decision,
        decisionReason: dto.decisionReason ?? null,
        amount: formatMoney(row.amount),
      },
    });
    await this.collection.countCommission(row.instalment.invoice.id, actor);
    return this.get(row.instalmentId);
  }

  /** The paper of a notice, or the insurer's receipt of a direct payment. */
  async paper(
    instalmentId: string,
    documentId: string,
    actor: AuthenticatedUser,
  ) {
    const n = await this.load(instalmentId);
    const its = [
      ...n.directPayments.map((x) => x.proofDocumentId),
      ...n.nonPaymentNotices.map((x) => x.noticeDocumentId),
    ].includes(documentId);
    return this.papers.openNamed(its ? documentId : null, actor.id);
  }

  private assertOwed(n: UnpaidInstalmentRow): void {
    if (
      n.collectedAt ||
      n.closedUncollectedAt ||
      n.invoice.status === 'CANCELLED'
    ) {
      throw this.nothingOwed();
    }
  }

  private nothingOwed() {
    return new UnprocessableEntityException(
      refusal(
        'INSTALMENT_NOTHING_OWED',
        'The customer owes nothing on this instalment.',
      ),
    );
  }

  private async load(id: string): Promise<UnpaidInstalmentRow> {
    const n = await this.repo.find(id);
    if (!n) throw new NotFoundException('Instalment not found.');
    return n;
  }

  private record(
    n: UnpaidInstalmentRow,
    action: 'CREATE' | 'UPDATE',
    entityType: string,
    actor: AuthenticatedUser,
    afterValue: Record<string, unknown>,
  ) {
    return this.audit.record({
      userId: actor.id,
      action,
      entityType,
      entityId: n.id,
      customerId: n.invoice.customerId,
      afterValue: {
        instalmentId: n.id,
        invoiceId: n.invoice.id,
        ...afterValue,
      },
    });
  }

  private async views(rows: readonly UnpaidInstalmentRow[], today: Date) {
    const names = await this.staff.userNames(
      rows.flatMap((n) => [
        ...n.nonPaymentNotices.map((x) => x.recordedByUserId),
        ...n.debtClosures.flatMap((c) => [
          c.requestedByUserId,
          c.decidedByUserId,
        ]),
        ...n.directPayments.map((x) => x.recordedByUserId),
        n.carriedByOffice?.recordedByUserId,
        ...(n.carriedByOffice?.payments ?? []).flatMap((p) => [
          p.requestedByUserId,
          p.decidedByUserId,
        ]),
      ]),
    );
    const name = (id: string | null) => (id ? (names.get(id) ?? null) : null);
    return rows.map((n) => {
      const insurer =
        n.invoice.policy?.insurer ?? n.invoice.openingBalance?.insurer ?? null;
      const insurerNames = insurer ? resolveInsurerNamePair(insurer) : null;
      const owed = n.closedUncollectedAt === null;
      return {
        instalmentId: n.id,
        invoiceId: n.invoice.id,
        invoiceNumber: invoiceNumberOf(n.invoice),
        isOpeningBalance: n.invoice.policyId === null,
        createdAt: n.invoice.createdAt.toISOString(),
        sequence: n.sequence,
        instalmentCount: n.invoice._count.instalments,
        customerId: n.invoice.customer.id,
        customerName: n.invoice.customer.legalName,
        policyNumber: n.invoice.policy?.policyNumber ?? null,
        insuranceLine: n.invoice.policy?.insuranceLine ?? null,
        insuranceLineAr: n.invoice.policy
          ? insuranceLineNameAr(n.invoice.policy)
          : null,
        insurerId: insurerOf(n),
        insurerName: insurerNames?.name ?? null,
        insurerNameAr: insurerNames?.nameAr ?? null,
        amount: formatMoney(n.amount),
        left: formatMoney(owed ? leftOf(n) : n.amount.minus(n.amount)),
        currency: n.invoice.currency,
        dueDate: isoDay(n.dueDate),
        daysLate:
          owed && n.collectedAt === null
            ? Math.max(0, daysBetween(n.dueDate, today))
            : 0,
        collected: n.collectedAt !== null && n.receipts.length > 0,
        chequesWaiting: n.cheques.map((c) => ({
          id: c.id,
          chequeNumber: c.chequeNumber,
          amount: formatMoney(c.amount),
          dueDate: isoDay(c.dueDate),
          status: c.status,
        })),
        directPayments: n.directPayments.map((x) => ({
          id: x.id,
          amount: formatMoney(x.amount),
          paidOn: isoDay(x.paidOn),
          reference: x.reference,
          paperId: x.proofDocumentId,
          recordedByName: name(x.recordedByUserId),
        })),
        notices: n.nonPaymentNotices.map((x) => ({
          id: x.id,
          toldOn: isoDay(x.toldOn),
          paperId: x.noticeDocumentId,
          recordedByName: name(x.recordedByUserId),
        })),
        carried: n.carriedByOffice && {
          way: n.carriedByOffice.way,
          amount: formatMoney(n.carriedByOffice.amount),
          occurredOn: isoDay(n.carriedByOffice.occurredOn),
          recordedByName: name(n.carriedByOffice.recordedByUserId),
          /** What the office may still pay the insurer of it out of its own money (owner decision 252/8). */
          payable: formatMoney(
            n.carriedByOffice.way === 'OFFICE_DEBT' && insurerOf(n) !== null
              ? payableByOffice(
                  n.invoice.insurerShareRule,
                  n,
                  sumMoney(n.receipts.map((r) => r.amount)),
                ).total
              : '0',
          ),
          paidToInsurer: formatMoney(n.carriedByOffice.paidToInsurer),
          /** The customer paid the insurer himself what the office had paid it: it gives this back. */
          paidTwice: formatMoney(
            paidToInsurerTwice(n.invoice.insurerShareRule, n),
          ),
          payments: n.carriedByOffice.payments.map((p) => ({
            id: p.id,
            amount: formatMoney(p.amount),
            reason: p.reason,
            requestedByUserId: p.requestedByUserId,
            requestedByName: name(p.requestedByUserId),
            requestedAt: p.requestedAt.toISOString(),
            decision: p.decision,
            decisionReason: p.decisionReason,
            decidedByName: name(p.decidedByUserId),
            decidedAt: p.decidedAt?.toISOString() ?? null,
            combinedDutyAct: combinedDutyActView(p.combinedDutyAct),
            paid: p.voucher && {
              voucherId: p.voucher.id,
              voucherNumber: voucherNumberText(p.voucher),
              amount: formatMoney(p.voucher.totalAmount),
              paidOn: isoDay(p.voucher.occurredOn),
              reference: p.voucher.reference,
              cancelledOn: p.voucher.cancelledOn
                ? isoDay(p.voucher.cancelledOn)
                : null,
            },
          })),
        },
        closedUncollectedAt: n.closedUncollectedAt?.toISOString() ?? null,
        closures: n.debtClosures.map((c) => ({
          id: c.id,
          amount: formatMoney(c.amount),
          reason: c.reason,
          requestedByUserId: c.requestedByUserId,
          requestedByName: name(c.requestedByUserId),
          requestedAt: c.requestedAt.toISOString(),
          decision: c.decision,
          decisionReason: c.decisionReason,
          decidedByName: name(c.decidedByUserId),
          decidedAt: c.decidedAt?.toISOString() ?? null,
          combinedDutyAct: combinedDutyActView(c.combinedDutyAct),
        })),
      };
    });
  }
}

function insurerOf(n: UnpaidInstalmentRow): string | null {
  return (
    n.invoice.policy?.insurerId ?? n.invoice.openingBalance?.insurerId ?? null
  );
}

const alreadyAnswered = () =>
  new ConflictException(
    refusal(
      'DEBT_CLOSURE_ALREADY_DECIDED',
      'This request was answered already.',
    ),
  );
