import { Injectable } from '@nestjs/common';
import { Prisma, type GateTransferState } from '@prisma/client';
import { sumMoney } from '../common/money.util';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import { writeDifference } from './trust-account.repository';

/**
 * MODULE 17 (owner decision 247/2) — a transfer the office made to an insurer, as that insurer reads it.
 *
 * ⛔ The company's reads never select `officeVoucherId`: the number of the office's paper is the office's.
 */
const LINE_SELECT = {
  id: true,
  policyNumber: true,
  gatePolicyId: true,
  insuranceLineNameAr: true,
  insuranceLineNameEn: true,
  instalmentNumber: true,
  instalmentCount: true,
  ofEndorsement: true,
  endorsementNumber: true,
  premium: true,
  taxes: true,
  fees: true,
  total: true,
} as const satisfies Prisma.GateTransferLineSelect;

const TRANSFER_SELECT = {
  id: true,
  officeOrganizationId: true,
  companyOrganizationId: true,
  officeNameAr: true,
  officeNameEn: true,
  reference: true,
  transferredOn: true,
  premium: true,
  taxes: true,
  fees: true,
  total: true,
  currency: true,
  currencyAmount: true,
  exchangeRate: true,
  sentAt: true,
  state: true,
  cameBack: { select: { returnedOn: true, paperCancelled: true } },
  lines: {
    orderBy: [{ policyNumber: 'asc' }, { instalmentNumber: 'asc' }],
    select: LINE_SELECT,
  },
  answers: {
    orderBy: { answeredAt: 'desc' },
    select: {
      id: true,
      kind: true,
      arrivedOn: true,
      arrivedAmount: true,
      note: true,
      answeredAt: true,
      answeredByName: true,
    },
  },
} as const satisfies Prisma.GateTransferSelect;

export type GateTransferRow = Prisma.GateTransferGetPayload<{
  select: typeof TRANSFER_SELECT;
}>;

/** What a transfer is to whoever reads the list: one whose cheque came back waits for no answer. */
export type TransferStanding = GateTransferState | 'RETURNED';
export const TRANSFER_STANDINGS = [
  'SENT',
  'DIFFERS',
  'CONFIRMED',
  'RETURNED',
] as const satisfies readonly TransferStanding[];
const standingIs = (
  standing: TransferStanding,
): Prisma.GateTransferWhereInput =>
  standing === 'RETURNED'
    ? { cameBack: { isNot: null } }
    : { state: standing, cameBack: { is: null } };

const LINE_NAME = { select: { nameEn: true, nameAr: true } } as const;

@Injectable()
export class GateTransferRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.client;
  }

  transaction<T>(work: (tx: TenantTransactionClient) => Promise<T>) {
    return this.db.$transaction(work);
  }

  // ── the office writes what it sent ───────────────────────────────────────────────────────

  /** The office's payments to insurers of the portal that their insurer cannot read yet. */
  async papersToSend(): Promise<string[]> {
    return this.transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT v."id" FROM "Voucher" v JOIN "Insurer" i ON i."id" = v."insurerId"
         WHERE v."book" = 'PAYMENT' AND v."purpose" = 'INSURER_TRANSFER' AND NOT v."writtenForOldMovement"
           AND v."reference" IS NOT NULL AND i."insuranceCompanyId" IS NOT NULL
           -- Cancelled before its insurer was shown it: nothing was sent, and nothing is told.
           AND v."cancelledOn" IS NULL
           AND NOT EXISTS (SELECT 1 FROM "GateTransfer" t WHERE t."officeVoucherId" = v."id")
         ORDER BY v."createdAt" LIMIT 200`;
      return rows.map((r) => r.id);
    });
  }

  /** One row for the paper and one for each instalment it carries, in the parts it carried them. */
  async send(
    voucherId: string,
    office: { nameAr: string | null; nameEn: string | null },
  ): Promise<string | null> {
    return this.transaction(async (tx) => {
      const paper = await tx.voucher.findUniqueOrThrow({
        where: { id: voucherId },
        select: {
          organizationId: true,
          reference: true,
          occurredOn: true,
          totalAmount: true,
          currency: true,
          currencyAmount: true,
          exchangeRate: true,
          insurer: { select: { insuranceCompanyId: true } },
          remittances: {
            // What went. A row below zero is the same money coming back, and it is told apart.
            where: { returnsRemittanceId: null },
            select: {
              amount: true,
              premiumPart: true,
              taxPart: true,
              feesPart: true,
              instalment: {
                select: {
                  sequence: true,
                  invoice: {
                    select: {
                      _count: { select: { instalments: true } },
                      endorsementId: true,
                      openingBalance: { select: { oldReference: true } },
                      policy: {
                        select: {
                          policyNumber: true,
                          gatePolicyId: true,
                          insuranceLine: true,
                          insuranceLine_managed: LINE_NAME,
                          officeInsuranceLine: LINE_NAME,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });
      const companyOrganizationId = paper.insurer?.insuranceCompanyId;
      if (!companyOrganizationId || paper.reference === null) return null;
      const parties = {
        officeOrganizationId: paper.organizationId,
        companyOrganizationId,
      };
      const parts = paper.remittances;
      const { id } = await tx.gateTransfer.create({
        data: {
          ...parties,
          officeVoucherId: voucherId,
          officeNameAr: office.nameAr,
          officeNameEn: office.nameEn,
          reference: paper.reference,
          transferredOn: paper.occurredOn,
          premium: sumMoney(parts.map((r) => r.premiumPart)),
          taxes: sumMoney(parts.map((r) => r.taxPart)),
          fees: sumMoney(parts.map((r) => r.feesPart)),
          total: paper.totalAmount,
          currency: paper.currency,
          currencyAmount: paper.currencyAmount,
          exchangeRate: paper.exchangeRate,
        },
        select: { id: true },
      });
      const endorsementIds = parts.flatMap(
        (r) => r.instalment.invoice.endorsementId ?? [],
      );
      const numbers = new Map(
        (endorsementIds.length === 0
          ? []
          : await tx.gateChange.findMany({
              where: { officeEndorsementId: { in: endorsementIds } },
              select: { officeEndorsementId: true, endorsementNumber: true },
            })
        ).map((c) => [c.officeEndorsementId, c.endorsementNumber]),
      );
      await tx.gateTransferLine.createMany({
        data: parts.map(({ instalment, ...part }) => {
          const { policy, openingBalance, endorsementId, _count } =
            instalment.invoice;
          const line =
            policy?.officeInsuranceLine ??
            policy?.insuranceLine_managed ??
            null;
          return {
            ...parties,
            gateTransferId: id,
            policyNumber:
              policy?.policyNumber ?? openingBalance?.oldReference ?? null,
            gatePolicyId: policy?.gatePolicyId ?? null,
            insuranceLineNameAr: line?.nameAr ?? null,
            insuranceLineNameEn: line?.nameEn ?? policy?.insuranceLine ?? null,
            instalmentNumber: instalment.sequence,
            instalmentCount: _count.instalments,
            ofEndorsement: endorsementId !== null,
            endorsementNumber:
              endorsementId === null
                ? null
                : (numbers.get(endorsementId) ?? null),
            premium: part.premiumPart,
            taxes: part.taxPart,
            fees: part.feesPart,
            total: part.amount,
          };
        }),
      });
      return id;
    });
  }

  /** The office's transfers whose money came back (the bank returned the cheque, or the paper was cancelled),
   * and whose insurer was not told yet. */
  async returnsToSend() {
    return this.transaction(
      (tx) => tx.$queryRaw<
        {
          gateTransferId: string;
          officeOrganizationId: string;
          companyOrganizationId: string;
          returnedOn: Date;
          paperCancelled: boolean;
        }[]
      >`
        SELECT t."id" AS "gateTransferId", t."officeOrganizationId", t."companyOrganizationId",
               max(r."remittedAt"::date) AS "returnedOn",
               bool_or(v."cancelledOn" IS NOT NULL) AS "paperCancelled"
          FROM "GateTransfer" t JOIN "Remittance" r ON r."voucherId" = t."officeVoucherId"
          JOIN "Voucher" v ON v."id" = t."officeVoucherId"
         WHERE r."returnsRemittanceId" IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM "GateTransferReturn" x WHERE x."gateTransferId" = t."id")
         GROUP BY 1, 2, 3 LIMIT 200`,
    );
  }

  async sendReturns(
    returns: Prisma.GateTransferReturnCreateManyInput[],
  ): Promise<void> {
    // Two reads at the same moment: one return is told once.
    await this.db.gateTransferReturn.createMany({
      data: returns,
      skipDuplicates: true,
    });
  }

  // ── both sides read ──────────────────────────────────────────────────────────────────────

  async ofCompany(
    companyOrganizationId: string,
    input: { state?: TransferStanding; skip: number; take: number },
  ) {
    const mine = { companyOrganizationId };
    return this.page(mine, input);
  }

  async ofOffice(
    officeOrganizationId: string,
    input: { state?: TransferStanding; skip: number; take: number },
  ) {
    return this.page({ officeOrganizationId }, input);
  }

  private async page(
    where: Prisma.GateTransferWhereInput,
    input: { state?: TransferStanding; skip: number; take: number },
  ) {
    const shown = { ...where, ...(input.state ? standingIs(input.state) : {}) };
    const [rows, total, ...counts] = await Promise.all([
      this.db.gateTransfer.findMany({
        where: shown,
        select: TRANSFER_SELECT,
        orderBy: [{ transferredOn: 'desc' }, { sentAt: 'desc' }, { id: 'asc' }],
        skip: input.skip,
        take: input.take,
      }),
      this.db.gateTransfer.count({ where: shown }),
      ...TRANSFER_STANDINGS.map((standing) =>
        this.db.gateTransfer.count({
          where: { ...where, ...standingIs(standing) },
        }),
      ),
    ]);
    return {
      rows,
      total,
      counts: Object.fromEntries(
        TRANSFER_STANDINGS.map((standing, i) => [standing, counts[i]]),
      ) as Record<TransferStanding, number>,
    };
  }

  /** The insurer of the office each transfer went to, by the transfer: for the office's own list. */
  async insurersOf(transferIds: readonly string[]) {
    const papers = await this.db.gateTransfer.findMany({
      where: { id: { in: [...transferIds] } },
      select: { id: true, officeVoucherId: true },
    });
    const vouchers = await this.db.voucher.findMany({
      where: { id: { in: papers.map((p) => p.officeVoucherId) } },
      select: {
        id: true,
        series: true,
        year: true,
        number: true,
        insurer: { select: INSURER_IDENTITY_SELECT },
      },
    });
    const byId = new Map(vouchers.map((v) => [v.id, v]));
    return new Map(papers.map((p) => [p.id, byId.get(p.officeVoucherId)]));
  }

  // ── the company answers ──────────────────────────────────────────────────────────────────

  /** One answer at a time for one transfer. ⛔ Another company's transfer is not found. */
  async forAnswer(
    tx: TenantTransactionClient,
    id: string,
    companyOrganizationId: string,
  ): Promise<GateTransferRow | null> {
    await tx.$queryRaw`SELECT "id" FROM "GateTransfer" WHERE "id" = ${id} FOR UPDATE`;
    return tx.gateTransfer.findFirst({
      where: { id, companyOrganizationId },
      select: TRANSFER_SELECT,
    });
  }

  async writeAnswer(
    tx: TenantTransactionClient,
    transfer: GateTransferRow,
    data: Pick<
      Prisma.GateTransferAnswerUncheckedCreateInput,
      | 'kind'
      | 'arrivedOn'
      | 'arrivedAmount'
      | 'note'
      | 'answeredByUserId'
      | 'answeredByName'
    >,
  ): Promise<void> {
    await tx.gateTransferAnswer.create({
      data: {
        ...data,
        officeOrganizationId: transfer.officeOrganizationId,
        companyOrganizationId: transfer.companyOrganizationId,
        gateTransferId: transfer.id,
        // Never at the same moment as the one before it: the last answer is the one that holds.
        answeredAt: new Date(
          Math.max(
            Date.now(),
            (transfer.answers[0]?.answeredAt.getTime() ?? 0) + 1,
          ),
        ),
      },
    });
    await tx.gateTransfer.update({
      where: { id: transfer.id },
      data: { state: data.kind === 'ARRIVED' ? 'CONFIRMED' : 'DIFFERS' },
    });
  }

  /** What an earlier answer wrote as received stands no more once the company says otherwise. */
  async withdrawItsReceipts(
    tx: TenantTransactionClient,
    lineIds: readonly string[],
    by: { userId: string; reason: string },
  ): Promise<void> {
    await tx.companyReceipt.updateMany({
      where: { gateTransferLineId: { in: [...lineIds] }, withdrawnAt: null },
      data: {
        withdrawnAt: new Date(),
        withdrawnByUserId: by.userId,
        withdrawnReason: by.reason,
      },
    });
  }

  /** In the company's context: the lines of transfers that came back and still stand as its receipts. */
  async linesReceivedAndReturned(): Promise<
    { id: string; paperCancelled: boolean }[]
  > {
    const rows = await this.db.companyReceipt.findMany({
      where: { withdrawnAt: null, gateTransferLineId: { not: null } },
      select: { gateTransferLineId: true },
    });
    const lines = await this.db.gateTransferLine.findMany({
      where: {
        id: { in: rows.flatMap((r) => r.gateTransferLineId ?? []) },
        gateTransfer: { cameBack: { isNot: null } },
      },
      select: {
        id: true,
        gateTransfer: {
          select: { cameBack: { select: { paperCancelled: true } } },
        },
      },
    });
    return lines.map((l) => ({
      id: l.id,
      paperCancelled: l.gateTransfer.cameBack?.paperCancelled ?? false,
    }));
  }

  // ── the answer lands in the office ───────────────────────────────────────────────────────

  answersToLand(officeOrganizationId: string) {
    return this.db.gateTransferAnswer.findMany({
      where: { officeOrganizationId, landedAt: null },
      orderBy: { answeredAt: 'asc' },
      select: {
        id: true,
        kind: true,
        arrivedAmount: true,
        note: true,
        gateTransfer: { select: { total: true, officeVoucherId: true } },
      },
    });
  }

  /** «Differs» becomes a difference in money, once; nothing is closed and no amount moves. */
  async landAnswer(
    answer: Awaited<
      ReturnType<GateTransferRepository['answersToLand']>
    >[number],
    raisedByUserId: string | null,
  ): Promise<void> {
    await this.transaction(async (tx) => {
      const { count } = await tx.gateTransferAnswer.updateMany({
        where: { id: answer.id, landedAt: null },
        data: { landedAt: new Date() },
      });
      if (count === 0 || answer.kind !== 'DIFFERS') return;
      const paper = await tx.voucher.findUniqueOrThrow({
        where: { id: answer.gateTransfer.officeVoucherId },
        select: {
          id: true,
          insurerId: true,
          recordedByUserId: true,
          cancelledOn: true,
        },
      });
      // The office cancelled the paper meanwhile: what it paid is owed again, and there is nothing to compare.
      if (paper.cancelledOn !== null) return;
      await writeDifference(tx, {
        kind: 'INSURER_SAYS_IT_DIFFERS',
        theirAmount: answer.arrivedAmount ?? new Prisma.Decimal(0),
        ourAmount: answer.gateTransfer.total,
        insurerId: paper.insurerId,
        voucherId: paper.id,
        raisedByUserId: raisedByUserId ?? paper.recordedByUserId,
        gateTransferAnswerId: answer.id,
        theirWords: answer.note,
      });
    });
  }
}
