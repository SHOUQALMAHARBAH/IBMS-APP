import { closedUncollectedTotal } from './closed-uncollected';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  InvoiceSeries,
  MoneyMovement,
  Receipt,
  Remittance,
  Voucher,
} from '@ibms/db';
import { PAID_BY_THE_OFFICE } from './waiting-for-insurer';
import { soldInTheSystem } from '../common/brought-in-policy';
import { PrismaService } from '../prisma/prisma.service';
import { RetentionArchiveRepository } from './retention-archive.repository';
import { notBlockedWhere } from '../modules/pdpl/retention-archive.config';
import {
  addMoney,
  compareMoney,
  isZeroMoney,
  subtractMoney,
  sumMoney,
} from '../common/money.util';
import {
  AR_AGEING_INVOICE_LIMIT,
  INSURER_PAYABLES_ROW_LIMIT,
  NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
  OPENING_BALANCE_INVOICE_TYPE,
  type InsurerObligationRow,
  type InsurerRemittanceRow,
  type OutstandingInvoiceRow,
} from '../modules/finance/finance.config';
import { MONEY_CURRENCY } from '../common/money.util';
import {
  CURRENT_INSURER_SHARE_RULE,
  insurerShareIsSent,
  insurerShareLeft,
  goesAsItCame,
  remittedOf,
  owedToOffice,
  paidDirectOf,
  inTheTrustAccount,
  paidByOfficeOf,
  takenToOfficeOf,
  throughTheOffice,
  withTheInsurerAlready,
} from '../modules/finance/insurer-share';
import {
  findWrittenCheque,
  jordanDayOf,
  openTrustAccountId,
  seriesOfPolicy,
  STANDING_RECEIPT,
  TAKEN_TO_OFFICE,
  tieCheque,
  voucherNumberText,
  writeVoucher,
  type MoneyTx,
} from './money-paper';
import { writeExchangeDifference, type OtherCurrency } from './other-currency';
import type { DeclaredActRow } from './declared-act.repository';
import type {
  InstalmentPlanRow,
  MovedMoney,
} from '../modules/finance/instalments';
import { otherCurrencyOf } from '../modules/finance/instalments';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import {
  INSURER_IDENTITY_SELECT,
  insurerName,
  resolveInsurerNamePair,
} from './insurer-identity';

export interface CreateInvoiceRow {
  policyId: string;
  customerId: string;
  invoiceType: string;
  /** The endorsement it was raised for; null for the policy's own. */
  endorsementId: string | null;
  premiumAmount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  feesAmount: Prisma.Decimal;
  commissionAmount: Prisma.Decimal | null;
  totalAmount: Prisma.Decimal;
  currency: string;
  /** The first instalment's due date. */
  dueDate: Date;
  splitReason: string | null;
  /** Module 7 item 5 — at least one. The database refuses instalments that do not add up. */
  instalments: InstalmentPlanRow[];
}

/** What is written about any movement of money beside what moved. */
export interface MovementParties {
  customerId: string;
  insurerId: string | null;
  policyId: string | null;
  recordedByUserId: string;
}

/** A movement of money with the name of whoever recorded it. */
const MONEY_MOVEMENT_INCLUDE = {
  include: {
    recordedBy: { select: { fullName: true } },
    voucher: { select: { year: true, number: true } },
  },
} satisfies Prisma.MoneyMovementDefaultArgs;

/** What was paid on an invoice, and each of its instalments with what went to the insurer on it. */
const MONEY_ON_INVOICE = {
  receipts: {
    orderBy: { receivedAt: 'asc' },
    include: { moneyMovement: MONEY_MOVEMENT_INCLUDE },
  },
  instalments: {
    orderBy: { sequence: 'asc' },
    include: {
      // Module 8: an instalment may have gone to the insurer in more than one transfer (an old one
      // that carried the premium alone, then its tax and fees).
      remittances: {
        orderBy: { remittedAt: 'asc' },
        include: {
          moneyMovement: MONEY_MOVEMENT_INCLUDE,
          voucher: { select: { year: true, number: true, reference: true } },
        },
      },
      // Module 8: paid straight to the insurer, carried by the office, waiting on a cheque.
      directPayments: {
        select: { amount: true, paidOn: true, reference: true },
        orderBy: { paidOn: 'asc' },
      },
      carriedByOffice: {
        select: {
          way: true,
          occurredOn: true,
          amount: true,
          paidToInsurer: true,
        },
      },
      // Module 14: what of it went to the office's own money.
      moneyMovements: {
        where: TAKEN_TO_OFFICE,
        orderBy: { recordedAt: 'asc' },
        ...MONEY_MOVEMENT_INCLUDE,
      },
      cheques: {
        where: { status: { in: ['RECEIVED', 'DEPOSITED'] } },
        select: {
          id: true,
          chequeNumber: true,
          amount: true,
          dueDate: true,
          status: true,
        },
        orderBy: { dueDate: 'asc' },
      },
    },
  },
} satisfies Prisma.InvoiceInclude;

/**
 * Module 9: the commission of a policy is its ledger's. The figure on the invoice is what stood there the day
 * it was issued; an old one was taken at the quotation's rate.
 */
const COMMISSION_OF_THE_POLICY = {
  commissionLedgerEntries: {
    select: { amount: true, increasesAmount: true },
    take: 1,
  },
} satisfies Prisma.PolicySelect;

/** Module 14: what a second invoice of a policy is for. */
const ENDORSEMENT_OF_THE_INVOICE = {
  select: { changeType: true, effectiveFrom: true },
} satisfies Prisma.EndorsementDefaultArgs;

/** Process 32 — an `Invoice` with its collection cycle, the shape every cycle read / write
 * returns. */
const INVOICE_CYCLE_INCLUDE = {
  endorsement: ENDORSEMENT_OF_THE_INVOICE,
  cancelledBy: { select: { fullName: true } },
  openingBalance: { include: { recordedBy: { select: { fullName: true } } } },
  policy: { select: COMMISSION_OF_THE_POLICY },
  ...MONEY_ON_INVOICE,
} as const;

export type InvoiceWithCycle = Prisma.InvoiceGetPayload<{
  include: typeof INVOICE_CYCLE_INCLUDE;
}>;

/**
 * 🔴 THE LIST'S OWN INCLUDE — DECISION 167/13. `INVOICE_CYCLE_INCLUDE` IS LEFT ALONE.
 *
 * The finance invoice screen is a TABLE, and a table needs the customer's name, the policy number
 * and the insurer's name where `InvoiceView` carries `customerId` and `policyId` as bare uuids.
 *
 * ⛔ SO THIS IS A SECOND INCLUDE AND A SECOND VIEW, not a widening of the first — the
 * `findByIdWithNames` precedent (message 53 §1). `deriveInvoiceView` has FOUR callers across the
 * invoice and collection services and every one of them answers about ONE invoice already in hand:
 * `recordReceipt`, `reconcile`, `recordRemittance` and `get`. None of them renders a table, so
 * widening the shared row would add three joins to every write's return value to serve a screen
 * none of them is on.
 *
 * ⚠️ AND THE CUSTOMER'S NAME IS THE LATIN ONE ONLY. `legalNameAr` reaches 20 sites the owner has
 * ruled nothing about (message 50), so it stays off this payload; the INSURER's pair is resolved
 * because decision 150 ruled on insurer and line names specifically.
 */
export const INVOICE_LIST_INCLUDE = {
  endorsement: ENDORSEMENT_OF_THE_INVOICE,
  cancelledBy: { select: { fullName: true } },
  openingBalance: {
    include: {
      recordedBy: { select: { fullName: true } },
      insurer: { select: INSURER_IDENTITY_SELECT },
    },
  },
  ...MONEY_ON_INVOICE,
  customer: { select: { id: true, legalName: true } },
  policy: {
    select: {
      id: true,
      policyNumber: true,
      insurer: { select: INSURER_IDENTITY_SELECT },
      ...COMMISSION_OF_THE_POLICY,
    },
  },
} as const;

/** What the finance employee needs to recognise a policy that waits for its invoice. */
const POLICY_TO_INVOICE_SELECT = {
  id: true,
  gatePolicyId: true,
  policyNumber: true,
  issuedPremium: true,
  currency: true,
  insuranceLine: true,
  ...INSURANCE_LINE_NAME_INCLUDE,
  customer: { select: { legalName: true } },
  insurer: { select: INSURER_IDENTITY_SELECT },
} as const;

/** MODULE 19 — what the company stated on a policy it sent through the portal. */
export interface StatedByCompany {
  taxes: string;
  fees: string;
  /** `null`: it stated no days, and the office says when it is due. */
  instalments: { amount: string; dueDate: string }[] | null;
  splitReason: string | null;
}

/** MODULE 14 (owner decision 250) — an endorsement that raised the premium. */
const RAISING_ENDORSEMENT = {
  id: true,
  policyId: true,
  type: true,
  changeType: true,
  premiumAdjustment: true,
  effectiveFrom: true,
  appliedAt: true,
  discardedAt: true,
} satisfies Prisma.EndorsementSelect;
export type RaisingEndorsement = Prisma.EndorsementGetPayload<{
  select: typeof RAISING_ENDORSEMENT;
}>;

export type PolicyToInvoice = Prisma.PolicyGetPayload<{
  select: typeof POLICY_TO_INVOICE_SELECT;
}>;

export type InvoiceWithNames = Prisma.InvoiceGetPayload<{
  include: typeof INVOICE_LIST_INCLUDE;
}>;

/**
 * «OPEN» — THE STATUSES A FINANCE OFFICER STILL HAS WORK ON, declared once.
 *
 * Everything except `REMITTED`: the cycle is `INVOICED → COLLECTED → RECONCILED → REMITTED`, and
 * the two EXCEPTION states are reconciliation positions a variance put the invoice into — which is
 * work outstanding, not work finished.
 *
 * ⛔ Declared HERE rather than in the DTO, so «which statuses are open» is a repository fact and
 * the query cannot disagree with a screen's idea of it.
 */
/** The scope a book-wide invoice read is narrowed by — decision 167/13. */
export interface InvoiceListFilter {
  insurerId?: string;
  openOnly: boolean;
  /** Module 7 item 2 — corrected from net to gross while money was already on it. */
  correctedWithMoneyOnly?: boolean;
  /** Module 7 item 16. */
  openingBalancesOnly?: boolean;
  search?: string;
  skip: number;
  take: number;
}

/**
 * ONE `where`, BUILT ONCE AND USED BY BOTH THE PAGE AND THE COUNT.
 *
 * `buildPolicyListWhere`'s own shape, for its own reason: the two queries can never disagree about
 * what is being counted, because there is only one description of it. ⛔ That is what makes a
 * transaction unnecessary here — see `findPageWithNames`.
 *
 * ⚠️ AND THE FILTER IS WHAT DECIDES VISIBILITY, never the page size: every clause is part of the
 * query, so the window bounds the MATCHING rows rather than the rows scanned. That is the standing
 * rule from the `DpoWorkspaceService` defect.
 */
/** Whose insurer it is: the policy's, or the one an opening balance names. */
export function invoiceOfInsurer(insurerId: string): Prisma.InvoiceWhereInput {
  return {
    OR: [{ policy: { insurerId } }, { openingBalance: { insurerId } }],
  };
}

export function buildInvoiceListWhere(
  filter: InvoiceListFilter,
): Prisma.InvoiceWhereInput {
  const number = filter.search ? parseInvoiceNumber(filter.search) : null;
  return {
    ...(filter.correctedWithMoneyOnly
      ? {
          grossCorrectedAt: { not: null },
          receipts: { some: STANDING_RECEIPT },
        }
      : {}),
    ...(filter.openingBalancesOnly
      ? { invoiceType: OPENING_BALANCE_INVOICE_TYPE }
      : {}),
    ...(filter.openOnly
      ? {
          status: { in: [...OPEN_INVOICE_STATUSES] },
          // An old debt that names no insurer is sent to nobody: matched, it is finished.
          NOT: {
            status: 'RECONCILED' as const,
            openingBalance: { is: { insurerId: null } },
          },
        }
      : {}),
    /*
     * THE INSURER GOES THROUGH THE POLICY. `Invoice` has no insurer column, so this is a nested
     * relation filter — or through the opening balance, which may name one and has no policy.
     */
    ...(filter.insurerId ? { AND: [invoiceOfInsurer(filter.insurerId)] } : {}),
    /* `search` matches the invoice number, the policy number and the customer's legal name. ⛔ Not the invoice id: a
       uuid is not something anybody types from a piece of paper. */
    ...(filter.search
      ? {
          OR: [
            ...(number
              ? [
                  {
                    numberYear: number.year,
                    numberInSeries: number.sequence,
                    ...(number.series ? { numberSeries: number.series } : {}),
                  },
                ]
              : []),
            {
              policy: {
                policyNumber: {
                  contains: filter.search,
                  mode: 'insensitive' as const,
                },
              },
            },
            {
              openingBalance: {
                oldReference: {
                  contains: filter.search,
                  mode: 'insensitive' as const,
                },
              },
            },
            {
              customer: {
                legalName: {
                  contains: filter.search,
                  mode: 'insensitive' as const,
                },
              },
            },
          ],
        }
      : {}),
  };
}

/** «عام 2026/14», «Life 2026/3» or the bare «2026/14», which answers for both series. */
export function parseInvoiceNumber(
  text: string,
): { series: InvoiceSeries | null; year: number; sequence: number } | null {
  const parts = text.split('/').map((part) => part.trim());
  if (parts.length !== 2 || !/^\d{1,9}$/.test(parts[1])) return null;
  const year = parts[0].slice(-4);
  if (!/^\d{4}$/.test(year)) return null;
  const word = parts[0].slice(0, -4).trim().toLowerCase();
  if (word && !SERIES_WORDS.has(word)) return null;
  return {
    series: SERIES_WORDS.get(word) ?? null,
    year: Number(year),
    sequence: Number(parts[1]),
  };
}

const SERIES_WORDS = new Map<string, InvoiceSeries>([
  ['عام', 'GENERAL'],
  ['general', 'GENERAL'],
  ['حياة', 'LIFE'],
  ['life', 'LIFE'],
]);

/** ⛔ `CANCELLED` is not open: nothing is left to collect or remit on it. */
export const OPEN_INVOICE_STATUSES = [
  'INVOICED',
  'COLLECTED',
  'RECONCILED',
  'EXCEPTION_RAISED',
  'EXCEPTION_RESOLVED',
] as const;

/**
 * Process 31–32 — Premium Billing + Collection (backlog Part C #31–32, Domain
 * D). Owns the `Invoice` aggregate and its collection-cycle children
 * (`Receipt`, `Remittance`) plus the `MoneyMovement` row each cycle
 * step books, wrapping `PrismaService` (services depend on repositories in
 * this codebase, never on Prisma directly).
 *
 * `Invoice` IS a `WorkflowTransitionService` entity
 * (`WORKFLOW_TRANSITIONS.Invoice`) — its `status` moves ONLY through the
 * engine. #31 creates it at the schema `@default(INVOICED)`; #32 drives
 * `INVOICED → COLLECTED → RECONCILED → REMITTED` from `CollectionService`,
 * with the `Receipt` / `Remittance` / ledger artefacts written here.
 *
 * MODULE 7 ITEM 5 — money hangs on an `InvoiceInstalment`. What the database holds, whatever this
 * file does: the instalments add up to the invoice, a reference is taken once on an instalment, and an
 * instalment is remitted once.
 */
@Injectable()
export class InvoiceRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly archive: RetentionArchiveRepository,
  ) {}

  /** The invoice and its instalments, in one write. */
  create({
    instalments,
    ...input
  }: CreateInvoiceRow): Promise<InvoiceWithCycle> {
    return this.prisma.client.invoice.create({
      data: {
        ...input,
        // The rule in force on the day it is raised; a later rule touches later invoices only.
        insurerShareRule: CURRENT_INSURER_SHARE_RULE,
        instalments: { create: instalments },
      },
      include: INVOICE_CYCLE_INCLUDE,
    });
  }

  /**
   * Module 7 item 16 — an old debt, with why it is entered. Null when the same one is already there: the
   * customer's row is locked first, so two presses at the same moment write one.
   */
  recordOpeningBalance(input: {
    customerId: string;
    amount: Prisma.Decimal;
    dueDate: Date;
    insurerId: string | null;
    oldReference: string | null;
    reason: string;
    recordedByUserId: string;
  }): Promise<InvoiceWithNames | null> {
    const { customerId, amount, dueDate, ...opening } = input;
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${customerId} FOR UPDATE`;
      const same = await tx.invoice.count({
        where: {
          customerId,
          invoiceType: OPENING_BALANCE_INVOICE_TYPE,
          totalAmount: amount,
          dueDate,
          status: { not: 'CANCELLED' },
          openingBalance: { oldReference: opening.oldReference },
        },
      });
      if (same > 0) return null;
      return tx.invoice.create({
        data: {
          customerId,
          invoiceType: OPENING_BALANCE_INVOICE_TYPE,
          premiumAmount: amount,
          totalAmount: amount,
          currency: MONEY_CURRENCY,
          dueDate,
          instalments: {
            create: [{ sequence: 1, amount, premiumAmount: amount, dueDate }],
          },
          openingBalance: { create: opening },
        },
        include: INVOICE_LIST_INCLUDE,
      });
    });
  }

  /** A currency the installation offers, by its code. */
  async currencyIsOffered(code: string): Promise<boolean> {
    return (
      (await this.prisma.client.currency.count({
        where: { code, isActive: true },
      })) > 0
    );
  }

  /** The platform code of a policy's insurance line, or null for one the office added itself. */
  async lineCodeOfPolicy(policyId: string): Promise<string | null> {
    const policy = await this.prisma.client.policy.findUnique({
      where: { id: policyId },
      select: { insuranceLine_managed: { select: { code: true } } },
    });
    return policy?.insuranceLine_managed?.code ?? null;
  }

  async policyIdOf(invoiceId: string): Promise<string | null> {
    const row = await this.prisma.client.invoice.findUnique({
      where: { id: invoiceId },
      select: { policyId: true },
    });
    return row?.policyId ?? null;
  }

  findById(id: string): Promise<InvoiceWithCycle | null> {
    return this.prisma.client.invoice.findUnique({
      where: { id },
      include: INVOICE_CYCLE_INCLUDE,
    });
  }

  /** One invoice with the names its own page prints. */
  findByIdWithNames(id: string): Promise<InvoiceWithNames | null> {
    return this.prisma.client.invoice.findUnique({
      where: { id },
      include: INVOICE_LIST_INCLUDE,
    });
  }

  /** The one new-business premium invoice for a policy (or null) — the
   * write-once / idempotency check in `InvoiceService.create`. Mirrors the
   * partial UNIQUE index `Invoice_one_new_business_premium_per_policy`. */
  findNewBusinessPremiumInvoice(
    policyId: string,
  ): Promise<InvoiceWithCycle | null> {
    return this.prisma.client.invoice.findFirst({
      where: {
        policyId,
        invoiceType: NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
        status: { not: 'CANCELLED' },
      },
      include: INVOICE_CYCLE_INCLUDE,
    });
  }

  /** The living invoice of an endorsement, or null: the partial UNIQUE index `Invoice_one_per_endorsement`. */
  findEndorsementInvoice(
    endorsementId: string,
  ): Promise<InvoiceWithCycle | null> {
    return this.prisma.client.invoice.findFirst({
      where: { endorsementId, status: { not: 'CANCELLED' } },
      include: INVOICE_CYCLE_INCLUDE,
    });
  }

  findRaisingEndorsement(id: string): Promise<RaisingEndorsement | null> {
    return this.prisma.client.endorsement.findUnique({
      where: { id },
      select: RAISING_ENDORSEMENT,
    });
  }

  /** What the company stated on the changes it confirmed in its portal, by the office's own endorsement. */
  async statedOnChanges(
    endorsementIds: string[],
  ): Promise<Map<string, StatedByCompany>> {
    if (endorsementIds.length === 0) return new Map();
    const rows = await this.prisma.client.gateChange.findMany({
      where: {
        officeEndorsementId: { in: endorsementIds },
        premium: { not: null },
      },
      select: { officeEndorsementId: true, taxes: true, fees: true },
    });
    return new Map(
      rows.map((row) => [
        row.officeEndorsementId,
        {
          taxes: (row.taxes ?? new Prisma.Decimal(0)).toFixed(3),
          fees: (row.fees ?? new Prisma.Decimal(0)).toFixed(3),
          instalments: null,
          splitReason: null,
        },
      ]),
    );
  }

  /** Endorsements that raised what the customer owes and were not billed to him, the oldest first. */
  async findEndorsementsToInvoice(take: number) {
    // The company added tax or fees and no premium: only its own figures say so.
    const taxOrFeesAlone = await this.prisma.client.gateChange.findMany({
      where: {
        state: 'CONFIRMED',
        direction: 'POSITIVE',
        premium: 0,
        total: { gt: 0 },
      },
      select: { officeEndorsementId: true },
    });
    const where: Prisma.EndorsementWhereInput = {
      OR: [
        { premiumAdjustment: { gt: 0 } },
        {
          premiumAdjustment: 0,
          id: { in: taxOrFeesAlone.map((c) => c.officeEndorsementId) },
        },
      ],
      appliedAt: { not: null },
      discardedAt: null,
      policy: { is: { issuedPremium: { not: null }, discardedAt: null } },
      invoices: { none: { status: { not: 'CANCELLED' } } },
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.endorsement.findMany({
        where,
        select: {
          ...RAISING_ENDORSEMENT,
          policy: { select: POLICY_TO_INVOICE_SELECT },
        },
        orderBy: [{ appliedAt: 'asc' }, { id: 'asc' }],
        take,
      }),
      this.prisma.client.endorsement.count({ where }),
    ]);
    return { rows, total };
  }

  /** Module 19 — the company's tax, fees and instalments on a policy it sent; `null` for one it did not. */
  async statedByCompany(
    gatePolicyId: string | null,
  ): Promise<StatedByCompany | null> {
    if (gatePolicyId === null) return null;
    return (
      (await this.statedByCompanies([gatePolicyId])).get(gatePolicyId) ?? null
    );
  }

  async isBackWithTheCompany(gatePolicyId: string | null): Promise<boolean> {
    return (
      gatePolicyId !== null &&
      (await this.prisma.client.gatePolicy.count({
        where: { id: gatePolicyId, returnedAt: { not: null } },
      })) > 0
    );
  }

  async statedByCompanies(
    gatePolicyIds: string[],
  ): Promise<Map<string, StatedByCompany>> {
    if (gatePolicyIds.length === 0) return new Map();
    const rows = await this.prisma.client.gatePolicy.findMany({
      where: { id: { in: gatePolicyIds } },
      select: {
        id: true,
        taxes: true,
        fees: true,
        instalments: true,
        splitReason: true,
      },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        {
          taxes: row.taxes.toFixed(3),
          fees: row.fees.toFixed(3),
          instalments: row.instalments as unknown as {
            amount: string;
            dueDate: string;
          }[],
          splitReason: row.splitReason,
        },
      ]),
    );
  }

  /** Issued policies with no living new-business invoice, the oldest first. */
  async findPoliciesToInvoice(
    take: number,
  ): Promise<{ rows: PolicyToInvoice[]; total: number }> {
    // A policy that went back to its company is billed from the corrected version.
    const returned = await this.prisma.client.gatePolicy.findMany({
      where: { returnedAt: { not: null } },
      select: { id: true },
    });
    const where: Prisma.PolicyWhereInput = {
      ...soldInTheSystem,
      issuedPremium: { not: null },
      discardedAt: null,
      OR: [
        { gatePolicyId: null },
        { gatePolicyId: { notIn: returned.map((row) => row.id) } },
      ],
      invoices: {
        none: {
          invoiceType: NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
          status: { not: 'CANCELLED' },
        },
      },
    };
    const rows = await this.prisma.client.policy.findMany({
      where,
      select: POLICY_TO_INVOICE_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take,
    });
    const total = await this.prisma.client.policy.count({ where });
    return { rows, total };
  }

  findManyByPolicyId(policyId: string): Promise<InvoiceWithCycle[]> {
    return this.prisma.client.invoice.findMany({
      where: { policyId },
      include: INVOICE_CYCLE_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Named rows, because `/invoices?customerId=` draws the same table as the whole list. */
  findManyByCustomerId(
    customerId: string,
    filter: Omit<InvoiceListFilter, 'skip' | 'take'>,
  ): Promise<InvoiceWithNames[]> {
    return this.prisma.client.invoice.findMany({
      where: {
        customerId,
        ...buildInvoiceListWhere({ ...filter, skip: 0, take: 0 }),
      },
      include: INVOICE_LIST_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * 🔴 THE OFFICE'S INVOICES, ONE PAGE AT A TIME — decision 167/13.
   *
   * ## ⛔ Paginated, and the count comes from the same `where`
   *
   * Its two scoped siblings above are unbounded because they are bounded by construction — one
   * policy, one customer. This one is not: a real office accumulates invoices without limit
   * (46 on dev today across two offices, which proves nothing about a year of trading).
   *
   * `$transaction` over the page and the count, so `total` cannot describe a different set from
   * `items` — and the FILTER is built ONCE and used by both, because a count over a different
   * `where` is the shape that tells a reader there are more pages than exist.
   *
   * ⚠️ AND THE FILTER IS WHAT DECIDES VISIBILITY, never the page size. That is the recorded
   * `DpoWorkspaceService` defect: a read that filters AFTER paging shows a caller a page whose
   * contents depend on how many rows they were allowed to see.
   *
   * ## The insurer filter goes through the POLICY
   *
   * `Invoice` has no insurer column. `policy: { insurerId }` is a nested relation filter, so an
   * invoice with `policyId: null` matches no insurer — correct, because such an invoice has no
   * insurer to remit to.
   *
   * ## `search` matches the policy number and the customer's legal name
   *
   * ⛔ Not the invoice id. A uuid is not something anybody types from a piece of paper, and the
   * whole point of decision 167/13 is that no id is typed or shown.
   */
  async findPageWithNames(filter: InvoiceListFilter): Promise<{
    rows: InvoiceWithNames[];
    total: number;
  }> {
    /*
     * 🔴 TWO CALLS OVER ONE `where` BUILDER — ⛔ NOT `$transaction`, AND CERTAINLY NOT ITS
     * ARRAY FORM.
     *
     * The first version of this read `$transaction([findMany, count])`, reasoning that the page and
     * its total had to be one atomic read. `tenant-scope.extension.ts` refuses that form BY NAME:
     *
     *   «The array form of $transaction is not supported under tenant isolation: its operations
     *    are built before the transaction opens, so app.current_org_id cannot be set for them.»
     *
     * ⚠️ WHICH IS NOT A STYLE RULE. Those operations would have run with NO tenant scope at all —
     * a cross-office read on a finance screen. The extension threw a 500 and CI's step 27 caught it;
     * ⛔ nothing was reached for to work around it.
     *
     * ⟶ `/policies` already answers this question and does NOT use a transaction either: it keeps
     *   `findManyForActor` and `countForActor` as two methods over `buildPolicyListWhere`, and its
     *   own comment states the guarantee — «counts on the SAME `where` the page query runs, so the
     *   two can never disagree about what is being counted». **The shared builder is what makes them
     *   agree, not atomicity.** A row inserted between the two calls can at worst make `total` one
     *   larger than the page proves, which a paginated list is already honest about.
     */
    const where = buildInvoiceListWhere(filter);
    const rows = await this.prisma.client.invoice.findMany({
      where,
      include: INVOICE_LIST_INCLUDE,
      // NEWEST FIRST, and `id` breaks the tie: `createdAt` is not unique, and an unstable
      // secondary order makes a row appear on two pages or on none — the under-specified
      // selection shape that took CI red in message 48 §3.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: filter.skip,
      take: filter.take,
    });
    const total = await this.prisma.client.invoice.count({ where });
    return { rows, total };
  }

  /** «دين أُقفل بلا تحصيل» in the same scope as the ageing beside it. */
  closedUncollected(
    scope: NonNullable<Parameters<typeof closedUncollectedTotal>[1]>,
  ): Promise<Prisma.Decimal> {
    return closedUncollectedTotal(this.prisma.client, scope);
  }

  /**
   * Process 33 — every outstanding receivable as at `asOfExclusiveUpper` (the
   * UTC midnight of the day AFTER the report's reference date): an `Invoice`
   * that existed by then (`createdAt <` it) whose receipts recorded by then
   * do not yet sum to its `totalAmount`.
   *
   * Since partial payments landed this is a SUM, not an existence test. The
   * old `receipts: { none: ... }` filter dropped an invoice from the ageing
   * report the moment its FIRST instalment landed — a half-paid invoice
   * disappeared entirely and the report understated receivables by the unpaid
   * half. `outstandingAmount` now carries the remaining balance, and a
   * fully-settled invoice is the only one excluded.
   *
   * **This is raw SQL because the cap has to be applied to OUTSTANDING rows.**
   * Prisma cannot express a cross-row aggregate in `where`, so the obvious
   * translation — fetch, then drop settled invoices in JS — silently moves
   * `LIMIT` to the wrong side of the filter: on a book with 5,900 settled and
   * 100 outstanding invoices, `orderBy createdAt asc` + `take 5000` returns
   * 5,000 mostly-settled rows, nearly all of which are then discarded, and the
   * report understates receivables just as badly as the bug above. The
   * `HAVING` clause keeps the cap where it belongs. (This is also the
   * direction `IMPROVEMENTS.md` §6.1 wants every reporting read to move.)
   *
   * The receipt-time filter is what makes the outstanding *set* point-in-time
   * correct — an invoice paid AFTER the reference date is still outstanding as
   * at that date; `Invoice.dueDate` is write-once at #31, so nothing else
   * needs reconstructing. Book-wide (`client-accounting.read` is a cross-book
   * reporting permission), optionally narrowed to one customer. Capped at
   * {@link AR_AGEING_INVOICE_LIMIT} (`orderBy createdAt asc` — oldest first);
   * `ClientAccountingService` warns on truncation.
   *
   * `insuranceLine` / `insurerId` / `ownerUserIds` are Part E Financial
   * Dashboard (backlog #64) additions — narrowed via the invoice's OPTIONAL
   * `policy` relation (`Invoice.policyId` is nullable), so an invoice with no
   * linked policy is excluded whenever any of these three is given: a filter
   * on the underlying policy's line/insurer/branch cannot include a
   * receivable with no policy to check it against. `#33`'s own callers
   * (`ClientAccountingService`) never pass them.
   */
  async loadOutstandingReceivables(scope: {
    customerId?: string;
    insuranceLine?: string;
    insurerId?: string;
    ownerUserIds?: string[];
    asOfExclusiveUpper: Date;
  }): Promise<OutstandingInvoiceRow[]> {
    // Every fragment below is a parameterised `Prisma.sql` template — no
    // caller value is ever interpolated into the statement text.
    const conditions: Prisma.Sql[] = [
      Prisma.sql`i."createdAt" < ${scope.asOfExclusiveUpper}`,
      // Cancelled by then is owed by nobody; cancelled later was still owed at that date.
      Prisma.sql`(i."cancelledAt" IS NULL OR i."cancelledAt" >= ${scope.asOfExclusiveUpper})`,
      // Paid straight to the insurer by then, or a debt closed uncollected by then (module 8).
      Prisma.sql`NOT instalment_owed_no_more(n.id, ${scope.asOfExclusiveUpper}::timestamptz AT TIME ZONE 'UTC')`,
    ];
    if (scope.customerId) {
      conditions.push(Prisma.sql`i."customerId" = ${scope.customerId}`);
    }
    if (scope.insuranceLine) {
      conditions.push(Prisma.sql`p."insuranceLine" = ${scope.insuranceLine}`);
    }
    if (scope.insurerId) {
      conditions.push(
        Prisma.sql`COALESCE(p."insurerId", ob."insurerId") = ${scope.insurerId}`,
      );
    }
    if (scope.ownerUserIds) {
      // An empty list must match nothing, not everything — `= ANY('{}')` is
      // false for every row, which is the behaviour we want.
      conditions.push(
        Prisma.sql`p."placedByUserId" = ANY(${scope.ownerUserIds})`,
      );
    }

    const rows = await this.prisma.client.$queryRaw<
      {
        id: string;
        customerId: string;
        customerLegalName: string;
        totalAmount: Prisma.Decimal;
        collected: Prisma.Decimal;
        currency: string;
        dueDate: Date;
        isOpeningBalance: boolean;
      }[]
    >(Prisma.sql`
      SELECT
        i.id,
        i."customerId",
        c."legalName" AS "customerLegalName",
        n.amount AS "totalAmount",
        COALESCE(SUM(r.amount), 0)
          + instalment_paid_direct(n.id, ${scope.asOfExclusiveUpper}::timestamptz AT TIME ZONE 'UTC') AS collected,
        i.currency,
        n."dueDate",
        ob.id IS NOT NULL AS "isOpeningBalance"
      FROM "Invoice" i
      -- Module 7 item 5: each instalment is owed on its own day, so the row is the instalment.
      JOIN "InvoiceInstalment" n ON n."invoiceId" = i.id
      JOIN "Customer" c ON c.id = i."customerId"
      -- The receipt-time predicate lives in the JOIN, not the WHERE: a WHERE
      -- on a LEFT JOIN's right-hand side would turn it into an inner join and
      -- silently drop every never-paid invoice — the ones that matter most here.
      LEFT JOIN "Receipt" r
        ON r."instalmentId" = n.id
       AND r."receivedAt" < ${scope.asOfExclusiveUpper}
      -- LEFT JOIN, but any p.* condition above makes it behave as an inner
      -- join: an invoice with no policy cannot satisfy a filter on the
      -- underlying policy, which is the documented behaviour.
      LEFT JOIN "Policy" p ON p.id = i."policyId"
      LEFT JOIN "OpeningBalance" ob ON ob."invoiceId" = i.id
      WHERE ${Prisma.join(conditions, ' AND ')}
      -- n.id, i.id, c.id and ob.id are primary keys, so every other selected column
      -- is functionally dependent on them and needs no explicit grouping.
      GROUP BY n.id, i.id, c.id, ob.id
      HAVING COALESCE(SUM(r.amount), 0) < n.amount
      ORDER BY i."createdAt" ASC, n.sequence ASC
      LIMIT ${AR_AGEING_INVOICE_LIMIT}
    `);

    return rows.map((r) => ({
      id: r.id,
      customerId: r.customerId,
      customerLegalName: r.customerLegalName,
      totalAmount: r.totalAmount,
      // The HAVING clause already guarantees this is > 0.
      outstandingAmount: subtractMoney(r.totalAmount, r.collected),
      currency: r.currency,
      dueDate: r.dueDate,
      isOpeningBalance: r.isOpeningBalance,
    }));
  }

  /**
   * Process 34 — every collected-but-unremitted invoice as at
   * `asOfExclusiveUpper` (UTC midnight of the day AFTER the report's reference
   * date): the client's premium was received by then
   * (`receipts.some.receivedAt <` it) and no `Remittance` had discharged it by
   * then (`receipts.none.remittance.remittedAt <` it — so an invoice remitted
   * AFTER the reference date is still an obligation as at that date).
   *
   * Since partial payments landed, "the client's premium was received" means
   * the instalments recorded by then SUM to `totalAmount` — a half-collected
   * invoice is not yet an obligation to the insurer, and treating one as
   * fully owed would overstate payables (and, acted on, would remit the
   * broker's own money). That sum is applied in the mapper below, because
   * Prisma cannot express a cross-row aggregate in `where`. Non-policy
   * invoices are skipped (`policyId != null` — no insurer to owe). Book-wide
   * (`insurer-accounting.read` is a cross-book reporting permission),
   * optionally narrowed to one insurer. Capped at
   * {@link INSURER_PAYABLES_ROW_LIMIT}.
   *
   * Raw SQL for the same reason `loadOutstandingReceivables` is: the
   * "collected IN FULL" test is a cross-row aggregate, so filtering it in JS
   * would apply `LIMIT` before the filter. Here the rows that would pollute
   * the cap are PART-PAID, unremitted invoices — and those are not transient:
   * an invoice part-paid by a client who then stops paying sits in that set
   * permanently. `HAVING` keeps the cap on rows that are genuinely owed.
   *
   * `insuranceLine` / `ownerUserIds` are Part E Financial Dashboard (backlog
   * #64) additions, narrowed the same way `insurerId` already was — via the
   * (guaranteed-present here) `policy` relation. `#34`'s own caller
   * (`InsurerAccountingService`) never passes them.
   */
  async loadInsurerObligations(scope: {
    insurerId?: string;
    insuranceLine?: string;
    ownerUserIds?: string[];
    asOfExclusiveUpper: Date;
  }): Promise<InsurerObligationRow[]> {
    // Whether anything is still owed by the reference date is decided below, from what had gone
    // of each part by then: a remittance no longer discharges an instalment by existing (module 8).
    const conditions: Prisma.Sql[] = [Prisma.sql`TRUE`];
    if (scope.insurerId) {
      conditions.push(Prisma.sql`ins.id = ${scope.insurerId}`);
    }
    if (scope.insuranceLine) {
      conditions.push(Prisma.sql`p."insuranceLine" = ${scope.insuranceLine}`);
    }
    if (scope.ownerUserIds) {
      conditions.push(
        Prisma.sql`p."placedByUserId" = ANY(${scope.ownerUserIds})`,
      );
    }

    const takenOff = Prisma.sql`COALESCE((SELECT u."amount" FROM "UnpaidPremiumCarriedByOffice" u
          WHERE u."instalmentId" = n.id AND u."way" = 'SET_AGAINST_COMMISSION'
            AND u."occurredOn" < ${scope.asOfExclusiveUpper}::timestamptz AT TIME ZONE 'UTC'), 0)`;
    // Owner decision 252/8 — what the office paid of it out of its own money, which no receipt stands behind.
    const fromOffice = Prisma.sql`(SELECT COALESCE(SUM(own."amount"), 0) FROM "Remittance" own
          WHERE own."instalmentId" = n.id AND own."receiptId" IS NULL AND own."remittedAt" < ${scope.asOfExclusiveUpper})`;
    const rows = await this.prisma.client.$queryRaw<
      {
        invoiceId: string;
        instalmentId: string;
        series: InvoiceSeries;
        insurerId: string;
        insurerName: string;
        insurerNameAr: string | null;
        premiumAmount: Prisma.Decimal;
        taxAmount: Prisma.Decimal;
        feesAmount: Prisma.Decimal;
        remittedPremium: Prisma.Decimal;
        remittedTax: Prisma.Decimal;
        remittedFees: Prisma.Decimal;
        insurerShareRule: string;
        isOpeningBalance: boolean;
        collectedAt: Date;
        received: Prisma.Decimal;
        direct: Prisma.Decimal;
        fromOffice: Prisma.Decimal;
        asItCame: boolean;
      }[]
    >(Prisma.sql`
      SELECT
        i.id AS "invoiceId",
        n.id AS "instalmentId",
        COALESCE(i."numberSeries", invoice_series_of(i."policyId"))::text AS "series",
        ins.id AS "insurerId",
        -- ONE SOURCE IS CHOSEN AND BOTH NAMES ARE READ FROM IT -- the rule
        -- resolveInsurerNamePair states, and the reason it exists. A per-field
        -- COALESCE on the Arabic half would fall through to the OFFICE's Arabic
        -- name for a master-linked insurer whose master has none, printing one
        -- company's Latin name beside another's Arabic one.
        --
        -- AND THE LATIN HALF IS UNCHANGED BY THIS, PROVABLY: it was
        -- COALESCE(im."legalName", ins."legalName"), and InsurerMaster."legalName"
        -- is NOT NULL in the schema -- so whenever im.id is present the COALESCE
        -- already took it, and whenever it is absent both forms take ins. The CASE
        -- says the same thing about the name and makes the SOURCE explicit, so the
        -- Arabic half can follow it instead of being coalesced separately.
        --
        -- An office-local insurer has no master row and carries its own names.
        -- See the LEFT JOIN below.
        -- (No backticks in this comment: it sits inside a template literal.)
        CASE WHEN im.id IS NOT NULL THEN im."legalName"
             ELSE ins."legalName" END AS "insurerName",
        -- Contents §أ row ١١ -- the Arabic name, from the SAME source.
        CASE WHEN im.id IS NOT NULL THEN im."legalNameAr"
             ELSE ins."legalNameAr" END AS "insurerNameAr",
        n."premiumAmount",
        n."taxAmount",
        n."feesAmount",
        i."insurerShareRule",
        -- What had gone to the insurer of each part by the reference date.
        (SELECT COALESCE(SUM(rem."premiumPart"), 0) FROM "Remittance" rem
          WHERE rem."instalmentId" = n.id AND rem."remittedAt" < ${scope.asOfExclusiveUpper}) AS "remittedPremium",
        (SELECT COALESCE(SUM(rem."taxPart"), 0) FROM "Remittance" rem
          WHERE rem."instalmentId" = n.id AND rem."remittedAt" < ${scope.asOfExclusiveUpper}) AS "remittedTax",
        (SELECT COALESCE(SUM(rem."feesPart"), 0) FROM "Remittance" rem
          WHERE rem."instalmentId" = n.id AND rem."remittedAt" < ${scope.asOfExclusiveUpper}) AS "remittedFees",
        ob.id IS NOT NULL AS "isOpeningBalance",
        -- The receipt that COMPLETED an instalment starts its clock: the
        -- broker owes nothing onward until that instalment is whole.
        MAX(r."receivedAt") FILTER (WHERE r.amount > 0) AS "collectedAt",
        SUM(r.amount) AS received,
        -- What the insurer has without a transfer: from the customer himself, or off the office's commission.
        instalment_paid_direct(n.id, ${scope.asOfExclusiveUpper}::timestamptz AT TIME ZONE 'UTC') + ${takenOff} AS direct,
        SUM(r.amount) + instalment_paid_direct(n.id, ${scope.asOfExclusiveUpper}::timestamptz AT TIME ZONE 'UTC') < n.amount AS "asItCame",
        ${fromOffice} AS "fromOffice"
      FROM "Invoice" i
      -- Module 7 item 5: what is owed onward is owed instalment by instalment.
      JOIN "InvoiceInstalment" n ON n."invoiceId" = i.id
      -- The insurer is the policy's, or the one an opening balance names (module 7
      -- item 16). Its join stays INNER: with neither there is nobody to owe.
      LEFT JOIN "Policy" p ON p.id = i."policyId"
      LEFT JOIN "OpeningBalance" ob ON ob."invoiceId" = i.id
      JOIN "Insurer" ins ON ins.id = COALESCE(p."insurerId", ob."insurerId")
      -- LEFT join, and the reason is the worst failure shape available.
      --
      -- Part I §5 put the company's name on the GLOBAL InsurerMaster, and this
      -- was an INNER join because every Insurer row had a master (NOT NULL +
      -- FK). Insurer management removed that: an office can register a company
      -- that is in no catalogue, so insurerMasterId is nullable.
      --
      -- An INNER join would therefore silently DROP every invoice whose insurer
      -- is office-local -- a financial report quietly missing rows, with no
      -- error anywhere and nothing to notice. Hence LEFT, with the COALESCE
      -- above supplying the name from whichever source the row has.
      --
      -- im.id stays in the GROUP BY: it is NULL for a local insurer, and a NULL
      -- group is a group. (No backticks in this comment: it sits inside a
      -- template literal.)
      LEFT JOIN "InsurerMaster" im ON im.id = ins."insurerMasterId"
      JOIN "Receipt" r
        ON r."instalmentId" = n.id
       AND r."receivedAt" < ${scope.asOfExclusiveUpper}
      WHERE ${Prisma.join(conditions, ' AND ')}
      GROUP BY n.id, i.id, p.id, ob.id, ins.id, im.id
      -- The obligation to the insurer arises only once the instalment has been
      -- collected IN FULL, or two people closed it with a part of it paid: that
      -- part is the insurer's still (owner decision 242/2); the same where the office
      -- paid the rest itself (252/8). And something of it is
      -- left to go: the LIMIT counts what is owed, never what was sent before.
      HAVING (SUM(r.amount) + instalment_paid_direct(n.id, ${scope.asOfExclusiveUpper}::timestamptz AT TIME ZONE 'UTC') >= n.amount OR n."closedUncollectedAt" < ${scope.asOfExclusiveUpper} OR ${fromOffice} > 0)
         AND LEAST(SUM(r.amount) + ${fromOffice}, n.amount) > (
           SELECT COALESCE(SUM(rem."amount"), 0) FROM "Remittance" rem
            WHERE rem."instalmentId" = n.id AND rem."remittedAt" < ${scope.asOfExclusiveUpper})
         -- And not all of it was taken off the commission: that part is the office's own.
         AND n.amount > ${takenOff}
      ORDER BY i."createdAt" ASC, n.sequence ASC
      LIMIT ${INSURER_PAYABLES_ROW_LIMIT}
    `);

    return rows
      .map((r) => throughTheOffice(r, r))
      .filter((r) => !insurerShareIsSent(r.insurerShareRule, r))
      .map((r) => ({
        invoiceId: r.invoiceId,
        instalmentId: r.instalmentId,
        series: r.series,
        insurerId: r.insurerId,
        insurerName: r.insurerName,
        insurerNameAr: r.insurerNameAr,
        premiumAmount: r.premiumAmount,
        taxAmount: r.taxAmount,
        feesAmount: r.feesAmount,
        remittedPremium: r.remittedPremium,
        remittedTax: r.remittedTax,
        remittedFees: r.remittedFees,
        insurerShareRule: r.insurerShareRule,
        isOpeningBalance: r.isOpeningBalance,
        collectedAt: r.collectedAt,
      }));
  }

  /**
   * Process 34 — every `Remittance` actually paid to an insurer as at
   * `asOfExclusiveUpper` (`remittedAt <` it; the `{ lt }` excludes the
   * still-null ones). Book-wide, optionally narrowed to one insurer. Capped at
   * {@link INSURER_PAYABLES_ROW_LIMIT}.
   *
   * **Deliberately has no `insuranceLine` / `ownerUserIds` filter** — the
   * Part E Financial Dashboard's cross-cutting rule does not apply here: a
   * `Remittance` is a lump payment against one insurer (potentially covering
   * many invoices/policies across several lines/branches at once), with no
   * `Policy` relation of its own to narrow by. `insurerId` already covers the
   * only dimension a remittance genuinely has.
   */
  async loadInsurerRemittances(
    scope: {
      insurerId?: string;
      asOfExclusiveUpper: Date;
    },
    now: Date = new Date(),
  ): Promise<InsurerRemittanceRow[]> {
    // EXCEPT THE BLOCKED ONES (batch 5 group 7c, condition 1). `asOfExclusiveUpper` bounds this read
    // from ABOVE and nothing bounds it from below, so a remittance made eleven years ago stays in
    // the insurer payables picture for good.
    const blocked = await this.archive.blockedExclusionForModel(
      'remittance',
      now,
    );
    const rows = await this.prisma.client.remittance.findMany({
      where: {
        ...notBlockedWhere('remittedAt', blocked),
        remittedAt: { lt: scope.asOfExclusiveUpper },
        ...(scope.insurerId ? { insurerId: scope.insurerId } : {}),
      },
      select: {
        id: true,
        insurerId: true,
        amount: true,
        remittedAt: true,
        insurer: { select: INSURER_IDENTITY_SELECT },
        instalment: { select: { invoice: { select: { invoiceType: true } } } },
      },
      orderBy: { remittedAt: 'asc' },
      take: INSURER_PAYABLES_ROW_LIMIT,
    });
    return rows.map((r) => ({
      remittanceId: r.id,
      insurerId: r.insurerId,
      insurerName: insurerName(r.insurer),
      insurerNameAr: resolveInsurerNamePair(r.insurer).nameAr,
      amount: r.amount,
      // the `remittedAt: { lt: ... }` filter guarantees non-null
      remittedAt: r.remittedAt as Date,
      isOpeningBalance:
        r.instalment.invoice.invoiceType === OPENING_BALANCE_INVOICE_TYPE,
    }));
  }

  /** One receipt on one instalment, in one transaction of its own. See `writePremiumReceipt`. */
  recordReceipt(input: PremiumReceiptInput): Promise<PremiumReceiptOutcome> {
    return this.prisma.client.$transaction((tx) =>
      writePremiumReceipt(tx, input),
    );
  }

  /**
   * An instalment whose receipts were matched to its amount. Under the same lock as everything else
   * written about the invoice's money; `false` when it was not collected, or was reconciled already.
   */
  reconcileInstalment(input: {
    invoiceId: string;
    instalmentId: string;
    at: Date;
  }): Promise<{ changed: boolean; allReconciled: boolean }> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${input.invoiceId} FOR UPDATE`;
      const { count } = await tx.invoiceInstalment.updateMany({
        where: {
          id: input.instalmentId,
          collectedAt: { not: null },
          reconciledAt: null,
        },
        data: { reconciledAt: input.at },
      });
      const waiting = await tx.invoiceInstalment.count({
        where: { invoiceId: input.invoiceId, reconciledAt: null },
      });
      return { changed: count > 0, allReconciled: waiting === 0 };
    });
  }

  /**
   * 🔴 MODULE 8 — ONE TRANSFER TO AN INSURER, in ONE transaction (owner decision 241, points 1 and 3).
   *
   * It carries what is LEFT of the insurer's share of each instalment it names — premium, tax and
   * fees, to the fils — on one numbered payment paper that keeps the REAL day of the transfer and
   * its reference. One transfer may cover several instalments, of one invoice or of several, and
   * says which: a `Remittance` and a movement of money for each.
   *
   * Every invoice it touches is locked first, in one order, so two transfers and a receipt on the
   * same instalment take turns. Returns what happened rather than throwing: the service words it.
   */
  recordInsurerTransfer(input: {
    instalmentIds: readonly string[];
    /** The day the money really left, as midnight UTC of the office's day. */
    transferredOn: Date;
    reference: string;
    means: string | null;
    paymentChannelId: string | null;
    /** What the bank sent, where it was not dinars. */
    other?: OtherCurrency | null;
    /** Asked before anything is written, with what the transfer settles in dinars. */
    assertDifferenceSeen?: (settles: Prisma.Decimal) => void;
    recordedByUserId: string;
    /** Asked about a NEW transfer only, once its insurer is known and before anything is written:
     * it throws where the channel named is not this insurer's or is closed. A repeat of a transfer
     * already written is answered before it, so it still answers after the channel was closed. */
    assertChannelUsable?: (insurerId: string) => void;
  }): Promise<InsurerTransferOutcome> {
    return this.prisma.client.$transaction(async (tx) => {
      const named = await tx.invoiceInstalment.findMany({
        where: { id: { in: [...input.instalmentIds] } },
        select: { id: true, invoiceId: true },
      });
      if (named.length !== new Set(input.instalmentIds).size) {
        return { outcome: 'unknown_instalment' as const };
      }
      const invoiceIds = [...new Set(named.map((n) => n.invoiceId))].sort();
      await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id IN (${Prisma.join(invoiceIds)}) ORDER BY id FOR UPDATE`;

      // Read again, under the lock.
      const instalments = await tx.invoiceInstalment.findMany({
        where: { id: { in: [...input.instalmentIds] } },
        orderBy: [{ invoiceId: 'asc' }, { sequence: 'asc' }],
        include: {
          receipts: {
            where: STANDING_RECEIPT,
            select: { id: true, amount: true, receivedAt: true },
            orderBy: [{ receivedAt: 'asc' }, { id: 'asc' }],
          },
          directPayments: { select: { amount: true } },
          carriedByOffice: {
            select: { way: true, amount: true, paidToInsurer: true },
          },
          moneyMovements: { where: TAKEN_TO_OFFICE },
          invoice: {
            select: {
              id: true,
              status: true,
              currency: true,
              customerId: true,
              policyId: true,
              insurerShareRule: true,
              policy: { select: { insurerId: true } },
              openingBalance: { select: { insurerId: true } },
            },
          },
        },
      });

      const refused = (
        why: InsurerTransferRefusal,
        n: (typeof instalments)[number],
      ) => ({
        outcome: 'refused' as const,
        why,
        instalmentId: n.id,
        invoiceId: n.invoiceId,
        sequence: n.sequence,
      });

      const insurerOf = (n: (typeof instalments)[number]) =>
        n.invoice.policy?.insurerId ??
        n.invoice.openingBalance?.insurerId ??
        null;
      const insurerId = insurerOf(instalments[0]);
      for (const n of instalments) {
        if (n.invoice.status === 'CANCELLED') return refused('cancelled', n);
        if (!insurerOf(n)) return refused('no_insurer', n);
        if (insurerOf(n) !== insurerId) return refused('another_insurer', n);
        if (n.invoice.currency !== MONEY_CURRENCY) {
          return refused('foreign_currency', n);
        }
      }
      if (!insurerId) return refused('no_insurer', instalments[0]);

      // The same transfer sent again is the same transfer, whatever happened since.
      const before = await tx.voucher.findFirst({
        where: {
          purpose: 'INSURER_TRANSFER',
          writtenForOldMovement: false,
          // One that was cancelled no longer holds its reference.
          cancelledOn: null,
          insurerId,
          reference: input.reference,
        },
        select: {
          id: true,
          cheques: { where: { status: 'RETURNED' }, select: { id: true } },
          remittances: { select: { instalmentId: true } },
        },
      });
      if (before) {
        const carried = new Set(before.remittances.map((r) => r.instalmentId));
        const same =
          // The bank returned that cheque: another transfer carries its own reference.
          before.cheques.length === 0 &&
          carried.size === instalments.length &&
          instalments.every((n) => carried.has(n.id));
        return same
          ? { outcome: 'same_transfer' as const, voucherId: before.id }
          : { outcome: 'reference_taken' as const };
      }

      input.assertChannelUsable?.(insurerId);
      const lefts = instalments.map((n) => {
        return insurerShareLeft(
          n.invoice.insurerShareRule,
          throughTheOffice(n, {
            received: sumMoney(n.receipts.map((r) => r.amount)),
            direct: withTheInsurerAlready(n),
            fromOffice: paidByOfficeOf(n),
            asItCame: goesAsItCame(n),
          }),
        );
      });
      const chequeAmount = sumMoney(lefts.map((l) => l.total));
      const cheque =
        input.means === 'cheque'
          ? await findWrittenCheque(tx, {
              chequeNumber: input.reference,
              amount: chequeAmount,
              other: input.other,
              insurerId,
            })
          : null;

      let series: InvoiceSeries | null = null;
      for (const [i, n] of instalments.entries()) {
        const short = goesAsItCame(n);
        if (n.receipts.length === 0) return refused('no_receipt', n);
        if (compareMoney(lefts[i].total, '0') <= 0) {
          return refused(
            // Nothing of it ever went by a transfer: the insurer took it off the commission.
            compareMoney(withTheInsurerAlready(n), paidDirectOf(n)) > 0 &&
              n.remittedAt === null
              ? 'taken_off_the_commission'
              : 'already_sent',
            n,
          );
        }
        // Owner decision 252/8 — his money went to the office's own after the office had paid the insurer, and that
        // payment came back: it is the office that pays again, not the other customers' money.
        const inHand = subtractMoney(
          inTheTrustAccount(n, {
            received: sumMoney(n.receipts.map((r) => r.amount)),
            fromOffice: paidByOfficeOf(n),
          }),
          takenToOfficeOf(n),
        );
        if (
          !isZeroMoney(takenToOfficeOf(n)) &&
          compareMoney(inHand, lefts[i].total) < 0
        ) {
          return refused('went_to_the_office', n);
        }
        // ⛔ Never more than this customer paid: the rest would come out of other customers' money.
        const paid = sumMoney(
          [...n.receipts, ...n.directPayments].map((r) => r.amount),
        );
        if (!short && compareMoney(paid, n.amount) < 0) {
          return refused('not_collected_in_full', n);
        }
        if (
          n.invoice.status === 'EXCEPTION_RAISED' ||
          n.invoice.status === 'EXCEPTION_RESOLVED' ||
          (await tx.reconciliationException.count({
            where: {
              invoiceId: n.invoiceId,
              status: { not: 'resolved' },
              OR: [{ instalmentId: null }, { instalmentId: n.id }],
            },
          })) > 0
        ) {
          return refused('has_an_open_difference', n);
        }
        // A debt closed short is never matched to its whole amount, so nothing waits for that.
        if (!short && (!n.reconciledAt || !n.collectedAt)) {
          return refused('not_reconciled', n);
        }
        // The money cannot have left before it came in.
        const cameIn = Math.max(
          ...n.receipts.map((r) => jordanDayOf(r.receivedAt).getTime()),
        );
        if (input.transferredOn.getTime() < cameIn) {
          return refused('before_its_collection', n);
        }
        const mine = await seriesOfPolicy(tx, n.invoice.policyId);
        if (series !== null && mine !== series) {
          return refused('another_type_of_insurance', n);
        }
        series = mine;
      }
      if (series === null) return { outcome: 'unknown_instalment' as const };
      if (input.means === 'cheque' && cheque === null) {
        return { outcome: 'cheque_not_written' as const, amount: chequeAmount };
      }
      input.assertDifferenceSeen?.(chequeAmount);

      const trustAccountId = await openTrustAccountId(tx, series);
      const voucher = await writeVoucher(tx, {
        book: 'PAYMENT',
        purpose: 'INSURER_TRANSFER',
        series,
        occurredOn: input.transferredOn,
        means: input.means,
        reference: input.reference,
        totalAmount: sumMoney(lefts.map((l) => l.total)),
        insurerId,
        // One customer's money alone is named; a transfer for several names none.
        customerId:
          new Set(instalments.map((n) => n.invoice.customerId)).size === 1
            ? instalments[0].invoice.customerId
            : null,
        trustAccountId,
        other: input.other,
        recordedByUserId: input.recordedByUserId,
      });
      if (cheque) await tieCheque(tx, cheque, voucher, input.recordedByUserId);

      const lines: InsurerTransferLine[] = [];
      for (const [i, n] of instalments.entries()) {
        const left = lefts[i];
        const remittance = await tx.remittance.create({
          data: {
            receiptId: n.receipts[0].id,
            instalmentId: n.id,
            insurerId,
            amount: left.total,
            premiumPart: left.premium,
            taxPart: left.tax,
            feesPart: left.fees,
            voucherId: voucher.id,
            paymentChannelId: input.paymentChannelId,
            remittedAt: input.transferredOn,
          },
        });
        const movement = await tx.moneyMovement.create({
          data: {
            kind: 'REMITTANCE',
            fromSide: 'TRUST_ACCOUNT',
            toSide: 'INSURER',
            // It leaves the trust account out of this customer's money.
            heldFor: 'CUSTOMER',
            voucherId: voucher.id,
            trustAccountId,
            amount: left.total,
            currency: MONEY_CURRENCY,
            amountInJod: left.total,
            customerId: n.invoice.customerId,
            insurerId,
            policyId: n.invoice.policyId,
            recordedByUserId: input.recordedByUserId,
            instalmentId: n.id,
            remittanceId: remittance.id,
            occurredAt: input.transferredOn,
          },
        });
        await tx.invoiceInstalment.update({
          where: { id: n.id },
          data: {
            remittedPremium: { increment: left.premium },
            remittedTax: { increment: left.tax },
            remittedFees: { increment: left.fees },
            // Of a debt closed short, the rest of the insurer's share has not gone; and one of which a part
            // is the office's own is over only when that part went to it too.
            ...(goesAsItCame(n) ||
            compareMoney(
              owedToOffice(n, {
                received: sumMoney(n.receipts.map((r) => r.amount)),
                share: addMoney(left.total, remittedOf(n).total),
              }),
              '0',
            ) > 0
              ? {}
              : { remittedAt: input.transferredOn }),
          },
        });
        lines.push({
          remittance,
          movement,
          invoiceId: n.invoiceId,
          instalmentId: n.id,
          customerId: n.invoice.customerId,
        });
      }
      await writeExchangeDifference(tx, voucher, input.recordedByUserId);
      const allRemitted: Record<string, boolean> = {};
      for (const invoiceId of invoiceIds) {
        allRemitted[invoiceId] =
          (await tx.invoiceInstalment.count({
            where: { invoiceId, remittedAt: null },
          })) === 0;
      }
      return {
        outcome: 'recorded' as const,
        voucher,
        insurerId,
        lines,
        allRemitted,
      };
    });
  }

  /** The instalments of one insurer that are collected, matched and still owe it something: what a
   * transfer may carry. Oldest collection first. */
  async findInstalmentsToRemit(scope: {
    insurerId?: string;
  }): Promise<InstalmentToRemit[]> {
    const rows = await this.prisma.client.invoiceInstalment.findMany({
      where: {
        // One not yet matched is listed too: the law's days run from collecting, not from matching.
        // And what was paid of a debt two people closed is the insurer's still (owner decision 242/2).
        OR: [
          { collectedAt: { not: null } },
          {
            closedUncollectedAt: { not: null },
            receipts: { some: STANDING_RECEIPT },
          },
          PAID_BY_THE_OFFICE,
        ],
        remittedAt: null,
        invoice: {
          status: { notIn: ['CANCELLED'] },
          ...(scope.insurerId
            ? {
                OR: [
                  { policy: { insurerId: scope.insurerId } },
                  { openingBalance: { insurerId: scope.insurerId } },
                ],
              }
            : {}),
        },
      },
      orderBy: [{ collectedAt: 'asc' }, { id: 'asc' }],
      take: INSURER_PAYABLES_ROW_LIMIT,
      include: {
        receipts: {
          where: STANDING_RECEIPT,
          select: { amount: true, receivedAt: true },
        },
        directPayments: { select: { amount: true } },
        carriedByOffice: {
          select: { way: true, amount: true, paidToInsurer: true },
        },
        invoice: { include: INVOICE_LIST_INCLUDE },
      },
    });
    return rows
      .map((n) =>
        throughTheOffice(n, {
          received: sumMoney(n.receipts.map((r) => r.amount)),
          direct: withTheInsurerAlready(n),
          fromOffice: paidByOfficeOf(n),
          asItCame: goesAsItCame(n),
        }),
      )
      .filter((n) => !insurerShareIsSent(n.invoice.insurerShareRule, n));
  }
}

export type PremiumReceiptInput = {
  invoiceId: string;
  instalmentId: string;
  /** In the invoice's currency — what the instalment is credited with. */
  amount: Prisma.Decimal;
  /** What the customer handed over, in the currency it was in. */
  moved: MovedMoney;
  method: string | null;
  /** The wallet, the employer or the financier behind the means. */
  meansParty?: string | null;
  /** None where the means gives none: cash. */
  reference: string | null;
  /** From a balance the office already holds: it never passes the bank. */
  nonBank?: boolean;
  /** What the bank collected, where a cheque in another currency came to more or less on its day. */
  collectedAs?: OtherCurrency | null;
  /** True once a person said a second payment of the same amount on the same day is another one. */
  anotherPayment?: boolean;
  paymentChannelId: string | null;
  /** The cheque the bank collected, where this receipt is its money. */
  chequeId?: string;
  receivedAt: Date;
  /** Art. 16/ي/٨ — written with the receipt it was declared for, or not at all. */
  declared?: DeclaredActRow | null;
} & MovementParties;

export type PremiumReceiptOutcome =
  | {
      outcome: 'recorded';
      receipt: Receipt;
      movement: MoneyMovement;
      voucher: Voucher;
      /** Every instalment of the invoice is collected now. */
      allCollected: boolean;
    }
  | {
      outcome: 'exceeds_instalment';
      collectedBefore: Prisma.Decimal;
      instalmentAmount: Prisma.Decimal;
    }
  | { outcome: 'cancelled' }
  | { outcome: 'paid_direct' }
  | { outcome: 'cheque_waiting' }
  | { outcome: 'reference_taken' }
  | { outcome: 'looks_repeated' };

/**
 * One receipt on one instalment, with its numbered paper and its movement of money, in the caller's
 * transaction: money never moves without its row, and no row is written for money that did not move.
 *
 * The `SELECT … FOR UPDATE` on the parent `Invoice` serialises everything written about its money, so
 * the running total and the reference are read again under the lock (`race-safe-invariants.md`): two
 * receipts that would together pass the instalment's amount cannot both succeed.
 *
 * It answers what happened rather than throwing, so the service owns the refusal.
 */
export async function writePremiumReceipt(
  tx: MoneyTx,
  input: PremiumReceiptInput,
): Promise<PremiumReceiptOutcome> {
  await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${input.invoiceId} FOR UPDATE`;

  const invoice = await tx.invoice.findUniqueOrThrow({
    where: { id: input.invoiceId },
    select: { status: true },
  });
  // Read under the lock: a cancellation that committed first wins, and no money lands on it.
  if (invoice.status === 'CANCELLED') return { outcome: 'cancelled' };
  const instalment = await tx.invoiceInstalment.findUniqueOrThrow({
    where: { id: input.instalmentId },
    select: {
      amount: true,
      receipts: { where: STANDING_RECEIPT },
      directPayments: { select: { amount: true, paidOn: true } },
      cheques: {
        where: { status: { in: ['RECEIVED', 'DEPOSITED'] } },
        select: { id: true, amount: true },
      },
    },
  });
  const direct = paidDirectOf(instalment);
  if (compareMoney(direct, instalment.amount) >= 0) {
    return { outcome: 'paid_direct' };
  }
  const prior = instalment.receipts;
  const day = jordanDayOf(input.receivedAt).getTime();
  if (input.reference !== null) {
    if (prior.some((r) => r.reference === input.reference)) {
      return { outcome: 'reference_taken' };
    }
  } else if (
    !input.anotherPayment &&
    // Cash carries no reference, so the same amount the same day is asked about, never doubled.
    prior.some(
      (r) =>
        r.reference === null &&
        r.method === input.method &&
        jordanDayOf(r.receivedAt).getTime() === day &&
        compareMoney(r.amount, input.amount) === 0,
    )
  ) {
    return { outcome: 'looks_repeated' };
  }
  const collectedBefore = sumMoney([direct, ...prior.map((r) => r.amount)]);
  const collectedAfter = addMoney(collectedBefore, input.amount);
  if (compareMoney(collectedAfter, instalment.amount) > 0) {
    return {
      outcome: 'exceeds_instalment',
      collectedBefore,
      instalmentAmount: instalment.amount,
    };
  }
  // A cheque in hand for the same money: with both of them the instalment would be paid twice, and the
  // cheque could never be collected in the books.
  const cheques = instalment.cheques.filter((c) => c.id !== input.chequeId);
  if (
    cheques.length > 0 &&
    compareMoney(
      sumMoney([collectedAfter, ...cheques.map((c) => c.amount)]),
      instalment.amount,
    ) > 0
  ) {
    return { outcome: 'cheque_waiting' };
  }

  // Module 8 item 4 — every receipt is on a numbered paper of its type of insurance.
  const series = await seriesOfPolicy(tx, input.policyId);
  const trustAccountId = await openTrustAccountId(tx, series);
  const voucher = await writeVoucher(tx, {
    book: 'RECEIPT',
    purpose: 'PREMIUM_RECEIPT',
    series,
    occurredOn: jordanDayOf(input.receivedAt),
    means: input.method,
    meansParty: input.meansParty ?? null,
    reference: input.reference,
    nonBank: input.nonBank,
    totalAmount: input.amount,
    customerId: input.customerId,
    insurerId: input.insurerId,
    trustAccountId,
    other: input.collectedAs ?? otherCurrencyOf(input.moved),
    recordedByUserId: input.recordedByUserId,
  });
  const receipt = await tx.receipt.create({
    data: {
      invoiceId: input.invoiceId,
      instalmentId: input.instalmentId,
      amount: input.amount,
      method: input.method,
      reference: input.reference,
      paymentChannelId: input.paymentChannelId,
      receivedAt: input.receivedAt,
      voucherId: voucher.id,
    },
  });
  const movement = await tx.moneyMovement.create({
    data: {
      kind: 'RECEIPT',
      fromSide: 'CUSTOMER',
      toSide: 'TRUST_ACCOUNT',
      // It stands in the trust account under this customer's name until it goes to the insurer.
      heldFor: 'CUSTOMER',
      voucherId: voucher.id,
      trustAccountId,
      ...input.moved,
      customerId: input.customerId,
      insurerId: input.insurerId,
      policyId: input.policyId,
      recordedByUserId: input.recordedByUserId,
      instalmentId: input.instalmentId,
      receiptId: receipt.id,
      occurredAt: input.receivedAt,
    },
  });
  await writeExchangeDifference(tx, voucher, input.recordedByUserId);
  if (input.declared) {
    await tx.declaredAct.create({
      data: {
        ...input.declared,
        entity: 'Receipt',
        entityId: receipt.id,
        transactionRef: `سند قبض ${voucherNumberText(voucher)}`,
      },
    });
  }

  if (compareMoney(collectedAfter, instalment.amount) === 0) {
    // The day it became whole is the latest of its receipts: they may be recorded out of order.
    const collectedAt = new Date(
      Math.max(
        input.receivedAt.getTime(),
        ...prior.map((r) => r.receivedAt.getTime()),
        ...instalment.directPayments.map((d) => d.paidOn.getTime()),
      ),
    );
    await tx.invoiceInstalment.update({
      where: { id: input.instalmentId },
      data: { collectedAt },
    });
  }
  const waiting = await tx.invoiceInstalment.count({
    where: { invoiceId: input.invoiceId, collectedAt: null },
  });
  return {
    outcome: 'recorded',
    receipt,
    movement,
    voucher,
    allCollected: waiting === 0,
  };
}

export type InstalmentToRemit = Prisma.InvoiceInstalmentGetPayload<{
  include: {
    receipts: { select: { amount: true; receivedAt: true } };
    directPayments: { select: { amount: true } };
    carriedByOffice: {
      select: { way: true; amount: true; paidToInsurer: true };
    };
    invoice: { include: typeof INVOICE_LIST_INCLUDE };
  };
}>;

/** Why a transfer to an insurer was not written, about one instalment. */
export type InsurerTransferRefusal =
  | 'cancelled'
  | 'no_insurer'
  | 'another_insurer'
  | 'another_type_of_insurance'
  | 'foreign_currency'
  | 'already_sent'
  | 'taken_off_the_commission'
  | 'went_to_the_office'
  | 'no_receipt'
  | 'not_collected_in_full'
  | 'has_an_open_difference'
  | 'not_reconciled'
  | 'before_its_collection';

export interface InsurerTransferLine {
  remittance: Remittance;
  movement: MoneyMovement;
  invoiceId: string;
  instalmentId: string;
  customerId: string;
}

export type InsurerTransferOutcome =
  | {
      outcome: 'recorded';
      voucher: Voucher;
      insurerId: string;
      lines: InsurerTransferLine[];
      /** By invoice: every instalment of it has gone now. */
      allRemitted: Record<string, boolean>;
    }
  | { outcome: 'same_transfer'; voucherId: string }
  | { outcome: 'reference_taken' }
  | { outcome: 'unknown_instalment' }
  | { outcome: 'cheque_not_written'; amount: Prisma.Decimal }
  | {
      outcome: 'refused';
      why: InsurerTransferRefusal;
      instalmentId: string;
      invoiceId: string;
      sequence: number;
    };
