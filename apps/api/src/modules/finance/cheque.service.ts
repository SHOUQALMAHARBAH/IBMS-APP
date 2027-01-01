import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import {
  compareMoney,
  formatMoney,
  MONEY_CURRENCY,
  quantizeMoney,
} from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import {
  ChequeRepository,
  type ChequeRow,
} from '../../repositories/cheque.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import { InsurerRepository } from '../../repositories/insurer.repository';
import { voucherNumberText } from '../../repositories/money-paper';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PaperService } from '../paper/paper.service';
import { addDays } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import {
  CHEQUE_DUE_ALERT,
  chequeDue,
  FIRST_STEP,
  nextStepsOf,
} from './cheque.config';
import { CollectionService } from './collection.service';
import type {
  ChequesQueryDto,
  ChequeStepDto,
  RecordChequeDto,
} from './dto/cheque.dto';
import { invoiceNumberOf } from './finance.config';
import { movedInDinars } from './instalments';
import { paidDirectOf } from './insurer-share';
import {
  OtherCurrencyService,
  otherCurrencyView,
} from './other-currency.service';
import { inDinars } from '../../repositories/other-currency';
import { MoneyDeclarationService } from './money-declaration.service';
import { calendarDay, isoDay, moneyDay } from './money-day';
import { MoneySettingsService } from './money-settings.service';

/** The office's own duration: how many days before its day a cheque is spoken of. */

@Injectable()
export class ChequeService {
  constructor(
    private readonly repo: ChequeRepository,
    private readonly customers: CustomerRepository,
    private readonly insurers: InsurerRepository,
    private readonly collection: CollectionService,
    private readonly settings: MoneySettingsService,
    private readonly declarations: MoneyDeclarationService,
    private readonly durations: SlaPolicyRepository,
    private readonly papers: PaperService,
    private readonly audit: AuditService,
    private readonly currencies: OtherCurrencyService,
  ) {}

  async list(query: ChequesQueryDto) {
    const window = pageWindow(query.page, query.pageSize);
    const today = todayInJordan();
    const soonDays = await this.soonDays();
    const [{ rows, total }, due] = await Promise.all([
      this.repo.list({
        direction: query.direction,
        state: query.state,
        dueBy: addDays(today, soonDays),
        search: query.search,
        skip: window.skip,
        take: window.take,
      }),
      this.repo.dueCounts(today, addDays(today, soonDays)),
    ]);
    return {
      items: rows.map((row) => view(row, today, soonDays)),
      total,
      page: window.page,
      pageSize: window.pageSize,
      /** How early the office asked to be told. Zero: on the day itself. */
      soonDays,
      due: (['INCOMING', 'OUTGOING'] as const).map((direction) => {
        const row = due.find((d) => d.direction === direction);
        return {
          direction,
          overdue: row?.overdue ?? 0,
          today: row?.today ?? 0,
          soon: row?.soon ?? 0,
          later: row?.later ?? 0,
          returned: row?.returned ?? 0,
          waitingAmount: formatMoney(row?.waitingAmount ?? '0'),
        };
      }),
    };
  }

  async get(id: string) {
    return view(await this.load(id), todayInJordan(), await this.soonDays());
  }

  /** What a cheque of this customer may pay, nearest day first. */
  async instalmentsOf(customerId: string) {
    const rows = await this.repo.instalmentsOfCustomer(customerId);
    return rows.map((n) => ({
      instalmentId: n.id,
      sequence: n.sequence,
      instalmentCount: n.invoice._count.instalments,
      invoiceId: n.invoice.id,
      invoiceNumber: invoiceNumberOf(n.invoice),
      isOpeningBalance: n.invoice.openingBalance !== null,
      policyNumber: n.invoice.policy?.policyNumber ?? null,
      dueDate: isoDay(n.dueDate),
      left: formatMoney(n.left),
    }));
  }

  async record(
    dto: RecordChequeDto,
    actor: AuthenticatedUser,
    networkAddress: string | null,
  ) {
    const other = await this.currencies.read(dto);
    const amount = other ? inDinars(other) : quantizeMoney(dto.amount!);
    if (compareMoney(amount, '0') <= 0) {
      throw new UnprocessableEntityException(
        refusal(
          'COLLECTION_AMOUNT_NOT_POSITIVE',
          'amount must be greater than zero.',
        ),
      );
    }
    const dueDate = calendarDay(dto.dueDate);
    const occurredOn = moneyDay(dto.occurredOn);
    if (dto.paperId) await this.papers.assertUnfiled([dto.paperId], actor.id);
    const incoming = dto.direction === 'INCOMING';
    const parties = incoming
      ? await this.payerOf(dto, amount)
      : await this.payeeOf(dto);
    if (incoming) {
      // Today's cheque or one for a later day: two means an office switches off apart.
      await this.settings.assertMeansUsable({
        means:
          dueDate.getTime() > occurredOn.getTime()
            ? 'post_dated_cheque'
            : 'cheque',
        chequeIsRecorded: true,
      });
    }
    // Art. 16/ي/٨ is asked when the cheque is taken, and not a second time when it is collected.
    const declaration = incoming
      ? await this.declarations.forCollecting(
          parties.policyId,
          {
            reason: dto.declarationReason,
            acknowledged: dto.declarationAcknowledged,
            networkAddress,
          },
          actor,
        )
      : null;
    let cheque: Awaited<ReturnType<ChequeRepository['create']>>;
    try {
      cheque = await this.repo.create({
        direction: dto.direction,
        status: FIRST_STEP[dto.direction],
        chequeNumber: dto.chequeNumber,
        bankName: dto.bankName,
        amount,
        other,
        dueDate,
        occurredOn,
        holderName: dto.holderName,
        customerId: parties.customerId,
        insurerId: parties.insurerId,
        partnerId: parties.partnerId,
        instalmentId: incoming ? (dto.instalmentId ?? null) : null,
        paperId: dto.paperId ?? null,
        recordedByUserId: actor.id,
        declared: declaration
          ? await this.declarations.row(declaration, actor)
          : null,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          refusal(
            'CHEQUE_ALREADY_RECORDED',
            'A cheque of this number of this bank is recorded already.',
          ),
        );
      }
      throw err;
    }
    if (cheque === 'covered') throw this.overCovers();
    if (cheque === 'changed') {
      throw new ConflictException(
        refusal(
          'INSTALMENT_CHANGED_MEANWHILE',
          'This instalment was cancelled or paid a moment ago. Open it again.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Cheque',
      entityId: cheque.id,
      customerId: cheque.customerId ?? undefined,
      afterValue: {
        direction: cheque.direction,
        status: cheque.status,
        amount: formatMoney(cheque.amount),
        dueDate: dto.dueDate,
        instalmentId: cheque.instalmentId,
        insurerId: cheque.insurerId,
        partnerId: cheque.partnerId,
      },
    });
    return this.get(cheque.id);
  }

  async step(id: string, dto: ChequeStepDto, actor: AuthenticatedUser) {
    const cheque = await this.load(id);
    if (!nextStepsOf(cheque).includes(dto.to)) {
      throw new ConflictException(
        refusal(
          'CHEQUE_STEP_NOT_OPEN',
          `A cheque that is ${cheque.status} does not become ${dto.to}.`,
        ),
      );
    }
    // ⛔ The bank pays a cheque out of the trust account, so it was written for a payment on a paper.
    // And one that came back had paid something: a payment nobody recorded is voided instead.
    if (
      cheque.voucher === null &&
      (dto.to === 'CASHED' ||
        (dto.to === 'RETURNED' && cheque.direction === 'OUTGOING'))
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CHEQUE_HAS_NO_PAYMENT',
          'Record the payment this cheque was written for first: the transfer, the refund or the claim money.',
        ),
      );
    }
    if (dto.to === 'VOIDED' && cheque.voucher !== null) {
      throw new ConflictException(
        refusal(
          'CHEQUE_PAID_FOR_SOMETHING',
          'A payment is recorded by this cheque, so it is not voided.',
        ),
      );
    }
    const occurredOn = moneyDay(dto.occurredOn);
    const last = cheque.events.at(-1);
    if (last && occurredOn.getTime() < last.occurredOn.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'CHEQUE_STEP_BEFORE_THE_LAST',
          `The last step was on ${isoDay(last.occurredOn)}; this one is not before it.`,
          { اليوم: isoDay(last.occurredOn) },
        ),
      );
    }
    const givesReason = dto.to === 'RETURNED' || dto.to === 'VOIDED';
    if (givesReason && !dto.reason) {
      throw new UnprocessableEntityException(
        dto.to === 'VOIDED'
          ? refusal('CHEQUE_VOID_NEEDS_A_REASON', 'Say why it was voided.')
          : refusal(
              'CHEQUE_RETURN_NEEDS_A_REASON',
              'Say why the bank returned it.',
            ),
      );
    }
    const paid =
      dto.to === 'COLLECTED' && cheque.instalment ? cheque.instalment : null;
    // What the bank collected that day, of a cheque written in another currency.
    const collectedAs =
      paid && cheque.currencyAmount
        ? this.currencies.atRate(cheque.currency, cheque.currencyAmount, dto)
        : null;
    this.currencies.assertDifferenceSeen(
      collectedAs,
      cheque.amount,
      dto.exchangeDifferenceSeen,
    );
    const moved = await this.repo.step({
      id,
      from: cheque.status,
      to: dto.to,
      occurredOn,
      returnReason: dto.reason ?? null,
      byUserId: actor.id,
      receipt: paid
        ? {
            invoiceId: paid.invoice.id,
            instalmentId: paid.id,
            amount: cheque.amount,
            moved:
              cheque.currencyAmount && cheque.exchangeRate
                ? {
                    amount: cheque.currencyAmount,
                    currency: cheque.currency,
                    amountInJod: cheque.amount,
                    exchangeRate: cheque.exchangeRate,
                    rateDate: cheque.rateDate,
                    rateSource: cheque.rateSource,
                  }
                : movedInDinars(cheque.amount),
            collectedAs,
            method:
              cheque.dueDate.getTime() >
              (cheque.events[0]?.occurredOn.getTime() ?? 0)
                ? 'post_dated_cheque'
                : 'cheque',
            reference: cheque.chequeNumber,
            chequeId: cheque.id,
            paymentChannelId: null,
            receivedAt: noonInJordan(occurredOn),
            customerId: paid.invoice.customerId,
            insurerId:
              paid.invoice.policy?.insurerId ??
              paid.invoice.openingBalance?.insurerId ??
              null,
            policyId: paid.invoice.policyId,
            recordedByUserId: actor.id,
          }
        : null,
    });
    if (moved.outcome === 'moved_by_another') {
      throw new ConflictException(
        refusal(
          'CHEQUE_MOVED_MEANWHILE',
          'Somebody else moved this cheque a moment ago.',
        ),
      );
    }
    if (moved.outcome === 'receipt_refused') {
      throw moved.receipt.outcome === 'cancelled'
        ? new UnprocessableEntityException(
            refusal('INVOICE_IS_CANCELLED', 'The invoice is cancelled.'),
          )
        : moved.receipt.outcome === 'paid_direct'
          ? new ConflictException(
              refusal(
                'INSTALMENT_PAID_TO_THE_INSURER',
                'The customer paid this instalment straight to the insurer.',
              ),
            )
          : this.overCovers();
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Cheque',
      entityId: id,
      customerId: cheque.customerId ?? undefined,
      beforeValue: { status: cheque.status },
      afterValue: {
        status: dto.to,
        occurredOn: dto.occurredOn,
        ...(givesReason ? { reason: dto.reason } : {}),
      },
    });
    if (moved.undone) {
      await this.collection.afterUndone(moved.undone, actor);
    }
    if (moved.receipt?.outcome === 'recorded' && paid) {
      await this.collection.afterReceipt(
        paid.invoice,
        paid.id,
        moved.receipt,
        actor,
      );
    }
    return this.get(id);
  }

  async picture(id: string, actor: AuthenticatedUser) {
    const cheque = await this.load(id);
    return this.papers.openNamed(cheque.pictureDocumentId, actor.id);
  }

  /** How early the office is told; on the day itself where it says nothing. */
  async soonDays(): Promise<number> {
    const row = await this.durations.findActiveFor(CHEQUE_DUE_ALERT, null);
    return row?.durationValue ?? 0;
  }

  private async payerOf(dto: RecordChequeDto, amount: Prisma.Decimal) {
    const n = dto.instalmentId
      ? await this.repo.instalmentForCheque(dto.instalmentId)
      : null;
    if (!n) throw new NotFoundException('Instalment not found.');
    if (n.invoice.status === 'CANCELLED') {
      throw new UnprocessableEntityException(
        refusal('INVOICE_IS_CANCELLED', 'The invoice is cancelled.'),
      );
    }
    if (n.invoice.currency !== MONEY_CURRENCY) {
      throw new UnprocessableEntityException(
        refusal(
          'CHEQUE_IS_IN_DINARS',
          'A cheque is recorded in dinars, and this invoice is in another currency.',
        ),
      );
    }
    if (compareMoney(paidDirectOf(n), n.amount) >= 0) {
      throw new ConflictException(
        refusal(
          'INSTALMENT_PAID_TO_THE_INSURER',
          'The customer paid this instalment straight to the insurer.',
        ),
      );
    }
    if (compareMoney(amount, n.left) > 0) throw this.overCovers();
    return {
      customerId: n.invoice.customerId,
      insurerId: null,
      partnerId: null,
      policyId: n.invoice.policyId,
    };
  }

  private async payeeOf(dto: RecordChequeDto) {
    const { insurerId, customerId, partnerId } = dto;
    if (
      [insurerId, customerId, partnerId].filter((x) => x !== undefined)
        .length !== 1
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CHEQUE_NAMES_ONE_PAYEE',
          'A written cheque is for one insurer, one customer or one partner broker.',
        ),
      );
    }
    // His share is the office's own money and is paid in dinars.
    if (partnerId && dto.currency && dto.currency !== MONEY_CURRENCY) {
      throw new UnprocessableEntityException(
        refusal(
          'PARTNER_CHEQUE_IS_IN_DINARS',
          'A cheque to a partner broker is written in dinars.',
        ),
      );
    }
    const found = insurerId
      ? await this.insurers.findById(insurerId)
      : partnerId
        ? await this.repo.partner(partnerId)
        : await this.customers.findById(customerId ?? '');
    if (!found) throw new NotFoundException('Payee not found.');
    return {
      customerId: customerId ?? null,
      insurerId: insurerId ?? null,
      partnerId: partnerId ?? null,
      policyId: null,
    };
  }

  private overCovers() {
    return new UnprocessableEntityException(
      refusal(
        'CHEQUE_MORE_THAN_LEFT',
        'This cheque is more than what is left of the instalment once the others received for it are counted.',
      ),
    );
  }

  private async load(id: string): Promise<ChequeRow> {
    const cheque = await this.repo.find(id);
    if (!cheque) throw new NotFoundException('Cheque not found.');
    return cheque;
  }
}

/** A day with no hour: noon in Jordan, so it is that day wherever it is read. */
export function noonInJordan(day: Date): Date {
  return new Date(
    Math.min(day.getTime() + 9 * 60 * 60 * 1000, new Date().getTime()),
  );
}

function view(row: ChequeRow, today: Date, soonDays: number) {
  const insurer = row.insurer ? resolveInsurerNamePair(row.insurer) : null;
  const invoice = row.instalment?.invoice ?? null;
  const waits = nextStepsOf(row).length > 0 && row.status !== 'RETURNED';
  return {
    id: row.id,
    direction: row.direction,
    status: row.status,
    chequeNumber: row.chequeNumber,
    bankName: row.bankName,
    /** What it stands for in dinars, whatever it is written in. */
    amount: formatMoney(row.amount),
    otherCurrency: otherCurrencyView(row),
    dueDate: isoDay(row.dueDate),
    due: waits ? chequeDue(row.dueDate, today, soonDays) : null,
    holderName: row.holderName,
    hasPicture: row.pictureDocumentId !== null,
    customerId: row.customer?.id ?? null,
    customerName: row.customer?.legalName ?? null,
    insurerName: insurer?.name ?? null,
    insurerNameAr: insurer?.nameAr ?? null,
    partnerName: row.partner?.name ?? null,
    invoiceId: invoice?.id ?? null,
    invoiceNumber: invoice ? invoiceNumberOf(invoice) : null,
    policyNumber: invoice?.policy?.policyNumber ?? null,
    instalmentSequence: row.instalment?.sequence ?? null,
    instalmentCount: invoice?._count.instalments ?? null,
    voucherId: row.voucherId,
    voucherNumber: row.voucher ? voucherNumberText(row.voucher) : null,
    returnReason: row.returnReason,
    recordedByName: row.recordedBy.fullName,
    // The steps of a written cheque that ask whether a payment was recorded by it.
    nextSteps: nextStepsOf(row).filter((to) =>
      to === 'CASHED' || (to === 'RETURNED' && row.direction === 'OUTGOING')
        ? row.voucher !== null
        : to !== 'VOIDED' || row.voucher === null,
    ),
    steps: row.events.map((e) => ({
      status: e.toStatus,
      occurredOn: isoDay(e.occurredOn),
    })),
  };
}
