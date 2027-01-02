import { ownedBySql, type WorkScope } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import { Prisma, type InvoiceSeries } from '@ibms/db';
import { expandSearchTerms } from '../common/name-transliteration.config';
import { PrismaService } from '../prisma/prisma.service';
import { customerNumberIn } from './customer.repository';
import { parseInvoiceNumber } from './invoice.repository';

/** One thing found. What it is called on the screen is put together there, in the reader's language. */
export interface FoundRow {
  id: string;
  customerName: string;
  /** The policy's number, the claim's, the application's reference; null where the record has none yet. */
  reference: string | null;
  /** The customer's number, for a customer. */
  customerNumber: number | null;
  invoiceNumber: {
    series: InvoiceSeries;
    year: number;
    sequence: number;
  } | null;
  lineAr: string | null;
  line: string | null;
  insurerAr: string | null;
  insurer: string | null;
  on: Date | null;
  /** Where an application is worked on. */
  opportunityId: string | null;
}

type RawRow = Partial<FoundRow> & {
  id: string;
  customerName: string;
  series?: InvoiceSeries | null;
  year?: number | null;
  sequence?: number | null;
};

/** Tatweel or vowel marks alone fold to nothing (`search_fold`), and nothing is in every name. */
const isAWord = (word: string) =>
  word.replace(/[\s\u0640]|\p{Mn}/gu, '') !== '';

/** A scope: null is every customer of the office, a person's id is his own customers alone. */
export type OwnerScope = WorkScope | null;

/**
 * Owner decision 252 item 2 — what one box finds. Every query runs inside the office (RLS), leaves out a blocked
 * or erased customer, and takes the caller's own scope, so nothing a person may not open is ever read for him.
 * ⛔ No column that holds an identity number, a telephone or an e-mail is looked at.
 */
@Injectable()
export class OfficeSearchRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Every word of the term is in the text, in any order: «محمد الخطيب» finds «محمد سعيد الخطيب». */
  private has(column: Prisma.Sql, term: string): Prisma.Sql {
    const words = term.split(/\s+/).filter(isAWord);
    if (words.length === 0) return Prisma.sql`FALSE`;
    return Prisma.sql`(${Prisma.join(
      words.map((word) => {
        const spellings = [word, ...expandSearchTerms(word)];
        return Prisma.sql`(${Prisma.join(
          spellings.map(
            (s) =>
              Prisma.sql`strpos(search_fold(${column}), search_fold(${s})) > 0`,
          ),
          ' OR ',
        )})`;
      }),
      ' AND ',
    )})`;
  }

  /** A number is found by a part of it, as it is written on the paper. */
  private numbered(column: Prisma.Sql, term: string): Prisma.Sql {
    return isAWord(term)
      ? Prisma.sql`strpos(search_fold(${column}), search_fold(${term})) > 0`
      : Prisma.sql`FALSE`;
  }

  private ofOwner(owner: OwnerScope): Prisma.Sql {
    return Prisma.sql`c."blockedOn" IS NULL AND c."identityErasedAt" IS NULL ${ownedBySql(
      owner,
      'c',
    )}`;
  }

  private async rows(query: Prisma.Sql): Promise<FoundRow[]> {
    const rows = await this.prisma.client.$queryRaw<RawRow[]>(query);
    return rows.map(({ series, year, sequence, ...row }) => ({
      reference: null,
      customerNumber: null,
      lineAr: null,
      line: null,
      insurerAr: null,
      insurer: null,
      on: null,
      opportunityId: null,
      ...row,
      invoiceNumber:
        series && year && sequence ? { series, year, sequence } : null,
    }));
  }

  customers(term: string, owner: OwnerScope, take: number) {
    const number = customerNumberIn(term);
    return this.rows(Prisma.sql`
      SELECT c.id, c."legalName" AS "customerName", c."customerNumber"
        FROM "Customer" c
       WHERE ${this.ofOwner(owner)}
         AND (${this.has(Prisma.sql`c."legalName"`, term)}
              OR ${this.numbered(Prisma.sql`c."registrationNumber"`, term)}
              ${number === null ? Prisma.empty : Prisma.sql`OR c."customerNumber" = ${number}`})
       ORDER BY (c."customerNumber" = ${number ?? -1}) DESC,
                (strpos(search_fold(c."legalName"), search_fold(${term})) = 1) DESC,
                c."legalName", c.id
       LIMIT ${take}`);
  }

  policies(term: string, owner: OwnerScope, take: number) {
    return this.rows(Prisma.sql`
      SELECT p.id, c."legalName" AS "customerName", p."policyNumber" AS reference, l."nameAr" AS "lineAr",
             COALESCE(l."nameEn", p."insuranceLine") AS line, COALESCE(m."legalNameAr", i."legalNameAr") AS "insurerAr",
             COALESCE(m."legalName", i."legalName") AS insurer, p."inceptionDate" AS "on"
        FROM "Policy" p
        JOIN "Customer" c ON c.id = p."customerId"
        JOIN "Insurer" i ON i.id = p."insurerId"
        LEFT JOIN "InsurerMaster" m ON m.id = i."insurerMasterId"
        LEFT JOIN "InsuranceLine" l ON l.id = p."insuranceLineId"
       WHERE ${this.ofOwner(owner)} AND p."discardedAt" IS NULL
         AND (${this.numbered(Prisma.sql`p."policyNumber"`, term)}
              OR ${this.has(Prisma.sql`c."legalName"`, term)})
       ORDER BY (search_fold(p."policyNumber") = search_fold(${term})) DESC NULLS LAST, p."createdAt" DESC, p.id
       LIMIT ${take}`);
  }

  claims(term: string, owner: OwnerScope, take: number) {
    return this.rows(Prisma.sql`
      SELECT k.id, c."legalName" AS "customerName",
             COALESCE(k."claimNumber", k."insurerClaimReference") AS reference, l."nameAr" AS "lineAr",
             COALESCE(l."nameEn", p."insuranceLine") AS line, k."lossDate" AS "on"
        FROM "Claim" k
        JOIN "Customer" c ON c.id = k."customerId"
        JOIN "Policy" p ON p.id = k."policyId"
        LEFT JOIN "InsuranceLine" l ON l.id = p."insuranceLineId"
       WHERE ${this.ofOwner(owner)} AND k."discardedAt" IS NULL
         AND (${this.numbered(Prisma.sql`k."claimNumber"`, term)}
              OR ${this.numbered(Prisma.sql`k."insurerClaimReference"`, term)}
              OR ${this.has(Prisma.sql`c."legalName"`, term)})
       ORDER BY (search_fold(k."claimNumber") = search_fold(${term})) DESC NULLS LAST, k."createdAt" DESC, k.id
       LIMIT ${take}`);
  }

  invoices(term: string, take: number) {
    const number = parseInvoiceNumber(term);
    const isIt =
      number === null
        ? Prisma.sql`(v.id IS NULL)`
        : Prisma.sql`(v."numberYear" = ${number.year} AND v."numberInSeries" = ${number.sequence}
            ${number.series ? Prisma.sql`AND v."numberSeries" = ${number.series}::"InvoiceSeries"` : Prisma.empty})`;
    return this.rows(Prisma.sql`
      SELECT v.id, c."legalName" AS "customerName", o."oldReference" AS reference, v."numberSeries" AS series,
             v."numberYear" AS year, v."numberInSeries" AS sequence, v."createdAt" AS "on"
        FROM "Invoice" v
        JOIN "Customer" c ON c.id = v."customerId"
        LEFT JOIN "Policy" p ON p.id = v."policyId"
        LEFT JOIN "OpeningBalance" o ON o."invoiceId" = v.id
       WHERE ${this.ofOwner(null)}
         AND (${isIt}
              OR ${this.numbered(Prisma.sql`p."policyNumber"`, term)}
              OR ${this.numbered(Prisma.sql`o."oldReference"`, term)}
              OR ${this.has(Prisma.sql`c."legalName"`, term)})
       ORDER BY ${isIt} DESC, v."createdAt" DESC, v.id
       LIMIT ${take}`);
  }

  /** A request for quotes, by the number a person reads out on the telephone. */
  requests(term: string, owner: OwnerScope, take: number) {
    return this.rows(Prisma.sql`
      SELECT r.id, c."legalName" AS "customerName", r."requestNumber" AS reference, l."nameAr" AS "lineAr",
             COALESCE(l."nameEn", r."insuranceLine") AS line, r."issuedAt" AS "on"
        FROM "RFQ" r
        JOIN "Opportunity" o ON o.id = r."opportunityId"
        JOIN "Customer" c ON c.id = o."customerId"
        LEFT JOIN "InsuranceLine" l ON l.id = r."insuranceLineId"
       WHERE ${this.ofOwner(owner)}
         AND (${this.numbered(Prisma.sql`r."requestNumber"`, term)}
              OR ${this.has(Prisma.sql`c."legalName"`, term)})
       ORDER BY (search_fold(r."requestNumber") = search_fold(${term})) DESC, r."issuedAt" DESC NULLS LAST, r.id
       LIMIT ${take}`);
  }

  applications(term: string, owner: OwnerScope, take: number) {
    return this.rows(Prisma.sql`
      SELECT a.id, c."legalName" AS "customerName", COALESCE(a."applicationReference", r."requestNumber") AS reference,
             COALESCE(m."legalNameAr", i."legalNameAr") AS "insurerAr", COALESCE(m."legalName", i."legalName") AS insurer, a."receivedByInsurerOn" AS "on",
             a."opportunityId" AS "opportunityId"
        FROM "InsuranceApplication" a
        JOIN "Quotation" q ON q.id = a."quotationId"
        JOIN "RFQ" r ON r.id = q."rfqId"
        JOIN "Opportunity" o ON o.id = a."opportunityId"
        JOIN "Customer" c ON c.id = o."customerId"
        JOIN "Insurer" i ON i.id = a."insurerId"
        LEFT JOIN "InsurerMaster" m ON m.id = i."insurerMasterId"
       WHERE ${this.ofOwner(owner)}
         AND (${this.numbered(Prisma.sql`a."applicationReference"`, term)}
              OR ${this.numbered(Prisma.sql`r."requestNumber"`, term)}
              OR ${this.has(Prisma.sql`c."legalName"`, term)})
       ORDER BY (search_fold(a."applicationReference") = search_fold(${term})) DESC NULLS LAST,
                a."createdAt" DESC, a.id
       LIMIT ${take}`);
  }
}
