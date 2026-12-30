import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { MoneyMovement } from '@ibms/db';
import { compareMoney, subtractMoney } from '../common/money.util';
import { filePaper } from '../modules/paper/file-paper';
import { PrismaService } from '../prisma/prisma.service';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import {
  findWrittenCheque,
  openTrustAccountId,
  seriesOfPolicy,
  tieCheque,
  writeMovement,
  writeVoucher,
  type MoneyTx,
} from './money-paper';
import { writeDifference } from './trust-account.repository';

const VOUCHER = {
  select: { year: true, number: true, means: true, reference: true },
} as const;

/** ⛔ Money and names only: nothing of what happened, nor of anyone's health, reaches this screen. */
const CLAIM_MONEY_SELECT = {
  id: true,
  claimNumber: true,
  insurerClaimReference: true,
  policyId: true,
  customerId: true,
  customer: { select: { id: true, legalName: true } },
  policy: {
    select: {
      policyNumber: true,
      insurerId: true,
      insurer: { select: INSURER_IDENTITY_SELECT },
    },
  },
  companyDecisions: {
    where: { correctedBy: null },
    orderBy: { recordedAt: 'desc' },
    take: 1,
    select: { approvedAmount: true, decidedOn: true, moneyThroughOffice: true },
  },
  claimMoney: {
    include: { receivedVoucher: VOUCHER, handedOverVoucher: VOUCHER },
  },
} satisfies Prisma.ClaimSelect;
export type ClaimMoneyRow = Prisma.ClaimGetPayload<{
  select: typeof CLAIM_MONEY_SELECT;
}>;

export type ClaimMoneyState = 'expected' | 'held' | 'done';

/** MODULE 8 item 12 — which way the money of a claim went, and how long it stood with the office. */
@Injectable()
export class ClaimMoneyRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(claimId: string): Promise<ClaimMoneyRow | null> {
    return this.prisma.client.claim.findFirst({
      where: { id: claimId, discardedAt: null },
      select: CLAIM_MONEY_SELECT,
    });
  }

  async list(input: {
    state: ClaimMoneyState;
    search?: string;
    skip: number;
    take: number;
  }) {
    const states: Record<ClaimMoneyState, Prisma.ClaimWhereInput> = {
      // The company decided an amount, and nobody has said which way it went.
      expected: {
        claimMoney: null,
        companyDecisions: {
          some: { correctedBy: null, approvedAmount: { gt: 0 } },
        },
      },
      held: {
        claimMoney: { receivedOn: { not: null }, handedOverOn: null },
      },
      done: {
        claimMoney: {
          OR: [{ throughOffice: false }, { handedOverOn: { not: null } }],
        },
      },
    };
    const contains = { contains: input.search, mode: 'insensitive' as const };
    const where = (state: ClaimMoneyState): Prisma.ClaimWhereInput => ({
      ...states[state],
      discardedAt: null,
      ...(input.search
        ? {
            OR: [
              { claimNumber: contains },
              { customer: { legalName: contains } },
              { policy: { policyNumber: contains } },
            ],
          }
        : {}),
    });
    const count = (state: ClaimMoneyState) =>
      this.prisma.client.claim.count({ where: where(state) });
    const [rows, expected, held, done] = await Promise.all([
      this.prisma.client.claim.findMany({
        where: where(input.state),
        select: CLAIM_MONEY_SELECT,
        orderBy: [
          input.state === 'held'
            ? { claimMoney: { receivedOn: 'asc' } }
            : input.state === 'done'
              ? { claimMoney: { recordedAt: 'desc' } }
              : { createdAt: 'asc' },
          { id: 'asc' },
        ],
        skip: input.skip,
        take: input.take,
      }),
      count('expected'),
      count('held'),
      count('done'),
    ]);
    const counts = { expected, held, done };
    return { rows, total: counts[input.state], counts };
  }

  /** What stands with the office now, for the clock of art. 15/ي/٢. */
  held(): Promise<
    { claimId: string; receivedOn: Date | null; handOverDueOn: Date | null }[]
  > {
    return this.prisma.client.claimMoney.findMany({
      where: { receivedOn: { not: null }, handedOverOn: null },
      select: { claimId: true, receivedOn: true, handOverDueOn: true },
    });
  }

  /** Straight from the insurer to him: a fact. ⛔ No movement, no paper number. */
  async recordDirect(input: {
    claimId: string;
    amount: Prisma.Decimal;
    paidDirectOn: Date;
    recordedByUserId: string;
  }): Promise<void> {
    await this.prisma.client.claimMoney.create({
      data: { ...input, throughOffice: false },
    });
  }

  /**
   * Received for him. What is above the company's own decision is the company's until a person settles
   * it: it stands under the insurer's name and a difference is raised with both figures.
   */
  recordReceived(input: {
    claim: ClaimMoneyRow;
    decided: Prisma.Decimal;
    received: Prisma.Decimal;
    receivedOn: Date;
    handOverDueOn: Date | null;
    means: string;
    meansParty: string | null;
    reference: string | null;
    recordedByUserId: string;
  }): Promise<MoneyMovement[]> {
    const { claim, decided, received, recordedByUserId } = input;
    return this.prisma.client.$transaction(async (tx) => {
      const voucher = await claimPaper(tx, claim, {
        book: 'RECEIPT',
        purpose: 'CLAIM_MONEY_RECEIVED',
        occurredOn: input.receivedOn,
        means: input.means,
        meansParty: input.meansParty,
        reference: input.reference,
        totalAmount: received,
        recordedByUserId,
      });
      const more = compareMoney(received, decided) > 0;
      const his = more ? decided : received;
      const base = {
        voucher,
        insurerId: claim.policy.insurerId,
        policyId: claim.policyId,
        claimId: claim.id,
        recordedByUserId,
      };
      const movements = [
        await writeMovement(tx, {
          ...base,
          kind: 'CLAIM_MONEY_IN',
          amount: his,
          customerId: claim.customerId,
        }),
      ];
      if (more) {
        movements.push(
          await writeMovement(tx, {
            ...base,
            kind: 'INSURER_SURPLUS_IN',
            amount: subtractMoney(received, decided),
          }),
        );
      }
      if (compareMoney(received, decided) !== 0) {
        await writeDifference(tx, {
          kind: more ? 'INSURER_OVERPAID' : 'INSURER_UNDERPAID',
          theirAmount: received,
          ourAmount: decided,
          insurerId: claim.policy.insurerId,
          voucherId: voucher.id,
          raisedByUserId: recordedByUserId,
        });
      }
      await tx.claimMoney.create({
        data: {
          claimId: claim.id,
          throughOffice: true,
          amount: his,
          receivedVoucherId: voucher.id,
          receivedOn: input.receivedOn,
          handOverDueOn: input.handOverDueOn,
          recordedByUserId,
        },
      });
      return movements;
    });
  }

  /** Handed over to him, with the paper he signed. */
  handOver(input: {
    claim: ClaimMoneyRow;
    amount: Prisma.Decimal;
    handedOverOn: Date;
    means: string;
    reference: string | null;
    paperId: string;
    recordedByUserId: string;
  }): Promise<
    | { outcome: 'handed_over'; movement: MoneyMovement }
    | { outcome: 'already' }
    | { outcome: 'cheque_not_written' }
  > {
    const { claim, amount, recordedByUserId } = input;
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "ClaimMoney" WHERE "claimId" = ${claim.id} FOR UPDATE`;
      const now = await tx.claimMoney.findUniqueOrThrow({
        where: { claimId: claim.id },
      });
      if (now.receivedOn === null || now.handedOverOn !== null) {
        return { outcome: 'already' as const };
      }
      const cheque =
        input.means === 'cheque'
          ? await findWrittenCheque(tx, {
              chequeNumber: input.reference,
              amount,
              customerId: claim.customerId,
            })
          : null;
      if (input.means === 'cheque' && cheque === null) {
        return { outcome: 'cheque_not_written' as const };
      }
      const proof = await filePaper(tx, {
        paperId: input.paperId,
        uploadedByUserId: recordedByUserId,
        category: 'MONEY_PAPER',
        classification: 'HIGHLY_CONFIDENTIAL',
        customerId: claim.customerId,
        policyId: claim.policyId,
      });
      const voucher = await claimPaper(tx, claim, {
        book: 'PAYMENT',
        purpose: 'CLAIM_MONEY_HANDED_OVER',
        occurredOn: input.handedOverOn,
        means: input.means,
        meansParty: null,
        reference: input.reference,
        totalAmount: amount,
        recordedByUserId,
      });
      if (cheque) await tieCheque(tx, cheque, voucher, recordedByUserId);
      const movement = await writeMovement(tx, {
        kind: 'CLAIM_MONEY_OUT',
        amount,
        voucher,
        customerId: claim.customerId,
        insurerId: claim.policy.insurerId,
        policyId: claim.policyId,
        claimId: claim.id,
        recordedByUserId,
      });
      await tx.claimMoney.update({
        where: { claimId: claim.id },
        data: {
          handedOverVoucherId: voucher.id,
          handedOverOn: input.handedOverOn,
          proofDocumentId: proof.id,
        },
      });
      return { outcome: 'handed_over' as const, movement };
    });
  }
}

async function claimPaper(
  tx: MoneyTx,
  claim: ClaimMoneyRow,
  input: {
    book: 'RECEIPT' | 'PAYMENT';
    purpose: 'CLAIM_MONEY_RECEIVED' | 'CLAIM_MONEY_HANDED_OVER';
    occurredOn: Date;
    means: string;
    meansParty: string | null;
    reference: string | null;
    totalAmount: Prisma.Decimal;
    recordedByUserId: string;
  },
) {
  const series = await seriesOfPolicy(tx, claim.policyId);
  return writeVoucher(tx, {
    ...input,
    series,
    customerId: claim.customerId,
    insurerId: claim.policy.insurerId,
    trustAccountId: await openTrustAccountId(tx, series),
  });
}
