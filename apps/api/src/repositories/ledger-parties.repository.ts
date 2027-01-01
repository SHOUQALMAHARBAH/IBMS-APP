import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

const byId = <T extends { id: string }>(rows: readonly T[]) =>
  new Map(rows.map((r) => [r.id, r]));

/** The customer, the insurer and the policy a row of the ledger names, for the rows on one page. */
@Injectable()
export class LedgerPartiesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async named(ids: {
    customers: string[];
    insurers: string[];
    policies: string[];
  }) {
    const [customers, insurers, policies] = await Promise.all([
      this.prisma.client.customer.findMany({
        where: { id: { in: ids.customers } },
        select: {
          id: true,
          customerNumber: true,
          legalName: true,
          identityErasedAt: true,
          blockedOn: true,
        },
      }),
      this.prisma.client.insurer.findMany({
        where: { id: { in: ids.insurers } },
        select: INSURER_IDENTITY_SELECT,
      }),
      this.prisma.client.policy.findMany({
        where: { id: { in: ids.policies } },
        select: { id: true, policyNumber: true },
      }),
    ]);
    return {
      customers: byId(customers),
      insurers: byId(insurers),
      policies: byId(policies),
    };
  }
}
