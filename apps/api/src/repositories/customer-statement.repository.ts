import { type WorkScope, ownedBy } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import type { ClaimNoticeChannel, ConsentChannel, Prisma } from '@ibms/db';
import type {
  InvoiceRow,
  StatementRows,
} from '../modules/customer-statement/statement-facts';
import { invoiceNumberOf } from '../modules/finance/finance.config';
import { PrismaService } from '../prisma/prisma.service';
import {
  INSURANCE_LINE_NAME_INCLUDE,
  insuranceLineNameAr,
} from './insurance-line-names';
import {
  INSURER_IDENTITY_SELECT,
  resolveInsurerNamePair,
} from './insurer-identity';

const LIST_SELECT = {
  id: true,
  periodFrom: true,
  periodTo: true,
  language: true,
  largeType: true,
  scheduled: true,
  preparedByNameShown: true,
  createdAt: true,
  customer: { select: { id: true, legalName: true, customerNumber: true } },
  handOvers: {
    orderBy: { recordedAt: 'desc' },
    select: {
      id: true,
      handedOn: true,
      channel: true,
      recordedByNameShown: true,
      recordedAt: true,
    },
  },
  links: {
    orderBy: { createdAt: 'desc' },
    select: {
      createdAt: true,
      expiresAt: true,
      openedAt: true,
      readableUntil: true,
      closedAt: true,
      closeReason: true,
    },
  },
} satisfies Prisma.CustomerStatementSelect;
export type StatementListRow = Prisma.CustomerStatementGetPayload<{
  select: typeof LIST_SELECT;
}>;

const OPEN_LINK_INCLUDE = {
  statement: {
    select: {
      id: true,
      language: true,
      largeType: true,
      contentEnc: true,
      customer: {
        select: {
          id: true,
          customerType: true,
          nationalIdEnc: true,
          passportNumberEnc: true,
          registrationNumber: true,
          establishmentNationalNumber: true,
          blockedOn: true,
          identityErasedAt: true,
        },
      },
    },
  },
} satisfies Prisma.CustomerStatementLinkInclude;
export type StatementLinkRow = Prisma.CustomerStatementLinkGetPayload<{
  include: typeof OPEN_LINK_INCLUDE;
}>;

/** MODULE 17 — the statement of account: what it is built from, and what is kept of it. */
@Injectable()
export class CustomerStatementRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Everything of ONE customer's money and nothing else. ⛔ The commission, what was remitted, who
   * recorded a movement and every reason written about it are not read here at all.
   */
  async rowsOf(customerId: string): Promise<StatementRows> {
    const [policies, invoices, movements, refunds] = await Promise.all([
      this.prisma.client.policy.findMany({
        where: {
          customerId,
          discardedAt: null,
          status: { not: 'PLACEMENT_CONFIRMED' },
        },
        orderBy: [{ inceptionDate: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          policyNumber: true,
          insuranceLine: true,
          inceptionDate: true,
          expiryDate: true,
          insurer: { select: INSURER_IDENTITY_SELECT },
          ...INSURANCE_LINE_NAME_INCLUDE,
        },
      }),
      this.prisma.client.invoice.findMany({
        where: { customerId, status: { not: 'CANCELLED' } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          numberSeries: true,
          numberYear: true,
          numberInSeries: true,
          currency: true,
          createdAt: true,
          policyId: true,
          openingBalance: { select: { id: true } },
          endorsementId: true,
          instalments: {
            orderBy: { sequence: 'asc' },
            select: {
              id: true,
              sequence: true,
              amount: true,
              premiumAmount: true,
              taxAmount: true,
              feesAmount: true,
              dueDate: true,
              directPayments: {
                orderBy: [{ paidOn: 'asc' }, { recordedAt: 'asc' }],
                select: { paidOn: true, amount: true, reference: true },
              },
              cheques: {
                where: {
                  direction: 'INCOMING',
                  status: { in: ['RECEIVED', 'DEPOSITED'] },
                },
                orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
                select: { chequeNumber: true, dueDate: true, createdAt: true },
              },
            },
          },
        },
      }),
      this.prisma.client.moneyMovement.findMany({
        where: {
          customerId,
          kind: {
            in: [
              'RECEIPT',
              'RECEIPT_CANCELLED',
              'REFUND',
              'REFUND_RETURNED',
              'REFUND_FROM_INSURER',
              'REFUND_FROM_INSURER_CANCELLED',
            ],
          },
        },
        orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          kind: true,
          amount: true,
          currency: true,
          amountInJod: true,
          occurredAt: true,
          instalmentId: true,
          refundId: true,
          voucher: {
            select: {
              book: true,
              series: true,
              year: true,
              number: true,
              occurredOn: true,
              means: true,
              reference: true,
              nonBank: true,
              cancelledOn: true,
            },
          },
        },
      }),
      this.prisma.client.refund.findMany({
        where: { endorsement: { discardedAt: null, policy: { customerId } } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          amount: true,
          createdAt: true,
          keptAsBalanceAt: true,
          endorsement: {
            select: { policyId: true, status: true, appliedAt: true },
          },
        },
      }),
    ]);
    return {
      policies: policies.map((p) => {
        const insurer = resolveInsurerNamePair(p.insurer);
        return {
          id: p.id,
          number: p.policyNumber,
          line: { ar: insuranceLineNameAr(p), en: p.insuranceLine },
          insurer: { ar: insurer.nameAr, en: insurer.name },
          startsOn: p.inceptionDate,
          endsOn: p.expiryDate,
        };
      }),
      invoices: invoices.map((i): InvoiceRow => ({
        id: i.id,
        number: invoiceNumberOf(i),
        isOpeningBalance: i.openingBalance !== null,
        isEndorsement: i.endorsementId !== null,
        currency: i.currency,
        createdAt: i.createdAt,
        policyId: i.policyId,
        instalments: i.instalments.map(({ cheques, ...n }) => ({
          ...n,
          chequesInHand: cheques.map((c) => ({
            number: c.chequeNumber,
            dueOn: c.dueDate,
            receivedAt: c.createdAt,
          })),
        })),
      })),
      movements,
      refunds: refunds.map(({ endorsement, ...r }) => ({
        ...r,
        policyId: endorsement.policyId,
        appliedAt:
          endorsement.status === 'APPLIED' ||
          endorsement.status === 'CLIENT_NOTIFIED'
            ? (endorsement.appliedAt ?? r.createdAt)
            : null,
      })),
    };
  }

  findCustomer(id: string) {
    return this.prisma.client.customer.findUnique({
      where: { id },
      select: {
        id: true,
        legalName: true,
        customerNumber: true,
        customerType: true,
        ownerUserId: true,
        languagePreference: true,
        contactEmailEnc: true,
        nationalIdEnc: true,
        passportNumberEnc: true,
        registrationNumber: true,
        establishmentNationalNumber: true,
      },
    });
  }

  /** Whose paper it is: the office's names, its licence terms and how it is reached. */
  async office(organizationId: string) {
    const [office, licences, contact] = await Promise.all([
      this.prisma.client.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { legalName: true, legalNameAr: true },
      }),
      this.prisma.client.brokerLicense.findMany({
        select: { licenseNumber: true, expiresAt: true },
      }),
      this.prisma.client.officeRegulatorySetting.findFirst({
        select: {
          complaintsContactPhone: true,
          complaintsContactEmail: true,
          complaintsContactAddress: true,
        },
      }),
    ]);
    return {
      ...office,
      licences,
      contact: contact ?? {
        complaintsContactPhone: null,
        complaintsContactEmail: null,
        complaintsContactAddress: null,
      },
    };
  }

  /** The size he was last given: who asked for large type once is not asked again. */
  async lastWasLarge(customerId: string): Promise<boolean> {
    const row = await this.prisma.client.customerStatement.findFirst({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      select: { largeType: true },
    });
    return row?.largeType ?? false;
  }

  currencyNames() {
    return this.prisma.client.currency.findMany({
      select: { code: true, nameEn: true, nameAr: true },
    });
  }

  create(data: {
    customerId: string;
    periodFrom: Date;
    periodTo: Date;
    language: 'AR' | 'EN';
    largeType: boolean;
    contentEnc: string;
    scheduled: boolean;
    preparedByUserId: string;
    preparedByNameShown: string;
  }): Promise<{ id: string }> {
    return this.prisma.client.customerStatement.create({
      data,
      select: { id: true },
    });
  }

  private where(input: {
    customerId?: string;
    search?: string;
    ownerUserId: WorkScope | null;
  }): Prisma.CustomerStatementWhereInput {
    const customer: Prisma.CustomerWhereInput = {
      ...ownedBy(input.ownerUserId),
      ...(input.search
        ? { legalName: { contains: input.search, mode: 'insensitive' } }
        : {}),
    };
    return {
      ...(input.customerId ? { customerId: input.customerId } : {}),
      customer,
    };
  }

  async list(input: {
    customerId?: string;
    search?: string;
    ownerUserId: WorkScope | null;
    skip: number;
    take: number;
  }): Promise<{ rows: StatementListRow[]; total: number }> {
    const where = this.where(input);
    const [rows, total] = await Promise.all([
      this.prisma.client.customerStatement.findMany({
        where,
        select: LIST_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: input.skip,
        take: input.take,
      }),
      this.prisma.client.customerStatement.count({ where }),
    ]);
    return { rows, total };
  }

  find(id: string) {
    return this.prisma.client.customerStatement.findUnique({
      where: { id },
      select: { ...LIST_SELECT, contentEnc: true },
    });
  }

  // ── The link ────────────────────────────────────────────────────────────────────────────────

  /** The new link, closing the one before it: one link of a statement is open at a time. */
  replaceLink(input: {
    statementId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<{ id: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.customerStatementLink.updateMany({
        where: { statementId: input.statementId, closedAt: null },
        data: { closedAt: new Date(), closeReason: 'REPLACED' },
      });
      return tx.customerStatementLink.create({
        data: input,
        select: { id: true },
      });
    });
  }

  findOfficeOfToken(tokenHash: string) {
    return this.prisma.client.customerStatementLink.findUnique({
      where: { tokenHash },
      select: { id: true, organizationId: true },
    });
  }

  findLink(id: string): Promise<StatementLinkRow | null> {
    return this.prisma.client.customerStatementLink.findUnique({
      where: { id },
      include: OPEN_LINK_INCLUDE,
    });
  }

  /** Spent BEFORE the characters are compared, in one conditional write, as module 4's link does. */
  async spendAttempt(id: string, max: number): Promise<boolean> {
    const { count } = await this.prisma.client.customerStatementLink.updateMany(
      {
        where: { id, closedAt: null, wrongAttempts: { lt: max } },
        data: { wrongAttempts: { increment: 1 } },
      },
    );
    return count === 1;
  }

  async returnAttempt(id: string): Promise<void> {
    await this.prisma.client.customerStatementLink.updateMany({
      where: { id, wrongAttempts: { gt: 0 } },
      data: { wrongAttempts: { decrement: 1 } },
    });
  }

  async wrongAttempt(
    id: string,
    max: number,
  ): Promise<{ closedNow: boolean; left: number }> {
    const { count } = await this.prisma.client.customerStatementLink.updateMany(
      {
        where: { id, closedAt: null, wrongAttempts: { gte: max } },
        data: { closedAt: new Date(), closeReason: 'WRONG_ATTEMPTS' },
      },
    );
    const row = await this.prisma.client.customerStatementLink.findUnique({
      where: { id },
      select: { wrongAttempts: true },
    });
    return {
      closedNow: count === 1,
      left: Math.max(0, max - (row?.wrongAttempts ?? max)),
    };
  }

  /**
   * His first opening starts the time it opens again for; a later one moves nothing. The moment it stops,
   * or null: it was closed meanwhile, or that time is over.
   */
  async opened(id: string, until: Date): Promise<Date | null> {
    const now = new Date();
    await this.prisma.client.customerStatementLink.updateMany({
      where: { id, closedAt: null, openedAt: null, expiresAt: { gt: now } },
      data: { openedAt: now, readableUntil: until },
    });
    const row = await this.prisma.client.customerStatementLink.findUnique({
      where: { id },
      select: { closedAt: true, readableUntil: true },
    });
    return row?.closedAt === null &&
      row.readableUntil !== null &&
      row.readableUntil > now
      ? row.readableUntil
      : null;
  }

  // ── Handed over by the employee ─────────────────────────────────────────────────────────────

  recordHandOver(data: {
    statementId: string;
    handedOn: Date;
    channel: ClaimNoticeChannel;
    recordedByUserId: string;
    recordedByNameShown: string;
  }): Promise<{ id: string }> {
    return this.prisma.client.customerStatementHandOver.create({
      data,
      select: { id: true },
    });
  }

  // ── The customer's consent to the channel, and the office's schedule ───────────────────────

  consentInForce(customerId: string) {
    return this.prisma.client.customerChannelConsent.findFirst({
      where: { customerId, channel: 'EMAIL', withdrawnOn: null },
    });
  }

  recordConsent(data: {
    customerId: string;
    givenOn: Date;
    takenBy: ConsentChannel;
    recordedByUserId: string;
    recordedByNameShown: string;
  }): Promise<{ id: string }> {
    return this.prisma.client.customerChannelConsent.create({
      data: { ...data, channel: 'EMAIL' },
      select: { id: true },
    });
  }

  async withdrawConsent(
    id: string,
    data: {
      withdrawnOn: Date;
      withdrawnByUserId: string;
      withdrawnByNameShown: string;
    },
  ): Promise<boolean> {
    const { count } =
      await this.prisma.client.customerChannelConsent.updateMany({
        where: { id, withdrawnOn: null },
        data,
      });
    return count === 1;
  }

  schedule() {
    return this.prisma.client.officeRegulatorySetting.findFirst({
      select: { statementSchedule: true, statementScheduleSetAt: true },
    });
  }

  async saveSchedule(input: {
    every: 'OFF' | 'MONTHLY' | 'QUARTERLY';
    actorUserId: string;
  }): Promise<void> {
    const data = {
      statementSchedule: input.every,
      statementScheduleSetAt: input.every === 'OFF' ? null : new Date(),
      updatedByUserId: input.actorUserId,
    };
    const existing = await this.prisma.client.officeRegulatorySetting.findFirst(
      { select: { id: true, statementSchedule: true } },
    );
    // Saved again as it stands: its day stays, or the period that just ended would never be sent.
    if (existing?.statementSchedule === input.every) return;
    if (existing) {
      await this.prisma.client.officeRegulatorySetting.update({
        where: { id: existing.id },
        data,
      });
    } else {
      await this.prisma.client.officeRegulatorySetting.create({ data });
    }
  }

  consentsInForce(): Promise<number> {
    return this.prisma.client.customerChannelConsent.count({
      where: {
        channel: 'EMAIL',
        withdrawnOn: null,
        customer: { blockedOn: null, identityErasedAt: null },
      },
    });
  }

  /**
   * This period's statements that were prepared by the schedule and never began to leave: the process
   * stopped between the two. ⚠️ An hour old at least, so that one being sent now is not taken for one.
   */
  async preparedAndNeverSent(periodFrom: Date, periodTo: Date) {
    const rows = await this.prisma.client.customerStatement.findMany({
      where: {
        scheduled: true,
        periodFrom,
        periodTo,
        createdAt: { lt: new Date(Date.now() - 3_600_000) },
        handOvers: { none: {} },
        customer: {
          blockedOn: null,
          identityErasedAt: null,
          channelConsents: { some: { channel: 'EMAIL', withdrawnOn: null } },
        },
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, customerId: true, language: true },
    });
    const begun = await this.prisma.client.customerMessage.findMany({
      where: { aboutEntityId: { in: rows.map((r) => r.id) } },
      select: { aboutEntityId: true },
    });
    const said = new Set(begun.map((m) => m.aboutEntityId));
    return rows.filter((r) => !said.has(r.id));
  }

  /** Who agreed, is a customer still, and was not sent this period's statement yet. */
  dueForSchedule(
    periodFrom: Date,
    periodTo: Date,
    tried: string[],
    take: number,
  ) {
    return this.prisma.client.customer.findMany({
      where: {
        id: { notIn: tried },
        blockedOn: null,
        identityErasedAt: null,
        channelConsents: { some: { channel: 'EMAIL', withdrawnOn: null } },
        statements: { none: { scheduled: true, periodFrom, periodTo } },
      },
      orderBy: { customerNumber: 'asc' },
      take,
      select: { id: true },
    });
  }
}
