import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { InvoiceSeries, LedgerEventKind } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

export const STATEMENT_BOOKS = ['PREMIUMS', 'TRUST', 'COMMISSION'] as const;
export type StatementBook = (typeof STATEMENT_BOOKS)[number];

export interface StatementLineRow {
  book: StatementBook;
  sourceId: string;
  what: LedgerEventKind;
  occurredOn: Date;
  /** PREMIUMS and TRUST: above zero is his. COMMISSION: above zero is the office's. Null: no rate was stored. */
  amount: Prisma.Decimal | null;
  currency: string | null;
  foreignAmount: Prisma.Decimal | null;
  running: Prisma.Decimal | null;
  customerId: string | null;
  policyId: string | null;
  insurerId: string | null;
}

/**
 * MODULE 14 item 9 — one insurer's account, read from the movements of modules 7, 8 and 9 and from nothing else:
 *
 *   PREMIUMS    what the office owes him of the customers' invoices, from the day each was issued (241/1)
 *   TRUST       what of it the customers paid and the trust account still holds: module 8's own movements
 *   COMMISSION  what he owes the office of commission and its tax (module 9's own ledger)
 *
 * ⛔ No figure adds the three, or the two types of insurance, into one.
 */
@Injectable()
export class InsurerStatementRepository {
  constructor(private readonly prisma: PrismaService) {}

  insurer(id: string) {
    return this.prisma.client.insurer.findUnique({
      where: { id },
      select: INSURER_IDENTITY_SELECT,
    });
  }

  /** The companies the office has any money or commission with. */
  insurers() {
    const some = { some: {} };
    return this.prisma.client.insurer.findMany({
      where: { OR: [{ policies: some }, { moneyMovements: some }] },
      select: INSURER_IDENTITY_SELECT,
    });
  }

  lines(
    insurerId: string,
    series: InvoiceSeries,
    to: Date,
  ): Promise<StatementLineRow[]> {
    return this.prisma.client.$queryRaw<StatementLineRow[]>`
      WITH premiums AS (
        SELECT p."kind"::text AS "what", p."sourceId", p."occurredOn", p."recordedAt", p."customerId", p."policyId", p."currency",
               s.sign * p."amount" AS amount, s.sign * p."foreignAmount" AS foreign_amount
          FROM ledger_parts() p
          CROSS JOIN LATERAL (SELECT CASE
            -- What the office paid him, or he took off the commission, is the office's own loss when it is closed.
            WHEN p."rulePart" IN ('OWED_TO_OFFICE', 'OF_OFFICE_DEBT', 'OF_SET_OFF') THEN 0
            WHEN p."ruleKind" IN ('INVOICE_ISSUED', 'OPENING_BALANCE', 'REFUND_CREDITED', 'INSURER_SURPLUS_RECEIVED', 'INSURER_DIFFERENCE_CLOSED') THEN 1
            WHEN p."ruleKind" IN ('PREMIUM_PAID_DIRECT', 'PREMIUM_SENT', 'PREMIUM_SET_OFF', 'DEBT_CLOSED_UNCOLLECTED', 'REFUND_OWED', 'INSURER_SURPLUS_SENT') THEN -1
            ELSE 0 END AS sign) s
         WHERE p."insurerId" = ${insurerId} AND p."series" = ${series}::"InvoiceSeries" AND s.sign <> 0
      ), rows AS (
        SELECT 'PREMIUMS' AS "book", "what", "sourceId", "occurredOn", min("recordedAt") AS "recordedAt", "customerId", "policyId", "currency",
               sum(amount) AS "amount", sum(foreign_amount) AS "foreignAmount"
          FROM premiums GROUP BY "what", "sourceId", "occurredOn", "customerId", "policyId", "currency"
        UNION ALL
        SELECT 'TRUST', CASE m."kind"::text WHEN 'RECEIPT' THEN 'PREMIUM_RECEIVED' WHEN 'RECEIPT_CANCELLED' THEN 'PREMIUM_RECEIVED_CANCELLED' WHEN 'REMITTANCE' THEN 'PREMIUM_SENT' WHEN 'REMITTANCE_RETURNED' THEN 'PREMIUM_SENT_RETURNED' WHEN 'INSURER_SURPLUS_IN' THEN CASE WHEN ledger_undone_by(m."id") IS NULL THEN 'INSURER_SURPLUS_RECEIVED' ELSE 'INSURER_SURPLUS_SENT_CANCELLED' END WHEN 'INSURER_SURPLUS_OUT' THEN CASE WHEN ledger_undone_by(m."id") IS NULL THEN 'INSURER_SURPLUS_SENT' ELSE 'INSURER_SURPLUS_RECEIVED_CANCELLED' END ELSE m."kind"::text END, m."id", ledger_jordan_day(m."occurredAt"), m."recordedAt", m."customerId", m."policyId", NULLIF(m."currency", 'JOD'),
               CASE WHEN m."toSide" = 'TRUST_ACCOUNT' THEN 1 ELSE -1 END * COALESCE(m."amountInJod", m."amount"),
               CASE WHEN m."currency" <> 'JOD' THEN CASE WHEN m."toSide" = 'TRUST_ACCOUNT' THEN 1 ELSE -1 END * m."amount" END
          FROM "MoneyMovement" m LEFT JOIN "Voucher" w ON w."id" = m."voucherId"
         WHERE m."kind" IN ('RECEIPT', 'RECEIPT_CANCELLED', 'REMITTANCE', 'REMITTANCE_RETURNED', 'PREMIUM_TAKEN_TO_OFFICE',
                            'PREMIUM_TAKEN_TO_OFFICE_CANCELLED', 'INSURER_SURPLUS_IN', 'INSURER_SURPLUS_OUT') AND m."insurerId" = ${insurerId} AND 'TRUST_ACCOUNT' IN (m."fromSide"::text, m."toSide"::text)
           AND COALESCE(w."series", invoice_series_of(m."policyId")) = ${series}::"InvoiceSeries"
        UNION ALL
        SELECT 'COMMISSION', CASE WHEN m."kind" = 'EARNED' THEN 'COMMISSION_EARNED' ELSE 'COMMISSION_CORRECTED' END, m."id", m."occurredOn", m."recordedAt", NULL, m."policyId", NULL, m."amount" + m."taxAmount", NULL
          FROM "CommissionMovement" m WHERE m."insurerId" = ${insurerId} AND m."series" = ${series}::"InvoiceSeries"
        UNION ALL
        SELECT 'COMMISSION', CASE q."what" WHEN 'SET_OFF' THEN 'PREMIUM_SET_OFF' WHEN 'RECEIPT' THEN 'COMMISSION_RECEIVED' ELSE 'COMMISSION_DIFFERENCE_CLOSED' END, q."sourceId", q."occurredOn", q."recordedAt", NULL, NULL, NULL, -q."amount", NULL
          FROM ledger_settlement_payments() q WHERE q."insurerId" = ${insurerId} AND q."series" = ${series}::"InvoiceSeries" AND q."amount" <> 0
        UNION ALL
        SELECT 'COMMISSION', 'PREMIUM_SET_OFF_RELEASED', q."sourceId", ledger_jordan_day(l."releasedAt"), l."releasedAt", NULL, NULL, NULL, q."amount", NULL
          FROM ledger_settlement_payments() q JOIN "CommissionSettlementLine" l ON l."id" = q."sourceId"
         WHERE q."what" = 'SET_OFF' AND l."releasedAt" IS NOT NULL AND q."insurerId" = ${insurerId} AND q."series" = ${series}::"InvoiceSeries"
      )
      SELECT r.*, NULL AS "insurerId",
             sum(r."amount") OVER (PARTITION BY r."book" ORDER BY r."occurredOn", r."recordedAt", r."sourceId", r."what") AS "running"
        FROM rows r WHERE r."occurredOn" <= ${to}::date
       ORDER BY r."book", r."occurredOn", r."recordedAt", r."sourceId", r."what"`;
  }
}
