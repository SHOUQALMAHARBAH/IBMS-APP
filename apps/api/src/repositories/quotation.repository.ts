import { Injectable } from '@nestjs/common';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import type { Prisma, Quotation } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { NormalizedQuotationTerms } from '../modules/quotation/quotation.config';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

const RFQ_CONTEXT_SELECT = {
  id: true,
  opportunityId: true,
  insuranceLine: true,
  /*
   * 🔴 THE FULL WALK §A ITEM 6 — THE LINE'S ARABIC NAME, which this read never sent.
   *
   * The recommended-quote picker on `/opportunities/[id]` lists one option per chain, and an
   * opportunity carries one RFQ PER LINE — so two options can differ by nothing but the line. It
   * printed the stored English string in an otherwise Arabic form.
   *
   * ⛔ The screen cannot resolve it: `GET /insurance-lines` is gated on five codes and
   * `quotation.read` is none of them, so the name travels WITH the record. That is the mechanism
   * `insurance-line-names.ts` records and the one `recommendation.service.ts` already uses on this
   * very screen's other half — ⛔ not a second lookup, and ⛔ no gate widened.
   */
  ...INSURANCE_LINE_NAME_INCLUDE,
} as const;

/** A quotation row with the insurer's identity and its RFQ's context
 * attached — the shape every quotation read returns. */
export type QuotationWithContext = Prisma.QuotationGetPayload<{
  include: {
    insurer: { select: typeof INSURER_IDENTITY_SELECT };
    rfq: { select: typeof RFQ_CONTEXT_SELECT };
  };
}>;

export interface CreateInitialQuotationInput extends NormalizedQuotationTerms {
  rfqId: string;
  insurerId: string;
  capturedByUserId: string;
}

export interface ReviseChainInput extends NormalizedQuotationTerms {
  /** The chain's current version, being superseded. */
  currentId: string;
  rfqId: string;
  insurerId: string;
  versionNumber: number;
  capturedByUserId: string;
}

/**
 * Process 13 — Quotation Management (backlog Part C #13, Domain B). Owns the
 * `Quotation` version chain — one insurer's successive quotes on one RFQ
 * line, linked by `previousVersionId`, with exactly one `isCurrentVersion`
 * row per `(rfqId, insurerId)` (a PARTIAL UNIQUE index, migration
 * 20260901120000, is the real enforcement —
 * ibms-brain/meta/lex/race-safe-invariants.md).
 *
 * `Quotation` has no workflow `status`, so nothing here is a
 * WorkflowTransitionService concern; `isCurrentVersion` is flipped inside
 * `reviseChain` by a status-conditional `updateMany` (the same "guard right
 * at the write" pattern the workflow engine uses), paired with the
 * successor insert in one interactive transaction so the two are atomic.
 */
@Injectable()
export class QuotationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The columns `capture` and `revise` persist identically — only the
   * chain linkage differs. Prisma rejects a bare `null` for a `Json?`
   * column, so `limits` is passed through only when set (an object the DTO
   * already validated; stored opaquely) and otherwise left `undefined` so
   * the column takes its NULL default. */
  private toColumns(
    terms: NormalizedQuotationTerms,
  ): Omit<Prisma.QuotationUncheckedCreateInput, 'rfqId' | 'insurerId'> {
    return {
      premium: terms.premium,
      currency: terms.currency,
      deductible: terms.deductible,
      biPeriodMonths: terms.biPeriodMonths,
      liabilityLimit: terms.liabilityLimit,
      exclusions: terms.exclusions,
      conditions: terms.conditions,
      commissionRatePercent: terms.commissionRatePercent,
      // Part C #15 — the negotiation-round rationale. Always null on the
      // version-1 `createInitial` (a capture DTO carries no such field);
      // set only by `revise`.
      negotiationNotes: terms.negotiationNotes,
      limits:
        terms.limits === null
          ? undefined
          : (terms.limits as Prisma.InputJsonValue),
      sumsInsured: terms.sumsInsured === null ? undefined : terms.sumsInsured,
      namedPerils: terms.namedPerils,
      extensions: terms.extensions,
      validUntil: terms.validUntil,
    };
  }

  /** The catalogue code of a line, which decides the coverage lists a quotation picks from. */
  async lineCodeOf(insuranceLineId: string | null): Promise<string | null> {
    if (insuranceLineId === null) return null;
    const line = await this.prisma.client.insuranceLine.findUnique({
      where: { id: insuranceLineId },
      select: { code: true },
    });
    return line?.code ?? null;
  }

  /** 🔴 OWNER DECISION 218 RULING 5 — the office's OWN validity number; null until it sets one. */
  async officeValidityDays(organizationId: string): Promise<number | null> {
    const office = await this.prisma.client.organization.findUnique({
      where: { id: organizationId },
      select: { quotationValidityDays: true },
    });
    return office?.quotationValidityDays ?? null;
  }

  listValidityConfirmations(quotationIds: readonly string[]) {
    return this.prisma.client.quotationValidityConfirmation.findMany({
      where: { quotationId: { in: [...quotationIds] } },
      orderBy: { createdAt: 'asc' },
    });
  }

  createValidityConfirmation(data: {
    quotationId: string;
    confirmedByName: string;
    confirmedAt: Date;
    method: 'PHONE' | 'EMAIL' | 'LETTER' | 'IN_PERSON';
    note: string | null;
    recordedByUserId: string;
  }) {
    return this.prisma.client.quotationValidityConfirmation.create({ data });
  }

  createInitial(input: CreateInitialQuotationInput): Promise<Quotation> {
    const { rfqId, insurerId, capturedByUserId, ...terms } = input;
    return this.prisma.client.quotation.create({
      data: {
        rfqId,
        insurerId,
        capturedByUserId,
        versionNumber: 1,
        isCurrentVersion: true,
        ...this.toColumns(terms),
      },
    });
  }

  /**
   * The two writes a renegotiation needs, in ONE interactive transaction —
   * a deliberate, local exception to this codebase's no-`$transaction`
   * convention (see `workflow-transition.service.ts`), because the pair
   * must be atomic:
   *   1. clear the predecessor's `isCurrentVersion`, conditional on it
   *      still being `true` — a concurrent revise that got there first
   *      matches 0 rows, so this returns `null` and the whole transaction
   *      rolls back (the caller maps `null` to a 409);
   *   2. insert the successor AS the current version, linked by
   *      `previousVersionId`. A `P2002` here — the PARTIAL UNIQUE
   *      `(rfqId, insurerId) WHERE isCurrentVersion`, or `previousVersionId`'s
   *      own `@unique` — also rolls the transaction back, so the
   *      predecessor's flag is never left cleared with no successor. No
   *      repair step, and a hard crash between the two steps cannot leave
   *      the chain headless (which would dead-end future `revise()` calls
   *      and let a later `capture()` mint a disconnected second v1).
   */
  reviseChain(input: ReviseChainInput): Promise<Quotation | null> {
    const {
      currentId,
      rfqId,
      insurerId,
      versionNumber,
      capturedByUserId,
      ...terms
    } = input;
    return this.prisma.client.$transaction(async (tx) => {
      const { count } = await tx.quotation.updateMany({
        where: { id: currentId, isCurrentVersion: true },
        data: { isCurrentVersion: false },
      });
      if (count === 0) return null;
      return tx.quotation.create({
        data: {
          rfqId,
          insurerId,
          capturedByUserId,
          versionNumber,
          previousVersionId: currentId,
          isCurrentVersion: true,
          ...this.toColumns(terms),
        },
      });
    });
  }

  /**
   * 🔴 MODULE 19 ITEM 13 — A PRICE THE COMPANY APPROVED IN ITS PORTAL BECOMES AN ORDINARY
   * QUOTATION OF THE OFFICE, «with no retyping». One transaction: the chain's current version (if
   * any) steps down and the new row is written with EVERY column, the portal's mark included —
   * never a create followed by a second write that marks it, which would leave a window in which
   * a company's price reads as one the office typed and may edit.
   *
   * IDEMPOTENT on `gateQuotationId` (a unique column): landing twice returns the first row.
   */
  async landFromPortal(input: {
    rfqId: string;
    insurerId: string;
    gateQuotationId: string;
    quotationNumber: string;
    fees: Prisma.Decimal;
    taxes: Prisma.Decimal;
    totalPremium: Prisma.Decimal;
    terms: NormalizedQuotationTerms;
  }): Promise<{ quotation: Quotation; created: boolean }> {
    const { rfqId, insurerId, gateQuotationId, terms } = input;
    return this.prisma.client.$transaction(async (tx) => {
      const already = await tx.quotation.findUnique({
        where: { gateQuotationId },
      });
      if (already !== null) return { quotation: already, created: false };
      const current = await tx.quotation.findFirst({
        where: { rfqId, insurerId, isCurrentVersion: true },
        select: { id: true, versionNumber: true },
      });
      if (current !== null) {
        await tx.quotation.updateMany({
          where: { id: current.id, isCurrentVersion: true },
          data: { isCurrentVersion: false },
        });
      }
      const quotation = await tx.quotation.create({
        data: {
          rfqId,
          insurerId,
          capturedByUserId: null,
          versionNumber: (current?.versionNumber ?? 0) + 1,
          previousVersionId: current?.id ?? null,
          isCurrentVersion: true,
          source: 'INSURER_PORTAL',
          gateQuotationId,
          quotationNumber: input.quotationNumber,
          fees: input.fees,
          taxes: input.taxes,
          totalPremium: input.totalPremium,
          ...this.toColumns(terms),
        },
      });
      return { quotation, created: true };
    });
  }

  /** The line a portal quotation lands on, with what the follow-on moves need. */
  portalLine(rfqInsurerId: string) {
    return this.prisma.client.rFQInsurer.findUnique({
      where: { id: rfqInsurerId },
      select: {
        id: true,
        status: true,
        insurerId: true,
        rfqId: true,
        rfq: {
          select: {
            insuranceLineId: true,
            opportunityId: true,
            opportunity: { select: { status: true } },
          },
        },
      },
    });
  }

  findById(id: string): Promise<QuotationWithContext | null> {
    return this.prisma.client.quotation.findUnique({
      where: { id },
      include: {
        insurer: { select: INSURER_IDENTITY_SELECT },
        rfq: { select: RFQ_CONTEXT_SELECT },
      },
    });
  }

  /** Every version for one RFQ, grouped-ready: insurer ascending, then
   * `versionNumber` ascending within each chain. */
  findManyByRfqId(rfqId: string): Promise<QuotationWithContext[]> {
    return this.prisma.client.quotation.findMany({
      where: { rfqId },
      include: {
        insurer: { select: INSURER_IDENTITY_SELECT },
        rfq: { select: RFQ_CONTEXT_SELECT },
      },
      orderBy: [{ insurerId: 'asc' }, { versionNumber: 'asc' }],
    });
  }

  findManyByOpportunityId(
    opportunityId: string,
  ): Promise<QuotationWithContext[]> {
    return this.prisma.client.quotation.findMany({
      where: { rfq: { opportunityId } },
      include: {
        insurer: { select: INSURER_IDENTITY_SELECT },
        rfq: { select: RFQ_CONTEXT_SELECT },
      },
      orderBy: [
        { rfqId: 'asc' },
        { insurerId: 'asc' },
        { versionNumber: 'asc' },
      ],
    });
  }

  findManyByCustomerId(customerId: string): Promise<QuotationWithContext[]> {
    return this.prisma.client.quotation.findMany({
      where: { rfq: { opportunity: { customerId } } },
      include: {
        insurer: { select: INSURER_IDENTITY_SELECT },
        rfq: { select: RFQ_CONTEXT_SELECT },
      },
      orderBy: [
        { rfqId: 'asc' },
        { insurerId: 'asc' },
        { versionNumber: 'asc' },
      ],
    });
  }
}
