import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { DeclaredActRow } from './declared-act.repository';

const FEE = {
  include: {
    policy: { select: { policyNumber: true } },
    declaredAct: { select: { reason: true, actorNameShown: true } },
  },
} satisfies Prisma.CustomerFeeDefaultArgs;
export type CustomerFeeRow = Prisma.CustomerFeeGetPayload<typeof FEE>;

/** MODULE 9 item 10 — a fee the office agreed with a customer whose insurance also pays it a commission. */
@Injectable()
export class CustomerFeeRepository {
  constructor(private readonly prisma: PrismaService) {}

  ofPolicy(policyId: string): Promise<CustomerFeeRow[]> {
    return this.prisma.client.customerFee.findMany({
      where: { policyId },
      ...FEE,
      orderBy: [{ agreedOn: 'desc' }, { recordedAt: 'desc' }],
    });
  }

  policy(id: string) {
    return this.prisma.client.policy.findUnique({
      where: { id },
      select: { id: true, customerId: true, policyNumber: true },
    });
  }

  /** The fee and its declaration in one transaction. `null`: the very same fee stands on the policy. */
  create(input: {
    policyId: string;
    customerId: string;
    amount: Prisma.Decimal;
    forWhat: string;
    agreedOn: Date;
    recordedByUserId: string;
    declared: DeclaredActRow;
    transactionRef: string;
  }): Promise<{ id: string } | null> {
    const { declared, transactionRef, ...fee } = input;
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Policy" WHERE id = ${fee.policyId} FOR UPDATE`;
      const same = await tx.customerFee.count({
        where: {
          policyId: fee.policyId,
          amount: fee.amount,
          agreedOn: fee.agreedOn,
          forWhat: fee.forWhat,
        },
      });
      if (same > 0) return null;
      const act = await tx.declaredAct.create({
        data: {
          ...declared,
          entity: 'Policy',
          entityId: fee.policyId,
          transactionRef,
        },
      });
      return tx.customerFee.create({
        data: { ...fee, declaredActId: act.id },
        select: { id: true },
      });
    });
  }
}
