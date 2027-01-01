import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../common/org-context/per-organization.runner';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { CAN_ASK_WHILE_ISSUING } from '../modules/insurer-gate/insurer-gate.config';
import {
  GATE_DOCUMENT_SELECT,
  type GateParties,
} from './insurer-gate.repository';

/**
 * MODULE 19, PART 2 — every read and write of what the issuing half added to the gate.
 *
 * The rule of part 1 holds: a row both sides may read still carries things only one of them should, so
 * every read is an explicit `select`. ⛔ A company is never handed `officePolicyId`,
 * `officeEndorsementId` or `landedAt`; an office is never handed a draft, a receipt or a user's id of the
 * company.
 */

type Db = TenantTransactionClient;

/** What both sides read of a policy the company issued. */
const POLICY_SELECT = {
  id: true,
  gateRequestId: true,
  gateQuotationId: true,
  versionNumber: true,
  policyNumber: true,
  issuedOn: true,
  inceptionDate: true,
  expiryDate: true,
  premium: true,
  taxes: true,
  fees: true,
  total: true,
  currency: true,
  sumsInsured: true,
  namedPerils: true,
  extensions: true,
  limits: true,
  deductible: true,
  exclusions: true,
  conditions: true,
  content: true,
  parties: true,
  instalments: true,
  splitReason: true,
  correctionNote: true,
  issuedByName: true,
  issuedAt: true,
  deliveredAt: true,
  acceptedAt: true,
  acceptedByName: true,
  returnedAt: true,
  returnedByName: true,
  returnReason: true,
  deliveries: {
    orderBy: { attemptedAt: 'asc' },
    select: { id: true, outcome: true, failureKind: true, attemptedAt: true },
  },
  documents: { orderBy: { uploadedAt: 'asc' }, select: GATE_DOCUMENT_SELECT },
} as const satisfies Prisma.GatePolicySelect;

/** A change as the company reads it. */
const CHANGE_SELECT = {
  id: true,
  gatePolicyId: true,
  isCancellation: true,
  direction: true,
  changeType: true,
  effectiveFrom: true,
  requestedCoverage: true,
  newBeneficiaries: true,
  reason: true,
  sentAt: true,
  sentByName: true,
  state: true,
  endorsementNumber: true,
  issuedOn: true,
  premium: true,
  taxes: true,
  fees: true,
  total: true,
  refusalReason: true,
  answeredAt: true,
  answeredByName: true,
  /** MODULE 17 — the company began it, and the office recorded it from this notice. */
  gateCompanyNoticeId: true,
  documents: { orderBy: { uploadedAt: 'asc' }, select: GATE_DOCUMENT_SELECT },
} as const satisfies Prisma.GateChangeSelect;

/** What a company began, as both sides read it. */
export const COMPANY_NOTICE_SELECT = {
  id: true,
  gatePolicyId: true,
  isCancellation: true,
  direction: true,
  changeType: true,
  basis: true,
  effectiveFrom: true,
  reason: true,
  endorsementNumber: true,
  premium: true,
  taxes: true,
  fees: true,
  total: true,
  newCoverage: true,
  sentAt: true,
  sentByName: true,
  state: true,
  answeredAt: true,
  answeredByName: true,
  declineReason: true,
  documents: { orderBy: { uploadedAt: 'asc' }, select: GATE_DOCUMENT_SELECT },
} as const satisfies Prisma.GateCompanyNoticeSelect;

const NOTICE_SELECT = {
  id: true,
  gatePolicyId: true,
  wishesToRenew: true,
  premium: true,
  taxes: true,
  fees: true,
  total: true,
  sumsInsured: true,
  namedPerils: true,
  extensions: true,
  limits: true,
  deductible: true,
  exclusions: true,
  conditions: true,
  sentAt: true,
  sentByName: true,
} as const satisfies Prisma.GateRenewalNoticeSelect;

const REQUEST_OF_POLICY = {
  id: true,
  requestNumber: true,
  officeNameAr: true,
  officeNameEn: true,
  customerName: true,
  insuranceLineCode: true,
  insuranceLineNameAr: true,
  insuranceLineNameEn: true,
  state: true,
} as const satisfies Prisma.GateRequestSelect;

export type GatePolicyRow = Prisma.GatePolicyGetPayload<{
  select: typeof POLICY_SELECT;
}>;
export type GateChangeRow = Prisma.GateChangeGetPayload<{
  select: typeof CHANGE_SELECT;
}>;
export type GateNoticeRow = Prisma.GateRenewalNoticeGetPayload<{
  select: typeof NOTICE_SELECT;
}>;

export type IssuedPolicyRow = Awaited<
  ReturnType<GatePolicyRepository['issuedByCompany']>
>[number];

export type NewGatePolicy = Omit<
  Prisma.GatePolicyUncheckedCreateInput,
  'id' | 'officeOrganizationId' | 'companyOrganizationId' | 'gateRequestId'
>;

/** The database's own words when a number is another request's (`GatePolicy_may_be_issued`). */
export const NUMBER_ALREADY_USED = 'GatePolicy_number_already_used';

const bothSides = (parties: GateParties) => ({
  officeOrganizationId: parties.officeOrganizationId,
  companyOrganizationId: parties.companyOrganizationId,
  gateRequestId: parties.id,
});

@Injectable()
export class GatePolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.client;
  }

  // ── what the issue is judged by ──────────────────────────────────────────────────────────

  async issueFacts(gateRequestId: string) {
    const [request, quotations, application, unanswered] = await Promise.all([
      this.db.gateRequest.findUniqueOrThrow({
        where: { id: gateRequestId },
        select: REQUEST_OF_POLICY,
      }),
      this.db.gateQuotation.findMany({
        where: { gateRequestId },
        orderBy: { versionNumber: 'desc' },
        select: {
          id: true,
          versionNumber: true,
          kind: true,
          quotationNumber: true,
          premium: true,
          taxes: true,
          fees: true,
          total: true,
          currency: true,
          sumsInsured: true,
          limits: true,
          namedPerils: true,
          extensions: true,
          deductible: true,
          exclusions: true,
          conditions: true,
          validUntil: true,
          customerAgreedAt: true,
          customerAgreedByName: true,
          periodStart: true,
          periodEnd: true,
        },
      }),
      this.db.gateApplication.findUnique({
        where: { gateRequestId },
        select: {
          requestedStart: true,
          requestedEnd: true,
          responses: {
            orderBy: { respondedAt: 'desc' },
            take: 1,
            select: { kind: true },
          },
        },
      }),
      this.db.gateInformationRequest.count({
        where: { gateRequestId, answeredAt: null },
      }),
    ]);
    return { request, quotations, application, unanswered };
  }

  /** Who prepared these prices — for «one person prices, another issues». */
  async preparersOf(gateQuotationIds: string[]): Promise<string[]> {
    const drafts = await this.db.companyQuotationDraft.findMany({
      where: { gateQuotationId: { in: gateQuotationIds } },
      select: { preparedByUserId: true },
    });
    return drafts.map((d) => d.preparedByUserId);
  }

  // ── the company's draft ──────────────────────────────────────────────────────────────────

  draft(gateRequestId: string, db: Db = this.db) {
    return db.companyPolicyDraft.findUnique({ where: { gateRequestId } });
  }

  /**
   * Written over the copy the reader had: a colleague who saved in between is not overwritten. The unique
   * index answers two people who both start from nothing.
   */
  async saveDraft(
    tx: Db,
    gateRequestId: string,
    input: {
      form: Prisma.InputJsonValue;
      fileDocumentId?: string;
      userId: string;
    },
    over: Date | null,
  ): Promise<boolean> {
    const { form, fileDocumentId, userId } = input;
    if (over !== null) {
      const { count } = await tx.companyPolicyDraft.updateMany({
        where: { gateRequestId, updatedAt: over },
        data: { form, fileDocumentId, updatedByUserId: userId },
      });
      return count === 1;
    }
    const { count } = await tx.companyPolicyDraft.createMany({
      data: {
        gateRequestId,
        form,
        fileDocumentId,
        startedByUserId: userId,
        updatedByUserId: userId,
      },
      skipDuplicates: true,
    });
    return count === 1;
  }

  /** Taken away by the issue that used it: false when it was saved again in between. */
  async takeDraft(tx: Db, gateRequestId: string, over: Date): Promise<boolean> {
    const { count } = await tx.companyPolicyDraft.deleteMany({
      where: { gateRequestId, updatedAt: over },
    });
    return count === 1;
  }

  /** The company's own copy of a file that was issued, or replaced before it was. */
  async deleteOwnPaper(tx: Db, documentId: string): Promise<void> {
    const where = { id: documentId, category: 'COMPANY_PORTAL_PAPER' } as const;
    if ((await tx.document.count({ where })) === 0) return;
    await tx.documentContent.deleteMany({ where: { documentId } });
    await tx.document.deleteMany({ where });
  }

  // ── policies ─────────────────────────────────────────────────────────────────────────────

  policiesOfRequest(gateRequestId: string, db: Db = this.db) {
    return db.gatePolicy.findMany({
      where: { gateRequestId },
      orderBy: { versionNumber: 'desc' },
      select: POLICY_SELECT,
    });
  }

  /** ⛔ `officePolicyId` is for the office's own code only, and never leaves it in an answer to a company. */
  policy(id: string) {
    return this.db.gatePolicy.findUnique({
      where: { id },
      select: {
        ...POLICY_SELECT,
        officePolicyId: true,
        officeOrganizationId: true,
        companyOrganizationId: true,
        gateRequest: {
          select: {
            ...REQUEST_OF_POLICY,
            rfqInsurerId: true,
            sentByUserId: true,
          },
        },
      },
    });
  }

  async numberUsedElsewhere(
    companyOrganizationId: string,
    policyNumber: string,
    gateRequestId: string,
  ): Promise<boolean> {
    return (
      (await this.db.gatePolicy.count({
        where: {
          companyOrganizationId,
          policyNumber: { equals: policyNumber, mode: 'insensitive' },
          gateRequestId: { not: gateRequestId },
        },
      })) > 0
    );
  }

  createPolicy(tx: Db, parties: GateParties, data: NewGatePolicy) {
    return tx.gatePolicy.create({
      data: { ...bothSides(parties), ...data },
      select: { id: true },
    });
  }

  /** Issued policies whose file has not been read whole by the office's side yet. */
  undelivered(officeOrganizationId: string) {
    return this.db.gatePolicy.findMany({
      where: { officeOrganizationId, deliveredAt: null, returnedAt: null },
      orderBy: { issuedAt: 'asc' },
      select: {
        id: true,
        gateRequestId: true,
        issuedByName: true,
        documents: {
          where: { purpose: 'POLICY_FILE' },
          orderBy: { uploadedAt: 'desc' },
          take: 1,
          select: {
            id: true,
            bytes: true,
            sha256: true,
            encryptionKeyId: true,
          },
        },
        deliveries: {
          orderBy: { attemptedAt: 'desc' },
          take: 1,
          select: { outcome: true, attemptedAt: true, gateDocumentId: true },
        },
      },
    });
  }

  recordDelivery(
    tx: Db,
    parties: GateParties,
    input: {
      gatePolicyId: string;
      gateDocumentId: string | null;
      failureKind: string | null;
    },
  ) {
    return tx.gateDelivery.create({
      data: {
        ...bothSides(parties),
        ...input,
        outcome: input.failureKind === null ? 'DELIVERED' : 'FAILED',
      },
    });
  }

  /** Each of the office's marks on a policy is written once: the `where` names what must still be empty. */
  stampPolicy(
    tx: Db,
    id: string,
    empty: 'deliveredAt' | 'acceptedAt' | 'returnedAt',
    data: Prisma.GatePolicyUncheckedUpdateManyInput,
  ): Promise<{ count: number }> {
    return tx.gatePolicy.updateMany({
      // Received after it went back, or the other way round, is refused by the row itself.
      where: {
        id,
        ...(empty === 'acceptedAt' ? { returnedAt: null } : {}),
        [empty]: null,
      },
      data,
    });
  }

  /** Locks the office's policy, and says whether it still stands where it may go back. */
  async holdIfReturnable(
    tx: Db,
    policyId: string,
    statuses: readonly string[],
  ): Promise<boolean> {
    const rows = await tx.$queryRaw<{ status: string }[]>`
      SELECT "status"::text AS "status" FROM "Policy" WHERE "id" = ${policyId} FOR UPDATE`;
    return statuses.includes(rows.at(0)?.status ?? '');
  }

  stampCustomerAgreed(
    gateQuotationId: string,
    customerAgreedByName: string,
  ): Promise<{ count: number }> {
    return this.db.gateQuotation.updateMany({
      where: { id: gateQuotationId, customerAgreedAt: null },
      data: { customerAgreedAt: new Date(), customerAgreedByName },
    });
  }

  partiesOfQuotation(id: string) {
    return this.db.gateQuotation.findUnique({
      where: { id },
      select: { gateRequestId: true, officeOrganizationId: true },
    });
  }

  /** The price in force after his choice that he has not agreed to yet: an amendment, extended since or not. */
  async priceToAgreeTo(gateRequestId: string): Promise<string | null> {
    const priced = await this.db.gateQuotation.findFirst({
      where: { gateRequestId, kind: { not: 'EXTENSION' } },
      orderBy: { versionNumber: 'desc' },
      select: {
        id: true,
        customerAgreedAt: true,
        gateRequest: { select: { state: true } },
      },
    });
    if (priced === null || priced.customerAgreedAt !== null) return null;
    return CAN_ASK_WHILE_ISSUING.includes(priced.gateRequest.state)
      ? priced.id
      : null;
  }

  // ── the company's issued book ────────────────────────────────────────────────────────────

  /**
   * The policies this company issued and an office received, by end date. A returned version is not in
   * force and is left out; the version that corrected it stands instead.
   */
  async issuedByCompany(companyOrganizationId: string) {
    const rows = await this.db.gatePolicy.findMany({
      where: { companyOrganizationId, returnedAt: null },
      orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        gateRequestId: true,
        policyNumber: true,
        issuedOn: true,
        inceptionDate: true,
        expiryDate: true,
        premium: true,
        taxes: true,
        fees: true,
        total: true,
        currency: true,
        sumsInsured: true,
        limits: true,
        namedPerils: true,
        extensions: true,
        deductible: true,
        exclusions: true,
        conditions: true,
        deliveredAt: true,
        acceptedAt: true,
        gateRequest: {
          select: {
            ...REQUEST_OF_POLICY,
            renewalNotices: {
              orderBy: { sentAt: 'desc' },
              select: NOTICE_SELECT,
            },
          },
        },
        changes: { orderBy: { sentAt: 'asc' }, select: CHANGE_SELECT },
        companyNotices: {
          orderBy: { sentAt: 'desc' },
          select: COMPANY_NOTICE_SELECT,
        },
      },
    });
    return rows.map(
      ({ gateRequest: { renewalNotices, ...gateRequest }, ...row }) => ({
        ...row,
        gateRequest,
        renewalNotices,
      }),
    );
  }

  /** Every request whose price the customer chose, with the moment the company was told. */
  async chosenRequests(
    companyOrganizationId: string,
  ): Promise<{ requestId: string; at: Date }[]> {
    const rows = await this.db.gateRequestEvent.findMany({
      where: {
        companyOrganizationId,
        toState: 'SELECTED',
        OR: [{ fromState: null }, { fromState: { not: 'SELECTED' } }],
      },
      orderBy: { occurredAt: 'asc' },
      select: { gateRequestId: true, occurredAt: true },
    });
    const first = new Map<string, Date>();
    for (const row of rows) {
      if (!first.has(row.gateRequestId)) {
        first.set(row.gateRequestId, row.occurredAt);
      }
    }
    return [...first].map(([requestId, at]) => ({ requestId, at }));
  }

  /** Every version, a returned one too: it was issued, and it was delivered. */
  async everyVersion(
    companyOrganizationId: string,
  ): Promise<
    { requestId: string; issuedAt: Date; deliveredAt: Date | null }[]
  > {
    const rows = await this.db.gatePolicy.findMany({
      where: { companyOrganizationId },
      select: { gateRequestId: true, issuedAt: true, deliveredAt: true },
    });
    return rows.map(({ gateRequestId, ...row }) => ({
      requestId: gateRequestId,
      ...row,
    }));
  }

  // ── changes after issue ──────────────────────────────────────────────────────────────────

  changesOfRequest(gateRequestId: string) {
    return this.db.gateChange.findMany({
      where: { gateRequestId },
      orderBy: { sentAt: 'asc' },
      select: CHANGE_SELECT,
    });
  }

  /** The office's own reading: which endorsement of its each change is. ⛔ Never handed to a company. */
  changesForOffice(gateRequestId: string) {
    return this.db.gateChange.findMany({
      where: { gateRequestId },
      orderBy: { sentAt: 'asc' },
      select: { ...CHANGE_SELECT, officeEndorsementId: true },
    });
  }

  companyNoticesOf(gateRequestId: string) {
    return this.db.gateCompanyNotice.findMany({
      where: { gateRequestId },
      orderBy: { sentAt: 'desc' },
      select: COMPANY_NOTICE_SELECT,
    });
  }

  change(id: string) {
    return this.db.gateChange.findUnique({
      where: { id },
      select: {
        ...CHANGE_SELECT,
        gateRequestId: true,
        officeOrganizationId: true,
        companyOrganizationId: true,
      },
    });
  }

  createChange(
    tx: Db,
    parties: GateParties,
    data: Omit<
      Prisma.GateChangeUncheckedCreateInput,
      'officeOrganizationId' | 'companyOrganizationId' | 'gateRequestId'
    >,
  ) {
    return tx.gateChange.create({
      data: { ...bothSides(parties), ...data },
      select: { id: true },
    });
  }

  /** A change that reached the company while the office's own step after it did not finish. */
  async isWaitingForAnAnswer(officeEndorsementId: string): Promise<boolean> {
    return (
      (await this.db.gateChange.count({
        where: { officeEndorsementId, state: 'SENT' },
      })) > 0
    );
  }

  answerChange(
    tx: Db,
    id: string,
    data: Prisma.GateChangeUncheckedUpdateManyInput,
  ): Promise<{ count: number }> {
    return tx.gateChange.updateMany({ where: { id, state: 'SENT' }, data });
  }

  unlandedChanges(officeOrganizationId: string) {
    return this.db.gateChange.findMany({
      where: { officeOrganizationId, state: { not: 'SENT' }, landedAt: null },
      orderBy: { answeredAt: 'asc' },
      select: {
        id: true,
        officeEndorsementId: true,
        sentAt: true,
        isCancellation: true,
        direction: true,
        state: true,
        premium: true,
        answeredAt: true,
        sentByUserId: true,
      },
    });
  }

  stampChangeLanded(id: string): Promise<{ count: number }> {
    return this.db.gateChange.updateMany({
      where: { id, landedAt: null },
      data: { landedAt: new Date() },
    });
  }

  // ── renewal notices ──────────────────────────────────────────────────────────────────────

  createNotice(
    parties: GateParties,
    data: Omit<
      Prisma.GateRenewalNoticeUncheckedCreateInput,
      'officeOrganizationId' | 'companyOrganizationId' | 'gateRequestId'
    >,
  ) {
    return this.db.gateRenewalNotice.create({
      data: { ...bothSides(parties), ...data },
      select: { id: true },
    });
  }

  /**
   * Notices for policies this office holds and whose renewal is open, that its own record does not name
   * yet. With no open renewal a notice waits: it opens nothing by itself.
   */
  /** The office's own system account: what a company sent is not the act of any of its employees. */
  async officeSystemUserId(): Promise<string | null> {
    const system = await this.db.user.findFirst({
      where: { email: SYSTEM_ACCOUNT_EMAIL },
      select: { id: true },
    });
    return system?.id ?? null;
  }

  async noticesToLand() {
    const cases = await this.db.renewalCase.findMany({
      where: {
        status: { notIn: ['RENEWED', 'LAPSED', 'CANCELLED'] },
        policy: { source: 'INSURER_PORTAL' },
      },
      select: {
        id: true,
        policy: { select: { gatePolicyId: true } },
        insurerNotices: { select: { gateNoticeId: true } },
      },
    });
    // By request: a notice sent on a version the company corrected afterwards is about the same policy.
    const versions = await this.db.gatePolicy.findMany({
      where: { id: { in: cases.flatMap((c) => c.policy.gatePolicyId ?? []) } },
      select: { id: true, gateRequestId: true },
    });
    const caseOf = new Map(
      versions.flatMap((v) => {
        const open = cases.find((c) => c.policy.gatePolicyId === v.id);
        return open === undefined ? [] : [[v.gateRequestId, open] as const];
      }),
    );
    if (caseOf.size === 0) return [];
    const notices = await this.db.gateRenewalNotice.findMany({
      where: { gateRequestId: { in: [...caseOf.keys()] } },
      orderBy: { sentAt: 'asc' },
      select: {
        ...NOTICE_SELECT,
        gateRequestId: true,
        gateRequest: { select: { sentByUserId: true } },
      },
    });
    return notices.flatMap((notice) => {
      const open = caseOf.get(notice.gateRequestId);
      if (
        open === undefined ||
        open.insurerNotices.some((n) => n.gateNoticeId === notice.id)
      ) {
        return [];
      }
      return [{ renewalCaseId: open.id, notice }];
    });
  }

  // ── the company's own receipts ───────────────────────────────────────────────────────────

  /** What was received stays received when the policy is corrected: it is read by request, not by version. */
  async receipts(gateRequestIds: string[], db: Db = this.db) {
    const versions = await db.gatePolicy.findMany({
      where: { gateRequestId: { in: gateRequestIds } },
      select: { id: true, gateRequestId: true },
    });
    const requestOf = new Map(versions.map((v) => [v.id, v.gateRequestId]));
    const rows = await db.companyReceipt.findMany({
      where: { gatePolicyId: { in: [...requestOf.keys()] } },
      orderBy: [{ receivedOn: 'asc' }, { recordedAt: 'asc' }],
    });
    return rows.map((row) => ({
      ...row,
      gateRequestId: requestOf.get(row.gatePolicyId),
    }));
  }

  receipt(id: string) {
    return this.db.companyReceipt.findUnique({ where: { id } });
  }

  /** Two receipts written at one moment are read one after the other: neither passes what is due. */
  async createReceipt(
    gateRequestId: string,
    data: Omit<Prisma.CompanyReceiptUncheckedCreateInput, 'organizationId'>,
    mayBeTaken: (
      already: { amount: Prisma.Decimal; withdrawnAt: Date | null }[],
    ) => void,
  ) {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('company-receipt:' || ${gateRequestId}, 0))`;
      mayBeTaken(await this.receipts([gateRequestId], tx));
      return tx.companyReceipt.create({ data, select: { id: true } });
    });
  }

  /**
   * MODULE 17 — what a confirmed transfer carried for each policy of the portal, written as received: the
   * same lock and the same reading as a typed one.
   */
  async createReceiptsOfTransfer(
    tx: Db,
    lines: readonly {
      id: string;
      gatePolicyId: string | null;
      total: Prisma.Decimal;
    }[],
    data: Pick<
      Prisma.CompanyReceiptUncheckedCreateInput,
      'receivedOn' | 'reference' | 'recordedByUserId'
    >,
    mayBeTaken: (input: {
      amount: Prisma.Decimal;
      policy: Awaited<ReturnType<GatePolicyRepository['dueOf']>>;
      already: Awaited<ReturnType<GatePolicyRepository['receipts']>>;
    }) => void,
  ): Promise<void> {
    const issued = await tx.gatePolicy.findMany({
      where: { id: { in: lines.flatMap((l) => l.gatePolicyId ?? []) } },
      select: { id: true, gateRequestId: true },
    });
    const requestOf = new Map(issued.map((p) => [p.id, p.gateRequestId]));
    for (const requestId of [...new Set(requestOf.values())].sort()) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('company-receipt:' || ${requestId}, 0))`;
    }
    for (const line of lines) {
      const requestId = requestOf.get(line.gatePolicyId ?? '');
      if (line.gatePolicyId === null || requestId === undefined) continue;
      mayBeTaken({
        amount: line.total,
        policy: await this.dueOf(requestId, tx),
        already: await this.receipts([requestId], tx),
      });
      await tx.companyReceipt.create({
        data: {
          ...data,
          gatePolicyId: line.gatePolicyId,
          gateTransferLineId: line.id,
          amount: line.total,
        },
      });
    }
  }

  /** The version that holds for a request, with what its confirmed changes add or give back. */
  dueOf(gateRequestId: string, db: Db = this.db) {
    return db.gatePolicy.findFirstOrThrow({
      where: { gateRequestId },
      orderBy: { versionNumber: 'desc' },
      select: {
        policyNumber: true,
        total: true,
        changes: { select: { state: true, direction: true, total: true } },
      },
    });
  }

  withdrawReceipt(
    id: string,
    withdrawnByUserId: string,
    withdrawnReason: string,
  ): Promise<{ count: number }> {
    return this.db.companyReceipt.updateMany({
      where: { id, withdrawnAt: null },
      data: { withdrawnAt: new Date(), withdrawnByUserId, withdrawnReason },
    });
  }

  // ── the company's own card ───────────────────────────────────────────────────────────────

  companyCard(organizationId: string) {
    return this.db.organization.findUnique({
      where: { id: organizationId },
      select: {
        legalName: true,
        legalNameAr: true,
        address: true,
        phone: true,
        email: true,
        website: true,
        quotationEmail: true,
        claimsEmail: true,
        companyRestDays: true,
      },
    });
  }

  updateCompanyCard(
    organizationId: string,
    data: Pick<
      Prisma.OrganizationUncheckedUpdateInput,
      | 'address'
      | 'phone'
      | 'email'
      | 'website'
      | 'quotationEmail'
      | 'claimsEmail'
      | 'companyRestDays'
    >,
  ) {
    return this.db.organization.update({
      where: { id: organizationId },
      data,
      select: { id: true },
    });
  }

  // ── the office's own rows ────────────────────────────────────────────────────────────────

  opportunityOfLine(rfqInsurerId: string) {
    return this.db.rFQInsurer.findUnique({
      where: { id: rfqInsurerId },
      select: {
        rfq: {
          select: {
            opportunityId: true,
            opportunity: { select: { customerId: true } },
          },
        },
      },
    });
  }

  /** The office's policy for this opportunity, with what its invoice looks like. */
  officePolicy(opportunityId: string) {
    return this.db.policy.findUnique({
      where: { opportunityId },
      select: {
        id: true,
        status: true,
        source: true,
        gatePolicyId: true,
        policyNumber: true,
        issuedPremium: true,
        inceptionDate: true,
        expiryDate: true,
        _count: { select: { schedules: { where: { effectiveTo: null } } } },
        invoices: {
          // Its own invoice: one raised for an endorsement is not the policy's figures.
          where: {
            status: { not: 'CANCELLED' },
            openingBalance: { is: null },
            endorsementId: null,
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            taxAmount: true,
            feesAmount: true,
            totalAmount: true,
            _count: {
              select: {
                receipts: {
                  where: { cancelledAt: null, cancelsReceiptId: null },
                },
              },
            },
            instalments: {
              orderBy: { sequence: 'asc' },
              select: { amount: true, dueDate: true },
            },
          },
        },
      },
    });
  }

  /** The policy the office had written down by hand is this one: it is marked, and nothing else moves. */
  adoptOfficePolicy(id: string, gatePolicyId: string) {
    return this.db.policy.updateMany({
      where: { id, gatePolicyId: null },
      data: { source: 'INSURER_PORTAL', gatePolicyId },
    });
  }

  endorsementToSend(id: string) {
    return this.db.endorsement.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        changeType: true,
        status: true,
        effectiveFrom: true,
        targetCoverage: true,
        newBeneficiaries: true,
        noticeDocumentId: true,
        discardedAt: true,
        cancellation: { select: { reason: true } },
        policy: { select: { id: true, source: true, gatePolicyId: true } },
      },
    });
  }
}
