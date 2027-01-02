import { Injectable } from '@nestjs/common';
import type {
  GateActorSide,
  GateQuotationKind,
  GateRequestState,
  InsuranceApplicationResponseKind,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';

/**
 * MODULE 19, PART 1 — every read and write of the gate tables and the company's own two.
 *
 * 🔴 TWO THINGS HOLD THE ISOLATION, AND THIS FILE IS NEITHER OF THEM. The tenant extension adds
 * «I am one of the two» to every `where` on a `Gate*` model, and each table's own FORCED policy
 * says the same in the database. What this file adds is the THIRD thing, which no policy can:
 * WHICH COLUMNS each side is handed. A row both sides may read still carries things only one of
 * them should — so every read here is an explicit `select`, one for the company and one for the
 * office, and neither is ever `include: true`.
 */

/** What a COMPANY is handed of a request. ⛔ Never `rfqInsurerId`, never the office's id. */
const COMPANY_REQUEST_SELECT = {
  id: true,
  requestNumber: true,
  officeNameAr: true,
  officeNameEn: true,
  customerName: true,
  insuranceLineCode: true,
  insuranceLineNameAr: true,
  insuranceLineNameEn: true,
  formTitle: true,
  formBoxes: true,
  sentAt: true,
  sentByName: true,
  state: true,
  stateChangedAt: true,
  firstOpenedAt: true,
  declineReason: true,
} as const satisfies Prisma.GateRequestSelect;

const EVENT_SELECT = {
  id: true,
  fromState: true,
  toState: true,
  actorSide: true,
  actorName: true,
  reason: true,
  message: true,
  occurredAt: true,
} as const satisfies Prisma.GateRequestEventSelect;

/** A paper that crossed, without its bytes. Both sides read the same row. */
export const GATE_DOCUMENT_SELECT = {
  id: true,
  purpose: true,
  label: true,
  isMedical: true,
  uploadedBySide: true,
  gatePolicyId: true,
  gateChangeId: true,
  fileName: true,
  byteSize: true,
  uploadedByName: true,
  uploadedAt: true,
} as const satisfies Prisma.GateDocumentSelect;

const INFORMATION_SELECT = {
  id: true,
  items: true,
  note: true,
  askedByName: true,
  askedAt: true,
  answeredAt: true,
  answeredByName: true,
  answerBoxes: true,
  answerNote: true,
  documents: { orderBy: { uploadedAt: 'asc' }, select: GATE_DOCUMENT_SELECT },
} as const satisfies Prisma.GateInformationRequestSelect;

const QUOTATION_SELECT = {
  id: true,
  versionNumber: true,
  kind: true,
  quotationNumber: true,
  premium: true,
  fees: true,
  taxes: true,
  total: true,
  currency: true,
  sumsInsured: true,
  namedPerils: true,
  extensions: true,
  limits: true,
  deductible: true,
  exclusions: true,
  conditions: true,
  validUntil: true,
  amendmentReason: true,
  periodStart: true,
  periodEnd: true,
  customerAgreedAt: true,
  customerAgreedByName: true,
  approvedByName: true,
  approvedAt: true,
  sentAt: true,
} as const satisfies Prisma.GateQuotationSelect;

const APPLICATION_SELECT = {
  id: true,
  gateQuotationId: true,
  applicationReference: true,
  requestedStart: true,
  requestedEnd: true,
  sentAt: true,
  sentByName: true,
  openedAt: true,
  openedByName: true,
  responses: {
    orderBy: { respondedAt: 'asc' },
    select: {
      id: true,
      kind: true,
      note: true,
      respondedAt: true,
      respondedByName: true,
    },
  },
} as const satisfies Prisma.GateApplicationSelect;

export type GateRequestRow = Prisma.GateRequestGetPayload<{
  select: typeof COMPANY_REQUEST_SELECT;
}>;
export type GateQuotationRow = Prisma.GateQuotationGetPayload<{
  select: typeof QUOTATION_SELECT;
}>;

/** The two organizations of a request, for the writes that must name both. */
export interface GateParties {
  id: string;
  officeOrganizationId: string;
  companyOrganizationId: string;
  rfqInsurerId: string;
  state: GateRequestState;
  sentByUserId: string;
  insuranceLineCode: string | null;
}

const PARTIES_SELECT = {
  id: true,
  officeOrganizationId: true,
  companyOrganizationId: true,
  rfqInsurerId: true,
  state: true,
  sentByUserId: true,
  insuranceLineCode: true,
} as const satisfies Prisma.GateRequestSelect;

type Db = TenantTransactionClient;

export interface DraftFigures {
  quotationNumber: string;
  premium: Prisma.Decimal;
  fees: Prisma.Decimal;
  taxes: Prisma.Decimal;
  total: Prisma.Decimal;
  sumsInsured: Prisma.InputJsonValue | null;
  namedPerils: string[];
  extensions: string[];
  limits: Prisma.InputJsonValue | null;
  deductible: Prisma.Decimal | null;
  exclusions: string | null;
  conditions: string | null;
  validUntil: Date;
  amendmentReason: string | null;
  /** The period an amendment changes. Both or neither. */
  periodStart: Date | null;
  periodEnd: Date | null;
}

@Injectable()
export class InsurerGateRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.client;
  }

  transaction<T>(work: (tx: Db) => Promise<T>): Promise<T> {
    return this.db.$transaction((tx) => work(tx));
  }

  // ── the office's lines and which route each company has ──────────────────────────────────

  /**
   * Item 8 — for each line of a request: is the company LINKED to a portal organization, and is
   * there already a gate request. `insuranceCompanyId` is the office's own column on its own
   * insurer row; nothing of the company's is read.
   */
  routesForRfq(rfqId: string) {
    return this.db.rFQInsurer.findMany({
      where: { rfqId },
      select: {
        id: true,
        insurerId: true,
        status: true,
        sendChannel: true,
        insurer: { select: { insuranceCompanyId: true } },
        gateRequest: {
          select: { id: true, state: true, officeAttentionAt: true },
        },
      },
    });
  }

  lineForPortal(rfqInsurerId: string) {
    return this.db.rFQInsurer.findUnique({
      where: { id: rfqInsurerId },
      select: {
        id: true,
        status: true,
        insurerId: true,
        insurer: {
          select: {
            insuranceCompanyId: true,
            insuranceCompany: { select: { status: true } },
          },
        },
        gateRequest: { select: { id: true } },
        rfq: {
          select: {
            id: true,
            requestNumber: true,
            insuranceLine: true,
            insuranceLineId: true,
            opportunity: {
              select: {
                id: true,
                customer: { select: { id: true, legalName: true } },
              },
            },
          },
        },
      },
    });
  }

  /** The global catalogue's own names for a line; null for a line the office added itself. */
  catalogueLine(insuranceLineId: string | null) {
    if (insuranceLineId === null) return Promise.resolve(null);
    return this.db.insuranceLine.findUnique({
      where: { id: insuranceLineId },
      select: { code: true, nameAr: true, nameEn: true },
    });
  }

  createRequest(tx: Db, data: Prisma.GateRequestUncheckedCreateInput) {
    return tx.gateRequest.create({ data, select: PARTIES_SELECT });
  }

  // ── reads ────────────────────────────────────────────────────────────────────────────────

  parties(id: string, db: Db = this.db): Promise<GateParties | null> {
    return db.gateRequest.findUnique({ where: { id }, select: PARTIES_SELECT });
  }

  partiesByLine(rfqInsurerId: string): Promise<GateParties | null> {
    return this.db.gateRequest.findUnique({
      where: { rfqInsurerId },
      select: PARTIES_SELECT,
    });
  }

  /** The company's inbox. The `companyOrganizationId` filter is explicit as well as injected. */
  listForCompany(companyOrganizationId: string, state?: GateRequestState) {
    return this.db.gateRequest.findMany({
      where: { companyOrganizationId, ...(state ? { state } : {}) },
      orderBy: { sentAt: 'desc' },
      select: COMPANY_REQUEST_SELECT,
    });
  }

  countNewForCompany(companyOrganizationId: string): Promise<number> {
    return this.db.gateRequest.count({
      where: { companyOrganizationId, state: 'NEW' },
    });
  }

  /** Transfers an office made to this company that it has not answered yet. */
  countTransfersToAnswer(companyOrganizationId: string): Promise<number> {
    return this.db.gateTransfer.count({
      where: { companyOrganizationId, state: 'SENT', cameBack: { is: null } },
    });
  }

  /** Requests the company answered that the employee who SENT them has not opened since. */
  countAttentionForSender(
    officeOrganizationId: string,
    sentByUserId: string,
  ): Promise<number> {
    return this.db.gateRequest.count({
      where: {
        officeOrganizationId,
        sentByUserId,
        officeAttentionAt: { not: null },
      },
    });
  }

  attentionForSender(officeOrganizationId: string, sentByUserId: string) {
    return this.db.gateRequest.findMany({
      where: {
        officeOrganizationId,
        sentByUserId,
        officeAttentionAt: { not: null },
      },
      orderBy: { officeAttentionAt: 'desc' },
      select: {
        id: true,
        rfqInsurerId: true,
        requestNumber: true,
        state: true,
        officeAttentionAt: true,
        rfqInsurer: { select: { rfqId: true } },
      },
    });
  }

  async companyDetail(id: string, companyOrganizationId: string) {
    const request = await this.db.gateRequest.findFirst({
      where: { id, companyOrganizationId },
      select: {
        ...COMPANY_REQUEST_SELECT,
        events: { orderBy: { occurredAt: 'asc' }, select: EVENT_SELECT },
        informationRequests: {
          orderBy: { askedAt: 'asc' },
          select: INFORMATION_SELECT,
        },
        quotations: {
          orderBy: { versionNumber: 'asc' },
          select: QUOTATION_SELECT,
        },
        applications: { select: APPLICATION_SELECT },
      },
    });
    if (request === null) return null;
    const [notes, drafts] = await Promise.all([
      this.db.companyRequestNote.findMany({
        where: { gateRequestId: id },
        orderBy: { createdAt: 'asc' },
      }),
      this.db.companyQuotationDraft.findMany({
        where: { gateRequestId: id },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return { request, notes, drafts };
  }

  /**
   * What the OFFICE is handed of a request it sent. ⛔ No notes and no draft: those are the
   * company's tables and this never reads them — and could not, under the company's policy.
   */
  officeDetail(rfqInsurerId: string, officeOrganizationId: string) {
    return this.db.gateRequest.findFirst({
      where: { rfqInsurerId, officeOrganizationId },
      select: {
        id: true,
        rfqInsurerId: true,
        requestNumber: true,
        sentAt: true,
        sentByName: true,
        state: true,
        stateChangedAt: true,
        firstOpenedAt: true,
        declineReason: true,
        officeAttentionAt: true,
        events: {
          orderBy: { occurredAt: 'asc' },
          select: {
            id: true,
            fromState: true,
            toState: true,
            actorSide: true,
            reason: true,
            message: true,
            occurredAt: true,
          },
        },
        informationRequests: {
          orderBy: { askedAt: 'asc' },
          select: INFORMATION_SELECT,
        },
        quotations: {
          orderBy: { versionNumber: 'asc' },
          select: { ...QUOTATION_SELECT, officeQuotationId: true },
        },
        applications: { select: APPLICATION_SELECT },
      },
    });
  }

  // ── moves ────────────────────────────────────────────────────────────────────────────────

  /**
   * 🔴 THE ONLY WRITER OF `GateRequest.state`. `from` is in the WHERE, so of two people moving the
   * same request one finds no row; the caller turns a zero into a refusal. The event is written
   * in the same transaction, so a state never changes without its who and when.
   */
  async move(
    tx: Db,
    parties: GateParties,
    input: {
      from: readonly GateRequestState[];
      to: GateRequestState;
      side: GateActorSide;
      actorUserId: string | null;
      actorName: string | null;
      reason?: string | null;
      message?: string | null;
      /** Mark it for the employee who sent the request (something came back). */
      attention?: boolean;
      declineReason?: string | null;
    },
  ): Promise<GateRequestState | null> {
    const current = await tx.gateRequest.findUnique({
      where: { id: parties.id },
      select: { state: true },
    });
    if (current === null || !input.from.includes(current.state)) return null;
    const at = new Date();
    const { count } = await tx.gateRequest.updateMany({
      where: { id: parties.id, state: current.state },
      data: {
        state: input.to,
        stateChangedAt: at,
        ...(input.attention ? { officeAttentionAt: at } : {}),
        ...(input.declineReason != null
          ? { declineReason: input.declineReason }
          : {}),
      },
    });
    if (count === 0) return null;
    await tx.gateRequestEvent.create({
      data: {
        officeOrganizationId: parties.officeOrganizationId,
        companyOrganizationId: parties.companyOrganizationId,
        gateRequestId: parties.id,
        fromState: current.state,
        toState: input.to,
        actorSide: input.side,
        actorUserId: input.actorUserId,
        actorName: input.actorName,
        reason: input.reason ?? null,
        message: input.message ?? null,
        occurredAt: at,
      },
    });
    return current.state;
  }

  /** A note in the request's history that is not a move (a new version sent, for instance). */
  note(
    tx: Db,
    parties: GateParties,
    input: {
      state: GateRequestState;
      side: GateActorSide;
      actorUserId: string | null;
      actorName: string | null;
      reason?: string | null;
      message?: string | null;
      attention?: boolean;
    },
  ) {
    return Promise.all([
      tx.gateRequestEvent.create({
        data: {
          officeOrganizationId: parties.officeOrganizationId,
          companyOrganizationId: parties.companyOrganizationId,
          gateRequestId: parties.id,
          fromState: input.state,
          toState: input.state,
          actorSide: input.side,
          actorUserId: input.actorUserId,
          actorName: input.actorName,
          reason: input.reason ?? null,
          message: input.message ?? null,
        },
      }),
      input.attention
        ? tx.gateRequest.updateMany({
            where: { id: parties.id },
            data: { officeAttentionAt: new Date() },
          })
        : Promise.resolve(),
    ]);
  }

  /** One paper with its bytes, for whoever is asked about it by the service. Never in a list. */
  documentWithBytes(id: string) {
    return this.db.gateDocument.findUnique({
      where: { id },
      select: {
        id: true,
        officeOrganizationId: true,
        companyOrganizationId: true,
        gateRequestId: true,
        gateCompanyNoticeId: true,
        isMedical: true,
        fileName: true,
        contentType: true,
        byteSize: true,
        sha256: true,
        bytes: true,
        encryptionKeyId: true,
        gateRequest: { select: { rfqInsurerId: true } },
      },
    });
  }

  stampFirstOpened(id: string): Promise<{ count: number }> {
    return this.db.gateRequest.updateMany({
      where: { id, firstOpenedAt: null },
      data: { firstOpenedAt: new Date() },
    });
  }

  clearAttention(id: string): Promise<{ count: number }> {
    return this.db.gateRequest.updateMany({
      where: { id, officeAttentionAt: { not: null } },
      data: { officeAttentionAt: null },
    });
  }

  /** Requests whose LAST quotation's validity has passed and that still read «sent». */
  async dueToExpire(today: Date): Promise<GateParties[]> {
    const rows = await this.db.gateRequest.findMany({
      where: { state: 'QUOTATION_SENT' },
      select: {
        ...PARTIES_SELECT,
        quotations: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
          select: { validUntil: true },
        },
      },
    });
    return rows
      .filter(
        (r) =>
          r.quotations[0] !== undefined &&
          r.quotations[0].validUntil.getTime() < today.getTime(),
      )
      .map((row) => {
        const parties: Omit<typeof row, 'quotations'> & {
          quotations?: unknown;
        } = { ...row };
        delete parties.quotations;
        return parties;
      });
  }

  // ── information ──────────────────────────────────────────────────────────────────────────

  createInformationRequest(
    tx: Db,
    parties: GateParties,
    input: {
      items: Prisma.InputJsonValue;
      note: string | null;
      askedByUserId: string;
      askedByName: string | null;
    },
  ) {
    return tx.gateInformationRequest.create({
      data: {
        officeOrganizationId: parties.officeOrganizationId,
        companyOrganizationId: parties.companyOrganizationId,
        gateRequestId: parties.id,
        ...input,
      },
      select: { id: true },
    });
  }

  findInformationRequest(id: string) {
    return this.db.gateInformationRequest.findUnique({
      where: { id },
      select: {
        id: true,
        gateRequestId: true,
        items: true,
        answeredAt: true,
      },
    });
  }

  answerInformationRequest(
    tx: Db,
    id: string,
    input: {
      answeredByUserId: string;
      answeredByName: string | null;
      answerBoxes: Prisma.InputJsonValue;
      answerNote: string | null;
    },
  ): Promise<{ count: number }> {
    return tx.gateInformationRequest.updateMany({
      where: { id, answeredAt: null },
      data: { ...input, answeredAt: new Date() },
    });
  }

  // ── the company's own tables ─────────────────────────────────────────────────────────────

  createNote(gateRequestId: string, body: string, authorUserId: string) {
    return this.db.companyRequestNote.create({
      data: { gateRequestId, body, authorUserId },
    });
  }

  openDraft(gateRequestId: string) {
    return this.db.companyQuotationDraft.findFirst({
      where: {
        gateRequestId,
        status: { in: ['DRAFT', 'AWAITING_APPROVAL', 'RETURNED'] },
      },
    });
  }

  findDraft(id: string) {
    return this.db.companyQuotationDraft.findUnique({ where: { id } });
  }

  createDraft(
    gateRequestId: string,
    kind: GateQuotationKind,
    figures: DraftFigures,
    preparedByUserId: string,
  ) {
    return this.db.companyQuotationDraft.create({
      data: {
        gateRequestId,
        kind,
        preparedByUserId,
        ...figures,
        sumsInsured: figures.sumsInsured ?? undefined,
        limits: figures.limits ?? undefined,
      },
    });
  }

  /** Whoever wrote these figures last is the one who prepared the price: the second person is measured from him. */
  updateDraft(
    id: string,
    kind: GateQuotationKind,
    figures: DraftFigures,
    preparedByUserId: string,
  ): Promise<{ count: number }> {
    return this.db.companyQuotationDraft.updateMany({
      where: { id, status: { in: ['DRAFT', 'RETURNED'] } },
      data: {
        ...figures,
        sumsInsured: figures.sumsInsured ?? undefined,
        limits: figures.limits ?? undefined,
        kind,
        preparedByUserId,
        status: 'DRAFT',
      },
    });
  }

  setDraftStatus(
    tx: Db,
    id: string,
    from: readonly ('DRAFT' | 'AWAITING_APPROVAL' | 'RETURNED')[],
    data: Prisma.CompanyQuotationDraftUncheckedUpdateManyInput,
    /** What was read and judged: a draft written again since is not the one decided on. */
    asRead?: Date,
  ): Promise<{ count: number }> {
    return tx.companyQuotationDraft.updateMany({
      where: { id, status: { in: [...from] }, updatedAt: asRead },
      data,
    });
  }

  /** «منع تكرار رقم العرض» — the number on ANOTHER request of this company, sent or in draft. */
  async quotationNumberUsedElsewhere(
    companyOrganizationId: string,
    quotationNumber: string,
    gateRequestId: string,
  ): Promise<boolean> {
    const [sent, draft] = await Promise.all([
      this.db.gateQuotation.count({
        where: {
          companyOrganizationId,
          quotationNumber,
          gateRequestId: { not: gateRequestId },
        },
      }),
      this.db.companyQuotationDraft.count({
        where: { quotationNumber, gateRequestId: { not: gateRequestId } },
      }),
    ]);
    return sent + draft > 0;
  }

  // ── quotations ───────────────────────────────────────────────────────────────────────────

  latestQuotation(gateRequestId: string, db: Db = this.db) {
    return db.gateQuotation.findFirst({
      where: { gateRequestId },
      orderBy: { versionNumber: 'desc' },
      select: { ...QUOTATION_SELECT, officeQuotationId: true },
    });
  }

  createQuotation(
    tx: Db,
    parties: GateParties,
    input: {
      versionNumber: number;
      kind: GateQuotationKind;
      figures: DraftFigures;
      approvedByName: string | null;
      approvedAt: Date;
    },
  ) {
    const { figures } = input;
    return tx.gateQuotation.create({
      data: {
        officeOrganizationId: parties.officeOrganizationId,
        companyOrganizationId: parties.companyOrganizationId,
        gateRequestId: parties.id,
        versionNumber: input.versionNumber,
        kind: input.kind,
        approvedByName: input.approvedByName,
        approvedAt: input.approvedAt,
        ...figures,
        sumsInsured: figures.sumsInsured ?? undefined,
        limits: figures.limits ?? undefined,
      },
      select: { id: true },
    });
  }

  /** Approved prices the office has not yet taken into its own quotations. */
  unlandedQuotations(officeOrganizationId: string, gateRequestId?: string) {
    return this.db.gateQuotation.findMany({
      where: {
        officeOrganizationId,
        officeQuotationId: null,
        ...(gateRequestId ? { gateRequestId } : {}),
      },
      orderBy: [{ gateRequestId: 'asc' }, { versionNumber: 'asc' }],
      select: {
        ...QUOTATION_SELECT,
        gateRequest: { select: { rfqInsurerId: true, sentByUserId: true } },
      },
    });
  }

  stampQuotationLanded(
    id: string,
    officeQuotationId: string,
  ): Promise<{ count: number }> {
    return this.db.gateQuotation.updateMany({
      where: { id, officeQuotationId: null },
      data: { officeQuotationId, landedAt: new Date() },
    });
  }

  // ── the application ──────────────────────────────────────────────────────────────────────

  createApplication(
    tx: Db,
    parties: GateParties,
    input: {
      gateQuotationId: string;
      applicationReference: string | null;
      requestedStart: Date;
      requestedEnd: Date;
      sentByUserId: string;
      sentByName: string | null;
    },
  ) {
    return tx.gateApplication.create({
      data: {
        officeOrganizationId: parties.officeOrganizationId,
        companyOrganizationId: parties.companyOrganizationId,
        gateRequestId: parties.id,
        ...input,
      },
      select: { id: true },
    });
  }

  findApplication(id: string) {
    return this.db.gateApplication.findUnique({
      where: { id },
      select: {
        id: true,
        officeOrganizationId: true,
        companyOrganizationId: true,
        gateRequestId: true,
        gateQuotationId: true,
        applicationReference: true,
        openedAt: true,
        officeApplicationId: true,
        sentByUserId: true,
        gateQuotation: { select: { officeQuotationId: true } },
        gateRequest: { select: { rfqInsurerId: true } },
      },
    });
  }

  applicationForRequest(gateRequestId: string) {
    return this.db.gateApplication.findUnique({
      where: { gateRequestId },
      select: { id: true },
    });
  }

  stampApplicationOpened(
    id: string,
    openedByUserId: string,
    openedByName: string | null,
  ): Promise<{ count: number }> {
    return this.db.gateApplication.updateMany({
      where: { id, openedAt: null },
      data: { openedAt: new Date(), openedByUserId, openedByName },
    });
  }

  stampApplicationLanded(
    id: string,
    officeApplicationId: string,
  ): Promise<{ count: number }> {
    return this.db.gateApplication.updateMany({
      where: { id, officeApplicationId: null },
      data: { officeApplicationId, landedAt: new Date() },
    });
  }

  createApplicationResponse(input: {
    officeOrganizationId: string;
    companyOrganizationId: string;
    gateApplicationId: string;
    kind: InsuranceApplicationResponseKind;
    note: string | null;
    respondedByUserId: string;
    respondedByName: string | null;
  }) {
    return this.db.gateApplicationResponse.create({
      data: input,
      select: { id: true },
    });
  }

  /** Opened applications and written answers the office has not yet taken into its own record. */
  async unlandedApplications(officeOrganizationId: string) {
    const [opened, responses] = await Promise.all([
      this.db.gateApplication.findMany({
        where: {
          officeOrganizationId,
          openedAt: { not: null },
          officeApplicationId: null,
        },
        select: { id: true },
      }),
      this.db.gateApplicationResponse.findMany({
        where: { officeOrganizationId, officeResponseId: null },
        orderBy: { respondedAt: 'asc' },
        select: {
          id: true,
          kind: true,
          note: true,
          respondedAt: true,
          gateApplication: { select: { id: true, officeApplicationId: true } },
        },
      }),
    ]);
    return { opened, responses };
  }

  stampResponseLanded(
    id: string,
    officeResponseId: string,
  ): Promise<{ count: number }> {
    return this.db.gateApplicationResponse.updateMany({
      where: { id, officeResponseId: null },
      data: { officeResponseId, landedAt: new Date() },
    });
  }

  // ── the office's own rows, written when something lands ─────────────────────────────────

  officeApplicationByGate(gateApplicationId: string) {
    return this.db.insuranceApplication.findUnique({
      where: { gateApplicationId },
      select: { id: true },
    });
  }

  officeApplicationByQuotation(quotationId: string) {
    return this.db.insuranceApplication.findUnique({
      where: { quotationId },
      select: { id: true, gateApplicationId: true },
    });
  }

  officeQuotation(id: string) {
    return this.db.quotation.findUnique({
      where: { id },
      select: {
        id: true,
        insurerId: true,
        rfq: { select: { opportunityId: true } },
      },
    });
  }

  createOfficeApplication(data: {
    quotationId: string;
    insurerId: string;
    opportunityId: string;
    applicationReference: string | null;
    receivedByInsurerOn: Date;
    gateApplicationId: string;
  }) {
    return this.db.insuranceApplication.create({
      data,
      select: { id: true },
    });
  }

  /** The office had recorded this application by hand; the portal's is the same one, and is hung on it. */
  adoptOfficeApplication(
    id: string,
    gateApplicationId: string,
    receivedByInsurerOn: Date,
  ) {
    return this.db.insuranceApplication.update({
      where: { id },
      data: { gateApplicationId, receivedByInsurerOn },
      select: { id: true },
    });
  }

  createOfficeResponse(data: {
    applicationId: string;
    kind: InsuranceApplicationResponseKind;
    respondedOn: Date;
    note: string | null;
  }) {
    return this.db.insuranceApplicationResponse.create({
      data: { ...data, inWriting: true, throughPortal: true },
      select: { id: true },
    });
  }

  // ── the customer's choice ────────────────────────────────────────────────────────────────

  /** The quotation the customer accepted, when the customer HAS accepted. */
  async acceptedChoice(opportunityId: string) {
    const [decision, recommendation] = await Promise.all([
      this.db.clientDecision.findUnique({
        where: { opportunityId },
        select: { decision: true },
      }),
      this.db.recommendation.findFirst({
        where: { opportunityId, discardedAt: null },
        select: {
          recommendedQuotation: {
            select: { id: true, rfqId: true, insurerId: true },
          },
        },
      }),
    ]);
    if (decision?.decision !== 'ACCEPT') return null;
    return recommendation?.recommendedQuotation ?? null;
  }

  /** The price under the version he chose — its author's own, whatever extended it — is what he agreed to. */
  async stampChosen(
    tx: Db,
    gateRequestId: string,
    officeQuotationId: string,
    byName: string | null,
  ): Promise<void> {
    const chosen = await tx.gateQuotation.findFirst({
      where: { gateRequestId, officeQuotationId },
      select: { versionNumber: true },
    });
    if (chosen === null) return;
    const priced = await tx.gateQuotation.findFirst({
      where: {
        gateRequestId,
        kind: { not: 'EXTENSION' },
        versionNumber: { lte: chosen.versionNumber },
      },
      orderBy: { versionNumber: 'desc' },
      select: { id: true },
    });
    if (priced === null) return;
    await tx.gateQuotation.updateMany({
      where: { id: priced.id, customerAgreedAt: null },
      data: { customerAgreedAt: new Date(), customerAgreedByName: byName },
    });
  }

  /** The state now, with the request held until this transaction ends. */
  async heldState(tx: Db, id: string): Promise<GateRequestState | null> {
    const rows = await tx.$queryRaw<{ state: GateRequestState }[]>`
      SELECT "state"::text AS "state" FROM "GateRequest" WHERE "id" = ${id} FOR UPDATE`;
    return rows.at(0)?.state ?? null;
  }

  gateRequestsOfRfq(rfqId: string) {
    return this.db.gateRequest.findMany({
      where: { rfqInsurer: { rfqId } },
      select: {
        ...PARTIES_SELECT,
        rfqInsurer: { select: { insurerId: true } },
        _count: { select: { quotations: true } },
      },
    });
  }

  // ── figures ──────────────────────────────────────────────────────────────────────────────

  async figureRows(companyOrganizationId: string) {
    const rows = await this.db.gateRequest.findMany({
      where: { companyOrganizationId },
      select: {
        sentAt: true,
        state: true,
        quotations: {
          orderBy: { versionNumber: 'asc' },
          take: 1,
          select: { sentAt: true },
        },
        _count: { select: { informationRequests: true } },
      },
    });
    return rows.map((r) => ({
      sentAt: r.sentAt,
      state: r.state,
      firstQuotationAt: r.quotations[0]?.sentAt ?? null,
      askedInformation: r._count.informationRequests > 0,
    }));
  }

  // ── the company's one-or-two-persons choice ──────────────────────────────────────────────

  pricingMode(organizationId: string) {
    return this.db.organization.findUnique({
      where: { id: organizationId },
      select: {
        type: true,
        legalName: true,
        legalNameAr: true,
        pricingApprovalMode: true,
        pricingApprovalModeDeclaredAt: true,
        pricingApprovalModeDeclaredByUserId: true,
      },
    });
  }

  setPricingMode(
    organizationId: string,
    mode: 'SEGREGATED' | 'COMBINED',
    declaredByUserId: string,
  ) {
    return this.db.organization.update({
      where: { id: organizationId },
      data: {
        pricingApprovalMode: mode,
        pricingApprovalModeDeclaredAt: new Date(),
        pricingApprovalModeDeclaredByUserId: declaredByUserId,
      },
      select: { pricingApprovalMode: true },
    });
  }
}
