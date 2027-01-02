import { type WorkScope, ownedBy } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import type {
  MandateEventKind,
  MandateGap,
  MandateKind,
  MandateLinkCloseReason,
  MandateLinkPurpose,
  MandateTextKind,
  MandateTextVersion,
  MandateWarnedOperation,
  MandateWarning,
  Prisma,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { stoppedLines } from './reference-row.repository';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { storeUploadedFile } from './document.repository';
import type { LineRef, StoredFileInput } from './broker-relations.repository';
import {
  INSURANCE_LINE_NAME_INCLUDE,
  insuranceLineNameAr,
} from './insurance-line-names';

const MANDATE_INCLUDE = {
  customer: {
    select: {
      id: true,
      legalName: true,
      ownerUserId: true,
      customerType: true,
    },
  },
  textVersion: { select: { versionNumber: true } },
  signedDocument: { select: { id: true, fileName: true } },
  opportunity: { select: { id: true, createdAt: true } },
  lines: { orderBy: { nameShown: 'asc' } },
  events: { orderBy: { at: 'asc' } },
  links: { orderBy: { createdAt: 'desc' } },
} satisfies Prisma.MandateInclude;

export type MandateRow = Prisma.MandateGetPayload<{
  include: typeof MANDATE_INCLUDE;
}>;

const LINK_INCLUDE = {
  mandate: { include: { ...MANDATE_INCLUDE, customer: true } },
} satisfies Prisma.MandateLinkInclude;

export type MandateLinkRow = Prisma.MandateLinkGetPayload<{
  include: typeof LINK_INCLUDE;
}>;

export interface NamedLine extends LineRef {
  nameShown: string;
}

export interface CreateMandateInput {
  customerId: string;
  kind: MandateKind;
  opportunityId: string | null;
  text: MandateTextVersion;
  customerNameShown: string;
  officeNameShown: string;
  startsOn: Date;
  endsOn: Date | null;
  replacesMandateId: string | null;
  lines: NamedLine[];
  actor: { id: string; name: string };
}

export interface NewLink {
  purpose: MandateLinkPurpose;
  tokenHash: string;
  expiresAt: Date | null;
  createdByUserId: string | null;
}

/** What the act was about: whose file, which line, which request. */
export interface WarnedSubject {
  customerId: string;
  ownerUserId: string;
  opportunityId: string | null;
  line: LineRef;
  lineName: string | null;
}

const ENDED = {
  kind: {
    in: [
      'WITHDRAWN_BY_CUSTOMER',
      'WITHDRAWAL_RECORDED',
      'REPLACED',
    ] satisfies MandateEventKind[],
  },
};

export type MandateListView = 'WAITING' | 'ENDING' | 'ALL';

@Injectable()
export class MandateRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Which of these lines the provider has stopped. */
  stoppedLines(ids: readonly (string | null | undefined)[]) {
    return stoppedLines(this.prisma.client, ids);
  }

  // ─── The text ────────────────────────────────────────────────────────────────────────────

  findTextInForce(kind: MandateTextKind): Promise<MandateTextVersion | null> {
    return this.prisma.client.mandateTextVersion.findFirst({
      where: { kind },
      orderBy: { versionNumber: 'desc' },
    });
  }

  findTextSeries(kind: MandateTextKind): Promise<MandateTextVersion[]> {
    return this.prisma.client.mandateTextVersion.findMany({
      where: { kind },
      orderBy: { versionNumber: 'desc' },
    });
  }

  /** A version that is already there is refused by `@@unique([organizationId, kind, versionNumber])`. */
  createText(input: {
    kind: MandateTextKind;
    versionNumber: number;
    bodyAr: string;
    publishedByUserId: string | null;
    publishedByNameShown: string | null;
  }): Promise<MandateTextVersion> {
    return this.prisma.client.mandateTextVersion.create({ data: input });
  }

  // ─── What a mandate is made of ───────────────────────────────────────────────────────────

  findCustomer(id: string) {
    return this.prisma.client.customer.findUnique({ where: { id } });
  }

  findOpportunity(id: string) {
    return this.prisma.client.opportunity.findUnique({
      where: { id },
      select: {
        id: true,
        customerId: true,
        insuranceProgram: {
          select: { lines: { select: { insuranceLineId: true } } },
        },
      },
    });
  }

  /** The customer's requests, newest first, each with the lines its programme names. */
  async customerRequests(customerId: string) {
    const rows = await this.prisma.client.opportunity.findMany({
      where: { customerId, status: { in: ['NEEDS_CONFIRMED', 'RFQ_ISSUED'] } },
      select: {
        id: true,
        createdAt: true,
        insuranceProgram: {
          select: {
            lines: {
              select: {
                insuranceLine: true,
                insuranceLineId: true,
                officeInsuranceLineId: true,
                ...INSURANCE_LINE_NAME_INCLUDE,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      lines: (row.insuranceProgram?.lines ?? []).flatMap((line) => {
        const id = line.insuranceLineId ?? line.officeInsuranceLineId;
        return id === null
          ? []
          : [{ id, nameAr: insuranceLineNameAr(line) ?? line.insuranceLine }];
      }),
    }));
  }

  async namedLines(ids: readonly string[]): Promise<Map<string, NamedLine>> {
    const where = { id: { in: [...ids] } };
    const select = { id: true, nameAr: true } as const;
    const platform = await this.prisma.client.insuranceLine.findMany({
      where,
      select,
    });
    const office = await this.prisma.client.officeInsuranceLine.findMany({
      where,
      select,
    });
    return new Map<string, NamedLine>([
      ...platform.map(
        (row) =>
          [
            row.id,
            {
              insuranceLineId: row.id,
              officeInsuranceLineId: null,
              nameShown: row.nameAr,
            },
          ] as const,
      ),
      ...office.map(
        (row) =>
          [
            row.id,
            {
              insuranceLineId: null,
              officeInsuranceLineId: row.id,
              nameShown: row.nameAr,
            },
          ] as const,
      ),
    ]);
  }

  /** Every line the office may name: the shared list and its own additions. */
  async allLines(): Promise<{ id: string; nameAr: string }[]> {
    const select = { id: true, nameAr: true } as const;
    const orderBy = { nameAr: 'asc' } as const;
    const platform = await this.prisma.client.insuranceLine.findMany({
      where: { isActive: true },
      select,
      orderBy,
    });
    const office = await this.prisma.client.officeInsuranceLine.findMany({
      select,
      orderBy,
    });
    return [...platform, ...office];
  }

  // ─── Mandates ────────────────────────────────────────────────────────────────────────────

  find(id: string): Promise<MandateRow | null> {
    return this.prisma.client.mandate.findUnique({
      where: { id },
      include: MANDATE_INCLUDE,
    });
  }

  forCustomer(customerId: string): Promise<MandateRow[]> {
    return this.prisma.client.mandate.findMany({
      where: { customerId },
      include: MANDATE_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  /** One page of a view, and how many stand behind each of the three. */
  async page(input: {
    view: MandateListView;
    ownerUserId: WorkScope | null;
    today: Date;
    /** `null`: nothing is «about to end». */
    endingBy: Date | null;
    skip: number;
    take: number;
  }): Promise<{
    rows: MandateRow[];
    counts: Record<MandateListView, number>;
  }> {
    const owned: Prisma.MandateWhereInput =
      input.ownerUserId === null
        ? {}
        : { customer: ownedBy(input.ownerUserId) };
    const where: Record<MandateListView, Prisma.MandateWhereInput> = {
      WAITING: { ...owned, events: { none: {} } },
      ENDING: {
        ...owned,
        endsOn:
          input.endingBy === null
            ? { in: [] }
            : { gte: input.today, lte: input.endingBy },
        events: {
          some: {
            kind: {
              in: ['CONFIRMED_BY_CUSTOMER', 'CONFIRMED_BY_SIGNED_PAPER'],
            },
          },
          none: ENDED,
        },
      },
      ALL: owned,
    };
    const { mandate } = this.prisma.client;
    const [WAITING, ENDING, ALL] = await Promise.all([
      mandate.count({ where: where.WAITING }),
      mandate.count({ where: where.ENDING }),
      mandate.count({ where: where.ALL }),
    ]);
    const rows = await mandate.findMany({
      where: where[input.view],
      include: MANDATE_INCLUDE,
      orderBy:
        input.view === 'ENDING'
          ? [{ endsOn: 'asc' }, { id: 'asc' }]
          : [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: input.skip,
      take: input.take,
    });
    return { rows, counts: { WAITING, ENDING, ALL } };
  }

  private create(
    tx: TenantTransactionClient,
    input: CreateMandateInput,
    method: 'CUSTOMER_LINK' | 'SIGNED_PAPER',
    signedDocumentId: string | null,
  ) {
    return tx.mandate.create({
      data: {
        customerId: input.customerId,
        kind: input.kind,
        method,
        opportunityId: input.opportunityId,
        textVersionId: input.text.id,
        textShown: input.text.bodyAr,
        customerNameShown: input.customerNameShown,
        officeNameShown: input.officeNameShown,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        replacesMandateId: input.replacesMandateId,
        signedDocumentId,
        createdByUserId: input.actor.id,
        createdByNameShown: input.actor.name,
        lines: { create: input.lines },
      },
      select: { id: true },
    });
  }

  /** Two people asking the same customer for the same mandate at once: the second one waits here. */
  private async lockCustomer(tx: TenantTransactionClient, customerId: string) {
    await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${customerId} FOR UPDATE`;
  }

  /** A mandate the customer is asked for, and the link that asks. `null`: one is already waiting. */
  createRequested(
    input: CreateMandateInput,
    link: NewLink,
  ): Promise<{ id: string; linkId: string } | null> {
    return this.prisma.client.$transaction(async (tx) => {
      await this.lockCustomer(tx, input.customerId);
      const waiting = await tx.mandate.findMany({
        where: {
          customerId: input.customerId,
          kind: input.kind,
          opportunityId: input.opportunityId,
          events: { none: {} },
        },
        select: { lines: true },
      });
      const same = waiting.some((mandate) =>
        input.lines.every((line) =>
          mandate.lines.some(
            (l) =>
              l.insuranceLineId === line.insuranceLineId &&
              l.officeInsuranceLineId === line.officeInsuranceLineId,
          ),
        ),
      );
      if (same) return null;
      const mandate = await this.create(tx, input, 'CUSTOMER_LINK', null);
      const created = await tx.mandateLink.create({
        data: { ...link, mandateId: mandate.id },
        select: { id: true },
      });
      return { id: mandate.id, linkId: created.id };
    });
  }

  createOnPaper(
    input: CreateMandateInput,
    file: StoredFileInput,
  ): Promise<{ id: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const document = await storeUploadedFile(tx, {
        category: 'SIGNED_MANDATE',
        ...file,
        uploadedByUserId: input.actor.id,
      });
      const mandate = await this.create(tx, input, 'SIGNED_PAPER', document.id);
      await this.event(
        tx,
        mandate.id,
        'CONFIRMED_BY_SIGNED_PAPER',
        input.actor,
      );
      if (input.replacesMandateId !== null) {
        await this.replace(tx, input.replacesMandateId, input.actor);
      }
      return mandate;
    });
  }

  private event(
    tx: TenantTransactionClient,
    mandateId: string,
    kind: MandateEventKind,
    actor: { id: string; name: string } | null,
    note: string | null = null,
  ) {
    return tx.mandateEvent.create({
      data: {
        mandateId,
        kind,
        actorUserId: actor?.id ?? null,
        actorNameShown: actor?.name ?? null,
        note,
      },
    });
  }

  /** The older mandate ends the moment the newer one is confirmed; one already ended stays so. */
  private async replace(
    tx: TenantTransactionClient,
    mandateId: string,
    actor: { id: string; name: string },
  ) {
    const ended = await tx.mandateEvent.count({
      where: { mandateId, ...ENDED },
    });
    if (ended === 0) await this.event(tx, mandateId, 'REPLACED', actor);
    await this.closeLinks(tx, mandateId, 'NOT_NEEDED');
  }

  private closeLinks(
    tx: TenantTransactionClient,
    mandateId: string,
    closeReason: MandateLinkCloseReason,
    purpose?: MandateLinkPurpose,
  ) {
    return tx.mandateLink.updateMany({
      where: { mandateId, closedAt: null, ...(purpose ? { purpose } : {}) },
      data: { closedAt: new Date(), closeReason },
    });
  }

  /**
   * Every act that ends a mandate or answers it takes this lock first, so that the customer and an
   * employee acting in the same second are put in order and the second one sees the first.
   */
  private async lockedEvents(tx: TenantTransactionClient, mandateId: string) {
    await tx.$queryRaw`SELECT id FROM "Mandate" WHERE id = ${mandateId} FOR UPDATE`;
    const events = await tx.mandateEvent.findMany({ where: { mandateId } });
    return new Set(events.map((event) => event.kind));
  }

  /** `false`: the customer had answered, or it was already cancelled. */
  cancelRequest(
    mandateId: string,
    actor: { id: string; name: string },
  ): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const events = await this.lockedEvents(tx, mandateId);
      if (events.size > 0) return false;
      await this.closeLinks(tx, mandateId, 'NOT_NEEDED');
      await this.event(tx, mandateId, 'REQUEST_CANCELLED', actor);
      return true;
    });
  }

  /** `false`: it was already withdrawn or replaced. */
  recordWithdrawal(
    mandateId: string,
    actor: { id: string; name: string },
    note: string | null,
  ): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const events = await this.lockedEvents(tx, mandateId);
      if (ENDED.kind.in.some((kind) => events.has(kind))) {
        return false;
      }
      await this.closeLinks(tx, mandateId, 'NOT_NEEDED');
      await this.event(tx, mandateId, 'WITHDRAWAL_RECORDED', actor, note);
      return true;
    });
  }

  // ─── The link ────────────────────────────────────────────────────────────────────────────

  /** A newer link closes the older one of the same purpose. */
  createLink(mandateId: string, link: NewLink): Promise<{ id: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Mandate" WHERE id = ${mandateId} FOR UPDATE`;
      await this.closeLinks(tx, mandateId, 'NEWER_LINK', link.purpose);
      return tx.mandateLink.create({
        data: { ...link, mandateId },
        select: { id: true },
      });
    });
  }

  async recordSend(linkId: string, outcome: string): Promise<void> {
    await this.prisma.client.mandateLink.update({
      where: { id: linkId },
      data: {
        sendOutcome: outcome,
        sentAt: outcome === 'SENT' ? new Date() : null,
      },
    });
  }

  /** Which office a token belongs to, and nothing else of the row. */
  findOfficeOfToken(
    tokenHash: string,
  ): Promise<{ id: string; organizationId: string } | null> {
    return this.prisma.client.mandateLink.findUnique({
      where: { tokenHash },
      select: { id: true, organizationId: true },
    });
  }

  findLink(id: string): Promise<MandateLinkRow | null> {
    return this.prisma.client.mandateLink.findUnique({
      where: { id },
      include: LINK_INCLUDE,
    });
  }

  /**
   * One attempt is spent BEFORE the digits are compared, in one conditional write. A hundred guesses
   * sent together therefore spend five, and the rest are never compared.
   */
  async spendAttempt(linkId: string, max: number): Promise<boolean> {
    const { count } = await this.prisma.client.mandateLink.updateMany({
      where: { id: linkId, closedAt: null, wrongAttempts: { lt: max } },
      data: { wrongAttempts: { increment: 1 } },
    });
    return count === 1;
  }

  /** The digits were right: the attempt is given back. */
  async returnAttempt(linkId: string): Promise<void> {
    await this.prisma.client.mandateLink.updateMany({
      where: { id: linkId, wrongAttempts: { gt: 0 } },
      data: { wrongAttempts: { decrement: 1 } },
    });
  }

  /** Wrong: how many are spent, closing the link on the last one. */
  async wrongAttempt(
    linkId: string,
    max: number,
  ): Promise<{ closedNow: boolean; left: number }> {
    const { count } = await this.prisma.client.mandateLink.updateMany({
      where: { id: linkId, closedAt: null, wrongAttempts: { gte: max } },
      data: { closedAt: new Date(), closeReason: 'WRONG_ATTEMPTS' },
    });
    const row = await this.prisma.client.mandateLink.findUnique({
      where: { id: linkId },
      select: { wrongAttempts: true },
    });
    return {
      closedNow: count === 1,
      left: Math.max(0, max - (row?.wrongAttempts ?? max)),
    };
  }

  /**
   * The customer's own act, and the one place that writes it. The link is closed as answered in the
   * same transaction; a trigger refuses the event without it. `false`: somebody was first.
   */
  customerActs(
    linkId: string,
    mandateId: string,
    kind:
      | 'CONFIRMED_BY_CUSTOMER'
      | 'DECLINED_BY_CUSTOMER'
      | 'WITHDRAWN_BY_CUSTOMER',
  ): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const events = await this.lockedEvents(tx, mandateId);
      const allowed =
        kind === 'WITHDRAWN_BY_CUSTOMER'
          ? !ENDED.kind.in.some((k) => events.has(k))
          : events.size === 0;
      if (!allowed) return false;
      const now = new Date();
      const { count } = await tx.mandateLink.updateMany({
        where: {
          id: linkId,
          closedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        data: { closedAt: now, closeReason: 'ANSWERED' },
      });
      if (count !== 1) return false;
      await this.event(tx, mandateId, kind, null);
      if (kind === 'CONFIRMED_BY_CUSTOMER') {
        const mandate = await tx.mandate.findUniqueOrThrow({
          where: { id: mandateId },
          select: {
            replacesMandateId: true,
            createdByUserId: true,
            createdByNameShown: true,
          },
        });
        if (mandate.replacesMandateId !== null) {
          await this.replace(tx, mandate.replacesMandateId, {
            id: mandate.createdByUserId,
            name: mandate.createdByNameShown,
          });
        }
      }
      return true;
    });
  }

  // ─── The warnings ────────────────────────────────────────────────────────────────────────

  mandatesForStanding(customerId: string) {
    return this.prisma.client.mandate.findMany({
      where: { customerId },
      select: {
        kind: true,
        opportunityId: true,
        startsOn: true,
        endsOn: true,
        createdAt: true,
        lines: true,
        events: { select: { kind: true } },
      },
    });
  }

  async subjectOfRfq(id: string): Promise<WarnedSubject | null> {
    const row = await this.prisma.client.rFQ.findUnique({
      where: { id },
      select: {
        ...LINE_OF_RECORD,
        opportunity: {
          select: { id: true, customer: { select: WHOSE_FILE } },
        },
      },
    });
    return row === null
      ? null
      : subject(row, row.opportunity.customer, row.opportunity.id);
  }

  async subjectOfQuotation(id: string): Promise<WarnedSubject | null> {
    const row = await this.prisma.client.quotation.findUnique({
      where: { id },
      select: { rfqId: true },
    });
    return row === null ? null : this.subjectOfRfq(row.rfqId);
  }

  async subjectOfPolicy(id: string): Promise<WarnedSubject | null> {
    const row = await this.prisma.client.policy.findUnique({
      where: { id },
      select: {
        ...LINE_OF_RECORD,
        opportunityId: true,
        customer: { select: WHOSE_FILE },
      },
    });
    return row === null ? null : subject(row, row.customer, row.opportunityId);
  }

  async subjectOfEndorsement(id: string): Promise<WarnedSubject | null> {
    const row = await this.prisma.client.endorsement.findUnique({
      where: { id },
      select: { policyId: true },
    });
    return row === null ? null : this.subjectOfPolicy(row.policyId);
  }

  async subjectOfClaim(id: string): Promise<WarnedSubject | null> {
    const row = await this.prisma.client.claim.findUnique({
      where: { id },
      select: { policyId: true },
    });
    return row === null ? null : this.subjectOfPolicy(row.policyId);
  }

  /** Before the request for quotes exists: the line its programme designed. */
  async subjectOfOpportunityLine(
    opportunityId: string,
    insuranceLine: string,
  ): Promise<WarnedSubject | null> {
    const row = await this.prisma.client.opportunity.findUnique({
      where: { id: opportunityId },
      select: {
        id: true,
        customer: { select: WHOSE_FILE },
        insuranceProgram: {
          select: {
            lines: { where: { insuranceLine }, select: LINE_OF_RECORD },
          },
        },
      },
    });
    if (row === null) return null;
    const line = row.insuranceProgram?.lines[0];
    return subject(
      line ?? {
        insuranceLine,
        insuranceLineId: null,
        officeInsuranceLineId: null,
        insuranceLine_managed: null,
        officeInsuranceLine: null,
      },
      row.customer,
      row.id,
    );
  }

  /** `entityId` is the record the warning hangs on, so only an act on that very record matches. */
  async hasWrittenReason(
    operation: MandateWarnedOperation,
    entityId: string,
  ): Promise<boolean> {
    const row = await this.prisma.client.mandateWarning.findFirst({
      where: { operation, entityId, reason: { not: null } },
      select: { id: true },
    });
    return row !== null;
  }

  /**
   * The first warning of an act stands; the same act is not written twice. A reason that arrives with
   * the second time is kept when the first came without one.
   */
  async createWarning(input: {
    customerId: string;
    operation: MandateWarnedOperation;
    gap: MandateGap;
    lineNameShown: string | null;
    entityType: string;
    entityId: string;
    recordedByUserId: string;
    recordedByNameShown: string;
    reason: string | null;
  }): Promise<void> {
    const { count } = await this.prisma.client.mandateWarning.createMany({
      data: [
        {
          ...input,
          reasonByNameShown:
            input.reason === null ? null : input.recordedByNameShown,
          reasonAt: input.reason === null ? null : new Date(),
        },
      ],
      skipDuplicates: true,
    });
    if (count === 0 && input.reason !== null) {
      await this.prisma.client.mandateWarning.updateMany({
        where: {
          operation: input.operation,
          entityId: input.entityId,
          reason: null,
        },
        data: {
          reason: input.reason,
          reasonByNameShown: input.recordedByNameShown,
          reasonAt: new Date(),
        },
      });
    }
  }

  findWarning(id: string) {
    return this.prisma.client.mandateWarning.findUnique({
      where: { id },
      include: { customer: { select: { id: true, ownerUserId: true } } },
    });
  }

  /** `false`: somebody wrote it first. */
  async writeReason(
    id: string,
    reason: string,
    byName: string,
  ): Promise<boolean> {
    const { count } = await this.prisma.client.mandateWarning.updateMany({
      where: { id, reason: null },
      data: { reason, reasonByNameShown: byName, reasonAt: new Date() },
    });
    return count === 1;
  }

  warningsOfCustomer(customerId: string): Promise<MandateWarning[]> {
    return this.prisma.client.mandateWarning.findMany({
      where: { customerId },
      orderBy: { recordedAt: 'desc' },
    });
  }
}

const WHOSE_FILE = { id: true, ownerUserId: true } as const;

const LINE_OF_RECORD = {
  insuranceLine: true,
  insuranceLineId: true,
  officeInsuranceLineId: true,
  ...INSURANCE_LINE_NAME_INCLUDE,
} as const;

function subject(
  line: LineRef &
    Parameters<typeof insuranceLineNameAr>[0] & { insuranceLine: string },
  customer: { id: string; ownerUserId: string },
  opportunityId: string | null,
): WarnedSubject {
  return {
    customerId: customer.id,
    ownerUserId: customer.ownerUserId,
    opportunityId,
    line: {
      insuranceLineId: line.insuranceLineId,
      officeInsuranceLineId: line.officeInsuranceLineId,
    },
    lineName: insuranceLineNameAr(line) ?? line.insuranceLine,
  };
}
