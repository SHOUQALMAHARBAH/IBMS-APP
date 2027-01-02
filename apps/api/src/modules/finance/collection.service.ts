import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { MoneyMovement } from '@ibms/db';
import type { PaymentChannel } from '@ibms/db';
import type { UndonePaper } from '../../repositories/returned-payment';
import {
  PremiumToOfficeRepository,
  sharesOf,
} from '../../repositories/premium-to-office.repository';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import {
  InvoiceRepository,
  type InstalmentToRemit,
  type PremiumReceiptOutcome,
  type InsurerTransferRefusal,
  type InvoiceWithCycle,
  type MovementParties,
} from '../../repositories/invoice.repository';
import { jordanDayOf, voucherNumberText } from '../../repositories/money-paper';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import type { InsurerTransferDto } from './dto/insurer-transfer.dto';
import { PolicyRepository } from '../../repositories/policy.repository';
import { PaymentChannelRepository } from '../../repositories/payment-channel.repository';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import {
  MoneyDeadlineService,
  NO_DEADLINE,
  type RemittanceDeadline,
} from './money-deadline.service';
import { CommissionAccrualService } from '../commission/commission-accrual.service';
import { MoneyDeclarationService } from './money-declaration.service';
import { MoneySettingsService } from './money-settings.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  compareMoney,
  formatMoney,
  MONEY_CURRENCY,
  sumMoney,
} from '../../common/money.util';
import { parseHistoricalInstant } from '../../common/historical-instant.util';
import type { PremiumToOfficeDto } from './dto/voucher-cancellation.dto';
import type { RecordReceiptDto } from './dto/record-receipt.dto';
import type { RecordRemittanceDto } from './dto/record-remittance.dto';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { refusal } from '../../common/domain-refusal-codes';
import {
  deriveInvoiceListRowView,
  deriveInvoiceView,
  insurerShareView,
  moneyMovementAuditSnapshot,
  receiptAuditSnapshot,
  remittanceAuditSnapshot,
  type InsurerShareView,
  type InvoiceNumberView,
  type InvoiceView,
} from './finance.config';
import { movedMoney, type MovedMoney } from './instalments';
import { OtherCurrencyService } from './other-currency.service';
import {
  goesAsItCame,
  isClosedShort,
  paidDirectOf,
  remittedOf,
} from './insurer-share';
import { owedSince } from '../../repositories/waiting-for-insurer';

/** What one transfer to an insurer wrote. */
export interface InsurerTransferView {
  voucherId: string;
  /** «2026/14» — absent on a repeat, which answers only that it is the same transfer. */
  voucherNumber?: string;
  repeated: boolean;
  totalAmount?: string;
  lines: { invoiceId: string; instalmentId: string; amount: string }[];
}

/** One instalment that waits to go to its insurer. */
export interface InstalmentToRemitView {
  instalmentId: string;
  sequence: number;
  instalmentCount: number;
  invoiceId: string;
  invoiceNumber: InvoiceNumberView | null;
  isOpeningBalance: boolean;
  createdAt: string;
  customerLegalName: string;
  policyNumber: string | null;
  insurerId: string | null;
  insurerName: string | null;
  insurerNameAr: string | null;
  collectedAt: string;
  /** What was collected on it was matched: a transfer may carry it. */
  reconciled: boolean;
  /** Art. 15/ي/١ beside the insurer's agreement, and the earlier of the two. */
  deadline: RemittanceDeadline;
  insurerShare: InsurerShareView;
  /** Something of it went before: what is listed is «باقٍ لشركة التأمين». */
  partlyRemitted: boolean;
}

/** A premium the insurer took off the commission and the customer paid afterwards: the office's own money. */
export interface PremiumForOfficeView {
  instalmentId: string;
  sequence: number;
  instalmentCount: number;
  invoiceId: string;
  invoiceNumber: InvoiceNumberView | null;
  isOpeningBalance: boolean;
  createdAt: string;
  customerLegalName: string;
  policyNumber: string | null;
  insurerName: string | null;
  insurerNameAr: string | null;
  /** The day the insurer took it off the commission. */
  takenOn: string;
  /** The office paid the insurer itself; else the insurer took it off the commission. */
  paidByOffice: boolean;
  amount: string;
  reconciled: boolean;
}

/** What an invoice stands at after its last instalment was collected. */
const COLLECTED_OR_LATER: ReadonlySet<string> = new Set([
  'COLLECTED',
  'RECONCILED',
  'EXCEPTION_RESOLVED',
]);

/** A unique index answered: somebody wrote the same thing at the same moment. */
function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
  );
}

/** The day the insurer's share of it became due: collected whole, closed with a part of it paid, or its last part came. */
function collectedOrClosed(n: InstalmentToRemit): Date {
  return owedSince(n) ?? n.receipts[0].receivedAt;
}

/** One instalment of an invoice as the cycle reads it. */
type Instalment = InvoiceWithCycle['instalments'][number];

/**
 * Process 32 — Collection (backlog Part C #32, Domain D). Money comes in and goes on one INSTALMENT at
 * a time (module 7 item 5), and the invoice follows the last of them:
 *
 *   INVOICED --(every instalment collected)--> COLLECTED --(every one reconciled)--> RECONCILED
 *          --(every one remitted)--> REMITTED
 *
 * So the first of six instalments is collected, reconciled and sent to the insurer while the invoice is
 * still INVOICED: the insurer is owed what was collected, not what is still to come.
 *
 * Every `Invoice` status move goes through `WorkflowTransitionService.transition`. The money is written
 * FIRST, in one `$transaction` with its movement and under the invoice's row lock, and the status
 * follows it; a status move that did not apply is applied by the next act on the invoice.
 *
 * An OVER payment is a 422 pointing at Process 39, never a silent write-off (`money-decimal-jod.md`).
 * Two receipts can never be booked for one payment because `reference` is mandatory and taken once on
 * an instalment.
 *
 * No maker/checker — recording a receipt / remittance is single-actor Finance
 * work (`roles-and-segregation-of-duties.md` lists both as Finance/Collections
 * single-actor duties; the Finance maker/checker pair is refunds / write-offs).
 * Book-wide (`receipt.record` / `remittance.record` are Finance permissions —
 * no per-owner filter, same as #31).
 */
@Injectable()
export class CollectionService {
  private readonly logger = new Logger(CollectionService.name);

  constructor(
    private readonly invoices: InvoiceRepository,
    private readonly policies: PolicyRepository,
    private readonly channels: PaymentChannelRepository,
    private readonly workflow: WorkflowTransitionService,
    private readonly audit: AuditService,
    private readonly settings: MoneySettingsService,
    private readonly declarations: MoneyDeclarationService,
    private readonly deadlines: MoneyDeadlineService,
    private readonly commission: CommissionAccrualService,
    private readonly premiumsToOffice: PremiumToOfficeRepository,
    private readonly currencies: OtherCurrencyService,
  ) {}

  /**
   * MODULE 17 (owner decision 247/2) — what follows once a transfer stands: its insurer is shown it. ⛔ The
   * step reads the paper and computes nothing here; it never fails a transfer that was recorded.
   */
  private afterTransfer: ((organizationId: string) => Promise<void>) | null =
    null;
  whenTransferred(step: (organizationId: string) => Promise<void>): void {
    this.afterTransfer = step;
  }

  /**
   * Process 38 — load an optional payment channel by id. A truly-unknown id is
   * a 404 whether the caller is creating or replaying an existing receipt /
   * remittance. Owner / status / currency / method checks are
   * `assert*ChannelUsable` — run **only on the create path**, AFTER the
   * write-once resume check, so an idempotent retry after the channel was later
   * disabled still resumes rather than 422-ing (the #31 "resume check before
   * the input-bound checks" ordering; same as #28 `recordSettlement`).
   */
  private async loadChannel(
    paymentChannelId: string | undefined,
  ): Promise<PaymentChannel | null> {
    if (!paymentChannelId) return null;
    const channel = await this.channels.findById(paymentChannelId);
    if (!channel) {
      throw new NotFoundException(
        `Payment channel ${paymentChannelId} not found.`,
      );
    }
    return channel;
  }

  /** The `Receipt.method` a supplied channel implies (its `channelType`), or
   * the caller's free `method` when no channel was supplied. Pure. */
  private receiptMethodFor(
    channel: PaymentChannel | null,
    callerMethod: string | null,
  ): string | null {
    return channel ? channel.channelType : callerMethod;
  }

  /** Process 38 — a supplied channel must be `active`, owned by the invoice's
   * customer, in the currency that was paid, and not contradict an explicit caller
   * `method`. Called only when a NEW receipt is about to be written. */
  private assertReceiptChannelUsable(
    channel: PaymentChannel,
    invoice: InvoiceWithCycle,
    paidIn: string,
    callerMethod: string | null,
  ): void {
    if (
      channel.ownerType !== 'customer' ||
      channel.customerId !== invoice.customerId
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CHANNEL_NOT_THIS_CUSTOMERS',
          `Payment channel ${channel.id} does not belong to this invoice's customer.`,
        ),
      );
    }
    if (channel.status !== 'active') {
      throw new UnprocessableEntityException(
        refusal(
          'CHANNEL_IS_DISABLED',
          `Payment channel ${channel.id} is disabled.`,
        ),
      );
    }
    if (channel.currency !== paidIn) {
      throw new UnprocessableEntityException(
        refusal(
          'CHANNEL_SIDE_DOES_NOT_MATCH_INVOICE',
          `Payment channel ${channel.id} is a ${channel.currency} channel; this payment is in ${paidIn}.`,
        ),
      );
    }
    if (callerMethod !== null && callerMethod !== channel.channelType) {
      throw new UnprocessableEntityException(
        refusal(
          'CHANNEL_DERIVES_THE_METHOD',
          `method "${callerMethod}" conflicts with payment channel ${channel.id} (${channel.channelType}) — omit method, it is derived from the channel.`,
        ),
      );
    }
  }

  /** Process 38 — a supplied remittance channel must be `active`, owned by the
   * policy's insurer, and in the invoice currency. Create path only. */
  private assertRemittanceChannelUsable(
    channel: PaymentChannel,
    insurerId: string,
    currency: string,
  ): void {
    if (channel.ownerType !== 'insurer' || channel.insurerId !== insurerId) {
      throw new UnprocessableEntityException(
        refusal(
          'CHANNEL_NOT_THIS_INSURERS',
          `Payment channel ${channel.id} does not belong to this policy's insurer.`,
        ),
      );
    }
    if (channel.status !== 'active') {
      throw new UnprocessableEntityException(
        refusal(
          'CHANNEL_IS_DISABLED',
          `Payment channel ${channel.id} is disabled.`,
        ),
      );
    }
    if (channel.currency !== currency) {
      throw new UnprocessableEntityException(
        refusal(
          'CHANNEL_SIDE_DOES_NOT_MATCH_INVOICE',
          `Payment channel ${channel.id} is a ${channel.currency} channel; this invoice is ${currency}.`,
        ),
      );
    }
  }

  /**
   * Module 7 item 5 — which instalment an act is about. An invoice with one needs no choice; with
   * several the caller names it, because guessing «the next one» would let a pressed-twice button take
   * the next instalment for the same payment.
   */
  private instalmentFor(
    invoice: InvoiceWithCycle,
    instalmentId: string | undefined,
  ): Instalment {
    const chosen = instalmentId
      ? invoice.instalments.find((n) => n.id === instalmentId)
      : invoice.instalments.length === 1
        ? invoice.instalments[0]
        : undefined;
    if (!chosen) {
      throw new UnprocessableEntityException(
        instalmentId
          ? refusal(
              'INSTALMENT_NOT_ON_THIS_INVOICE',
              `Instalment ${instalmentId} is not on invoice ${invoice.id}.`,
            )
          : refusal(
              'INSTALMENT_NEEDED',
              `Invoice ${invoice.id} is paid in ${invoice.instalments.length} instalments — say which one.`,
            ),
      );
    }
    return chosen;
  }

  private collectedOn(
    invoice: InvoiceWithCycle,
    instalment: Instalment,
  ): Prisma.Decimal {
    return sumMoney(
      invoice.receipts
        .filter((r) => r.instalmentId === instalment.id)
        .map((r) => r.amount),
    );
  }

  /** What moved, checked against the invoice: a dinar invoice takes any currency the installation
   * offers, at that day's rate; an invoice in another currency is paid in its own. */
  private async movedOn(
    invoice: InvoiceWithCycle,
    dto: RecordReceiptDto,
  ): Promise<{ moved: MovedMoney; credited: Prisma.Decimal }> {
    const currency = dto.currency ?? invoice.currency;
    const moved = movedMoney({
      amount: dto.amount,
      currency,
      exchangeRate: dto.exchangeRate,
      rateDate: dto.rateDate ? this.rateDay(dto.rateDate) : undefined,
      rateSource: dto.rateSource,
    });
    if (currency === invoice.currency) return { moved, credited: moved.amount };
    if (invoice.currency !== MONEY_CURRENCY) {
      throw new UnprocessableEntityException(
        refusal(
          'PAYMENT_IN_THE_INVOICE_CURRENCY',
          `Invoice ${invoice.id} is in ${invoice.currency}; it is paid in ${invoice.currency}.`,
        ),
      );
    }
    if (!(await this.invoices.currencyIsOffered(currency))) {
      throw new UnprocessableEntityException(
        refusal(
          'PAYMENT_CURRENCY_NOT_OFFERED',
          `${currency} is not on the list of currencies.`,
        ),
      );
    }
    return { moved, credited: moved.amountInJod };
  }

  private rateDay(day: string): Date {
    const parsed = new Date(`${day}T00:00:00.000Z`);
    // The office's own day, so a rate taken just after midnight in Jordan is not «tomorrow».
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.getTime() > todayInJordan().getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'RATE_DAY_NOT_VALID',
          `rateDate ${day} is not a day that has come.`,
        ),
      );
    }
    return parsed;
  }

  // --- 1. Collection ------------------------------------------------------

  async recordReceipt(
    invoiceId: string,
    dto: RecordReceiptDto,
    actor: AuthenticatedUser,
    networkAddress: string | null = null,
  ): Promise<InvoiceView> {
    const invoice = await this.loadInvoice(invoiceId);
    const instalment = this.instalmentFor(invoice, dto.instalmentId);
    const { moved, credited } = await this.movedOn(invoice, dto);
    // Load-only (404 on an unknown id) — the usability checks come after the
    // idempotent resume, so a retry after the channel was disabled still resumes.
    const channel = await this.loadChannel(dto.paymentChannelId);
    const paymentChannelId = channel?.id ?? null;
    const method = this.receiptMethodFor(channel, dto.method ?? null);
    const reference = dto.reference ?? null;
    const receivedAt = dto.receivedAt
      ? parseHistoricalInstant(dto.receivedAt, 'receivedAt')
      : new Date();

    // Idempotent retry: the payment's `reference` is the key, once on an instalment. Cash has none, and
    // there the write asks about the same amount on the same day (`looks_repeated`).
    const landedAs = (now: InvoiceWithCycle): 'same' | 'other' | null => {
      if (reference === null) return null;
      const already = now.receipts.find(
        (r) =>
          r.instalmentId === instalment.id &&
          r.reference === reference &&
          !r.cancelledAt,
      );
      if (!already) return null;
      return compareMoney(already.amount, credited) === 0 &&
        (already.moneyMovement?.currency ?? now.currency) === moved.currency &&
        (already.method ?? null) === method &&
        (already.paymentChannelId ?? null) === paymentChannelId
        ? 'same'
        : 'other';
    };
    const already = landedAs(invoice);
    if (already === 'same') return deriveInvoiceView(invoice);
    if (already === 'other') throw this.referenceTaken(invoiceId, reference);

    if (invoice.status === 'CANCELLED') throw this.isCancelled(invoiceId);
    const direct = paidDirectOf(instalment);
    if (compareMoney(direct, instalment.amount) >= 0) throw this.paidDirect();
    if (invoice.status !== 'INVOICED' && invoice.status !== 'COLLECTED') {
      throw new UnprocessableEntityException(
        refusal(
          'COLLECTION_NEEDS_AN_INVOICED_INVOICE',
          `Invoice ${invoiceId} is ${invoice.status}; a collection receipt is recorded while it is INVOICED.`,
        ),
      );
    }

    // With what he paid the insurer himself: the office collects the rest alone.
    const collectedSoFar = sumMoney([
      this.collectedOn(invoice, instalment),
      direct,
    ]);
    if (compareMoney(collectedSoFar, instalment.amount) >= 0) {
      throw new UnprocessableEntityException(
        refusal(
          'INVOICE_ALREADY_COLLECTED_IN_FULL',
          `Instalment ${instalment.sequence} of invoice ${invoiceId} is already collected in full (${formatMoney(
            collectedSoFar,
          )} of ${formatMoney(instalment.amount)}). An over payment is a variance — record it through Process 39, not here.`,
        ),
      );
    }

    if (compareMoney(credited, '0') <= 0) {
      throw new UnprocessableEntityException(
        refusal(
          'COLLECTION_AMOUNT_NOT_POSITIVE',
          `amount (${formatMoney(moved.amount)}) must be greater than zero.`,
        ),
      );
    }

    // A NEW receipt — the means is one this office uses, with what it asks for, and the supplied
    // channel must be usable now.
    if (method === null) {
      throw new UnprocessableEntityException(
        refusal('PAYMENT_MEANS_NEEDED', 'Say how it was paid.'),
      );
    }
    await this.settings.assertMeansUsable({
      means: method,
      reference,
      meansParty: dto.meansParty,
    });
    if (channel) {
      this.assertReceiptChannelUsable(
        channel,
        invoice,
        moved.currency,
        dto.method ?? null,
      );
    }

    // Art. 16/ي/٨ — one of the eleven kinds goes on only with its declaration.
    const declaration = await this.declarations.forCollecting(
      invoice.policyId,
      {
        reason: dto.declarationReason,
        acknowledged: dto.declarationAcknowledged,
        networkAddress,
      },
      actor,
    );

    // The write re-derives the instalment's running total, and looks for the reference again, under a
    // row lock on the parent Invoice; the checks above are friendly early answers, not the gate.
    const written = await this.invoices.recordReceipt({
      invoiceId: invoice.id,
      instalmentId: instalment.id,
      ...(await this.partiesOf(invoice, actor)),
      amount: credited,
      moved,
      method,
      meansParty: dto.meansParty ?? null,
      reference,
      anotherPayment: dto.anotherPayment,
      paymentChannelId,
      receivedAt,
      declared: declaration
        ? await this.declarations.row(declaration, actor)
        : null,
    });

    switch (written.outcome) {
      case 'cancelled':
        throw this.isCancelled(invoiceId);
      case 'paid_direct':
        throw this.paidDirect();
      case 'cheque_waiting':
        throw new ConflictException(
          refusal(
            'INSTALMENT_WAITS_FOR_A_CHEQUE',
            'A cheque in hand covers this instalment. Record it as returned first, or wait for the bank to collect it.',
          ),
        );
      case 'looks_repeated':
        throw new ConflictException(
          refusal(
            'RECEIPT_LOOKS_REPEATED',
            'The same amount was received on this instalment on the same day. Say it is another payment, or leave it.',
          ),
        );
      case 'reference_taken': {
        const now = await this.loadInvoice(invoice.id);
        if (landedAs(now) === 'same') return deriveInvoiceView(now);
        throw this.referenceTaken(invoiceId, reference);
      }
      case 'exceeds_instalment':
        throw new UnprocessableEntityException(
          refusal(
            'COLLECTION_WOULD_OVERPAY',
            `amount (${formatMoney(credited)}) would take instalment ${instalment.sequence} above its ${formatMoney(
              written.instalmentAmount,
            )} (${formatMoney(written.collectedBefore)} already collected). An over payment is a variance — record it through Process 39, not here.`,
          ),
        );
      case 'recorded':
        break;
    }

    await this.afterReceipt(invoice, instalment.id, written, actor);
    return deriveInvoiceView(await this.loadInvoice(invoiceId));
  }

  /** What follows a receipt that was written, here or by a cheque the bank collected: its two audit rows,
   * and the invoice moved on by the one that completes the last instalment. */
  async afterReceipt(
    invoice: { id: string; customerId: string; status: string },
    instalmentId: string,
    written: Extract<PremiumReceiptOutcome, { outcome: 'recorded' }>,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const { receipt, movement } = written;
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Receipt',
      entityId: receipt.id,
      afterValue: receiptAuditSnapshot({
        receiptId: receipt.id,
        invoiceId: invoice.id,
        instalmentId,
        customerId: invoice.customerId,
        amount: receipt.amount,
        method: receipt.method,
        paymentChannelId: receipt.paymentChannelId,
        receivedAt: receipt.receivedAt,
      }),
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'MoneyMovement',
      entityId: movement.id,
      afterValue: moneyMovementAuditSnapshot(movement),
    });
    if (written.allCollected && invoice.status === 'INVOICED') {
      await this.follow(invoice.id, 'COLLECTED', actor);
    }
    await this.countCommission(invoice.id, actor);
  }

  /** What was paid of a premium is what the insurer's commission is owed on (module 9 item 4). */
  async countCommission(
    invoiceId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.commission.bringQuietly(
      await this.invoices.policyIdOf(invoiceId),
      actor.id,
    );
  }

  /** The same, where only the invoice's id is in hand. */
  async afterReceiptOn(
    invoiceId: string,
    instalmentId: string,
    written: Extract<PremiumReceiptOutcome, { outcome: 'recorded' }>,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.afterReceipt(
      await this.loadInvoice(invoiceId),
      instalmentId,
      written,
      actor,
    );
  }

  /** The invoice after an instalment was settled without the office's money: it follows as far as its
   * instalments go. Each step is asked for on what the rows say now. */
  async catchUp(invoiceId: string, actor: AuthenticatedUser): Promise<void> {
    const steps = [
      ['INVOICED', 'COLLECTED', 'collectedAt'],
      ['COLLECTED', 'RECONCILED', 'reconciledAt'],
      ['RECONCILED', 'REMITTED', 'remittedAt'],
    ] as const;
    for (const [from, to, stamp] of steps) {
      const invoice = await this.loadInvoice(invoiceId);
      if (
        invoice.status === from &&
        invoice.instalments.every((n) => n[stamp] !== null)
      ) {
        await this.follow(invoiceId, to, actor);
      }
    }
    await this.countCommission(invoiceId, actor);
  }

  /** A cheque of the office came back, or a paper was cancelled: the money moved in that act's own
   * transaction, and what follows is its audit rows and the invoice, which owes again what it settled. */
  async afterUndone(
    undone: UndonePaper,
    actor: AuthenticatedUser,
  ): Promise<void> {
    for (const movement of undone.movements) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'MoneyMovement',
        entityId: movement.id,
        customerId: movement.customerId ?? undefined,
        afterValue: moneyMovementAuditSnapshot(movement),
      });
    }
    for (const invoiceId of undone.invoiceIds) {
      const invoice = await this.loadInvoice(invoiceId);
      if (invoice.status === 'REMITTED') {
        if (invoice.instalments.some((n) => n.remittedAt === null)) {
          await this.follow(invoiceId, 'RECONCILED', actor);
        }
      } else if (
        COLLECTED_OR_LATER.has(invoice.status) &&
        invoice.instalments.some((n) => n.collectedAt === null)
      ) {
        await this.follow(invoiceId, 'INVOICED', actor);
      }
      await this.countCommission(invoiceId, actor);
    }
    // The insurer that was shown the transfer is told that its cheque came back.
    if (undone.invoiceIds.length > 0) {
      await this.afterTransfer?.(actor.organizationId);
    }
  }

  /** The office paid a carried premium itself (owner decision 252/8): its audit rows, and its insurer is shown it
   * as any transfer. ⛔ The customer owes it still, so the invoice stands where it stood. */
  async afterPaidByOffice(
    movement: MoneyMovement,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'MoneyMovement',
      entityId: movement.id,
      customerId: movement.customerId ?? undefined,
      afterValue: moneyMovementAuditSnapshot(movement),
    });
    await this.afterTransfer?.(actor.organizationId);
  }

  /** The premiums the insurer took off the commission and the customer paid afterwards (decision 250). */
  async premiumsForOffice(): Promise<PremiumForOfficeView[]> {
    return (await this.premiumsToOffice.waiting()).map((n) => {
      const row = deriveInvoiceListRowView(n.invoice);
      return {
        instalmentId: n.id,
        sequence: n.sequence,
        instalmentCount: n.invoice.instalments.length,
        invoiceId: n.invoiceId,
        invoiceNumber: row.invoiceNumber,
        isOpeningBalance: row.openingBalance !== null,
        createdAt: row.createdAt,
        customerLegalName: row.customerLegalName,
        policyNumber: row.policyNumber,
        insurerName: row.insurerName,
        insurerNameAr: row.insurerNameAr,
        takenOn: n.carriedByOffice!.occurredOn.toISOString().slice(0, 10),
        /** True where the office paid the insurer itself; else the insurer took it off the commission. */
        paidByOffice: n.carriedByOffice!.way === 'OFFICE_DEBT',
        amount: formatMoney(sharesOf(n).owed),
        reconciled: n.reconciledAt !== null || goesAsItCame(n),
      };
    });
  }

  /** One act moves it from the trust account to the office's own money, on its own numbered paper. */
  async takeToOffice(
    instalmentId: string,
    dto: PremiumToOfficeDto,
    actor: AuthenticatedUser,
  ) {
    const occurredOn = new Date(`${dto.occurredOn}T00:00:00.000Z`);
    if (
      Number.isNaN(occurredOn.getTime()) ||
      occurredOn.getTime() > todayInJordan().getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'PREMIUM_TO_OFFICE_DAY_NOT_COME',
          `${dto.occurredOn} is not a day that has come.`,
        ),
      );
    }
    const written = await this.premiumsToOffice.take({
      instalmentId,
      occurredOn,
      means: 'bank_transfer',
      reference: dto.reference,
      recordedByUserId: actor.id,
    });
    switch (written.outcome) {
      case 'unknown':
        throw new NotFoundException('Instalment not found.');
      case 'nothing':
        throw new ConflictException(
          refusal(
            'PREMIUM_TO_OFFICE_NOTHING_LEFT',
            "Nothing of this instalment is the office's own in the trust account.",
          ),
        );
      case 'not_matched':
        throw new UnprocessableEntityException(
          refusal(
            'PREMIUM_TO_OFFICE_NEEDS_MATCHING',
            'The instalment is not collected in full and matched yet.',
          ),
        );
      case 'before_it_came_in':
        throw new UnprocessableEntityException(
          refusal(
            'PREMIUM_TO_OFFICE_BEFORE_IT_CAME_IN',
            `The customer paid after ${dto.occurredOn}.`,
          ),
        );
      case 'recorded':
        break;
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'MoneyMovement',
      entityId: written.movement.id,
      customerId: written.movement.customerId ?? undefined,
      afterValue: moneyMovementAuditSnapshot(written.movement),
    });
    await this.catchUp(written.invoiceId, actor);
    return {
      voucherId: written.voucher.id,
      voucherNumber: voucherNumberText(written.voucher),
      amount: formatMoney(written.voucher.totalAmount),
      invoiceId: written.invoiceId,
    };
  }

  // --- 2. Reconciliation --------------------------------------------------

  async reconcile(
    invoiceId: string,
    dto: { instalmentId?: string },
    actor: AuthenticatedUser,
  ): Promise<InvoiceView> {
    let invoice = await this.loadInvoice(invoiceId);
    const instalment = this.instalmentFor(invoice, dto.instalmentId);

    // SELF-HEAL. The money is written first and the status follows; if the move did not apply then, the
    // invoice is moved here, on the one safe condition — every instalment is collected in full. Without
    // this a fully paid invoice whose INVOICED -> COLLECTED move threw could never go on.
    if (
      invoice.status === 'INVOICED' &&
      invoice.instalments.every((n) => n.collectedAt !== null)
    ) {
      this.logger.warn(
        `Invoice ${invoiceId}: every instalment is collected and it is still INVOICED — applying the move that did not commit with the last receipt.`,
      );
      await this.follow(invoiceId, 'COLLECTED', actor);
      invoice = await this.loadInvoice(invoiceId);
    }

    if (invoice.status === 'RECONCILED' || invoice.status === 'REMITTED') {
      return deriveInvoiceView(invoice); // idempotent
    }
    if (invoice.status === 'CANCELLED') throw this.isCancelled(invoiceId);

    if (instalment.reconciledAt === null) {
      if (
        instalment.collectedAt === null ||
        (invoice.status !== 'INVOICED' && invoice.status !== 'COLLECTED')
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'RECONCILE_NEEDS_A_COLLECTED_INVOICE',
            `Invoice ${invoiceId} is ${invoice.status}, instalment ${instalment.sequence}: reconciliation follows a recorded collection.`,
          ),
        );
      }
      // Re-derive the collected total from the live receipt rows (never a stored
      // snapshot — the #16 "re-check the gate at the decision point" rule).
      const collected = sumMoney([
        this.collectedOn(invoice, instalment),
        paidDirectOf(instalment),
      ]);
      if (compareMoney(collected, instalment.amount) !== 0) {
        throw new UnprocessableEntityException(
          refusal(
            'COLLECTED_DOES_NOT_RECONCILE',
            `Collected ${formatMoney(collected)} does not reconcile to the ${formatMoney(
              instalment.amount,
            )} of instalment ${instalment.sequence} — raise the variance through Process 39, never write it off here.`,
          ),
        );
      }
    }

    const at = new Date();
    const done = await this.invoices.reconcileInstalment({
      invoiceId,
      instalmentId: instalment.id,
      at,
    });
    if (done.changed) {
      await this.safeAudit({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'InvoiceInstalment',
        entityId: instalment.id,
        afterValue: {
          invoiceId,
          instalmentId: instalment.id,
          sequence: instalment.sequence,
          amount: formatMoney(instalment.amount),
          reconciledAt: at.toISOString(),
        },
      });
    }
    if (done.allReconciled && invoice.status === 'COLLECTED') {
      await this.follow(invoiceId, 'RECONCILED', actor);
    }
    return deriveInvoiceView(await this.loadInvoice(invoiceId));
  }

  // --- 3. Remittance ------------------------------------------------------

  /**
   * One instalment of one invoice goes to its insurer: the one-instalment form of
   * `transferToInsurer`, kept on the invoice's own route.
   */
  async recordRemittance(
    invoiceId: string,
    dto: RecordRemittanceDto,
    actor: AuthenticatedUser,
  ): Promise<InvoiceView> {
    const invoice = await this.loadInvoice(invoiceId);
    const instalment = this.instalmentFor(invoice, dto.instalmentId);
    if (invoice.policyId == null && !invoice.openingBalance?.insurerId) {
      throw new UnprocessableEntityException(
        refusal(
          'INVOICE_HAS_NO_POLICY_TO_REMIT',
          `Invoice ${invoiceId} names neither a policy nor a company — there is no insurer to remit to.`,
        ),
      );
    }
    await this.transferToInsurer(
      {
        instalmentIds: [instalment.id],
        transferredOn: dto.transferredOn,
        reference: dto.reference,
        means: dto.means,
        paymentChannelId: dto.paymentChannelId,
        currency: dto.currency,
        currencyAmount: dto.currencyAmount,
        exchangeRate: dto.exchangeRate,
        rateDate: dto.rateDate,
        rateSource: dto.rateSource,
        exchangeDifferenceSeen: dto.exchangeDifferenceSeen,
      },
      actor,
    );
    return this.afterRemittance(await this.loadInvoice(invoiceId), actor);
  }

  /**
   * 🔴 MODULE 8 — ONE TRANSFER TO AN INSURER (owner decision 241, points 1 and 3; part 3 item 8).
   *
   * What goes is what is LEFT of the insurer's share of each instalment named: its premium, its tax
   * and its fees, to the fils — derived here, never typed. The transfer keeps the REAL day the money
   * left and its reference: a day still to come is refused, and so is one before an instalment was
   * collected. The seven working days of art. 15/ي/١ are measured by that day.
   *
   * The reference is the transfer's own, once for an insurer: the same transfer sent again changes
   * nothing, and the same reference on other instalments is refused.
   */
  async transferToInsurer(
    dto: InsurerTransferDto,
    actor: AuthenticatedUser,
  ): Promise<InsurerTransferView> {
    const transferredOn = dayFromIso(dto.transferredOn);
    if (Number.isNaN(transferredOn.getTime())) {
      throw new UnprocessableEntityException(
        refusal('DATE_IS_NOT_A_DAY', 'transferredOn is not a valid date'),
      );
    }
    // The office's own day: a transfer made just after midnight in Jordan is not «tomorrow».
    if (transferredOn.getTime() > todayInJordan().getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'REMITTANCE_DAY_STILL_TO_COME',
          `transferredOn ${dto.transferredOn} is a day still to come — a transfer is recorded once it has been made.`,
        ),
      );
    }
    const instalmentIds = [...new Set(dto.instalmentIds)];
    // Load-only (404 on an unknown id); usable-now is asked only for a NEW transfer, below.
    const channel = await this.loadChannel(dto.paymentChannelId);
    const means = dto.means ?? channel?.channelType ?? null;
    if (means !== null) {
      await this.settings.assertMeansUsable({
        means,
        reference: dto.reference,
        outgoing: true,
      });
    }

    const other = await this.currencies.read(dto);
    const write = () =>
      this.invoices.recordInsurerTransfer({
        other,
        assertDifferenceSeen: (settles) =>
          this.currencies.assertDifferenceSeen(
            other,
            settles,
            dto.exchangeDifferenceSeen,
          ),
        instalmentIds,
        transferredOn,
        reference: dto.reference,
        means,
        paymentChannelId: channel?.id ?? null,
        recordedByUserId: actor.id,
        assertChannelUsable: channel
          ? (insurerId) =>
              this.assertRemittanceChannelUsable(
                channel,
                insurerId,
                other?.currency ?? MONEY_CURRENCY,
              )
          : undefined,
      });
    let written: Awaited<ReturnType<typeof write>>;
    try {
      written = await write();
    } catch (err) {
      // Two presses of the same transfer at the same moment: the second finds the first.
      if (!isUniqueViolation(err)) throw err;
      written = await write();
    }

    switch (written.outcome) {
      case 'cheque_not_written':
        throw new UnprocessableEntityException(
          refusal(
            'OUTGOING_CHEQUE_NOT_WRITTEN',
            `No cheque of ${formatMoney(written.amount)} with this number was written to this insurer.`,
            { المبلغ: formatMoney(written.amount) },
          ),
        );
      case 'unknown_instalment':
        throw new UnprocessableEntityException(
          refusal(
            'TRANSFER_NAMES_AN_UNKNOWN_INSTALMENT',
            'One of the instalments named is not one of this office.',
          ),
        );
      case 'reference_taken':
        throw new ConflictException(
          refusal(
            'REMITTANCE_REFERENCE_TAKEN',
            `A transfer to this insurer with reference "${dto.reference}" is already recorded, for other instalments. A transfer is recorded once.`,
          ),
        );
      case 'same_transfer':
        await this.afterTransfer?.(actor.organizationId);
        return { voucherId: written.voucherId, repeated: true, lines: [] };
      case 'refused':
        throw this.transferRefused(written, dto.transferredOn);
      case 'recorded':
        break;
    }

    for (const line of written.lines) {
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'Remittance',
        entityId: line.remittance.id,
        customerId: line.customerId,
        afterValue: remittanceAuditSnapshot({
          remittanceId: line.remittance.id,
          receiptId: line.remittance.receiptId,
          invoiceId: line.invoiceId,
          instalmentId: line.instalmentId,
          insurerId: written.insurerId,
          amount: line.remittance.amount,
          premiumPart: line.remittance.premiumPart,
          taxPart: line.remittance.taxPart,
          feesPart: line.remittance.feesPart,
          voucherId: written.voucher.id,
          paymentChannelId: line.remittance.paymentChannelId,
          remittedAt: line.remittance.remittedAt,
        }),
      });
      await this.safeAudit({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'MoneyMovement',
        entityId: line.movement.id,
        customerId: line.customerId,
        afterValue: moneyMovementAuditSnapshot(line.movement),
      });
    }
    for (const [invoiceId, all] of Object.entries(written.allRemitted)) {
      if (!all) continue;
      const invoice = await this.loadInvoice(invoiceId);
      await this.afterRemittance(invoice, actor);
    }
    await this.afterTransfer?.(actor.organizationId);
    return {
      voucherId: written.voucher.id,
      voucherNumber: voucherNumberText(written.voucher),
      repeated: false,
      totalAmount: formatMoney(written.voucher.totalAmount),
      lines: written.lines.map((line) => ({
        invoiceId: line.invoiceId,
        instalmentId: line.instalmentId,
        amount: formatMoney(line.remittance.amount),
      })),
    };
  }

  private transferRefused(
    r: { why: InsurerTransferRefusal; invoiceId: string; sequence: number },
    day: string,
  ): Error {
    const at = `Invoice ${r.invoiceId}, instalment ${r.sequence}`;
    switch (r.why) {
      case 'cancelled':
        return this.isCancelled(r.invoiceId);
      case 'no_insurer':
        return new UnprocessableEntityException(
          refusal(
            'INVOICE_HAS_NO_POLICY_TO_REMIT',
            `${at}: it names neither a policy nor a company — there is no insurer to remit to.`,
          ),
        );
      case 'another_insurer':
        return new UnprocessableEntityException(
          refusal(
            'TRANSFER_IS_TO_ONE_INSURER',
            `${at} belongs to another insurer. One transfer goes to one insurer.`,
          ),
        );
      case 'another_type_of_insurance':
        return new UnprocessableEntityException(
          refusal(
            'TRANSFER_IS_OF_ONE_TYPE_OF_INSURANCE',
            `${at} is of the other type of insurance. Life and general insurance have their own payment papers.`,
          ),
        );
      case 'foreign_currency':
        return new UnprocessableEntityException(
          refusal(
            'FOREIGN_PAYMENT_NEEDS_ITS_RATE',
            `${at} is not in dinars; what goes to the insurer is recorded in dinars today.`,
          ),
        );
      case 'already_sent':
        return new ConflictException(
          refusal(
            'REMITTANCE_ALREADY_SENT',
            `${at}: all of the insurer's share of it has gone already.`,
          ),
        );
      case 'taken_off_the_commission':
        return new ConflictException(
          refusal(
            'REMITTANCE_TAKEN_OFF_THE_COMMISSION',
            `${at}: the insurer took this premium off what it owes the office. What the customer paid is the office's own.`,
          ),
        );
      case 'no_receipt':
        return new UnprocessableEntityException(
          refusal(
            'REMITTANCE_NEEDS_A_COLLECTION',
            `${at} has no recorded collection — collect and reconcile it before remitting.`,
          ),
        );
      case 'went_to_the_office':
        return new UnprocessableEntityException(
          refusal(
            'REMITTANCE_MONEY_WENT_TO_THE_OFFICE',
            `${at}: what the customer paid was taken to the office's own money, so the insurer is paid out of that.`,
          ),
        );
      case 'not_collected_in_full':
        return new UnprocessableEntityException(
          refusal(
            'REMITTANCE_NEEDS_THE_WHOLE_COLLECTION',
            `${at}: what was received does not cover it yet.`,
          ),
        );
      case 'has_an_open_difference':
        return new UnprocessableEntityException(
          refusal(
            'REMITTANCE_WAITS_FOR_THE_DIFFERENCE',
            `${at}: a difference with the insurer's statement is still open.`,
          ),
        );
      case 'not_reconciled':
        return new UnprocessableEntityException(
          refusal(
            'REMITTANCE_NEEDS_RECONCILIATION',
            `${at}: a remittance follows reconciliation.`,
          ),
        );
      case 'before_its_collection':
        return new UnprocessableEntityException(
          refusal(
            'REMITTANCE_BEFORE_ITS_COLLECTION',
            `${at} was collected after ${day}. The money cannot have gone to the insurer before it came in.`,
          ),
        );
    }
  }

  /** What a transfer may carry, for the screen: collected, matched, and still owing the insurer. */
  async instalmentsToRemit(
    insurerId?: string,
  ): Promise<InstalmentToRemitView[]> {
    const rows = await this.invoices.findInstalmentsToRemit({ insurerId });
    const deadlines = await this.deadlines.remittanceDeadlines(
      rows.map((n) => ({
        id: n.id,
        collectedOn: jordanDayOf(collectedOrClosed(n)),
        insurerId:
          n.invoice.policy?.insurer.id ??
          n.invoice.openingBalance?.insurer?.id ??
          null,
      })),
      todayInJordan(),
    );
    return rows.map((n) => {
      const row = deriveInvoiceListRowView(n.invoice);
      const insurer =
        n.invoice.policy?.insurer ?? n.invoice.openingBalance?.insurer ?? null;
      return {
        instalmentId: n.id,
        sequence: n.sequence,
        instalmentCount: n.invoice.instalments.length,
        invoiceId: n.invoiceId,
        invoiceNumber: row.invoiceNumber,
        isOpeningBalance: row.openingBalance !== null,
        createdAt: row.createdAt,
        customerLegalName: row.customerLegalName,
        policyNumber: row.policyNumber,
        insurerId: insurer?.id ?? null,
        insurerName: row.insurerName,
        insurerNameAr: row.insurerNameAr,
        collectedAt: collectedOrClosed(n).toISOString(),
        /** Two people closed the rest of it uncollected: what stands here is what he did pay. */
        closedShort: isClosedShort(n),
        reconciled: n.reconciledAt !== null || goesAsItCame(n),
        deadline: deadlines.get(n.id) ?? NO_DEADLINE,
        insurerShare: insurerShareView(n.invoice.insurerShareRule, n),
        partlyRemitted: compareMoney(remittedOf(n).total, '0') > 0,
      };
    });
  }

  /** The invoice is REMITTED once every instalment was sent. Asked on a repeat too, so a move that did
   * not apply the first time applies then. */
  private async afterRemittance(
    invoice: InvoiceWithCycle,
    actor: AuthenticatedUser,
  ): Promise<InvoiceView> {
    if (
      invoice.status !== 'RECONCILED' ||
      invoice.instalments.some((n) => n.remittedAt === null)
    ) {
      return deriveInvoiceView(invoice);
    }
    await this.follow(invoice.id, 'REMITTED', actor);
    return deriveInvoiceView(await this.loadInvoice(invoice.id));
  }

  /** The status follows the money. ⚠️ It never throws: the money has committed and is the record, and
   * somebody else may have moved the invoice first. */
  private async follow(
    invoiceId: string,
    toStatus: 'INVOICED' | 'COLLECTED' | 'RECONCILED' | 'REMITTED',
    actor: AuthenticatedUser,
  ): Promise<void> {
    try {
      await this.workflow.transition({
        entityType: 'Invoice',
        entityId: invoiceId,
        toStatus,
        actorUserId: actor.id,
      });
    } catch (err) {
      this.logger.warn(
        `Invoice ${invoiceId}: its money is recorded and the move to ${toStatus} did not apply: ${(err as Error).message}`,
      );
    }
  }

  /** Whose money it is. The insurer is null on an opening balance that names none. */
  private async partiesOf(
    invoice: InvoiceWithCycle,
    actor: AuthenticatedUser,
  ): Promise<MovementParties> {
    const policy = invoice.policyId
      ? await this.policies.findById(invoice.policyId)
      : null;
    return {
      customerId: invoice.customerId,
      insurerId: policy?.insurerId ?? invoice.openingBalance?.insurerId ?? null,
      policyId: invoice.policyId,
      recordedByUserId: actor.id,
    };
  }

  // --- refusals worded once -------------------------------------------------

  private isCancelled(invoiceId: string): UnprocessableEntityException {
    return new UnprocessableEntityException(
      refusal(
        'INVOICE_IS_CANCELLED',
        `Invoice ${invoiceId} is cancelled — no money is recorded on it.`,
      ),
    );
  }

  private paidDirect(): ConflictException {
    return new ConflictException(
      refusal(
        'INSTALMENT_PAID_TO_THE_INSURER',
        'The customer paid this instalment straight to the insurer.',
      ),
    );
  }

  private referenceTaken(invoiceId: string, reference: string | null) {
    return new ConflictException(
      refusal(
        'RECEIPT_REFERENCE_TAKEN',
        `Invoice ${invoiceId} already has a receipt with reference "${reference}" and different figures. A receipt is recorded once.`,
      ),
    );
  }

  // --- helpers ----------------------------------------------------------

  private async loadInvoice(id: string): Promise<InvoiceWithCycle> {
    const invoice = await this.invoices.findById(id);
    if (!invoice) {
      throw new NotFoundException(`Invoice ${id} not found.`);
    }
    return invoice;
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Collection audit record (${input.action} ${input.entityType} ${input.entityId}) failed after the operation already committed: ${(err as Error).message}`,
      );
    }
  }
}
