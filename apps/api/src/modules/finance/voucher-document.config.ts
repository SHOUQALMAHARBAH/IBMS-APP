import type { ChequeStatus, VoucherPurpose } from '@ibms/db';
import { MONEY_CURRENCY } from '../../common/money.util';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import type {
  ChequePaperRow,
  PaperInstalmentRow,
  VoucherPaperRow,
} from '../../repositories/voucher-paper.repository';
import { invoiceNumberOf } from './finance.config';
import {
  BANK_PARTY,
  TRUST_ACCOUNT_PARTY,
  type ChequeNoticeData,
  type PaperMark,
  type PaperOffice,
  type PaperParty,
  type PaperSubject,
  type VoucherPaperData,
} from './voucher-document.template';

/** The screens a paper of each purpose is seen on, by the code that opens them. The list of all papers
 * is `trust-account.read`, so that one opens every purpose. */
const OPENED_BY: Record<VoucherPurpose, readonly string[]> = {
  PREMIUM_RECEIPT: ['client-accounting.read', 'receipt.record'],
  INSURER_TRANSFER: ['client-accounting.read', 'remittance.record'],
  REFUND_PAYOUT: ['refund.disburse'],
  REFUND_FROM_INSURER: ['refund.disburse'],
  CLAIM_MONEY_RECEIVED: ['claim-money.record'],
  CLAIM_MONEY_HANDED_OVER: ['claim-money.record'],
  INSURER_SURPLUS: [],
  OTHER_PURPOSE: [],
  PREMIUM_TAKEN_TO_OFFICE: ['client-accounting.read', 'remittance.record'],
  PARTNER_SHARE: ['partner-share.read', 'partner-share.pay'],
  CURRENCY_EXCHANGE: [],
};

/** Whoever may see the record a paper stands on may print it, and nobody else. */
export function mayReadVoucher(
  voucher: { purpose: VoucherPurpose; cheques: readonly unknown[] },
  held: ReadonlySet<string>,
): boolean {
  return (
    held.has('trust-account.read') ||
    OPENED_BY[voucher.purpose].some((code) => held.has(code)) ||
    (voucher.cheques.length > 0 && held.has('cheque.record'))
  );
}

/** A cheque the office took and the bank has not collected. Its notice says so. */
export const CHEQUES_WITH_A_NOTICE: readonly ChequeStatus[] = [
  'RECEIVED',
  'DEPOSITED',
  'RETURNED',
];

export function voucherPaperData(
  row: VoucherPaperRow,
  office: PaperOffice,
): VoucherPaperData {
  const customer = customerParty(row);
  const insurer = insurerParty(row);
  const { payer, payee } = sidesOf(row, office, customer, insurer);
  const surplus = row.movements.find(
    (m) => m.kind === 'INSURER_SURPLUS_IN' && m.claim !== null,
  );
  // The paper keeps what moved. A receipt older than that has it on its movement, with or without a rate.
  const foreign = row.currencyAmount
    ? { ...row, amount: row.currencyAmount, amountInJod: row.totalAmount }
    : row.movements.find((m) => m.currency !== MONEY_CURRENCY);
  const exchange = row.movements.find((m) => m.kind === 'EXCHANGE_DIFFERENCE');
  return {
    office,
    book: row.book,
    purpose: row.purpose,
    number: { series: row.series, year: row.year, sequence: row.number },
    occurredOn: row.occurredOn,
    payer,
    payee,
    customer: customer === payer || customer === payee ? null : customer,
    insurer: insurer === payer || insurer === payee ? null : insurer,
    subjects: subjectsOf(row),
    amount: foreign ? foreign.amountInJod : row.totalAmount,
    foreign: foreign
      ? {
          amount: foreign.amount,
          currency: foreign.currency,
          exchangeRate: foreign.exchangeRate?.toString() ?? null,
          rateDate: foreign.rateDate,
          rateSource: foreign.rateSource,
        }
      : null,
    exchangeDifference: exchange?.amount ?? null,
    surplus: surplus?.amount ?? null,
    means: row.means,
    meansParty: row.meansParty,
    reference: row.reference,
    fromBalance: row.nonBank && row.means === null,
    cheques: row.cheques.map(({ chequeNumber, bankName, dueDate }) => ({
      chequeNumber,
      bankName,
      dueDate,
    })),
    reason: row.otherPurposeReason,
    recordedByName: row.recordedBy?.fullName ?? null,
    mark: markOf(row),
  };
}

export function chequeNoticeData(
  row: ChequePaperRow,
  office: PaperOffice,
): ChequeNoticeData {
  const returned = row.events.filter((e) => e.toStatus === 'RETURNED').at(-1);
  const received = row.events.find((e) => e.toStatus === 'RECEIVED');
  return {
    office,
    receivedOn: received?.occurredOn ?? row.createdAt,
    from: customerParty(row) ?? insurerParty(row),
    holderName: row.holderName,
    cheque: {
      chequeNumber: row.chequeNumber,
      bankName: row.bankName,
      dueDate: row.dueDate,
    },
    amount: row.amount,
    foreign: row.currencyAmount
      ? {
          amount: row.currencyAmount,
          currency: row.currency,
          exchangeRate: row.exchangeRate?.toString() ?? null,
          rateDate: row.rateDate,
          rateSource: row.rateSource,
        }
      : null,
    subject: row.instalment
      ? instalmentSubject(row.instalment, row.amount)
      : null,
    recordedByName: row.recordedBy.fullName,
    mark:
      row.status === 'RETURNED'
        ? { word: 'RETURNED', on: returned?.occurredOn ?? null }
        : null,
  };
}

function customerParty(row: {
  customer: { legalName: string } | null;
}): PaperParty | null {
  return row.customer && { name: row.customer.legalName, nameAr: null };
}

function insurerParty(row: {
  insurer: Parameters<typeof resolveInsurerNamePair>[0] | null;
}): PaperParty | null {
  return row.insurer && resolveInsurerNamePair(row.insurer);
}

/** Who paid and to whom. The office takes a premium and hands out what it keeps for others. */
function sidesOf(
  row: VoucherPaperRow,
  office: PaperParty,
  customer: PaperParty | null,
  insurer: PaperParty | null,
): { payer: PaperParty; payee: PaperParty } {
  const into = row.book === 'RECEIPT';
  const other: Record<VoucherPurpose, PaperParty | null> = {
    PREMIUM_RECEIPT: customer,
    INSURER_TRANSFER: insurer,
    REFUND_PAYOUT: customer,
    REFUND_FROM_INSURER: insurer,
    CLAIM_MONEY_RECEIVED: insurer,
    CLAIM_MONEY_HANDED_OVER: customer,
    INSURER_SURPLUS: insurer,
    OTHER_PURPOSE: null,
    // It leaves the trust account for the office itself.
    PREMIUM_TAKEN_TO_OFFICE: null,
    PARTNER_SHARE: row.partner && { name: row.partner.name, nameAr: null },
    CURRENCY_EXCHANGE: BANK_PARTY,
  };
  // The office's own money moves between it and the trust account, and an old row may name nobody.
  const party = other[row.purpose];
  if (party === null) {
    return into
      ? { payer: office, payee: TRUST_ACCOUNT_PARTY }
      : { payer: TRUST_ACCOUNT_PARTY, payee: office };
  }
  return into
    ? { payer: party, payee: office }
    : { payer: office, payee: party };
}

function subjectsOf(row: VoucherPaperRow): PaperSubject[] {
  return row.movements.flatMap((m) => {
    // An insurer's surplus on a claim is said beside the amount, not as a second subject; and the money of
    // a returned cheque or a cancelled paper coming back is the paper's mark, not another thing it paid.
    if (
      m.kind === 'INSURER_SURPLUS_IN' ||
      /_(RETURNED|CANCELLED)$/.test(m.kind)
    ) {
      return [];
    }
    const amount = m.amountInJod ?? m.amount;
    if (m.instalment) return [instalmentSubject(m.instalment, amount)];
    if (!m.policy && !m.claim) return [];
    return [
      {
        ...policyOf(m.policy),
        instalment: null,
        invoiceNumber: null,
        openingBalance: null,
        claimNumber: m.claim?.claimNumber ?? null,
        amount,
      },
    ];
  });
}

function instalmentSubject(
  instalment: PaperInstalmentRow,
  amount: PaperSubject['amount'],
): PaperSubject {
  const { invoice } = instalment;
  return {
    ...policyOf(invoice.policy),
    instalment: {
      sequence: instalment.sequence,
      count: invoice._count.instalments,
    },
    invoiceNumber: invoiceNumberOf(invoice),
    openingBalance: invoice.openingBalance,
    claimNumber: null,
    amount,
  };
}

function policyOf(
  policy: PaperInstalmentRow['invoice']['policy'],
): Pick<PaperSubject, 'policyNumber' | 'insuranceLine' | 'insuranceLineAr'> {
  return {
    policyNumber: policy?.policyNumber ?? null,
    insuranceLine: policy?.insuranceLine ?? null,
    insuranceLineAr: policy ? insuranceLineNameAr(policy) : null,
  };
}

/** A paper two people cancelled, a payment whose cheque came back, or a receipt whose invoice was cancelled. */
function markOf(row: VoucherPaperRow): PaperMark | null {
  if (row.cancelledOn) return { word: 'CANCELLED', on: row.cancelledOn };
  const back = row.cheques.find((c) => c.status === 'RETURNED');
  if (back) {
    return { word: 'RETURNED', on: back.events.at(0)?.occurredOn ?? null };
  }
  const cancelled = row.movements.find(
    (m) => m.instalment?.invoice.status === 'CANCELLED',
  )?.instalment?.invoice;
  return cancelled ? { word: 'CANCELLED', on: cancelled.cancelledAt } : null;
}
