import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import {
  InvoiceRepository,
  type InvoiceWithCycle,
  type RaisingEndorsement,
  type StatedByCompany,
} from '../../repositories/invoice.repository';
import { STANDING_RECEIPT } from '../../repositories/money-paper';
import { PolicyRepository } from '../../repositories/policy.repository';
import { CommissionAccrualService } from '../commission/commission-accrual.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  addMoney,
  compareMoney,
  formatMoney,
  quantizeMoney,
} from '../../common/money.util';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { CancelInvoiceDto } from './dto/cancel-invoice.dto';
import type { CreateInvoiceDto } from './dto/create-invoice.dto';
import type { ListInvoicesQueryDto } from './dto/list-invoices-query.dto';
import {
  computeInvoiceFigures,
  deriveEndorsementToInvoiceView,
  deriveInvoiceListRowView,
  deriveInvoiceView,
  invoiceAuditSnapshot,
  invoiceFiguresMatch,
  INVOICE_MAX_DUE_DAYS_AHEAD,
  ENDORSEMENT_INVOICE_TYPE,
  NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
  type EndorsementToInvoiceView,
  type InvoiceListRowView,
  type InvoiceView,
  derivePolicyToInvoiceView,
  POLICIES_TO_INVOICE_LIMIT,
  type PolicyToInvoiceView,
} from './finance.config';
import { pageWindow, wholeSet, type Paginated } from '../../common/pagination';
import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import { refusal } from '../../common/domain-refusal-codes';
import {
  COMPULSORY_MOTOR_LINE_CODE,
  planInstalments,
  sameSchedule,
} from './instalments';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

const DAY_MS = 24 * 60 * 60 * 1000;

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
  );
}

/** Parses a `YYYY-MM-DD` due date to a UTC-midnight instant. Only rejects a
 * string that is not a real calendar date (e.g. `2026-02-30`, which the DTO
 * regex lets through) — a malformed date is never a valid idempotent resume,
 * so this runs before the write-once check. The today / +365d window is a
 * separate `assertDueDateInWindow` that runs only on the new-invoice path. */
function parseDueDateInstant(dueDate: string): Date {
  const parsed = new Date(`${dueDate}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new UnprocessableEntityException(
      refusal(
        'INVOICE_DUE_DATE_IS_NOT_A_DAY',
        `dueDate ${dueDate} is not a valid calendar date.`,
      ),
    );
  }
  return parsed;
}

/** Bounds a parsed due date: not before today, at most
 * {@link INVOICE_MAX_DUE_DAYS_AHEAD} days ahead. Only applied when raising a
 * NEW invoice — a byte-identical resume of an already-created invoice must not
 * start failing once its (originally future) due date has elapsed.
 *
 * 🔴 OWNER DECISION 198 — THE PAST-DATE REFUSAL BELOW IS RATIFIED AND STAYS.
 *
 * Message 71 item 10 measured that `/client-accounting`'s OVERDUE ageing buckets all read zero
 * and that they cannot be filled through the api at all: this guard refuses a past due date by
 * name and no route corrects one. Writing round it in raw SQL was available and was refused,
 * because a guard is the api's boundary and a demo row that could not exist through the product
 * demonstrates something the product does not do.
 *
 * ⟶ The owner ruled «keep the rule; fill with time» on 13 December. The demo seeds invoices due
 * in 1–7 days (`DEMO_DUE_IN_DAYS`), so the first ageing bucket fills within days of a seed and
 * the rest follow on their own. ⛔ Do not relax this bound to make a column populate sooner.
 *
 * ⚠️ AND THE ONE LEGITIMATE PAST-DUE CASE HAS ITS OWN ROUTE, NOT AN EXCEPTION HERE: the debts an
 * office arrives with are `POST /opening-balances` (`OpeningBalanceService`), with their own
 * permission code, reason and audit entry — ⛔ never carved out here, which would make «the date is
 * in the past» mean two different things on one route. */
function assertDueDateInWindow(
  parsed: Date,
  raw: string,
  /** The part before it: a plan of 24 months is longer than a year, and each part is not. */
  after?: Date,
): void {
  const today = todayInJordan().getTime();
  if (parsed.getTime() < today) {
    throw new UnprocessableEntityException(
      refusal(
        'INVOICE_DUE_DATE_IN_THE_PAST',
        `dueDate ${raw} is in the past — an invoice is due today or later.`,
      ),
    );
  }
  const from = Math.max(today, after?.getTime() ?? today);
  if (parsed.getTime() > from + INVOICE_MAX_DUE_DAYS_AHEAD * DAY_MS) {
    throw new UnprocessableEntityException(
      refusal(
        'INVOICE_DUE_DATE_TOO_FAR_AHEAD',
        `dueDate ${raw} is more than ${INVOICE_MAX_DUE_DAYS_AHEAD} days ahead — check the date.`,
        { الأعلى: INVOICE_MAX_DUE_DAYS_AHEAD },
      ),
    );
  }
}

function assertDaysInWindow(instalments: { dueDate: Date }[]): void {
  instalments.forEach((n, i) =>
    assertDueDateInWindow(
      n.dueDate,
      n.dueDate.toISOString().slice(0, 10),
      instalments[i - 1]?.dueDate,
    ),
  );
}

/**
 * Process 31 — Premium Billing (backlog Part C #31, Domain D). Raises the
 * new-business premium `Invoice` against an issued policy: premium carried
 * from `Policy.issuedPremium`, commission at the rate in force on the day it
 * was issued, tax + fees supplied by Finance, `totalAmount` =
 * `premium + tax + fees` computed server-side — GROSS (module 7).
 *
 * Book-wide: `invoice.create` / `client-accounting.read` are Finance / cross-
 * book reporting permissions — there is no per-owner visibility filter (same
 * as `claims-analytics.view`).
 *
 * `Invoice` IS a workflow entity but #31 only creates it at the schema
 * `@default(INVOICED)` (no engine transition — the `INVOICED -> COLLECTED`
 * cycle is Process 32). No maker/checker — raising a bill is single-actor
 * Finance work (`maker-checker-segregation.md` § "what does NOT trigger this
 * rule"; the second actor in Finance is at refund approval / commission
 * override).
 */
@Injectable()
export class InvoiceService {
  private readonly logger = new Logger(InvoiceService.name);

  constructor(
    private readonly invoices: InvoiceRepository,
    private readonly policies: PolicyRepository,
    private readonly commission: CommissionAccrualService,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
  ) {}

  async create(
    dto: CreateInvoiceDto,
    actor: AuthenticatedUser,
  ): Promise<InvoiceView> {
    const policy = await this.policies.findById(dto.policyId);
    if (!policy) {
      throw new NotFoundException(`Policy ${dto.policyId} not found.`);
    }
    // Module 19 — it went back to the company: its figures are the ones about to change.
    if (await this.invoices.isBackWithTheCompany(policy.gatePolicyId)) {
      throw new ConflictException(
        refusal(
          'GATE_POLICY_WAS_RETURNED',
          'This policy went back to the company. Wait for the corrected version.',
        ),
      );
    }
    if (policy.source === 'BROUGHT_IN' && !dto.endorsementId) {
      throw new ConflictException(
        refusal(
          'INVOICE_POLICY_WAS_BROUGHT_IN',
          'The premium of a policy brought in from before the system was billed before it.',
        ),
      );
    }
    if (policy.issuedPremium == null) {
      throw new UnprocessableEntityException(
        refusal(
          'INVOICE_POLICY_HAS_NO_PREMIUM',
          `Policy ${dto.policyId} has no issued premium yet — issue the policy (Process 19) before billing it.`,
        ),
      );
    }
    // The gate is "premium issued", not "policy still ACTIVE": a policy that
    // was ISSUED and later CANCELLED / EXPIRED is still billable for its
    // new-business premium (the mid-term return is a separate #22 Refund) —
    // ibms-brain/meta/context/finance-lifecycle.md.
    const raise = dto.endorsementId
      ? await this.raisingEndorsement(dto.policyId, dto.endorsementId)
      : null;
    const premiumAmount = quantizeMoney(
      raise?.premiumAdjustment ?? policy.issuedPremium,
    );

    // Module 9 items 2 and 13 — the rate in force on the day the policy was ISSUED, from the office's own
    // table and nowhere else. With none recorded the customer is still billed what he owes: the commission
    // stands «not recorded» for finance, and is worked out the day the rate is (owner decision 241/2).
    // ⚠️ An endorsement's is written by the ledger itself, at the rate the policy's own entry holds.
    const commissionRatePercent = raise
      ? null
      : ((await this.commission.rateOf(dto.policyId))?.ratePercent ?? null);

    // Module 19 — a policy the company sent carries its own tax, fees and instalments.
    const stated = raise
      ? raise.stated
      : await this.invoices.statedByCompany(policy.gatePolicyId);
    const taxAmount = quantizeMoney(stated?.taxes ?? dto.taxAmount);
    const feesAmount = quantizeMoney(stated?.fees ?? dto.feesAmount ?? '0');
    const figures = computeInvoiceFigures({
      premiumAmount,
      commissionRatePercent,
      taxAmount,
      feesAmount,
    });

    // Module 7 item 5 — when each part is due. Paid at once, it is one instalment for the whole of it.
    const instalments = planInstalments({
      totalAmount: figures.totalAmount,
      premiumAmount: figures.premiumAmount,
      // Module 8 (owner decision 241/1): each instalment carries its part of the tax and the fees.
      taxAmount: figures.taxAmount,
      feesAmount: figures.feesAmount,
      rows:
        (stated?.instalments ?? dto.instalments)
          ? (stated?.instalments ?? dto.instalments ?? []).map((n) => ({
              amount: n.amount,
              dueDate: parseDueDateInstant(n.dueDate),
            }))
          : [
              {
                amount: figures.totalAmount,
                dueDate: parseDueDateInstant(dto.dueDate ?? ''),
              },
            ],
    });
    const dueDate = instalments[0].dueDate;

    // Write-once: at most one new-business premium invoice per policy (the
    // partial UNIQUE index is the race backstop). A byte-identical re-post
    // resumes / returns it; any different figure or due date is a 409. This
    // gate runs BEFORE the input-bound checks below (the #28 recordSettlement
    // ordering) so a genuine idempotent retry is not rejected by a bound that
    // only matters when raising a NEW invoice (e.g. an elapsed due date).
    const existing = raise
      ? await this.invoices.findEndorsementInvoice(raise.id)
      : await this.invoices.findNewBusinessPremiumInvoice(dto.policyId);
    if (existing) {
      if (
        !invoiceFiguresMatch(existing, { ...figures, dueDate }) ||
        !sameSchedule(existing.instalments, instalments)
      ) {
        throw new ConflictException(
          `A premium invoice already exists for policy ${dto.policyId} (total ${formatMoney(
            existing.totalAmount,
          )}, due ${existing.dueDate.toISOString().slice(0, 10)}). Invoice figures are recorded once — a correction is not yet supported.`,
        );
      }
      return deriveInvoiceView(existing);
    }

    // --- new-invoice path: enforce every input bound here -------------------
    if (!stated?.instalments) assertDaysInWindow(instalments);
    if (stated === null) {
      this.assertTypedFigures(premiumAmount, taxAmount, feesAmount);
    }
    const splitReason = await this.reasonForSplit(
      dto.policyId,
      instalments.length,
      stated?.splitReason ?? dto.splitReason,
    );

    let invoice: InvoiceWithCycle;
    try {
      invoice = await this.invoices.create({
        policyId: dto.policyId,
        customerId: policy.customerId,
        invoiceType: raise
          ? ENDORSEMENT_INVOICE_TYPE
          : NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
        endorsementId: raise?.id ?? null,
        premiumAmount: figures.premiumAmount,
        taxAmount: figures.taxAmount,
        feesAmount: figures.feesAmount,
        commissionAmount: figures.commissionAmount,
        totalAmount: figures.totalAmount,
        currency: policy.currency,
        dueDate,
        splitReason,
        instalments,
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `A premium invoice already exists for policy ${dto.policyId} (created concurrently).`,
        );
      }
      throw err;
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Invoice',
      entityId: invoice.id,
      afterValue: invoiceAuditSnapshot({
        invoiceId: invoice.id,
        policyId: invoice.policyId,
        customerId: invoice.customerId,
        invoiceType: invoice.invoiceType,
        endorsementId: invoice.endorsementId,
        premiumAmount: invoice.premiumAmount,
        taxAmount: invoice.taxAmount,
        feesAmount: invoice.feesAmount,
        commissionAmount: invoice.commissionAmount,
        totalAmount: invoice.totalAmount,
        commissionRatePercent: commissionRatePercent?.toFixed(2) ?? null,
        currency: invoice.currency,
        dueDate: invoice.dueDate,
        status: invoice.status,
        instalments: invoice.instalments,
        splitReason: invoice.splitReason,
      }),
    });
    await this.commission.bringQuietly(dto.policyId, actor.id);
    // The ledger has written what this increase adds to the commission.
    if (raise) invoice = (await this.invoices.findById(invoice.id)) ?? invoice;

    return deriveInvoiceView(invoice);
  }

  /** The endorsement of this policy that raised its premium, once it is in force. */
  private async raisingEndorsement(
    policyId: string,
    id: string,
  ): Promise<RaisingEndorsement & { stated: StatedByCompany | null }> {
    const row = await this.invoices.findRaisingEndorsement(id);
    if (!row || row.policyId !== policyId) {
      throw new NotFoundException(`Endorsement ${id} not found.`);
    }
    const stated =
      (await this.invoices.statedOnChanges([row.id])).get(row.id) ?? null;
    // What the company stated on a change of no premium: its tax and its fees are owed all the same.
    const added = addMoney(
      row.premiumAdjustment,
      ...(row.type === 'POSITIVE' && stated ? [stated.taxes, stated.fees] : []),
    );
    if (
      row.discardedAt !== null ||
      row.appliedAt === null ||
      row.premiumAdjustment.lessThan(0) ||
      added.lessThanOrEqualTo(0)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'INVOICE_ENDORSEMENT_ADDED_NO_PREMIUM',
          'Only an endorsement in force that raised the premium has an invoice of its own.',
        ),
      );
    }
    return { ...row, stated };
  }

  /** What a person typed is held to the premium. What the company stated is not typed. */
  private assertTypedFigures(
    premiumAmount: Prisma.Decimal,
    taxAmount: Prisma.Decimal,
    feesAmount: Prisma.Decimal,
  ): void {
    if (taxAmount.lessThan(0)) {
      throw new UnprocessableEntityException(
        refusal('INVOICE_TAX_NEGATIVE', 'taxAmount cannot be negative.'),
      );
    }
    if (feesAmount.lessThan(0)) {
      throw new UnprocessableEntityException(
        refusal('INVOICE_FEES_NEGATIVE', 'feesAmount cannot be negative.'),
      );
    }
    if (compareMoney(taxAmount, premiumAmount) > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'INVOICE_TAX_ABOVE_PREMIUM',
          `taxAmount (${formatMoney(taxAmount)}) exceeds the premium (${formatMoney(premiumAmount)}) — check the figure.`,
        ),
      );
    }
    if (compareMoney(feesAmount, premiumAmount) > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'INVOICE_FEES_ABOVE_PREMIUM',
          `feesAmount (${formatMoney(feesAmount)}) exceeds the premium (${formatMoney(premiumAmount)}) — check the figure.`,
        ),
      );
    }
  }

  /**
   * Module 7 item 6 — compulsory motor insurance is paid at once. ⚠️ A warning with a reason and not a
   * refusal: the instrument that says so is not held, so the office decides and its reason stays on the
   * invoice. On any other line a reason sent along is not kept.
   */
  private async reasonForSplit(
    policyId: string,
    parts: number,
    reason: string | undefined,
  ): Promise<string | null> {
    if (parts < 2) return null;
    const line = await this.invoices.lineCodeOfPolicy(policyId);
    if (line !== COMPULSORY_MOTOR_LINE_CODE) return null;
    if (!reason || reason.length < DECLARATION_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'COMPULSORY_MOTOR_SPLIT_NEEDS_A_REASON',
          `Compulsory motor insurance is paid at once; paying it in ${parts} parts needs a written reason of at least ${DECLARATION_REASON_MIN_LENGTH} characters.`,
          { الأدنى: DECLARATION_REASON_MIN_LENGTH },
        ),
      );
    }
    return reason;
  }

  /**
   * Module 7 item 4 — an invoice raised by mistake is CANCELLED, never deleted: it keeps its number,
   * so the series has no gap, and it says who, when and why. ⛔ Only while nothing was collected on
   * it; once money moved, what undoes it is a movement of its own.
   */
  async cancel(
    id: string,
    dto: CancelInvoiceDto,
    actor: AuthenticatedUser,
  ): Promise<InvoiceListRowView> {
    const invoice = await this.invoices.findById(id);
    if (!invoice) {
      throw new NotFoundException(`Invoice ${id} not found.`);
    }
    if (invoice.status === 'CANCELLED') {
      throw new ConflictException(
        refusal('INVOICE_IS_CANCELLED', `Invoice ${id} is already cancelled.`),
      );
    }
    // Money that came, money the insurer received straight from the customer, a cheque in hand, or a premium
    // the office carried: its commission is earned and it may be set against the insurer's debt already.
    if (
      invoice.status !== 'INVOICED' ||
      invoice.receipts.some(
        (r) => r.cancelledAt === null && r.cancelsReceiptId === null,
      ) ||
      invoice.instalments.some(
        (n) =>
          n.directPayments.length > 0 ||
          n.cheques.length > 0 ||
          n.carriedByOffice !== null,
      )
    ) {
      throw this.hasMoney(id);
    }
    await this.workflow.transition({
      entityType: 'Invoice',
      entityId: id,
      toStatus: 'CANCELLED',
      actorUserId: actor.id,
      data: {
        cancelledAt: new Date(),
        cancelledByUserId: actor.id,
        cancelReason: dto.reason,
      },
      // One that landed between the read above and this write refuses the cancellation.
      inTransaction: async (tx) => {
        const touched = await tx.invoiceInstalment.count({
          where: {
            invoiceId: id,
            OR: [
              { receipts: { some: STANDING_RECEIPT } },
              { directPayments: { some: {} } },
              { carriedByOffice: { isNot: null } },
              {
                cheques: {
                  some: { status: { in: ['RECEIVED', 'DEPOSITED'] } },
                },
              },
            ],
          },
        });
        if (touched > 0) {
          throw this.hasMoney(id);
        }
      },
    });
    return this.get(id);
  }

  private hasMoney(id: string): UnprocessableEntityException {
    return new UnprocessableEntityException(
      refusal(
        'INVOICE_HAS_MONEY_ON_IT',
        `Invoice ${id} already has money collected on it, so it is not cancelled.`,
      ),
    );
  }

  async get(id: string): Promise<InvoiceListRowView> {
    const invoice = await this.invoices.findByIdWithNames(id);
    if (!invoice) {
      throw new NotFoundException(`Invoice ${id} not found.`);
    }
    return deriveInvoiceListRowView(invoice);
  }

  /**
   * 🔴 THREE QUESTIONS, AND THE THIRD IS NEW — DECISION 167/13.
   *
   * `policyId` → that policy's invoices · `customerId` → that customer's · neither → the office's
   * list, filtered and paginated.
   *
   * ## What the third branch replaced, and why the old refusal was not a reason
   *
   * This used to 400 on «neither» with the sentence *«Scope the read with policyId or customerId
   * (a book-wide invoice list is the Process 33 ageing report)»*. Measured 2026-11-28: the ageing
   * report is **one row per CUSTOMER** — an outstanding total, an invoice COUNT, an oldest due date
   * and buckets — and `/insurer-accounting/payables` is one row per INSURER. Neither carries an
   * invoice id, so neither can be the surface a finance officer uses to find the invoice they are
   * recording a receipt against. ⟶ The refusal answered a REPORTING question with a reporting
   * answer, and decision 167/13 asks an OPERATIONAL one.
   *
   * ⚠️ The old sentence is quoted above rather than deleted, because a reader who meets the new
   * branch deserves to know what it used to refuse and on what grounds.
   *
   * ## ⛔ BOTH scopes together is still refused
   *
   * Two different questions; answering one silently would be worse than refusing. `/policies` makes
   * the same refusal for the same reason, and this mirrors it rather than inventing a precedence.
   */
  async list(
    query: ListInvoicesQueryDto,
  ): Promise<Paginated<InvoiceView | InvoiceListRowView>> {
    if (query.policyId && query.customerId) {
      throw new BadRequestException(
        refusal(
          'INVOICE_FILTER_POLICY_OR_CUSTOMER',
          'Give policyId or customerId, not both — they are two different questions and answering one silently would be worse than refusing.',
        ),
      );
    }

    if (query.policyId || query.customerId) {
      /*
       * THE TWO SCOPED BRANCHES ARE UNCHANGED, down to the shape of the rows they return.
       * `FinanceSection` reads `?policyId=` and expects `InvoiceView`, and widening these to carry
       * display names would add three joins to a read that renders none of them.
       *
       * `wholeSet` rather than a page: both are bounded by construction (one policy, one customer),
       * and the envelope exists so every branch of this route answers in ONE shape. `/policies`
       * does exactly this, and its own comment records why: a caller that has to ask which shape it
       * got is a caller that will get it wrong somewhere.
       */
      if (query.policyId) {
        const rows = await this.invoices.findManyByPolicyId(query.policyId);
        return wholeSet(rows.map(deriveInvoiceView));
      }
      const rows = await this.invoices.findManyByCustomerId(
        query.customerId as string,
        {
          openOnly: false,
          search: query.search,
          openingBalancesOnly: query.openingBalances === 'true',
          correctedWithMoneyOnly: query.correctedWithMoney === 'true',
        },
      );
      return wholeSet(rows.map(deriveInvoiceListRowView));
    }

    /*
     * THE BOOK-WIDE BRANCH. `open` defaults to TRUE — the screen's purpose is the work still
     * outstanding, and a finance officer opening it wants what is collectable, not every invoice
     * the office ever raised. An explicit `open=false` asks for everything.
     *
     * ⛔ The filter is applied IN THE QUERY, never after the read: letting the page size decide
     * what the caller sees is the recorded `DpoWorkspaceService` defect.
     */
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total } = await this.invoices.findPageWithNames({
      insurerId: query.insurerId,
      openOnly:
        query.correctedWithMoney !== 'true' &&
        query.openingBalances !== 'true' &&
        query.open !== 'false',
      openingBalancesOnly: query.openingBalances === 'true',
      correctedWithMoneyOnly: query.correctedWithMoney === 'true',
      search: query.search,
      skip: window.skip,
      take: window.take,
    });
    return {
      items: rows.map(deriveInvoiceListRowView),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /** Module 7 — the policies that wait for an invoice, for whoever issues invoices. */
  async policiesToInvoice(): Promise<{
    items: (PolicyToInvoiceView & {
      /** Module 19 — the company's own tax, fees and instalments. The invoice is raised on them as they are. */
      statedByCompany: StatedByCompany | null;
    })[];
    total: number;
  }> {
    const { rows, total } = await this.invoices.findPoliciesToInvoice(
      POLICIES_TO_INVOICE_LIMIT,
    );
    const stated = await this.invoices.statedByCompanies(
      rows.flatMap((row) => row.gatePolicyId ?? []),
    );
    return {
      items: rows.map((row) => ({
        ...derivePolicyToInvoiceView(row),
        statedByCompany: stated.get(row.gatePolicyId ?? '') ?? null,
      })),
      total,
    };
  }

  /**
   * Owner decision 250 — endorsements that raised a premium and have no invoice, those issued before there was
   * one included. ⛔ Nothing is billed by itself: whoever issues invoices raises each.
   */
  async endorsementsToInvoice(): Promise<{
    items: EndorsementToInvoiceView[];
    total: number;
  }> {
    const { rows, total } = await this.invoices.findEndorsementsToInvoice(
      POLICIES_TO_INVOICE_LIMIT,
    );
    const stated = await this.invoices.statedOnChanges(rows.map((r) => r.id));
    return {
      items: rows.map((row) =>
        deriveEndorsementToInvoiceView(row, stated.get(row.id) ?? null),
      ),
      total,
    };
  }

  /** Audit failures never fail the request — the write has already committed
   * (same pattern as `PolicyService.safeAudit` / `ClaimService.safeAudit`). */
  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Invoice audit record (${input.action} ${input.entityType} ${input.entityId}) failed after the operation already committed: ${(err as Error).message}`,
      );
    }
  }
}
