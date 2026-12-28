import { PEOPLE_ONLY } from '../common/org-context/system-account';
import { Injectable } from '@nestjs/common';
import type {
  ClaimCompanyDecisionKind,
  ClaimNoticeChannel,
  ClaimPapersEventKind,
  ClaimStatus,
  Prisma,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { storeUploadedFile } from './document.repository';
import { CLAIM_WITH_COMPANY_STATES } from '../modules/claim/claim-follow.config';

export interface StoredPaperInput {
  fileName: string;
  contentType: string;
  bytes: Buffer;
}

/**
 * MODULE 10 — the rows a FOLLOWED claim gains: the company's decision as it arrived, the stamp of
 * telling the customer, the papers' two events, the responsible employee's changes, the office's
 * own list of required papers and the uploaded papers themselves.
 *
 * Every write that moves a claim's state is handed a transaction by
 * `WorkflowTransitionService.transition({ inTransaction })`, so the row and the move commit or
 * fail together. Nothing here assigns `status`.
 */
@Injectable()
export class ClaimFollowRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── The company's own period ────────────────────────────────────────────────────────────

  /** The claim response period of the company's agreement IN FORCE, or null. */
  async agreementClaimResponseDays(insurerId: string): Promise<number | null> {
    const row = await this.prisma.client.insurerAgreement.findFirst({
      where: { insurerId, effectiveTo: null },
      select: { claimResponseDays: true },
    });
    return row?.claimResponseDays ?? null;
  }

  /**
   * Decision 229 answer 11 — the two contact columns of a claim's customer, still ENCRYPTED.
   * Read from the customer's own row each time; nothing is copied onto the claim.
   */
  customerContactEnc(customerId: string) {
    return this.prisma.client.customer.findUnique({
      where: { id: customerId },
      select: { contactPhoneEnc: true, contactEmailEnc: true },
    });
  }

  /** The office's own «راكد» limit, or null while the office has set none. */
  async officeStaleDays(organizationId: string): Promise<number | null> {
    const row = await this.prisma.client.organization.findUnique({
      where: { id: organizationId },
      select: { claimStaleDays: true },
    });
    return row?.claimStaleDays ?? null;
  }

  setOfficeStaleDays(organizationId: string, days: number | null) {
    return this.prisma.client.organization.update({
      where: { id: organizationId },
      data: { claimStaleDays: days },
      select: { claimStaleDays: true },
    });
  }

  // ─── Sent, papers ────────────────────────────────────────────────────────────────────────

  historyRow(
    tx: TenantTransactionClient,
    input: {
      claimId: string;
      fromStatus: ClaimStatus;
      toStatus: ClaimStatus;
      changedByUserId: string;
    },
  ) {
    return tx.claimStatusHistory.create({ data: input });
  }

  papersEvent(
    tx: TenantTransactionClient,
    input: {
      claimId: string;
      kind: ClaimPapersEventKind;
      onDate: Date;
      note: string | null;
      recordedByUserId: string;
    },
  ) {
    return tx.claimPapersEvent.create({ data: input });
  }

  /**
   * A papers event on a claim whose STATE does not change (a second request while already
   * «asked for papers», or completeness recorded while «sent»). The event and the claim's
   * papers-complete date are one transaction; the update is conditional on the claim still being
   * with the company, which is the race gate.
   */
  async papersEventInPlace(input: {
    claimId: string;
    kind: ClaimPapersEventKind;
    onDate: Date;
    note: string | null;
    recordedByUserId: string;
  }): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const moved = await tx.claim.updateMany({
        where: {
          id: input.claimId,
          status: { in: [...CLAIM_WITH_COMPANY_STATES] },
        },
        data: {
          papersCompleteOn: input.kind === 'COMPLETE' ? input.onDate : null,
        },
      });
      if (moved.count === 0) return false;
      await tx.claimPapersEvent.create({ data: input });
      return true;
    });
  }

  // ─── The company's decision ──────────────────────────────────────────────────────────────

  /** The decision no other decision corrects — the one in force — or null. */
  decisionInForce(claimId: string) {
    return this.prisma.client.claimCompanyDecision.findFirst({
      where: { claimId, correctedBy: null },
      orderBy: { recordedAt: 'desc' },
    });
  }

  async createDecision(
    tx: TenantTransactionClient,
    input: {
      claimId: string;
      decision: ClaimCompanyDecisionKind;
      decidedOn: Date;
      approvedAmount: Prisma.Decimal | null;
      moneyThroughOffice: boolean | null;
      companyReason: string | null;
      correctsDecisionId: string | null;
      correctionReason: string | null;
      recordedByUserId: string;
      paper: StoredPaperInput | null;
      paperIsMedical: boolean;
    },
  ) {
    const document = input.paper
      ? await storeUploadedFile(tx, {
          category: input.paperIsMedical
            ? 'CLAIM_MEDICAL_PAPER'
            : 'CLAIM_PAPER',
          classification: input.paperIsMedical
            ? 'HIGHLY_CONFIDENTIAL'
            : 'CONFIDENTIAL',
          fileName: input.paper.fileName,
          contentType: input.paper.contentType,
          bytes: input.paper.bytes,
          uploadedByUserId: input.recordedByUserId,
        })
      : null;
    return tx.claimCompanyDecision.create({
      data: {
        claimId: input.claimId,
        decision: input.decision,
        decidedOn: input.decidedOn,
        approvedAmount: input.approvedAmount,
        moneyThroughOffice: input.moneyThroughOffice,
        companyReason: input.companyReason,
        correctsDecisionId: input.correctsDecisionId,
        correctionReason: input.correctionReason,
        recordedByUserId: input.recordedByUserId,
        documentId: document?.id ?? null,
      },
    });
  }

  /**
   * A correction recorded while the claim is ALREADY «company decided»: no state changes, so the
   * transition engine is not involved — the write is conditional on that state instead.
   */
  async createDecisionInPlace(input: NewCompanyDecision) {
    return this.prisma.client.$transaction(async (tx) => {
      const held = await tx.claim.updateMany({
        where: { id: input.claimId, status: 'COMPANY_DECIDED' },
        data: { lateSince: null },
      });
      if (held.count === 0) return null;
      return this.createDecision(tx, input);
    });
  }

  findDecision(id: string) {
    return this.prisma.client.claimCompanyDecision.findUnique({
      where: { id },
      include: {
        correctedBy: { select: { id: true } },
        document: {
          select: { fileName: true, category: true, classification: true },
        },
      },
    });
  }

  // ─── Reopening (decision 231) ────────────────────────────────────────────────────────────

  /** The reopening row, written in the transaction that moves the claim out of «closed». */
  createReopening(
    tx: TenantTransactionClient,
    input: {
      claimId: string;
      reason: string;
      closedReason: string | null;
      closedWithoutTellingCustomer: boolean;
      returnedToStatus: ClaimStatus;
      reopenedByUserId: string;
    },
  ) {
    return tx.claimReopening.create({ data: input });
  }

  // ─── Telling the customer ────────────────────────────────────────────────────────────────

  createNotice(
    tx: TenantTransactionClient,
    input: {
      claimId: string;
      decisionId: string;
      toldByUserId: string;
      toldAt: Date;
      channel: ClaimNoticeChannel;
      whatWasTold: string;
      recordedByUserId: string;
    },
  ) {
    return tx.claimCustomerNotice.create({ data: input });
  }

  // ─── The responsible employee ────────────────────────────────────────────────────────────

  /**
   * One claim passes to another employee. Conditional on the employee it is being taken FROM
   * (two people reassigning at once: the second matches nothing), and the change row is written
   * in the same transaction.
   */
  async reassign(input: {
    claimId: string;
    fromUserId: string | null;
    toUserId: string;
    reason: string;
    changedByUserId: string;
  }): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const moved = await tx.claim.updateMany({
        where: { id: input.claimId, responsibleUserId: input.fromUserId },
        data: { responsibleUserId: input.toUserId },
      });
      if (moved.count === 0) return false;
      await tx.claimResponsibleChange.create({ data: input });
      return true;
    });
  }

  /** The OPEN claims an employee is responsible for — what he passes on when he leaves. */
  openClaimIdsOf(userId: string): Promise<{ id: string }[]> {
    return this.prisma.client.claim.findMany({
      where: {
        responsibleUserId: userId,
        status: { not: 'CLOSED' },
        discardedAt: null,
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  countOpenClaimsOf(userId: string): Promise<number> {
    return this.prisma.client.claim.count({
      where: {
        responsibleUserId: userId,
        status: { not: 'CLOSED' },
        discardedAt: null,
      },
    });
  }

  /** An active user of THIS office (the tenant scope makes «this office» structural). */
  findActiveUser(id: string) {
    return this.prisma.client.user.findFirst({
      where: { id, isActive: true },
      select: { id: true },
    });
  }

  /** Who a claim may be passed to: the office's active users, by name. */
  activeUsers(): Promise<{ id: string; fullName: string }[]> {
    return this.prisma.client.user.findMany({
      where: { ...PEOPLE_ONLY, isActive: true },
      select: { id: true, fullName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: 500,
    });
  }

  /**
   * Who holds open claims — ACTIVE OR NOT. The employee who left is exactly the one whose
   * claims must pass on, and `activeUsers()` cannot name him.
   */
  async openClaimHolders(): Promise<
    { id: string; fullName: string; isActive: boolean; openClaims: number }[]
  > {
    const groups = await this.prisma.client.claim.groupBy({
      by: ['responsibleUserId'],
      where: {
        responsibleUserId: { not: null },
        status: { not: 'CLOSED' },
        discardedAt: null,
      },
      _count: { _all: true },
    });
    const ids = groups
      .map((g) => g.responsibleUserId)
      .filter((id): id is string => id !== null);
    if (ids.length === 0) return [];
    const users = await this.prisma.client.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, fullName: true, isActive: true },
      orderBy: [{ isActive: 'asc' }, { fullName: 'asc' }, { id: 'asc' }],
    });
    const count = new Map(
      groups.map((g) => [g.responsibleUserId, g._count._all] as const),
    );
    return users.map((u) => ({ ...u, openClaims: count.get(u.id) ?? 0 }));
  }

  // ─── The loss adjuster, a light record ───────────────────────────────────────────────────

  upsertAdjuster(input: {
    claimId: string;
    name: string;
    firm: string | null;
    licenceNumber: string | null;
    licenceExpiresOn: Date | null;
  }) {
    const { claimId, ...fields } = input;
    return this.prisma.client.adjuster.upsert({
      where: { claimId },
      create: { claimId, ...fields },
      update: fields,
    });
  }

  // ─── Papers ──────────────────────────────────────────────────────────────────────────────

  requiredPapers(lineFamily: string, includeRetired = false) {
    return this.prisma.client.claimRequiredPaper.findMany({
      where: { lineFamily, ...(includeRetired ? {} : { retiredAt: null }) },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  allRequiredPapers() {
    return this.prisma.client.claimRequiredPaper.findMany({
      orderBy: [
        { lineFamily: 'asc' },
        { displayOrder: 'asc' },
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
    });
  }

  findRequiredPaper(id: string) {
    return this.prisma.client.claimRequiredPaper.findUnique({ where: { id } });
  }

  async createRequiredPaper(input: {
    lineFamily: string;
    title: string;
    isMedical: boolean;
    createdByUserId: string;
  }) {
    const last = await this.prisma.client.claimRequiredPaper.aggregate({
      where: { lineFamily: input.lineFamily },
      _max: { displayOrder: true },
    });
    return this.prisma.client.claimRequiredPaper.create({
      data: { ...input, displayOrder: (last._max.displayOrder ?? 0) + 1 },
    });
  }

  async retireRequiredPaper(id: string): Promise<boolean> {
    const done = await this.prisma.client.claimRequiredPaper.updateMany({
      where: { id, retiredAt: null },
      data: { retiredAt: new Date() },
    });
    return done.count === 1;
  }

  /** The file and its link to the claim, in one transaction. */
  storePaper(input: {
    claimId: string;
    docType: string;
    requiredPaperId: string | null;
    isMedical: boolean;
    uploadedByUserId: string;
    file: StoredPaperInput;
  }) {
    return this.prisma.client.$transaction(async (tx) => {
      const document = await storeUploadedFile(tx, {
        category: input.isMedical ? 'CLAIM_MEDICAL_PAPER' : 'CLAIM_PAPER',
        classification: input.isMedical
          ? 'HIGHLY_CONFIDENTIAL'
          : 'CONFIDENTIAL',
        fileName: input.file.fileName,
        contentType: input.file.contentType,
        bytes: input.file.bytes,
        uploadedByUserId: input.uploadedByUserId,
      });
      return tx.claimDocument.create({
        data: {
          claimId: input.claimId,
          documentId: document.id,
          docType: input.docType,
          requiredPaperId: input.requiredPaperId,
        },
        include: { document: true },
      });
    });
  }

  findClaimPaper(claimDocumentId: string) {
    return this.prisma.client.claimDocument.findUnique({
      where: { id: claimDocumentId },
      include: { document: true },
    });
  }

  // ─── Lateness, for the list's order ──────────────────────────────────────────────────────

  async markLate(claimId: string, since: Date): Promise<void> {
    await this.prisma.client.claim.updateMany({
      where: { id: claimId, lateSince: null },
      data: { lateSince: since },
    });
  }

  async clearLate(claimId: string): Promise<void> {
    await this.prisma.client.claim.updateMany({
      where: { id: claimId, lateSince: { not: null } },
      data: { lateSince: null },
    });
  }
}

/** What `createDecision` is handed — named, so the in-place correction takes the same shape. */
type NewCompanyDecision = Parameters<
  ClaimFollowRepository['createDecision']
>['1'];
