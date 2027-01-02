import { closedUncollectedTotal } from './closed-uncollected';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { startOfOfficeDay } from '../common/period.util';
import { policyStillInForce } from '../common/policy-ended';
import { PrismaService } from '../prisma/prisma.service';

export interface StatusCountRow {
  status: string;
  count: number;
}

/**
 * Process 58 — owns none of the tables it reads; a pure aggregation layer
 * over every domain built so far (Sales/CRM, Policy, Claims, Finance,
 * Customer Service, Compliance & Risk). Every method here is a DB-side
 * `count`/`groupBy`/`aggregate` call, never a `findMany` reduced in JS — the
 * result size is O(1) regardless of table size, so unlike `SlaDashboard
 * Repository` / `InternalControlsService` (which load rows into memory),
 * there is no read-limit/truncation-warning concern here at all.
 */
@Injectable()
export class KpiDashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  async countCustomers(): Promise<number> {
    return this.prisma.client.customer.count();
  }

  async countByStatus(
    model:
      | 'lead'
      | 'prospect'
      | 'opportunity'
      | 'policy'
      | 'claim'
      | 'invoice'
      | 'complaint',
  ): Promise<StatusCountRow[]> {
    const delegate = this.prisma.client[model] as unknown as {
      groupBy(args: {
        by: ['status'];
        _count: { _all: true };
        where?: Prisma.InvoiceWhereInput;
      }): Promise<Array<{ status: string; _count: { _all: number } }>>;
    };
    const rows = await delegate.groupBy({
      by: ['status'],
      _count: { _all: true },
      // Old debts are said apart, under the table (module 7 item 16).
      ...(model === 'invoice'
        ? { where: { openingBalance: { is: null } } }
        : {}),
    });
    const counts = new Map(rows.map((r) => [r.status, r._count._all]));
    if (model === 'policy' && counts.has('ACTIVE')) {
      // The same answer as the list of policies: one whose last day passed has ended.
      const inForce = await this.prisma.client.policy.count({
        where: policyStillInForce(),
      });
      const ended = (counts.get('ACTIVE') ?? 0) - inForce;
      counts.set('ACTIVE', inForce);
      if (ended > 0)
        counts.set('EXPIRED', (counts.get('EXPIRED') ?? 0) + ended);
    }
    return [...counts].map(([status, count]) => ({ status, count }));
  }

  async countOpenServiceRequests(): Promise<number> {
    return this.prisma.client.serviceRequest.count({
      where: { status: { in: ['open', 'in_progress'] } },
    });
  }

  async countOpenRiskRegisterItems(): Promise<number> {
    return this.prisma.client.riskRegisterItem.count({
      where: { status: 'open' },
    });
  }

  async countOpenIncidents(): Promise<number> {
    return this.prisma.client.incidentReport.count({
      where: { status: { not: 'CLOSED' } },
    });
  }

  async countOpenInternalAuditFindings(): Promise<number> {
    return this.prisma.client.internalAuditFinding.count({
      where: { status: 'open' },
    });
  }

  /** Sum of `Policy.issuedPremium` across every ISSUED-or-later policy
   * (`issuedPremium` is null before issuance). */
  async sumIssuedPremium(): Promise<Prisma.Decimal | null> {
    const result = await this.prisma.client.policy.aggregate({
      _sum: { issuedPremium: true },
    });
    return result._sum.issuedPremium;
  }

  /** What customers still owe: each instalment less what was received on it, so this is the total of
   * the receivables report (`module-7-instalments.e2e-spec.ts` compares the two). Opening balances are
   * asked for apart (module 7 item 16): they are not business this office wrote on the system. */
  async sumOutstandingInvoiced(
    openingBalances = false,
  ): Promise<Prisma.Decimal | null> {
    const [row] = await this.prisma.client.$queryRaw<
      { owed: Prisma.Decimal | null }[]
    >`
      SELECT SUM(n.amount - x.received - x.direct) AS owed
        FROM "InvoiceInstalment" n
        JOIN "Invoice" i ON i.id = n."invoiceId"
        CROSS JOIN LATERAL (
          SELECT COALESCE(SUM(r.amount), 0) AS received,
                 instalment_paid_direct(n.id, now()::timestamp) AS direct
            FROM "Receipt" r WHERE r."instalmentId" = n.id
        ) x
       WHERE i."cancelledAt" IS NULL
         AND x.received + x.direct < n.amount
         AND NOT instalment_owed_no_more(n.id, now()::timestamp)
         AND EXISTS (SELECT 1 FROM "OpeningBalance" ob WHERE ob."invoiceId" = i.id) = ${openingBalances}
    `;
    return row?.owed ?? null;
  }

  /** «دين أُقفل بلا تحصيل» — in no figure above. */
  sumClosedUncollected(): Promise<Prisma.Decimal> {
    return closedUncollectedTotal(this.prisma.client);
  }

  /** Sum of `CommissionLedgerEntry.amount` logged on or after `since`. */
  async sumCommissionSince(since: Date): Promise<Prisma.Decimal | null> {
    const result = await this.prisma.client.commissionLedgerEntry.aggregate({
      where: { createdAt: { gte: startOfOfficeDay(since) } },
      _sum: { amount: true },
    });
    return result._sum.amount;
  }
}
