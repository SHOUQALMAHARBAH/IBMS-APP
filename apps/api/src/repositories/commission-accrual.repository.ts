import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { CommissionLedgerEntry, CommissionMovement } from '@ibms/db';
import {
  addMoney,
  compareMoney,
  subtractMoney,
  sumMoney,
} from '../common/money.util';
import {
  commissionTaken,
  linesToWrite,
  shareOf,
  approvedWith,
  splitOfIncreases,
  type LineToWrite,
  type AccrualFacts,
  type AccrualInstalment,
} from '../modules/commission/commission-accrual.config';
import {
  netReceived,
  standingOfLines,
} from '../modules/commission/commission-settlement.config';
import {
  computeCommissionAmount,
  computeCommissionVat,
  resolveGovernedRate,
  type CommissionAgreementLike,
} from '../modules/commission/commission.config';
import {
  ENDORSEMENT_INVOICE_TYPE,
  NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
} from '../modules/finance/finance.config';
import {
  coveredByWhatWasPaid,
  isClosedShort,
} from '../modules/finance/insurer-share';
import { todayInJordan } from '../modules/regulatory-returns/regulatory-shared';
import { PrismaService } from '../prisma/prisma.service';
import { agreementLineMatch } from './commission.repository';
import { jordanDayOf, STANDING_RECEIPT, type MoneyTx } from './money-paper';

const POLICY_SELECT = {
  id: true,
  insurerId: true,
  insuranceLine: true,
  insuranceLineId: true,
  officeInsuranceLineId: true,
  issuedPremium: true,
  issuedOn: true,
  createdAt: true,
} satisfies Prisma.PolicySelect;

type RatedPolicy = Prisma.PolicyGetPayload<{ select: typeof POLICY_SELECT }>;

const INSTALMENT_SELECT = {
  id: true,
  sequence: true,
  amount: true,
  premiumAmount: true,
  taxAmount: true,
  feesAmount: true,
  collectedAt: true,
  closedUncollectedAt: true,
  receipts: {
    where: STANDING_RECEIPT,
    select: { amount: true, receivedAt: true },
  },
  directPayments: { select: { amount: true, paidOn: true } },
  carriedByOffice: { select: { amount: true, occurredOn: true } },
} satisfies Prisma.InvoiceInstalmentSelect;

type InstalmentRow = Prisma.InvoiceInstalmentGetPayload<{
  select: typeof INSTALMENT_SELECT;
}>;

/** The day the whole of it was paid: to the office, to the insurer, or carried by the office for him. */
function instalmentFacts(n: InstalmentRow): AccrualInstalment {
  const paid = [
    ...n.receipts.map((r) => ({ on: jordanDayOf(r.receivedAt), of: r.amount })),
    ...n.directPayments.map((d) => ({ on: d.paidOn, of: d.amount })),
    ...(n.carriedByOffice
      ? [{ on: n.carriedByOffice.occurredOn, of: n.carriedByOffice.amount }]
      : []),
  ].sort((a, b) => a.on.getTime() - b.on.getTime());
  const base = {
    id: n.id,
    sequence: n.sequence,
    premiumAmount: n.premiumAmount,
  };
  let sum = sumMoney([]);
  for (const p of paid) {
    sum = addMoney(sum, p.of);
    if (compareMoney(sum, n.amount) >= 0) {
      return { ...base, paidOn: p.on, premiumPaid: n.premiumAmount };
    }
  }
  if (n.collectedAt) {
    return {
      ...base,
      paidOn: jordanDayOf(n.collectedAt),
      premiumPaid: n.premiumAmount,
    };
  }
  if (isClosedShort(n) && paid.length > 0) {
    return {
      ...base,
      paidOn: jordanDayOf(n.closedUncollectedAt!),
      premiumPaid: coveredByWhatWasPaid(n, sum).premiumAmount,
    };
  }
  return { ...base, paidOn: null, premiumPaid: '0' };
}

/** What an endorsement added, from the invoice it was billed on (owner decision 250). */
interface RaisedPremium {
  invoiceId: string;
  endorsementId: string;
  premium: Prisma.Decimal;
  commission: Prisma.Decimal | null;
  /** When its figure was settled, among the reductions. */
  at: Date;
  instalments: AccrualInstalment[];
}

/** The rate the policy is governed by on what an endorsement added; an old entry that names no rate, its own proportion. */
function commissionOnMore(
  entry: Pick<
    CommissionLedgerEntry,
    | 'ratePercent'
    | 'amount'
    | 'calculatedAmount'
    | 'increasesAmount'
    | 'premiumAmount'
    | 'increasesPremium'
  >,
  issuedPremium: Prisma.Decimal,
  premium: Prisma.Decimal,
): Prisma.Decimal {
  if (entry.ratePercent !== null) {
    return computeCommissionAmount(premium, entry.ratePercent);
  }
  const own = subtractMoney(
    entry.calculatedAmount ?? entry.amount,
    entry.increasesAmount,
  );
  return shareOf(own, premium, issuedPremium);
}

export type AccrualOutcome =
  | { outcome: 'nothing_to_count' }
  | { outcome: 'no_rate' }
  | {
      outcome: 'counted';
      entry: CommissionLedgerEntry;
      opened: boolean;
      written: CommissionMovement[];
    };

type Reductions = Awaited<
  ReturnType<CommissionAccrualRepository['reductionsOf']>
>;

type PolicyFacts = Omit<AccrualFacts, 'reductions'> & {
  reductions: Reductions;
};

/** The facts of a policy: its own commission, and that of each premium an endorsement added. */
function factsOf(of: {
  entry: Pick<
    CommissionLedgerEntry,
    | 'amount'
    | 'vatAmount'
    | 'vatRatePercent'
    | 'earning'
    | 'settledBeforeLedger'
  >;
  premium: Prisma.Decimal;
  instalments: AccrualInstalment[];
  reductions: Reductions;
  raised: RaisedPremium[];
}): PolicyFacts {
  const { entry, raised } = of;
  const commission = splitOfIncreases(
    entry.amount,
    raised.map((r) => r.commission!),
  );
  const tax = splitOfIncreases(
    entry.vatAmount,
    raised.map((r) =>
      computeCommissionVat(r.commission!, entry.vatRatePercent),
    ),
  );
  return {
    commission: commission.base,
    tax: tax.base,
    premium: of.premium,
    earning: entry.earning,
    instalments: of.instalments,
    reductions: of.reductions,
    paidBeforeLedger: entry.settledBeforeLedger,
    increases: raised.map((r, i) => ({
      commission: commission.increases[i],
      tax: tax.increases[i],
      premium: r.premium,
      instalments: r.instalments,
      after: of.reductions.filter((x) => x.at.getTime() < r.at.getTime())
        .length,
    })),
  };
}

/** The commission of what each reduction gave back. */
const takenOf = (facts: AccrualFacts): Prisma.Decimal[] =>
  commissionTaken(
    { whole: facts.commission, premium: facts.premium },
    facts.reductions,
    (facts.increases ?? []).map((x) => ({ ...x, whole: x.commission })),
  );

/**
 * MODULE 9 — the one writer of the commission's ledger. Reads what a policy's payments and endorsements say,
 * and adds what the ledger does not say yet.
 */
@Injectable()
export class CommissionAccrualRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The rate in force for the policy's insurer and line ON THE DAY IT WAS ISSUED, or null. */
  async rateOnIssue(
    policy: RatedPolicy,
    tx: Pick<MoneyTx, 'commissionAgreement'> = this.prisma.client,
  ): Promise<CommissionAgreementLike | null> {
    const windows = await tx.commissionAgreement.findMany({
      where: { insurerId: policy.insurerId, ...agreementLineMatch(policy) },
    });
    return resolveGovernedRate(
      windows,
      policy.issuedOn ?? jordanDayOf(policy.createdAt),
    );
  }

  findRatedPolicy(policyId: string): Promise<RatedPolicy | null> {
    return this.prisma.client.policy.findUnique({
      where: { id: policyId },
      select: POLICY_SELECT,
    });
  }

  /**
   * Opens the policy's commission where it has none and a rate governs it, and brings its ledger to what the
   * payments and the endorsements say. `open` false: only a policy with an invoice of its own is opened.
   */
  bring(
    policyId: string,
    input: {
      byUserId: string | null;
      open: boolean;
      /** The company sent a corrected version of the policy: its premium or its day of issue may be another. */
      reissued?: boolean;
    },
  ): Promise<AccrualOutcome> {
    return this.prisma.client.$transaction(
      async (tx) => {
        // One at a time for a policy: two payments at once must not both count the same instalment.
        await tx.$queryRaw`SELECT id FROM "Policy" WHERE id = ${policyId} FOR UPDATE`;
        const policy = await tx.policy.findUnique({
          where: { id: policyId },
          select: POLICY_SELECT,
        });
        if (!policy?.issuedPremium) return { outcome: 'nothing_to_count' };
        const invoice = await tx.invoice.findFirst({
          where: {
            policyId,
            invoiceType: NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
            status: { not: 'CANCELLED' },
          },
          select: {
            id: true,
            premiumAmount: true,
            commissionAmount: true,
            instalments: { select: INSTALMENT_SELECT },
          },
        });
        const raised = await this.raisedPremiums(tx, policyId);
        let entry = await tx.commissionLedgerEntry.findUnique({
          where: { policyId },
        });
        const opened = entry === null;
        if (!entry) {
          if (!invoice && raised.length === 0 && !input.open) {
            return { outcome: 'nothing_to_count' };
          }
          const rate = await this.rateOnIssue(policy, tx);
          if (!rate) return { outcome: 'no_rate' };
          entry = await this.open(tx, policy, rate);
        } else if (input.reissued && !entry.settledBeforeLedger) {
          entry = await this.recount(tx, entry, policy);
          if (!entry) return { outcome: 'no_rate' };
        }
        if (
          invoice &&
          (invoice.commissionAmount === null || input.reissued === true)
        ) {
          // Filled once, when the rate came to be recorded (owner decision 241/2), and again only for a policy
          // the company issued again.
          await tx.invoice.update({
            where: { id: invoice.id },
            data: {
              commissionAmount: subtractMoney(
                entry.calculatedAmount ?? entry.amount,
                entry.increasesAmount,
              ),
            },
          });
        }
        entry = await this.withIncreases(
          tx,
          entry,
          policy.issuedPremium,
          raised,
          input.reissued === true,
        );
        const facts = factsOf({
          entry,
          premium: invoice?.premiumAmount ?? policy.issuedPremium,
          instalments: (invoice?.instalments ?? []).map(instalmentFacts),
          reductions: await this.reductionsOf(tx, policyId),
          raised,
        });
        await this.fillReversals(tx, facts);

        const ledger = await tx.commissionMovement.findMany({
          where: { entryId: entry.id },
          orderBy: [{ year: 'asc' }, { number: 'asc' }],
        });
        const written = await this.write(
          tx,
          entry,
          policy.insurerId,
          input.byUserId,
          linesToWrite(facts, ledger, todayInJordan()),
        );
        entry = await this.standing(tx, entry, facts);
        return { outcome: 'counted', entry, opened, written };
      },
      { timeout: 30_000 },
    );
  }

  /** The invoices of endorsements that added premium, in the order they were raised. */
  private async raisedPremiums(
    tx: MoneyTx,
    policyId: string,
  ): Promise<RaisedPremium[]> {
    const rows = await tx.invoice.findMany({
      where: {
        policyId,
        invoiceType: ENDORSEMENT_INVOICE_TYPE,
        status: { not: 'CANCELLED' },
      },
      select: {
        id: true,
        endorsementId: true,
        premiumAmount: true,
        commissionAmount: true,
        instalments: { select: INSTALMENT_SELECT },
        endorsement: {
          select: { financialAdjustmentCalculatedAt: true, createdAt: true },
        },
      },
    });
    return rows
      .map((row) => ({
        invoiceId: row.id,
        endorsementId: row.endorsementId!,
        premium: row.premiumAmount,
        commission: row.commissionAmount,
        at:
          row.endorsement!.financialAdjustmentCalculatedAt ??
          row.endorsement!.createdAt,
        instalments: row.instalments.map(instalmentFacts),
      }))
      .sort((a, b) => a.at.getTime() - b.at.getTime());
  }

  /**
   * Brings the policy's commission to what its invoiced increases add to it, each at the rate the policy was
   * issued under. ⛔ An approved override keeps its figure, and what is added later is added to it.
   */
  private async withIncreases(
    tx: MoneyTx,
    entry: CommissionLedgerEntry,
    issuedPremium: Prisma.Decimal,
    raised: RaisedPremium[],
    again: boolean,
  ): Promise<CommissionLedgerEntry> {
    // What two people approved a figure over, and what was billed since.
    const seen = raised.filter((r) =>
      entry.approvedOverEndorsementIds.includes(r.endorsementId),
    );
    const before = sumMoney(seen.map((r) => r.commission ?? '0'));
    for (const more of raised) {
      if (more.commission !== null && !again) continue;
      more.commission = commissionOnMore(entry, issuedPremium, more.premium);
      await tx.invoice.update({
        where: { id: more.invoiceId },
        data: { commissionAmount: more.commission },
      });
    }
    const amount = sumMoney(raised.map((r) => r.commission!));
    const tax = sumMoney(
      raised.map((r) =>
        computeCommissionVat(r.commission!, entry.vatRatePercent),
      ),
    );
    const premium = sumMoney(raised.map((r) => r.premium));
    const more = subtractMoney(amount, entry.increasesAmount);
    const ofSeen = sumMoney(seen.map((r) => r.commission!));
    // A policy issued again at another rate: the approved figure stands, over the same endorsements.
    const then =
      again && compareMoney(before, '0') > 0
        ? shareOf(entry.increasesWhenApproved, ofSeen, before)
        : entry.increasesWhenApproved;
    const approved =
      entry.overrideApprovedByUserId === null
        ? null
        : addMoney(
            approvedWith(entry.overrideAmount ?? entry.amount, then, ofSeen),
            subtractMoney(amount, ofSeen),
          );
    if (
      compareMoney(more, '0') === 0 &&
      compareMoney(tax, entry.increasesTax) === 0 &&
      compareMoney(premium, entry.increasesPremium) === 0
    ) {
      return entry;
    }
    return tx.commissionLedgerEntry.update({
      where: { id: entry.id },
      data: {
        amount: approved ?? addMoney(entry.amount, more),
        calculatedAmount:
          entry.calculatedAmount && addMoney(entry.calculatedAmount, more),
        vatAmount: approved
          ? computeCommissionVat(approved, entry.vatRatePercent)
          : addMoney(entry.vatAmount, subtractMoney(tax, entry.increasesTax)),
        premiumAmount:
          entry.premiumAmount &&
          addMoney(
            entry.premiumAmount,
            subtractMoney(premium, entry.increasesPremium),
          ),
        increasesAmount: amount,
        increasesWhenApproved: then,
        increasesTax: tax,
        increasesPremium: premium,
      },
    });
  }

  private async open(
    tx: MoneyTx,
    policy: RatedPolicy,
    rate: CommissionAgreementLike,
  ): Promise<CommissionLedgerEntry> {
    const amount = computeCommissionAmount(
      policy.issuedPremium!,
      rate.ratePercent,
    );
    const day = policy.issuedOn ?? jordanDayOf(policy.createdAt);
    // How it is earned is the agreement's on the day of issue too: a later agreement touches new policies only.
    const agreement = await tx.insurerAgreement.findFirst({
      where: {
        insurerId: policy.insurerId,
        effectiveFrom: { lt: new Date(day.getTime() + 86_400_000) },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: day } }],
      },
      orderBy: { effectiveFrom: 'desc' },
      select: { commissionEarning: true },
    });
    const inForce =
      agreement ??
      // Its first agreement was typed after the policy was issued: that one is what the office holds.
      (await tx.insurerAgreement.findFirst({
        where: { insurerId: policy.insurerId },
        orderBy: { effectiveFrom: 'asc' },
        select: { commissionEarning: true },
      }));
    return tx.commissionLedgerEntry.create({
      data: {
        policyId: policy.id,
        commissionAgreementId: rate.id,
        amount,
        calculatedAmount: amount,
        ratePercent: rate.ratePercent,
        premiumAmount: policy.issuedPremium,
        vatRatePercent: rate.vatRatePercent,
        vatAmount: computeCommissionVat(amount, rate.vatRatePercent),
        earning: inForce?.commissionEarning ?? 'PER_INSTALMENT',
        status: 'outstanding',
        isManualOverride: false,
      },
    });
  }

  /**
   * A corrected version of the policy: the rate of its day of issue on its premium, as if opened now. An
   * approved override keeps its figure. ⛔ Lines already written are corrected by others beside them. Null: its
   * day has no rate, so it waits for one again.
   */
  private async recount(
    tx: MoneyTx,
    entry: CommissionLedgerEntry,
    policy: RatedPolicy,
  ): Promise<CommissionLedgerEntry | null> {
    const rate = await this.rateOnIssue(policy, tx);
    if (!rate) {
      const lines = await tx.commissionMovement.count({
        where: { entryId: entry.id },
      });
      if (lines > 0 || entry.isManualOverride) return entry;
      await tx.commissionLedgerEntry.delete({ where: { id: entry.id } });
      await tx.invoice.updateMany({
        where: { policyId: policy.id, status: { not: 'CANCELLED' } },
        data: { commissionAmount: null },
      });
      return null;
    }
    // What its increases add is brought to the new rate straight after this, by `withIncreases`.
    const calculated = addMoney(
      computeCommissionAmount(policy.issuedPremium!, rate.ratePercent),
      entry.increasesAmount,
    );
    const amount =
      entry.overrideApprovedByUserId === null ? calculated : entry.amount;
    return tx.commissionLedgerEntry.update({
      where: { id: entry.id },
      data: {
        commissionAgreementId: rate.id,
        amount,
        calculatedAmount: calculated,
        ratePercent: rate.ratePercent,
        premiumAmount: addMoney(policy.issuedPremium!, entry.increasesPremium),
        vatRatePercent: rate.vatRatePercent,
        vatAmount: computeCommissionVat(amount, rate.vatRatePercent),
        increasesTax: computeCommissionVat(
          entry.increasesAmount,
          rate.vatRatePercent,
        ),
      },
    });
  }

  /** The endorsements that gave premium back, in the order their figure was settled. */
  async reductionsOf(tx: MoneyTx, policyId: string) {
    const rows = await tx.endorsement.findMany({
      where: { policyId, type: 'NEGATIVE', refund: { isNot: null } },
      select: {
        id: true,
        premiumAdjustment: true,
        financialAdjustmentCalculatedAt: true,
        discardedAt: true,
        refund: { select: { createdAt: true } },
        commissionReversal: { select: { id: true, amount: true } },
      },
    });
    return rows
      .map((e) => ({
        endorsementId: e.id,
        // Withdrawn before it was applied, it gave nothing back: what it had taken of the commission returns.
        premium: e.discardedAt ? sumMoney([]) : e.premiumAdjustment.abs(),
        discarded: e.discardedAt !== null,
        at: e.refund!.createdAt,
        occurredOn: jordanDayOf(
          e.financialAdjustmentCalculatedAt ?? e.refund!.createdAt,
        ),
        reversal: e.commissionReversal,
      }))
      .sort((a, b) => a.at.getTime() - b.at.getTime());
  }

  /** The commission of each reduction that waited for a rate, now that there is one. */
  private async fillReversals(tx: MoneyTx, facts: PolicyFacts): Promise<void> {
    const taken = takenOf(facts);
    for (const [i, r] of facts.reductions.entries()) {
      const { reversal } = r;
      // An increase billed late stands before it, and what it took back is another figure then.
      const stands =
        reversal?.amount != null &&
        ((!facts.increases?.length && !r.discarded) ||
          compareMoney(reversal.amount, taken[i]) === 0);
      if (!reversal || stands) continue;
      await tx.commissionReversal.update({
        where: { id: reversal.id },
        data: { amount: taken[i] },
      });
    }
  }

  private async write(
    tx: MoneyTx,
    entry: CommissionLedgerEntry,
    insurerId: string,
    byUserId: string | null,
    lines: readonly LineToWrite[],
  ): Promise<CommissionMovement[]> {
    const written: CommissionMovement[] = [];
    for (const line of lines) {
      const original = line.originalId?.startsWith('new:')
        ? written[Number(line.originalId.slice(4))].id
        : line.originalId;
      written.push(
        await tx.commissionMovement.create({
          data: {
            entryId: entry.id,
            policyId: entry.policyId,
            insurerId,
            kind: line.kind,
            // The type of insurance, the year and the number are given by the database.
            series: 'GENERAL',
            year: 0,
            number: 0,
            amount: line.amount,
            taxAmount: line.taxAmount,
            instalmentId: line.instalmentId,
            endorsementId: line.endorsementId,
            originalId: original,
            occurredOn: line.occurredOn,
            recordedByUserId: byUserId,
          },
        }),
      );
    }
    return written;
  }

  /** What the policy's own row says of its commission: what was given back of it, and whether it was paid. */
  private async standing(
    tx: MoneyTx,
    entry: CommissionLedgerEntry,
    facts: AccrualFacts,
  ): Promise<CommissionLedgerEntry> {
    const settledBefore = entry.settledBeforeLedger;
    const reversed = sumMoney(takenOf(facts));
    const kept = subtractMoney(entry.amount, reversed);
    const isReversed =
      compareMoney(entry.amount, '0') > 0 && compareMoney(kept, '0') === 0;
    // Paid before there was a ledger: what came later with an increase is all that can still be owed.
    const waited = settledBefore ? entry.increasesAmount : kept;
    const ledgerSays =
      settledBefore && compareMoney(waited, '0') === 0
        ? null
        : await this.receivedOf(tx, entry.id);
    const paid = settledBefore ? null : ledgerSays;
    const isPaid =
      ledgerSays === null ||
      (compareMoney(waited, '0') > 0 &&
        compareMoney(ledgerSays.done, waited) >= 0);
    const status = isReversed ? 'reversed' : isPaid ? 'paid' : 'outstanding';
    /*
     * NOT REFUSED FOR A BLOCKED RECORD, AND THAT IS A DECISION. A commission whose period ended is still
     * brought to what a late endorsement gave back: this runs behind the endorsement and not in front of a
     * person, the row names nobody, and refusing it would leave a debt to the insurer unrecorded.
     */
    const over = isPaid || isReversed;
    const received =
      paid === null ||
      (compareMoney(paid.amount, entry.paidAmount ?? '0') === 0 &&
        over === (entry.paidAt !== null))
        ? {}
        : {
            paidAmount: paid.amount,
            // The day it was over with, never the day of a part of it.
            paidAt: over ? (paid.on ?? todayInJordan()) : null,
            paymentReference: over ? paid.reference : null,
          };
    const data = {
      status,
      ...(compareMoney(reversed, entry.reversedAmount ?? '0') === 0
        ? {}
        : {
            reversedAmount: reversed,
            reversedAt: entry.reversedAt ?? new Date(),
            reversalReason:
              entry.reversalReason ??
              'Premium was given back by a cancellation or a reducing endorsement.',
          }),
      ...received,
    };
    if (Object.keys(data).length === 1 && status === entry.status) return entry;
    return tx.commissionLedgerEntry.update({ where: { id: entry.id }, data });
  }

  /** What came of it from the insurer, through the settlements that hold its lines. */
  private async receivedOf(tx: MoneyTx, entryId: string) {
    const settlements = await tx.commissionSettlement.findMany({
      where: {
        lines: { some: { releasedAt: null, movement: { is: { entryId } } } },
      },
      select: {
        setOffAmount: true,
        closedAt: true,
        receipts: {
          select: { amount: true, receivedOn: true, reference: true },
          orderBy: { recordedAt: 'asc' },
        },
        lines: {
          where: { movementId: { not: null } },
          select: {
            movement: {
              select: {
                id: true,
                entryId: true,
                amount: true,
                taxAmount: true,
                occurredOn: true,
                number: true,
              },
            },
          },
        },
      },
    });
    let amount = sumMoney([]);
    let done = sumMoney([]);
    let on: Date | null = null;
    let reference: string | null = null;
    for (const s of settlements) {
      reference = s.receipts.at(-1)?.reference ?? reference;
      const lines = s.lines.map((l) => l.movement!);
      const standing = standingOfLines(lines, {
        setOffAmount: s.setOffAmount,
        closed: s.closedAt !== null,
        receipts: s.receipts,
      });
      for (const line of lines.filter((l) => l.entryId === entryId)) {
        const { received, closed, completedOn } = standing.get(line.id)!;
        const net = netReceived(line, received);
        amount = addMoney(amount, net);
        // What a person gave up with a reason is waited for no more.
        done = addMoney(
          done,
          compareMoney(closed, '0') > 0 ? line.amount : net,
        );
        const day = completedOn ?? s.closedAt;
        if (day && (!on || day > on)) on = day;
      }
    }
    return { amount, done, on, reference };
  }

  /** The commission a premium given back takes with it, before it is recorded. NULL: no rate is recorded. */
  async shareOfReturn(
    policyId: string,
    premium: Prisma.Decimal,
  ): Promise<Prisma.Decimal | null> {
    const policy = await this.findRatedPolicy(policyId);
    if (!policy?.issuedPremium) return null;
    const issued = policy.issuedPremium;
    const entry = await this.prisma.client.commissionLedgerEntry.findUnique({
      where: { policyId },
    });
    const rate = entry ? null : await this.rateOnIssue(policy);
    if (!entry && !rate) return null;
    return this.prisma.client.$transaction(async (tx) => {
      const raised = await this.raisedPremiums(tx, policyId);
      for (const more of raised) {
        more.commission ??= entry
          ? commissionOnMore(entry, issued, more.premium)
          : computeCommissionAmount(more.premium, rate!.ratePercent);
      }
      const facts = factsOf({
        entry: entry ?? {
          amount: addMoney(
            computeCommissionAmount(issued, rate!.ratePercent),
            sumMoney(raised.map((r) => r.commission!)),
          ),
          vatAmount: sumMoney([]),
          vatRatePercent: rate!.vatRatePercent,
          earning: 'PER_INSTALMENT',
          settledBeforeLedger: false,
        },
        premium: issued,
        instalments: [],
        reductions: [
          ...(await this.reductionsOf(tx, policyId)),
          {
            endorsementId: '',
            premium,
            at: new Date(),
            occurredOn: new Date(),
            discarded: false,
            reversal: null,
          },
        ],
        raised,
      });
      return takenOf(facts).at(-1)!;
    });
  }

  /** Every policy whose commission the nightly run looks at. */
  policiesToCount(
    after: string | null,
    take: number,
  ): Promise<{ id: string }[]> {
    return this.prisma.client.policy.findMany({
      where: {
        issuedPremium: { not: null },
        OR: [
          { commissionLedgerEntries: { some: {} } },
          {
            invoices: {
              some: {
                invoiceType: {
                  in: [
                    NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
                    ENDORSEMENT_INVOICE_TYPE,
                  ],
                },
                status: { not: 'CANCELLED' },
              },
            },
          },
        ],
        ...(after ? { id: { gt: after } } : {}),
      },
      select: { id: true },
      orderBy: { id: 'asc' },
      take,
    });
  }
}
