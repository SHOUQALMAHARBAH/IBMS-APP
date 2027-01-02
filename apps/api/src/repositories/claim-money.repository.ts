import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { MoneyMovement } from '@ibms/db';
import {
  compareMoney,
  quantizeMoney,
  subtractMoney,
  sumMoney,
} from '../common/money.util';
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
  select: {
    id: true,
    year: true,
    number: true,
    means: true,
    reference: true,
    totalAmount: true,
  },
} as const;

/** ⛔ Money and names only: nothing of what happened, nor of anyone's health, reaches this screen. */
const CLAIM_MONEY_SELECT = {
  id: true,
  status: true,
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
  // Each part by itself, in the order they came (owner decision 244/2).
  // One whose paper was cancelled never came: the paper itself keeps it, with its opposite (decision 250).
  claimMoney: {
    where: { cancelledOn: null },
    orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
    include: { receivedVoucher: VOUCHER, handedOverVoucher: VOUCHER },
  },
  moneyAboveDecision: {
    orderBy: { requestedAt: 'asc' },
    include: { combinedDutyAct: true },
  },
} satisfies Prisma.ClaimSelect;
export type ClaimMoneyRow = Prisma.ClaimGetPayload<{
  select: typeof CLAIM_MONEY_SELECT;
}>;

export type ClaimMoneyPart = ClaimMoneyRow['claimMoney'][number];

export type ClaimMoneyState = 'expected' | 'held' | 'done' | 'above';

/** One part of the money, as whoever received it, or saw it go straight to him, recorded it. */
export type ClaimMoneyEntry =
  | {
      claimId: string;
      throughOffice: false;
      amount: Prisma.Decimal;
      movedOn: Date;
      recordedByUserId: string;
    }
  | {
      claimId: string;
      throughOffice: true;
      amount: Prisma.Decimal;
      movedOn: Date;
      handOverDueOn: Date | null;
      means: string;
      meansParty: string | null;
      reference: string | null;
      recordedByUserId: string;
    };

export type ClaimMoneyWritten =
  | { outcome: 'recorded'; movements: MoneyMovement[] }
  | { outcome: 'repeated' }
  /** Above the company's decision: nothing is written, and a second person is asked. */
  | { outcome: 'above'; requestId: string }
  | { outcome: 'above_waiting' };

/** What the company decided for him, as its last word says, and what of it has come so far. */
export function claimMoneyStanding(claim: ClaimMoneyRow) {
  const decided = quantizeMoney(
    claim.companyDecisions.at(0)?.approvedAmount ?? '0',
  );
  const moved = sumMoney(claim.claimMoney.map((part) => part.amount));
  const left = subtractMoney(decided, moved);
  const zero = subtractMoney(moved, moved);
  return {
    decided,
    moved,
    left: compareMoney(left, '0') > 0 ? left : zero,
    /** The company's last word came below what had been paid already. */
    over: compareMoney(left, '0') < 0 ? left.neg() : zero,
  };
}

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

  findByAboveRequest(requestId: string): Promise<ClaimMoneyRow | null> {
    return this.prisma.client.claim.findFirst({
      where: { moneyAboveDecision: { some: { id: requestId } } },
      select: CLAIM_MONEY_SELECT,
    });
  }

  ofCustomer(customerId: string): Promise<ClaimMoneyRow[]> {
    return this.prisma.client.claim.findMany({
      where: { customerId, discardedAt: null },
      orderBy: { createdAt: 'asc' },
      select: CLAIM_MONEY_SELECT,
    });
  }

  async list(input: {
    state: ClaimMoneyState;
    search?: string;
    only?: string;
    skip: number;
    take: number;
  }) {
    // A claim whose first part is held and whose rest is still to come stands in both lists.
    const like = `%${(input.search ?? '').replace(/[\\%_]/g, '\\$&')}%`;
    const rows = await this.prisma.client.$queryRaw<
      { id: string; state: ClaimMoneyState; total: number }[]
    >`
      WITH money AS (
        SELECT c."id", c."createdAt",
               (SELECT d."approvedAmount" FROM "ClaimCompanyDecision" d
                 WHERE d."claimId" = c."id"
                   AND NOT EXISTS (SELECT 1 FROM "ClaimCompanyDecision" y WHERE y."correctsDecisionId" = d."id")
                 ORDER BY d."recordedAt" DESC LIMIT 1) AS decided,
               COALESCE(SUM(m."amount"), 0) AS moved,
               COUNT(m."id") AS parts,
               MIN(m."receivedOn") FILTER (WHERE m."receivedOn" IS NOT NULL AND m."handedOverOn" IS NULL) AS "heldSince",
               MAX(m."recordedAt") AS "lastAt",
               (SELECT x."requestedAt" FROM "ClaimMoneyAboveDecision" x
                 WHERE x."claimId" = c."id" AND x."decision" IS NULL) AS "aboveSince"
          FROM "Claim" c
          LEFT JOIN "ClaimMoney" m ON m."claimId" = c."id" AND m."cancelledOn" IS NULL
          JOIN "Customer" k ON k."id" = c."customerId"
          JOIN "Policy" p ON p."id" = c."policyId"
         WHERE c."discardedAt" IS NULL
           AND (c."claimNumber" ILIKE ${like} OR k."legalName" ILIKE ${like} OR p."policyNumber" ILIKE ${like})
         GROUP BY c."id"
      ), standing AS (
        SELECT 'expected' AS state, "id", "createdAt" AS at FROM money WHERE decided > moved
        UNION ALL
        SELECT 'held', "id", "heldSince" FROM money WHERE "heldSince" IS NOT NULL
        UNION ALL
        SELECT 'above', "id", "aboveSince" FROM money WHERE "aboveSince" IS NOT NULL
        UNION ALL
        SELECT 'done', "id", "lastAt" FROM money
         WHERE parts > 0 AND "heldSince" IS NULL AND moved >= COALESCE(decided, 0)
      ), numbered AS (
        SELECT state, "id",
               (COUNT(*) OVER (PARTITION BY state))::int AS total,
               ROW_NUMBER() OVER (PARTITION BY state
                 ORDER BY CASE WHEN state = 'done' THEN at END DESC, at ASC, "id" ASC) AS place
          FROM standing
      )
      SELECT state, "id", total FROM numbered
       WHERE place = 1
          OR (state = ${input.state} AND ${input.only ?? null}::text IS NULL
              AND place > ${input.skip} AND place <= ${input.skip + input.take})
          OR (state = ${input.state} AND "id" = ${input.only ?? null}::text)
       ORDER BY state, place
    `;
    const total = (state: ClaimMoneyState) =>
      rows.find((r) => r.state === state)?.total ?? 0;
    const counts = {
      expected: total('expected'),
      held: total('held'),
      done: total('done'),
      above: total('above'),
    };
    const ids = rows
      .filter((r) => r.state === input.state)
      .map((r) => r.id)
      .filter((id) => !input.only || id === input.only);
    const found = await this.prisma.client.claim.findMany({
      where: { id: { in: ids } },
      select: CLAIM_MONEY_SELECT,
    });
    // The first of the list is read for its count on every page, and shown on the first alone.
    const shown = input.only || input.skip === 0 ? ids : ids.slice(1);
    return {
      rows: shown.flatMap((id) => found.filter((c) => c.id === id)),
      total: input.only ? shown.length : counts[input.state],
      counts,
    };
  }

  /** One part of the money. ⛔ Above what the company decided nothing is written: a second person is asked first. */
  record(entry: ClaimMoneyEntry): Promise<ClaimMoneyWritten> {
    return this.prisma.client.$transaction(async (tx) => {
      const claim = await lockClaim(tx, entry.claimId);
      if (claim.moneyAboveDecision.some((r) => r.decision === null)) {
        return { outcome: 'above_waiting' as const };
      }
      if (isRecorded(claim, entry)) return { outcome: 'repeated' as const };
      const { decided, moved, left } = claimMoneyStanding(claim);
      if (compareMoney(entry.amount, left) > 0) {
        const { id } = await tx.claimMoneyAboveDecision.create({
          data: {
            claimId: claim.id,
            throughOffice: entry.throughOffice,
            amount: entry.amount,
            movedOn: entry.movedOn,
            means: entry.throughOffice ? entry.means : null,
            meansParty: entry.throughOffice ? entry.meansParty : null,
            reference: entry.throughOffice ? entry.reference : null,
            decidedAmount: decided,
            cameBefore: moved,
            requestedByUserId: entry.recordedByUserId,
          },
        });
        return { outcome: 'above' as const, requestId: id };
      }
      return this.write(tx, claim, entry);
    });
  }

  /** The second person's answer, and with «yes» the money itself, in one transaction. */
  decideAbove(input: {
    requestId: string;
    claimId: string;
    decision: 'APPROVED' | 'REFUSED';
    decisionReason: string;
    decidedByUserId: string;
    combinedDutyActId: string | null;
    handOverDueOn: Date | null;
  }): Promise<
    | { outcome: 'answered'; movements: MoneyMovement[] }
    | { outcome: 'already_answered' | 'repeated' | 'changed' }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      const claim = await lockClaim(tx, input.claimId);
      const asked = claim.moneyAboveDecision.find(
        (r) => r.id === input.requestId,
      );
      if (!asked || asked.decision !== null) {
        return { outcome: 'already_answered' as const };
      }
      const entry = entryOf(asked, input.handOverDueOn);
      if (input.decision === 'APPROVED' && isRecorded(claim, entry)) {
        return { outcome: 'repeated' as const };
      }
      // He answers the two figures he was shown, and no others.
      const now = claimMoneyStanding(claim);
      if (
        input.decision === 'APPROVED' &&
        (compareMoney(now.decided, asked.decidedAmount) !== 0 ||
          compareMoney(now.moved, asked.cameBefore) !== 0)
      ) {
        return { outcome: 'changed' as const };
      }
      await tx.claimMoneyAboveDecision.update({
        where: { id: asked.id },
        data: {
          decision: input.decision,
          decisionReason: input.decisionReason,
          decidedByUserId: input.decidedByUserId,
          decidedAt: new Date(),
          combinedDutyActId: input.combinedDutyActId,
        },
      });
      const movements =
        input.decision === 'APPROVED'
          ? (await this.write(tx, claim, entry)).movements
          : [];
      return { outcome: 'answered' as const, movements };
    });
  }

  /**
   * What takes the parts above the company's own decision is the company's until a person settles it: what came
   * through the office stands under the insurer's name, and a difference is raised with both figures.
   */
  private async write(
    tx: MoneyTx,
    claim: ClaimMoneyRow,
    entry: ClaimMoneyEntry,
  ): Promise<{ outcome: 'recorded'; movements: MoneyMovement[] }> {
    const { amount, movedOn, recordedByUserId } = entry;
    const { decided, moved, left } = claimMoneyStanding(claim);
    const more = compareMoney(amount, left) > 0;
    const movements: MoneyMovement[] = [];
    let voucherId: string | null = null;
    if (!entry.throughOffice) {
      await tx.claimMoney.create({
        data: {
          claimId: claim.id,
          throughOffice: false,
          amount,
          paidDirectOn: movedOn,
          recordedByUserId,
        },
      });
    } else {
      const voucher = await claimPaper(tx, claim, {
        book: 'RECEIPT',
        purpose: 'CLAIM_MONEY_RECEIVED',
        occurredOn: movedOn,
        means: entry.means,
        meansParty: entry.meansParty,
        reference: entry.reference,
        totalAmount: amount,
        recordedByUserId,
      });
      voucherId = voucher.id;
      const his = more ? left : amount;
      const base = {
        voucher,
        insurerId: claim.policy.insurerId,
        policyId: claim.policyId,
        claimId: claim.id,
        recordedByUserId,
      };
      if (compareMoney(his, '0') > 0) {
        movements.push(
          await writeMovement(tx, {
            ...base,
            kind: 'CLAIM_MONEY_IN',
            amount: his,
            customerId: claim.customerId,
          }),
        );
        await tx.claimMoney.create({
          data: {
            claimId: claim.id,
            throughOffice: true,
            amount: his,
            receivedVoucherId: voucher.id,
            receivedOn: movedOn,
            handOverDueOn: entry.handOverDueOn,
            recordedByUserId,
          },
        });
      }
      if (more) {
        movements.push(
          await writeMovement(tx, {
            ...base,
            kind: 'INSURER_SURPLUS_IN',
            amount: subtractMoney(amount, his),
          }),
        );
      }
    }
    if (more) {
      await writeDifference(tx, {
        kind: 'INSURER_OVERPAID',
        theirAmount: sumMoney([moved, amount]),
        ourAmount: decided,
        insurerId: claim.policy.insurerId,
        voucherId,
        raisedByUserId: recordedByUserId,
      });
    }
    return { outcome: 'recorded', movements };
  }

  /** One part handed over to him, with the paper he signed. */
  handOver(input: {
    claim: ClaimMoneyRow;
    partId: string;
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
      await tx.$queryRaw`SELECT "id" FROM "ClaimMoney" WHERE "id" = ${input.partId} FOR UPDATE`;
      const now = await tx.claimMoney.findUniqueOrThrow({
        where: { id: input.partId },
      });
      if (
        now.receivedOn === null ||
        now.handedOverOn !== null ||
        now.cancelledOn !== null
      ) {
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
        where: { id: input.partId },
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

function isRecorded(claim: ClaimMoneyRow, entry: ClaimMoneyEntry): boolean {
  return claim.claimMoney.some((part) =>
    entry.throughOffice
      ? part.receivedOn?.getTime() === entry.movedOn.getTime() &&
        part.receivedVoucher?.means === entry.means &&
        part.receivedVoucher.reference === entry.reference &&
        compareMoney(part.receivedVoucher.totalAmount, entry.amount) === 0
      : part.paidDirectOn?.getTime() === entry.movedOn.getTime() &&
        compareMoney(part.amount, entry.amount) === 0,
  );
}

/** What stopped, as it was going to be written. */
function entryOf(
  asked: ClaimMoneyRow['moneyAboveDecision'][number],
  handOverDueOn: Date | null,
): ClaimMoneyEntry {
  const base = {
    claimId: asked.claimId,
    amount: asked.amount,
    movedOn: asked.movedOn,
    recordedByUserId: asked.requestedByUserId,
  };
  return asked.means === null
    ? { ...base, throughOffice: false }
    : {
        ...base,
        throughOffice: true,
        handOverDueOn,
        means: asked.means,
        meansParty: asked.meansParty,
        reference: asked.reference,
      };
}

/** Two parts at once take turns, and the second is measured against the first. */
async function lockClaim(tx: MoneyTx, claimId: string): Promise<ClaimMoneyRow> {
  await tx.$queryRaw`SELECT "id" FROM "Claim" WHERE "id" = ${claimId} FOR UPDATE`;
  return tx.claim.findUniqueOrThrow({
    where: { id: claimId },
    select: CLAIM_MONEY_SELECT,
  });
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
