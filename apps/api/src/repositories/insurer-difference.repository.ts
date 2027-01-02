import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { InvoiceSeries } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { INSURER_IDENTITY_SELECT, insurerNamePair } from './insurer-identity';

/** What the trust account holds for one insurer: of one instalment, or of none (money of his own). */
export interface HeldForInsurerRow {
  insurerId: string;
  series: InvoiceSeries;
  instalmentId: string | null;
  invoiceId: string | null;
  numberSeries: InvoiceSeries | null;
  numberYear: number | null;
  numberInSeries: number | null;
  sequence: number | null;
  instalments: number;
  oldReference: string | null;
  isOpeningBalance: boolean;
  /** The customer paid it whole, himself or through the office. */
  whole: boolean;
  /** The insurer took it off the commission, or the office paid it out of its own money. */
  forTheOffice: boolean;
  held: Prisma.Decimal;
}

/**
 * OWNER DECISION 252/14-ب — what the insurer's statement counts as paid by the customers and not remitted, instalment
 * by instalment, so that the other list's figure can be set beside it.
 *
 * ⚠️ THE MOVEMENTS AND THE DAY ARE THE STATEMENT'S OWN (`insurer-statement.repository.ts`, the book `TRUST`): the sum
 * of these rows is that book's closing balance, and a test says so.
 */
@Injectable()
export class InsurerDifferenceRepository {
  constructor(private readonly prisma: PrismaService) {}

  held(scope: {
    insurerId?: string;
    series?: InvoiceSeries;
    to: Date;
  }): Promise<HeldForInsurerRow[]> {
    const of = Prisma.sql`COALESCE(w."series", invoice_series_of(m."policyId"))`;
    return this.prisma.client.$queryRaw<HeldForInsurerRow[]>`
      SELECT m."insurerId", ${of}::text AS "series", n."id" AS "instalmentId", i."id" AS "invoiceId",
             i."numberSeries"::text, i."numberYear", i."numberInSeries", n."sequence",
             COALESCE((SELECT count(*)::int FROM "InvoiceInstalment" b WHERE b."invoiceId" = i."id"), 0) AS "instalments",
             ob."oldReference", ob."id" IS NOT NULL AS "isOpeningBalance",
             COALESCE((SELECT sum(r."amount") FROM "Receipt" r
                        WHERE r."instalmentId" = n."id" AND ledger_jordan_day(r."receivedAt") <= ${scope.to}::date), 0)
               + COALESCE(instalment_paid_direct(n."id", (${scope.to}::date + 1)::timestamp), 0) >= n."amount" AS "whole",
             EXISTS (SELECT 1 FROM "UnpaidPremiumCarriedByOffice" u
                      WHERE u."instalmentId" = n."id" AND (u."way" = 'SET_AGAINST_COMMISSION' OR u."paidToInsurer" > 0)) AS "forTheOffice",
             sum(CASE WHEN m."toSide" = 'TRUST_ACCOUNT' THEN 1 ELSE -1 END * COALESCE(m."amountInJod", CASE WHEN m."currency" = 'JOD' THEN m."amount" END)) AS "held"
        FROM "MoneyMovement" m
        LEFT JOIN "Voucher" w ON w."id" = m."voucherId"
        LEFT JOIN "InvoiceInstalment" n ON n."id" = m."instalmentId"
        LEFT JOIN "Invoice" i ON i."id" = n."invoiceId"
        LEFT JOIN "OpeningBalance" ob ON ob."invoiceId" = i."id"
       WHERE m."kind" IN ('RECEIPT', 'RECEIPT_CANCELLED', 'REMITTANCE', 'REMITTANCE_RETURNED', 'PREMIUM_TAKEN_TO_OFFICE',
                          'PREMIUM_TAKEN_TO_OFFICE_CANCELLED', 'INSURER_SURPLUS_IN', 'INSURER_SURPLUS_OUT')
         AND m."insurerId" IS NOT NULL AND 'TRUST_ACCOUNT' IN (m."fromSide"::text, m."toSide"::text)
         AND ledger_jordan_day(m."occurredAt") <= ${scope.to}::date
         ${scope.insurerId ? Prisma.sql`AND m."insurerId" = ${scope.insurerId}` : Prisma.empty}
         ${scope.series ? Prisma.sql`AND ${of} = ${scope.series}::"InvoiceSeries"` : Prisma.empty}
       GROUP BY m."insurerId", ${of}, n."id", i."id", ob."id"`;
  }

  async names(ids: string[]) {
    const rows = await this.prisma.client.insurer.findMany({
      where: { id: { in: ids } },
      select: INSURER_IDENTITY_SELECT,
    });
    return new Map(rows.map((r) => [r.id, insurerNamePair(r)]));
  }
}
