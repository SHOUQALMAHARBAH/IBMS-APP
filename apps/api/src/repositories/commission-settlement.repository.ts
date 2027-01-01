import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  CommissionSettlementCycle,
  CommissionTaxDocumentKind,
  InvoiceSeries,
} from '@ibms/db';
import {
  ENDORSEMENT_INVOICE_TYPE,
  NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
} from '../modules/finance/finance.config';
import { filePaper } from '../modules/paper/file-paper';
import { PrismaService } from '../prisma/prisma.service';
import { sharedCommissions } from './partner-share-standing';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import type { MoneyTx } from './money-paper';

const POLICY = {
  id: true,
  policyNumber: true,
  insuranceLine: true,
  issuedOn: true,
  ...INSURANCE_LINE_NAME_INCLUDE,
  insuranceLine_managed: { select: { code: true, nameEn: true, nameAr: true } },
  contractContent: { select: { concludedOn: true } },
} satisfies Prisma.PolicySelect;

const SETTLEMENT_MONEY = {
  id: true,
  series: true,
  year: true,
  number: true,
  setOffAmount: true,
  closedAt: true,
  receipts: { select: { amount: true, receivedOn: true } },
} satisfies Prisma.CommissionSettlementSelect;

/** A line of a withdrawn settlement was let go, and is free for another. */
const HELD = { releasedAt: null } as const;

const MOVEMENT = {
  id: true,
  entryId: true,
  policyId: true,
  insurerId: true,
  kind: true,
  series: true,
  year: true,
  number: true,
  amount: true,
  taxAmount: true,
  occurredOn: true,
  recordedAt: true,
  endorsementId: true,
  originalId: true,
  original: {
    select: {
      series: true,
      year: true,
      number: true,
      settlementLines: { where: HELD, select: { settlementId: true } },
    },
  },
  policy: { select: POLICY },
  insurer: { select: INSURER_IDENTITY_SELECT },
  instalment: {
    select: {
      sequence: true,
      invoiceId: true,
      invoice: { select: { _count: { select: { instalments: true } } } },
    },
  },
  settlementLines: {
    where: HELD,
    select: { settlement: { select: SETTLEMENT_MONEY } },
  },
} satisfies Prisma.CommissionMovementSelect;

export type LedgerMovement = Prisma.CommissionMovementGetPayload<{
  select: typeof MOVEMENT;
}>;

const SETTLEMENT = {
  include: {
    insurer: { select: { ...INSURER_IDENTITY_SELECT, taxNumber: true } },
    lines: {
      include: {
        movement: { select: MOVEMENT },
        carriedPremium: {
          select: {
            id: true,
            amount: true,
            occurredOn: true,
            instalment: {
              select: {
                sequence: true,
                invoice: { select: { id: true, policy: { select: POLICY } } },
              },
            },
          },
        },
      },
    },
    receipts: { orderBy: [{ receivedOn: 'asc' }, { recordedAt: 'asc' }] },
    taxDocuments: {
      orderBy: [{ issuedOn: 'asc' }, { recordedAt: 'asc' }],
      include: { document: { select: { fileName: true } } },
    },
  },
} satisfies Prisma.CommissionSettlementDefaultArgs;

export type SettlementRow = Prisma.CommissionSettlementGetPayload<
  typeof SETTLEMENT
>;

const CARRIED = {
  id: true,
  amount: true,
  occurredOn: true,
  commissionSetOffs: { where: HELD, select: { setOffAmount: true } },
  instalment: {
    select: {
      sequence: true,
      invoice: { select: { id: true, policy: { select: POLICY } } },
    },
  },
} satisfies Prisma.UnpaidPremiumCarriedByOfficeSelect;
export type CarriedPremium = Prisma.UnpaidPremiumCarriedByOfficeGetPayload<{
  select: typeof CARRIED;
}>;

const cancelledReceipts = (
  tx: Pick<MoneyTx, 'receipt'>,
  insurerId: string,
): Promise<number> =>
  tx.receipt.count({
    where: {
      cancelledAt: { not: null },
      instalment: {
        is: { invoice: { is: { policy: { is: { insurerId } } } } },
      },
    },
  });

/** MODULE 9 items 5, 6, 7, 13 and 14 — the ledger read, and the settlements written. */
@Injectable()
export class CommissionSettlementRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Lines of ONE of the two ledgers: general or life, never both (art. 17/د). */
  movements(where: {
    series: InvoiceSeries;
    insurerId?: string;
    policyId?: string;
  }): Promise<LedgerMovement[]> {
    return this.prisma.client.commissionMovement.findMany({
      where,
      select: MOVEMENT,
      orderBy: [{ occurredOn: 'asc' }, { year: 'asc' }, { number: 'asc' }],
    });
  }

  /** The ledger as it was written, the last number first. */
  async page(input: {
    series: InvoiceSeries;
    insurerId?: string;
    search?: string;
    skip: number;
    take: number;
  }) {
    const where: Prisma.CommissionMovementWhereInput = {
      series: input.series,
      ...(input.insurerId ? { insurerId: input.insurerId } : {}),
      ...(input.search
        ? {
            policy: {
              is: {
                policyNumber: { contains: input.search, mode: 'insensitive' },
              },
            },
          }
        : {}),
    };
    const [items, total, sums] = await Promise.all([
      this.prisma.client.commissionMovement.findMany({
        where,
        select: MOVEMENT,
        orderBy: [{ year: 'desc' }, { number: 'desc' }],
        skip: input.skip,
        take: input.take,
      }),
      this.prisma.client.commissionMovement.count({ where }),
      this.prisma.client.commissionMovement.aggregate({
        where,
        _sum: { amount: true, taxAmount: true },
      }),
    ]);
    return { items, total, sums: sums._sum };
  }

  unsettled(
    insurerId: string,
    series: InvoiceSeries,
    until: Date,
  ): Promise<LedgerMovement[]> {
    return this.prisma.client.commissionMovement.findMany({
      where: {
        insurerId,
        series,
        settlementLines: { none: HELD },
        occurredOn: { lte: until },
      },
      select: MOVEMENT,
      orderBy: [{ occurredOn: 'asc' }, { year: 'asc' }, { number: 'asc' }],
    });
  }

  /** The premiums set against this insurer's commission, with what each settlement already took of them. */
  async carried(
    insurerId: string,
    series: InvoiceSeries,
    until: Date,
  ): Promise<CarriedPremium[]> {
    const rows = await this.prisma.client.unpaidPremiumCarriedByOffice.findMany(
      {
        where: {
          way: 'SET_AGAINST_COMMISSION',
          occurredOn: { lte: until },
          instalment: {
            is: { invoice: { is: { policy: { is: { insurerId } } } } },
          },
        },
        select: CARRIED,
        orderBy: [{ occurredOn: 'asc' }, { id: 'asc' }],
      },
    );
    if (rows.length === 0) return rows;
    // The type of insurance is the database's own reading, the one that numbers the two ledgers.
    const policyIds = [
      ...new Set(rows.map((r) => r.instalment.invoice.policy!.id)),
    ];
    const series_ = await this.prisma.client.$queryRaw<
      { id: string; series: InvoiceSeries }[]
    >`SELECT p."id", invoice_series_of(p."id")::text AS "series" FROM "Policy" p WHERE p."id" IN (${Prisma.join(policyIds)})`;
    const of = new Map(series_.map((r) => [r.id, r.series]));
    return rows.filter(
      (r) => of.get(r.instalment.invoice.policy!.id) === series,
    );
  }

  cancelledReceipts(insurerId: string): Promise<number> {
    return cancelledReceipts(this.prisma.client, insurerId);
  }

  /** The policies whose commission counted a receipt that was cancelled after it, and was not corrected since. */
  async toCountAgain(insurerId: string): Promise<string[]> {
    const rows = await this.prisma.client.$queryRaw<{ policyId: string }[]>`
      SELECT DISTINCT m."policyId" FROM "CommissionMovement" m JOIN "Receipt" r ON r."instalmentId" = m."instalmentId"
       WHERE m."insurerId" = ${insurerId} AND m."kind" = 'EARNED' AND r."cancelledAt" > m."recordedAt"
         AND NOT EXISTS (SELECT 1 FROM "CommissionMovement" b WHERE b."originalId" = m."id" AND b."recordedAt" > r."cancelledAt")
         AND NOT EXISTS (SELECT 1 FROM "CommissionSettlementLine" l WHERE l."movementId" = m."id" AND l."releasedAt" IS NULL)`;
    return rows.map((r) => r.policyId);
  }

  /** Its lines, its figures and its number in one transaction. `null`: one of them went to another settlement. */
  async create(input: {
    insurerId: string;
    series: InvoiceSeries;
    cycle: CommissionSettlementCycle;
    periodFrom: Date;
    periodTo: Date;
    netAmount: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    movementIds: string[];
    setOffs: { carriedPremiumId: string; amount: Prisma.Decimal }[];
    setOffAmount: Prisma.Decimal;
    preparedByUserId: string;
    /** `cancelledReceipts`, read before the lines were. */
    cancelledReceipts: number;
  }): Promise<string | null> {
    try {
      return await this.prisma.client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Insurer" WHERE id = ${input.insurerId} FOR UPDATE`;
        // A paper cancelled since these lines were read: what it earned is being taken back.
        if (
          (await cancelledReceipts(tx, input.insurerId)) !==
          input.cancelledReceipts
        ) {
          return null;
        }
        for (const s of input.setOffs) {
          const row = await tx.unpaidPremiumCarriedByOffice.findUniqueOrThrow({
            where: { id: s.carriedPremiumId },
            select: {
              amount: true,
              commissionSetOffs: {
                where: HELD,
                select: { setOffAmount: true },
              },
            },
          });
          const taken = row.commissionSetOffs.reduce(
            (sum, l) => sum.add(l.setOffAmount ?? 0),
            s.amount,
          );
          if (taken.greaterThan(row.amount)) return null;
        }
        const settlement = await tx.commissionSettlement.create({
          data: {
            insurerId: input.insurerId,
            series: input.series,
            // The year and the number are given by the database.
            year: 0,
            number: 0,
            cycle: input.cycle,
            periodFrom: input.periodFrom,
            periodTo: input.periodTo,
            netAmount: input.netAmount,
            taxAmount: input.taxAmount,
            setOffAmount: input.setOffAmount,
            preparedByUserId: input.preparedByUserId,
          },
          select: { id: true },
        });
        await tx.commissionSettlementLine.createMany({
          data: [
            ...input.movementIds.map((movementId) => ({
              settlementId: settlement.id,
              movementId,
            })),
            ...input.setOffs.map((s) => ({
              settlementId: settlement.id,
              carriedPremiumId: s.carriedPremiumId,
              setOffAmount: s.amount,
            })),
          ],
        });
        return settlement.id;
      });
    } catch (err) {
      if (isTaken(err)) return null;
      throw err;
    }
  }

  settlements(where: {
    series: InvoiceSeries;
    insurerId?: string;
  }): Promise<SettlementRow[]> {
    return this.prisma.client.commissionSettlement.findMany({
      where,
      ...SETTLEMENT,
      orderBy: [{ year: 'desc' }, { number: 'desc' }],
    });
  }

  settlement(id: string): Promise<SettlementRow | null> {
    return this.prisma.client.commissionSettlement.findUnique({
      where: { id },
      ...SETTLEMENT,
    });
  }

  /** What took back a line of these settlements, wherever it stands now. */
  corrections(settlementIds: string[]) {
    return this.prisma.client.commissionMovement.findMany({
      where: {
        amount: { lte: 0 },
        original: {
          is: {
            settlementLines: {
              some: { ...HELD, settlementId: { in: settlementIds } },
            },
          },
        },
      },
      select: MOVEMENT,
    });
  }

  /** `closed`: a person closed it meanwhile. `repeated`: that reference is recorded on it already. */
  async addReceipt(input: {
    settlementId: string;
    amount: Prisma.Decimal;
    receivedOn: Date;
    means: string;
    reference: string;
    recordedByUserId: string;
  }): Promise<{ id: string } | 'closed' | 'withdrawn' | 'repeated'> {
    try {
      return await this.prisma.client.$transaction(async (tx) => {
        const row = await lockSettlement(tx, input.settlementId);
        if (!row || row.closedAt) return 'closed';
        if (row.withdrawnAt) return 'withdrawn';
        return tx.commissionReceipt.create({
          data: input,
          select: { id: true },
        });
      });
    } catch (err) {
      if (isTaken(err)) return 'repeated';
      throw err;
    }
  }

  /** Closed once: of two at the same moment the second changes nothing. */
  async close(input: {
    id: string;
    closedByUserId: string;
    closeReason: string;
    differenceClosed: Prisma.Decimal;
    /** How many payments the difference was read from. */
    receipts: number;
  }): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const row = await lockSettlement(tx, input.id);
      const receipts = await tx.commissionReceipt.count({
        where: { settlementId: input.id },
      });
      if (!row || row.closedAt || receipts !== input.receipts) return false;
      await tx.commissionSettlement.update({
        where: { id: input.id },
        data: {
          closedAt: new Date(),
          closedByUserId: input.closedByUserId,
          closeReason: input.closeReason,
          differenceClosed: input.differenceClosed,
        },
      });
      return true;
    });
  }

  /**
   * MODULE 14 (decision 250) — nothing was paid of it and no invoice recorded: its lines are free for another
   * settlement, and it keeps its number. The database refuses it otherwise, whoever asks.
   */
  async withdraw(input: {
    id: string;
    withdrawnByUserId: string;
    withdrawReason: string;
  }): Promise<'withdrawn' | 'already' | 'closed' | 'paid' | 'invoiced'> {
    return this.prisma.client.$transaction(async (tx) => {
      const row = await lockSettlement(tx, input.id);
      if (!row || row.withdrawnAt) return 'already';
      if (row.closedAt) return 'closed';
      const of = { where: { settlementId: input.id } };
      if ((await tx.commissionReceipt.count(of)) > 0) return 'paid';
      if ((await tx.commissionTaxDocument.count(of)) > 0) return 'invoiced';
      const at = new Date();
      await tx.commissionSettlement.update({
        where: { id: input.id },
        data: {
          withdrawnAt: at,
          withdrawnByUserId: input.withdrawnByUserId,
          withdrawReason: input.withdrawReason,
        },
      });
      await tx.commissionSettlementLine.updateMany({
        ...of,
        data: { releasedAt: at },
      });
      return 'withdrawn';
    });
  }

  async addTaxDocument(input: {
    settlementId: string;
    kind: CommissionTaxDocumentKind;
    number: string;
    issuedOn: Date;
    netAmount: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    paperId: string;
    recordedByUserId: string;
  }): Promise<{ id: string } | 'withdrawn' | 'repeated'> {
    const { paperId, ...row } = input;
    try {
      return await this.prisma.client.$transaction(async (tx) => {
        const settlement = await lockSettlement(tx, input.settlementId);
        if (settlement?.withdrawnAt) return 'withdrawn';
        const paper = await filePaper(tx, {
          paperId,
          uploadedByUserId: input.recordedByUserId,
          category: 'MONEY_PAPER',
          classification: 'CONFIDENTIAL',
        });
        return tx.commissionTaxDocument.create({
          data: { ...row, documentId: paper.id },
          select: { id: true },
        });
      });
    } catch (err) {
      if (isTaken(err)) return 'repeated';
      throw err;
    }
  }

  /** Owner decision 252/15 — the policies whose commission is shared, and what stands in the partners' ledger. */
  shared() {
    return sharedCommissions(this.prisma.client);
  }

  insurer(id: string) {
    return this.prisma.client.insurer.findUnique({
      where: { id },
      select: { ...INSURER_IDENTITY_SELECT, taxNumber: true },
    });
  }

  async setTaxNumber(id: string, taxNumber: string | null): Promise<void> {
    await this.prisma.client.insurer.update({
      where: { id },
      data: { taxNumber },
    });
  }

  /** Item 13 — policies whose customer was billed and whose insurer has no rate for the day of issue. */
  async awaitingRate(input: { skip: number; take: number }) {
    const own = {
      invoiceType: NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
      status: { not: 'CANCELLED' },
    } satisfies Prisma.InvoiceWhereInput;
    const where: Prisma.InvoiceWhereInput = {
      status: { not: 'CANCELLED' },
      commissionAmount: null,
      OR: [
        own,
        // Billed only for what an endorsement added.
        {
          invoiceType: ENDORSEMENT_INVOICE_TYPE,
          policy: { is: { invoices: { none: own } } },
        },
      ],
      policy: { is: { commissionLedgerEntries: { none: {} } } },
    };
    const [items, total] = await Promise.all([
      this.prisma.client.invoice.findMany({
        where,
        select: {
          id: true,
          numberSeries: true,
          numberYear: true,
          numberInSeries: true,
          premiumAmount: true,
          createdAt: true,
          policy: {
            select: {
              ...POLICY,
              createdAt: true,
              insuranceLineId: true,
              insurer: { select: INSURER_IDENTITY_SELECT },
            },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: input.skip,
        take: input.take,
      }),
      this.prisma.client.invoice.count({ where }),
    ]);
    return { items, total };
  }

  /** The policies a new rate may be the answer for. */
  async policiesAwaitingRate(insurerId: string): Promise<string[]> {
    const rows = await this.prisma.client.policy.findMany({
      where: {
        insurerId,
        commissionLedgerEntries: { none: {} },
        invoices: {
          some: {
            invoiceType: {
              in: [NEW_BUSINESS_PREMIUM_INVOICE_TYPE, ENDORSEMENT_INVOICE_TYPE],
            },
            status: { not: 'CANCELLED' },
          },
        },
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }
}

async function lockSettlement(tx: MoneyTx, id: string) {
  const [row] = await tx.$queryRaw<
    { closedAt: Date | null; withdrawnAt: Date | null }[]
  >`SELECT "closedAt", "withdrawnAt" FROM "CommissionSettlement" WHERE id = ${id} FOR UPDATE`;
  return row;
}

function isTaken(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
  );
}
