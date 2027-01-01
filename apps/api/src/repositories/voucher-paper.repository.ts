import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

const PARTY_CUSTOMER = {
  select: { legalName: true, languagePreference: true },
} as const satisfies Prisma.CustomerDefaultArgs;

const POLICY = {
  select: {
    policyNumber: true,
    insuranceLine: true,
    ...INSURANCE_LINE_NAME_INCLUDE,
  },
} as const satisfies Prisma.PolicyDefaultArgs;

/** The instalment a paper is written on, with its invoice's number and how many parts that has. */
const INSTALMENT = {
  select: {
    sequence: true,
    invoice: {
      select: {
        status: true,
        cancelledAt: true,
        currency: true,
        numberSeries: true,
        numberYear: true,
        numberInSeries: true,
        openingBalance: { select: { oldReference: true } },
        policy: POLICY,
        _count: { select: { instalments: true } },
      },
    },
  },
} as const satisfies Prisma.InvoiceInstalmentDefaultArgs;

const VOUCHER_PAPER_INCLUDE = {
  customer: PARTY_CUSTOMER,
  insurer: { select: INSURER_IDENTITY_SELECT },
  partner: { select: { name: true } },
  recordedBy: { select: { fullName: true } },
  movements: {
    orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
    select: {
      kind: true,
      amount: true,
      currency: true,
      amountInJod: true,
      exchangeRate: true,
      rateDate: true,
      rateSource: true,
      policy: POLICY,
      instalment: INSTALMENT,
      // ⛔ The claim's number and nothing else: neither the event nor anybody's health.
      claim: { select: { claimNumber: true } },
    },
  },
  cheques: {
    orderBy: { createdAt: 'asc' },
    select: {
      chequeNumber: true,
      bankName: true,
      dueDate: true,
      status: true,
      events: {
        where: { toStatus: 'RETURNED' },
        orderBy: { recordedAt: 'desc' },
        take: 1,
        select: { occurredOn: true },
      },
    },
  },
} satisfies Prisma.VoucherInclude;
export type VoucherPaperRow = Prisma.VoucherGetPayload<{
  include: typeof VOUCHER_PAPER_INCLUDE;
}>;

const CHEQUE_PAPER_INCLUDE = {
  customer: PARTY_CUSTOMER,
  insurer: { select: INSURER_IDENTITY_SELECT },
  recordedBy: { select: { fullName: true } },
  instalment: INSTALMENT,
  events: {
    orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
    select: { toStatus: true, occurredOn: true },
  },
} satisfies Prisma.ChequeInclude;
export type ChequePaperRow = Prisma.ChequeGetPayload<{
  include: typeof CHEQUE_PAPER_INCLUDE;
}>;
export type PaperInstalmentRow = NonNullable<ChequePaperRow['instalment']>;

/**
 * What a numbered paper, or the notice of a cheque received, is printed from. Read through the paper
 * itself, so another office's is simply not there, and one of a customer whose file is closed still
 * prints: the books keep every numbered paper.
 */
@Injectable()
export class VoucherPaperRepository {
  constructor(private readonly prisma: PrismaService) {}

  findVoucher(id: string): Promise<VoucherPaperRow | null> {
    return this.prisma.client.voucher.findUnique({
      where: { id },
      include: VOUCHER_PAPER_INCLUDE,
    });
  }

  findCheque(id: string): Promise<ChequePaperRow | null> {
    return this.prisma.client.cheque.findUnique({
      where: { id },
      include: CHEQUE_PAPER_INCLUDE,
    });
  }
}
