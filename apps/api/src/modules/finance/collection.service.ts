import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { PaymentChannel } from '@ibms/db';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import {
  InvoiceRepository,
  type InvoiceWithCycle,
  type MovementParties,
} from '../../repositories/invoice.repository';
import { PolicyRepository } from '../../repositories/policy.repository';
import { PaymentChannelRepository } from '../../repositories/payment-channel.repository';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  compareMoney,
  formatMoney,
  MONEY_CURRENCY,
  sumMoney,
} from '../../common/money.util';
import { parseHistoricalInstant } from '../../common/historical-instant.util';
import type { RecordReceiptDto } from './dto/record-receipt.dto';
import type { RecordRemittanceDto } from './dto/record-remittance.dto';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { refusal } from '../../common/domain-refusal-codes';
import {
  computeRemittanceAmount,
  deriveInvoiceView,
  moneyMovementAuditSnapshot,
  receiptAuditSnapshot,
  remittanceAuditSnapshot,
  type InvoiceView,
} from './finance.config';
import { movedInDinars, movedMoney, type MovedMoney } from './instalments';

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
  ) {}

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
  ): Promise<InvoiceView> {
    const invoice = await this.loadInvoice(invoiceId);
    const instalment = this.instalmentFor(invoice, dto.instalmentId);
    const { moved, credited } = await this.movedOn(invoice, dto);
    // Load-only (404 on an unknown id) — the usability checks come after the
    // idempotent resume, so a retry after the channel was disabled still resumes.
    const channel = await this.loadChannel(dto.paymentChannelId);
    const paymentChannelId = channel?.id ?? null;
    const method = this.receiptMethodFor(channel, dto.method ?? null);
    const reference = dto.reference;
    const receivedAt = dto.receivedAt
      ? parseHistoricalInstant(dto.receivedAt, 'receivedAt')
      : new Date();

    // Idempotent retry: the client's payment `reference` is the key, once on an instalment. It is
    // MANDATORY precisely so this branch always applies: when it was optional, a cash instalment had no
    // duplicate protection whatsoever and a double-submit booked the client's money twice.
    const landedAs = (now: InvoiceWithCycle): 'same' | 'other' | null => {
      const already = now.receipts.find(
        (r) => r.instalmentId === instalment.id && r.reference === reference,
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
    if (invoice.status !== 'INVOICED' && invoice.status !== 'COLLECTED') {
      throw new UnprocessableEntityException(
        refusal(
          'COLLECTION_NEEDS_AN_INVOICED_INVOICE',
          `Invoice ${invoiceId} is ${invoice.status}; a collection receipt is recorded while it is INVOICED.`,
        ),
      );
    }

    const collectedSoFar = this.collectedOn(invoice, instalment);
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

    // A NEW receipt — the supplied channel must be usable now.
    if (channel) {
      this.assertReceiptChannelUsable(
        channel,
        invoice,
        moved.currency,
        dto.method ?? null,
      );
    }

    // The write re-derives the instalment's running total, and looks for the reference again, under a
    // row lock on the parent Invoice; the checks above are friendly early answers, not the gate.
    const written = await this.invoices.recordReceipt({
      invoiceId: invoice.id,
      instalmentId: instalment.id,
      ...(await this.partiesOf(invoice, actor)),
      amount: credited,
      moved,
      method,
      reference,
      paymentChannelId,
      receivedAt,
    });

    switch (written.outcome) {
      case 'cancelled':
        throw this.isCancelled(invoiceId);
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

    const { receipt, movement } = written;
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Receipt',
      entityId: receipt.id,
      afterValue: receiptAuditSnapshot({
        receiptId: receipt.id,
        invoiceId: invoice.id,
        instalmentId: instalment.id,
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

    // Only the receipt that COMPLETES the last instalment moves the invoice on.
    if (written.allCollected && invoice.status === 'INVOICED') {
      await this.follow(invoiceId, 'COLLECTED', actor);
    }
    return deriveInvoiceView(await this.loadInvoice(invoiceId));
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
      const collected = this.collectedOn(invoice, instalment);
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

  async recordRemittance(
    invoiceId: string,
    dto: RecordRemittanceDto,
    actor: AuthenticatedUser,
  ): Promise<InvoiceView> {
    const invoice = await this.loadInvoice(invoiceId);
    const instalment = this.instalmentFor(invoice, dto.instalmentId);
    const remittedAt = dto.remittedAt
      ? parseHistoricalInstant(dto.remittedAt, 'remittedAt')
      : new Date();

    if (invoice.policyId == null && !invoice.openingBalance?.insurerId) {
      throw new UnprocessableEntityException(
        refusal(
          'INVOICE_HAS_NO_POLICY_TO_REMIT',
          `Invoice ${invoiceId} names neither a policy nor a company — there is no insurer to remit to.`,
        ),
      );
    }
    const { insurerId, ...parties } = await this.partiesOf(invoice, actor);
    if (!insurerId) {
      throw new UnprocessableEntityException(
        refusal(
          'INVOICE_POLICY_NOT_FOUND',
          `Invoice ${invoiceId}: its policy ${invoice.policyId} was not found.`,
        ),
      );
    }
    if (!invoice.receipts.some((r) => r.instalmentId === instalment.id)) {
      throw this.nothingCollected(invoiceId, instalment);
    }
    // The whole premium of the instalment. ⛔ No other figure is read here (module 7,
    // `gross-never-net.spec.ts`).
    const amount = computeRemittanceAmount(instalment.premiumAmount);

    // Load-only (404 on an unknown id) — after the "no collection" 422 so an
    // unknown channel on a not-yet-collected invoice gets the more useful
    // message; the usability checks come after the write-once resume.
    const channel = await this.loadChannel(dto.paymentChannelId);
    const paymentChannelId = channel?.id ?? null;

    // Amount + insurer are derived; the channel is a caller input. A re-post with the same channel (or
    // none) is a no-op; a different stored figure / insurer / channel is a 409, not a silent resume.
    const landedAs = (now: InvoiceWithCycle): 'same' | 'other' | null => {
      const landed = now.instalments.find(
        (n) => n.id === instalment.id,
      )?.remittance;
      if (!landed) return null;
      return compareMoney(landed.amount, amount) === 0 &&
        landed.insurerId === insurerId &&
        (landed.paymentChannelId ?? null) === paymentChannelId
        ? 'same'
        : 'other';
    };
    const already = landedAs(invoice);
    if (already === 'other') throw this.sentDifferently(invoiceId);
    if (already === 'same') return this.afterRemittance(invoice, actor);

    // A NEW remittance — the supplied channel must be usable now.
    if (channel) {
      this.assertRemittanceChannelUsable(channel, insurerId, invoice.currency);
    }
    if (invoice.currency !== MONEY_CURRENCY) {
      throw new UnprocessableEntityException(
        refusal(
          'FOREIGN_PAYMENT_NEEDS_ITS_RATE',
          `Invoice ${invoiceId} is in ${invoice.currency}; what goes to the insurer is recorded in dinars today.`,
        ),
      );
    }

    const written = await this.invoices.recordRemittance({
      invoiceId,
      instalmentId: instalment.id,
      insurerId,
      ...parties,
      moved: movedInDinars(amount),
      paymentChannelId,
      remittedAt,
    });
    switch (written.outcome) {
      case 'cancelled':
        throw this.isCancelled(invoiceId);
      case 'no_receipt':
        throw this.nothingCollected(invoiceId, instalment);
      case 'not_collected_in_full':
        throw new UnprocessableEntityException(
          refusal(
            'REMITTANCE_NEEDS_THE_WHOLE_COLLECTION',
            `Invoice ${invoiceId}, instalment ${instalment.sequence}: what was received does not cover it yet.`,
          ),
        );
      case 'not_reconciled':
        throw new UnprocessableEntityException(
          refusal(
            'REMITTANCE_NEEDS_RECONCILIATION',
            `Invoice ${invoiceId} is ${invoice.status}, instalment ${instalment.sequence}: a remittance follows reconciliation.`,
          ),
        );
      case 'has_an_open_difference':
        throw new UnprocessableEntityException(
          refusal(
            'REMITTANCE_WAITS_FOR_THE_DIFFERENCE',
            `Invoice ${invoiceId}, instalment ${instalment.sequence}: a difference with the insurer's statement is still open.`,
          ),
        );
      case 'already_sent': {
        const now = await this.loadInvoice(invoiceId);
        if (landedAs(now) === 'same') return this.afterRemittance(now, actor);
        throw this.sentDifferently(invoiceId);
      }
      case 'recorded':
        break;
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Remittance',
      entityId: written.remittance.id,
      afterValue: remittanceAuditSnapshot({
        remittanceId: written.remittance.id,
        receiptId: written.remittance.receiptId,
        invoiceId,
        instalmentId: instalment.id,
        insurerId,
        amount: written.remittance.amount,
        paymentChannelId: written.remittance.paymentChannelId,
        remittedAt: written.remittance.remittedAt,
      }),
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'MoneyMovement',
      entityId: written.movement.id,
      afterValue: moneyMovementAuditSnapshot(written.movement),
    });
    return this.afterRemittance(await this.loadInvoice(invoiceId), actor);
  }

  /** The invoice is REMITTED once every instalment was sent. Asked on a repeat too, so a move that did
   * not apply the first time applies then. */
  private async afterRemittance(
    invoice: InvoiceWithCycle,
    actor: AuthenticatedUser,
  ): Promise<InvoiceView> {
    if (
      invoice.status !== 'RECONCILED' ||
      invoice.instalments.some((n) => !n.remittance)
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
    toStatus: 'COLLECTED' | 'RECONCILED' | 'REMITTED',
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

  private referenceTaken(invoiceId: string, reference: string) {
    return new ConflictException(
      refusal(
        'RECEIPT_REFERENCE_TAKEN',
        `Invoice ${invoiceId} already has a receipt with reference "${reference}" and different figures. A receipt is recorded once.`,
      ),
    );
  }

  private sentDifferently(invoiceId: string) {
    return new ConflictException(
      `Invoice ${invoiceId} already has a remittance recorded with different figures.`,
    );
  }

  private nothingCollected(invoiceId: string, instalment: Instalment) {
    return new UnprocessableEntityException(
      refusal(
        'REMITTANCE_NEEDS_A_COLLECTION',
        `Invoice ${invoiceId}, instalment ${instalment.sequence}, has no recorded collection — collect and reconcile it before remitting.`,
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
