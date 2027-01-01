import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  InvoiceSeries,
  MoneyMovement,
  PartnerBroker,
  PartnerShareMovement,
  Voucher,
} from '@ibms/db';
import {
  addMoney,
  compareMoney,
  subtractMoney,
  sumMoney,
} from '../common/money.util';
import {
  receivedThatStands,
  sharesToWrite,
  type Split,
} from '../modules/commission/partner-share.config';
import { filePaper } from '../modules/paper/file-paper';
import { todayInJordan } from '../modules/regulatory-returns/regulatory-shared';
import { PrismaService } from '../prisma/prisma.service';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import {
  findWrittenCheque,
  jordanDayOf,
  seriesOfPolicy,
  tieCheque,
  writeMovement,
  writeVoucher,
  type MoneyTx,
} from './money-paper';

const POLICY = {
  id: true,
  policyNumber: true,
  insuranceLine: true,
  issuedOn: true,
  ...INSURANCE_LINE_NAME_INCLUDE,
} satisfies Prisma.PolicySelect;

const SHARE_INCLUDE = {
  policy: {
    select: { ...POLICY, insurer: { select: INSURER_IDENTITY_SELECT } },
  },
  settlement: { select: { id: true, series: true, year: true, number: true } },
  commissionMovement: { select: { series: true, year: true, number: true } },
  commissionReceipt: { select: { reference: true } },
} satisfies Prisma.PartnerShareMovementInclude;
export type ShareRow = Prisma.PartnerShareMovementGetPayload<{
  include: typeof SHARE_INCLUDE;
}>;

const PAPER_INCLUDE = {
  partnerPayment: {
    include: { invoiceDocument: { select: { fileName: true } } },
  },
  recordedBy: { select: { fullName: true } },
  movements: {
    select: { kind: true, amount: true, occurredAt: true, recordedAt: true },
    orderBy: { recordedAt: 'asc' },
  },
  cheques: { select: { chequeNumber: true, status: true } },
  cancellations: { select: { decision: true } },
} satisfies Prisma.VoucherInclude;
export type PartnerPaperRow = Prisma.VoucherGetPayload<{
  include: typeof PAPER_INCLUDE;
}>;

const SPLIT_INCLUDE = {
  agreement: {
    select: {
      id: true,
      subject: true,
      signedOn: true,
      ourSharePercent: true,
      otherSharePercent: true,
      partner: { select: { id: true, name: true, licenseNumber: true } },
    },
  },
  policy: {
    select: {
      ...POLICY,
      status: true,
      customer: { select: { id: true, legalName: true } },
      insurer: { select: INSURER_IDENTITY_SELECT },
    },
  },
} satisfies Prisma.CommissionSplitInclude;
export type SplitRow = Prisma.CommissionSplitGetPayload<{
  include: typeof SPLIT_INCLUDE;
}>;

/** What the office paid a partner less what came back of it, and what he gave back is less than nothing paid. */
const PAID_SIGN = Prisma.sql`CASE m."kind"::text WHEN 'PARTNER_SHARE_PAID' THEN 1 WHEN 'PARTNER_SHARE_GIVEN_BACK_CANCELLED' THEN 1 ELSE -1 END`;

export interface PartnerBalance {
  owed: Prisma.Decimal;
  paid: Prisma.Decimal;
  left: Prisma.Decimal;
}

export type PartnerPaperOutcome =
  | {
      outcome: 'recorded';
      paymentId: string;
      voucher: Voucher;
      movement: MoneyMovement;
    }
  | { outcome: 'unknown' }
  | { outcome: 'cheque_not_written' }
  | { outcome: 'same_reference' }
  | { outcome: 'more_than_left'; left: Prisma.Decimal }
  | { outcome: 'not_owed_on_that_day'; left: Prisma.Decimal };

/** MODULE 13 part 2 — the one writer and reader of what this office owes its partners. */
@Injectable()
export class PartnerShareRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ── what is owed ───────────────────────────────────────────────────────────────────────────────

  /**
   * Brings what the partner is owed on a policy to what was received of its commission. Reads the commission's
   * ledger and its settlements; ⛔ writes to neither. Asked twice, it writes nothing the second time.
   */
  bring(
    policyId: string,
    byUserId: string | null,
  ): Promise<PartnerShareMovement[]> {
    return this.prisma.client.$transaction(
      async (tx) => {
        const any = await tx.commissionSplit.findFirst({
          where: { policyId, replacedAt: null },
          select: { id: true },
        });
        if (!any) return [];
        // The lock the commission's own writer takes: one at a time for a policy.
        await tx.$queryRaw`SELECT id FROM "Policy" WHERE id = ${policyId} FOR UPDATE`;
        const [splits, entry, stored] = await Promise.all([
          this.splitsOf(tx, policyId),
          tx.commissionLedgerEntry.findUnique({
            where: { policyId },
            select: {
              id: true,
              settledBeforeLedger: true,
              paidAmount: true,
              paidAt: true,
              movements: {
                select: {
                  id: true,
                  amount: true,
                  taxAmount: true,
                  occurredOn: true,
                  number: true,
                  originalId: true,
                  recordedAt: true,
                },
              },
            },
          }),
          tx.partnerShareMovement.findMany({ where: { policyId } }),
        ]);
        if (!entry) return [];
        const settlements = await tx.commissionSettlement.findMany({
          where: {
            lines: {
              some: {
                releasedAt: null,
                movement: { is: { entryId: entry.id } },
              },
            },
          },
          select: {
            id: true,
            preparedAt: true,
            setOffAmount: true,
            closedAt: true,
            receipts: { select: { id: true, amount: true, receivedOn: true } },
            lines: {
              where: { movementId: { not: null } },
              select: {
                movement: {
                  select: {
                    id: true,
                    amount: true,
                    taxAmount: true,
                    occurredOn: true,
                    number: true,
                    originalId: true,
                    recordedAt: true,
                  },
                },
              },
            },
          },
        });
        const { pieces, corrections } = receivedThatStands({
          lines: entry.movements,
          settlements: settlements.map((s) => ({
            id: s.id,
            preparedOn: jordanDayOf(s.preparedAt),
            setOffAmount: s.setOffAmount,
            closedOn: s.closedAt && jordanDayOf(s.closedAt),
            receipts: s.receipts,
            lines: s.lines.map((l) => l.movement!),
          })),
          before:
            entry.settledBeforeLedger && entry.paidAmount
              ? {
                  amount: entry.paidAmount,
                  on: entry.paidAt
                    ? jordanDayOf(entry.paidAt)
                    : todayInJordan(),
                }
              : null,
        });
        const written: PartnerShareMovement[] = [];
        for (const { split, ...line } of sharesToWrite({
          splits,
          pieces,
          corrections,
          stored,
          today: todayInJordan(),
        })) {
          written.push(
            await tx.partnerShareMovement.create({
              data: {
                ...line,
                partnerId: split.partnerId,
                splitId: split.id,
                policyId,
                // The type of insurance is the database's word.
                series: 'GENERAL',
                sharePercent: split.partnerPercent,
                recordedByUserId: byUserId,
              },
            }),
          );
        }
        return written;
      },
      { timeout: 30_000 },
    );
  }

  private async splitsOf(
    tx: Pick<MoneyTx, 'commissionSplit'>,
    policyId: string,
  ): Promise<Split[]> {
    const rows = await tx.commissionSplit.findMany({
      where: { policyId, replacedAt: null },
      select: {
        id: true,
        governsFrom: true,
        agreement: { select: { partnerId: true, otherSharePercent: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      governsFrom: r.governsFrom,
      partnerId: r.agreement.partnerId,
      partnerPercent: r.agreement.otherSharePercent!,
    }));
  }

  /** The policies whose commission is shared with a partner. */
  async sharedPolicies(partnerId: string): Promise<string[]> {
    const rows = await this.prisma.client.commissionSplit.findMany({
      where: { replacedAt: null, agreement: { is: { partnerId } } },
      select: { policyId: true },
      distinct: ['policyId'],
    });
    return rows.map((r) => r.policyId);
  }

  // ── the signed split of a policy ───────────────────────────────────────────────────────────────

  splitsOfPolicy(policyId: string): Promise<SplitRow[]> {
    return this.prisma.client.commissionSplit.findMany({
      where: { policyId },
      include: SPLIT_INCLUDE,
      orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
    });
  }

  splitsOfAgreements(agreementIds: string[]): Promise<SplitRow[]> {
    if (agreementIds.length === 0) return Promise.resolve([]);
    return this.prisma.client.commissionSplit.findMany({
      where: { agreementId: { in: agreementIds }, replacedAt: null },
      include: SPLIT_INCLUDE,
      orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
    });
  }

  /** The policies of the agreement's own customer and insurer that it does not share yet. */
  policiesToShare(of: {
    agreementId: string;
    customerId: string;
    insurerId: string;
  }) {
    return this.prisma.client.policy.findMany({
      where: {
        customerId: of.customerId,
        insurerId: of.insurerId,
        discardedAt: null,
        commissionSplits: {
          none: { agreementId: of.agreementId, replacedAt: null },
        },
      },
      select: {
        ...POLICY,
        status: true,
        createdAt: true,
        commissionSplits: {
          where: { replacedAt: null },
          select: { agreement: { select: { signedOn: true } } },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
  }

  /**
   * Ties a policy to a signed agreement. Before the policy is issued it takes the place of the one before it;
   * after it, the database accepts only an agreement signed on a later day.
   */
  tie(input: {
    policyId: string;
    agreementId: string;
    recordedByUserId: string;
  }): Promise<
    | {
        outcome: 'tied';
        id: string;
        governsFrom: Date | null;
        replaced: string[];
      }
    | { outcome: 'unknown' }
    | { outcome: 'already' }
    | { outcome: 'needs_a_later_agreement' }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Policy" WHERE id = ${input.policyId} FOR UPDATE`;
      const [policy] = await tx.$queryRaw<{ issued: boolean }[]>`
        SELECT policy_is_issued(p."id") AS issued FROM "Policy" p WHERE p."id" = ${input.policyId}`;
      const agreement = await tx.coBrokerageAgreement.findUnique({
        where: { id: input.agreementId },
        select: { signedOn: true },
      });
      if (!policy || !agreement) return { outcome: 'unknown' as const };
      const now = await tx.commissionSplit.findMany({
        where: { policyId: input.policyId, replacedAt: null },
        select: {
          id: true,
          agreementId: true,
          agreement: { select: { signedOn: true } },
        },
      });
      if (now.some((s) => s.agreementId === input.agreementId)) {
        return { outcome: 'already' as const };
      }
      const replaced: string[] = [];
      if (policy.issued) {
        if (now.some((s) => s.agreement.signedOn! >= agreement.signedOn!)) {
          return { outcome: 'needs_a_later_agreement' as const };
        }
      } else {
        for (const s of now) {
          await tx.commissionSplit.update({
            where: { id: s.id },
            data: { replacedAt: new Date() },
          });
          replaced.push(s.id);
        }
      }
      const row = await tx.commissionSplit.create({ data: input });
      return {
        outcome: 'tied' as const,
        id: row.id,
        governsFrom: row.governsFrom,
        replaced,
      };
    });
  }

  /** Taken off a policy that is not issued yet. */
  async untie(input: {
    id: string;
    agreementId: string;
  }): Promise<'untied' | 'unknown' | 'issued'> {
    return this.prisma.client.$transaction(async (tx) => {
      const row = await tx.commissionSplit.findFirst({
        where: { ...input, replacedAt: null },
        select: { policyId: true },
      });
      if (!row) return 'unknown';
      await tx.$queryRaw`SELECT id FROM "Policy" WHERE id = ${row.policyId} FOR UPDATE`;
      const [policy] = await tx.$queryRaw<{ issued: boolean }[]>`
        SELECT policy_is_issued(${row.policyId}) AS issued`;
      if (policy.issued) return 'issued';
      await tx.commissionSplit.update({
        where: { id: input.id },
        data: { replacedAt: new Date() },
      });
      return 'untied';
    });
  }

  /** The ledger of the policy's commission, whether anything of it came or not. */
  seriesOf(policyId: string): Promise<InvoiceSeries> {
    return this.prisma.client.$transaction((tx) =>
      seriesOfPolicy(tx, policyId),
    );
  }

  agreement(id: string) {
    return this.prisma.client.coBrokerageAgreement.findUnique({
      where: { id },
      include: { customer: { select: { id: true, ownerUserId: true } } },
    });
  }

  policy(id: string) {
    return this.prisma.client.policy.findUnique({
      where: { id },
      select: {
        id: true,
        customerId: true,
        insurerId: true,
        status: true,
        issuedOn: true,
        customer: { select: { id: true, ownerUserId: true } },
      },
    });
  }

  // ── the partners and their accounts ────────────────────────────────────────────────────────────

  partners(): Promise<PartnerBroker[]> {
    return this.prisma.client.partnerBroker.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  partner(id: string): Promise<PartnerBroker | null> {
    return this.prisma.client.partnerBroker.findUnique({ where: { id } });
  }

  async setTaxNumber(id: string, taxNumber: string): Promise<void> {
    await this.prisma.client.partnerBroker.update({
      where: { id },
      data: { taxNumber },
    });
  }

  /** What each partner is owed, was paid and is left, in ONE of the two ledgers (art. 17/د). */
  async balances(
    series: InvoiceSeries,
  ): Promise<Map<string, PartnerBalance & { policies: number }>> {
    const rows = await this.prisma.client.$queryRaw<
      {
        partnerId: string;
        owed: Prisma.Decimal;
        paid: Prisma.Decimal;
        policies: number;
      }[]
    >`
      SELECT p."id" AS "partnerId",
             COALESCE((SELECT sum(s."partnerAmount") FROM "PartnerShareMovement" s WHERE s."partnerId" = p."id" AND s."series" = ${series}::"InvoiceSeries"), 0) AS owed,
             COALESCE((SELECT sum(${PAID_SIGN} * m."amount") FROM "MoneyMovement" m JOIN "Voucher" v ON v."id" = m."voucherId"
                        WHERE m."partnerId" = p."id" AND v."series" = ${series}::"InvoiceSeries"), 0) AS paid,
             (SELECT count(DISTINCT c."policyId")::int FROM "CommissionSplit" c JOIN "CoBrokerageAgreement" a ON a."id" = c."agreementId"
               WHERE a."partnerId" = p."id" AND c."replacedAt" IS NULL AND invoice_series_of(c."policyId") = ${series}::"InvoiceSeries") AS policies
        FROM "PartnerBroker" p`;
    return new Map(
      rows.map((r) => [
        r.partnerId,
        {
          owed: r.owed,
          paid: r.paid,
          left: subtractMoney(r.owed, r.paid),
          policies: r.policies,
        },
      ]),
    );
  }

  shares(where: {
    partnerId?: string;
    policyId?: string;
    series?: InvoiceSeries;
  }): Promise<ShareRow[]> {
    return this.prisma.client.partnerShareMovement.findMany({
      where,
      include: SHARE_INCLUDE,
      orderBy: [{ occurredOn: 'asc' }, { recordedAt: 'asc' }, { id: 'asc' }],
    });
  }

  papers(partnerId: string, series: InvoiceSeries): Promise<PartnerPaperRow[]> {
    return this.prisma.client.voucher.findMany({
      where: { partnerId, series },
      include: PAPER_INCLUDE,
      orderBy: [{ occurredOn: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  // ── his money ──────────────────────────────────────────────────────────────────────────────────

  /**
   * Pays a partner, or records what he gave back, on a numbered paper and out of the office's own money. One at
   * a time for a partner: two payments at once never pay one share twice.
   */
  pay(input: {
    partnerId: string;
    series: InvoiceSeries;
    /** True: he gives back a share whose commission was taken back after he was paid. */
    givenBack: boolean;
    amount: Prisma.Decimal;
    occurredOn: Date;
    means: string;
    reference: string | null;
    meansParty: string | null;
    invoice: PartnerInvoice | null;
    recordedByUserId: string;
  }): Promise<PartnerPaperOutcome> {
    const { partnerId, series, amount, givenBack, recordedByUserId } = input;
    return this.prisma.client.$transaction(async (tx) => {
      const held = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "PartnerBroker" WHERE "id" = ${partnerId} FOR UPDATE`;
      if (held.length === 0) return { outcome: 'unknown' as const };
      const book = givenBack ? ('RECEIPT' as const) : ('PAYMENT' as const);
      // A cheque the office writes is tied to its own paper once; one he gives back is not.
      const tied = !givenBack && input.means === 'cheque';
      if (input.reference !== null && !tied) {
        // One transfer is one paper: a second press, or a second person, would pay him twice.
        const same = await tx.voucher.findFirst({
          where: {
            partnerId,
            series,
            book,
            purpose: 'PARTNER_SHARE',
            reference: input.reference,
            ...(givenBack ? {} : { means: { not: 'cheque' } }),
            cancelledOn: null,
          },
          select: { id: true },
        });
        if (same) return { outcome: 'same_reference' as const };
      }
      const shares = await tx.partnerShareMovement.findMany({
        where: { partnerId, series },
        select: { partnerAmount: true, occurredOn: true },
      });
      const moved = await tx.moneyMovement.findMany({
        where: { partnerId, voucher: { is: { series } } },
        select: { kind: true, amount: true },
      });
      const paid = sumMoney(
        moved.map((m) =>
          m.kind === 'PARTNER_SHARE_PAID' ||
          m.kind === 'PARTNER_SHARE_GIVEN_BACK_CANCELLED'
            ? m.amount
            : m.amount.neg(),
        ),
      );
      const leftBy = (day: Date | null) =>
        subtractMoney(
          sumMoney(
            shares
              .filter((s) => day === null || s.occurredOn <= day)
              .map((s) => s.partnerAmount),
          ),
          paid,
        );
      const left = givenBack ? leftBy(null).neg() : leftBy(null);
      if (compareMoney(amount, left) > 0) {
        return { outcome: 'more_than_left' as const, left };
      }
      if (!givenBack) {
        // His share is owed from the day the commission came: it was not paid before there was one.
        const then = leftBy(input.occurredOn);
        if (compareMoney(amount, then) > 0) {
          return { outcome: 'not_owed_on_that_day' as const, left: then };
        }
      }
      const byCheque = !givenBack && input.means === 'cheque';
      const cheque = byCheque
        ? await findWrittenCheque(tx, {
            chequeNumber: input.reference,
            amount,
            partnerId,
          })
        : null;
      if (byCheque && !cheque) {
        return { outcome: 'cheque_not_written' as const };
      }
      const voucher = await writeVoucher(tx, {
        book,
        purpose: 'PARTNER_SHARE',
        series,
        occurredOn: input.occurredOn,
        means: input.means,
        reference: input.reference,
        meansParty: input.meansParty,
        totalAmount: amount,
        partnerId,
        // ⛔ The office's own money: the trust account holds none of it.
        trustAccountId: null,
        recordedByUserId,
      });
      if (cheque) await tieCheque(tx, cheque, voucher, recordedByUserId);
      const movement = await writeMovement(tx, {
        kind: givenBack ? 'PARTNER_SHARE_GIVEN_BACK' : 'PARTNER_SHARE_PAID',
        amount,
        voucher,
        partnerId,
        recordedByUserId,
      });
      const payment = await tx.partnerPayment.create({
        data: {
          partnerId,
          voucherId: voucher.id,
          recordedByUserId,
          ...(input.invoice
            ? await filedInvoice(tx, input.invoice, recordedByUserId)
            : {}),
        },
      });
      return {
        outcome: 'recorded' as const,
        paymentId: payment.id,
        voucher,
        movement,
      };
    });
  }

  payment(id: string) {
    return this.prisma.client.partnerPayment.findUnique({
      where: { id },
      include: {
        voucher: { select: { book: true, series: true, cancelledOn: true } },
      },
    });
  }

  /** His invoice comes after the payment: recorded on it once. */
  addInvoice(
    id: string,
    invoice: PartnerInvoice,
    byUserId: string,
  ): Promise<'recorded' | 'already'> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PartnerPayment" WHERE "id" = ${id} FOR UPDATE`;
      const row = await tx.partnerPayment.findUniqueOrThrow({
        where: { id },
        select: { invoiceNumber: true },
      });
      if (row.invoiceNumber !== null) return 'already';
      await tx.partnerPayment.update({
        where: { id },
        data: await filedInvoice(tx, invoice, byUserId),
      });
      return 'recorded';
    });
  }

  /** Partners the office owes something to now, in one ledger: what the bell counts. */
  async waiting(series: InvoiceSeries): Promise<number> {
    const all = await this.balances(series);
    return [...all.values()].filter((b) => compareMoney(b.left, '0') > 0)
      .length;
  }
}

/** The invoice a partner issued the office himself on the national e-invoicing system. */
export interface PartnerInvoice {
  number: string;
  issuedOn: Date;
  taxAmount: Prisma.Decimal | null;
  paperId: string | null;
}

async function filedInvoice(
  tx: MoneyTx,
  invoice: PartnerInvoice,
  byUserId: string,
) {
  const paper = invoice.paperId
    ? await filePaper(tx, {
        paperId: invoice.paperId,
        uploadedByUserId: byUserId,
        category: 'MONEY_PAPER',
        classification: 'CONFIDENTIAL',
      })
    : null;
  return {
    invoiceNumber: invoice.number,
    invoiceIssuedOn: invoice.issuedOn,
    invoiceTaxAmount: invoice.taxAmount,
    invoiceDocumentId: paper?.id ?? null,
    invoiceRecordedAt: new Date(),
    invoiceByUserId: byUserId,
  };
}

/** Both parts of a commission, from its lines: what each broker has of what was received and stands. */
export function partsOfShares(
  rows: readonly Pick<
    PartnerShareMovement,
    'commissionAmount' | 'partnerAmount' | 'officeAmount'
  >[],
) {
  return rows.reduce(
    (sum, r) => ({
      commission: addMoney(sum.commission, r.commissionAmount),
      partner: addMoney(sum.partner, r.partnerAmount),
      office: addMoney(sum.office, r.officeAmount),
    }),
    { commission: sumMoney([]), partner: sumMoney([]), office: sumMoney([]) },
  );
}
