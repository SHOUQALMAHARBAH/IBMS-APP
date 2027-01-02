import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { NineRecordPart } from '../modules/record-life/nine-records.config';

export interface PartCount {
  part: NineRecordPart;
  total: number;
  life: number;
  general: number;
  /** Rows whose insurance type nothing in the system says. */
  unsorted: number;
}

export interface NineRecordRow {
  part: NineRecordPart;
  id: string;
  reference: string | null;
  recordedOn: Date | null;
  /** Null once his identity is erased, and while his file is blocked. */
  customerName: string | null;
  customerNumber: number | null;
  customerErased: boolean;
  customerBlocked: boolean;
  insurerNameAr: string | null;
  insurerNameEn: string | null;
  life: boolean;
  general: boolean;
}

export interface KeptContractRow {
  cause: 'EXTENSION' | 'COURT_HOLD';
  causeId: string;
  policyId: string | null;
  policyNumber: string | null;
  customerNumber: number;
  customerName: string | null;
  customerErased: boolean;
  policyEndedOn: Date | null;
  basis: string | null;
  reason: string;
  keptUntil: Date | null;
  byUserId: string | null;
  decidedAt: Date;
}

export interface OwnerlessDocumentRow {
  id: string;
  fileName: string;
  category: string;
  uploadedByUserId: string;
  createdAt: Date;
}

/** How many records of one kind have no clock yet, are inside their years, or are past them. */
export interface AmlKindCount {
  kind: 'DUE_DILIGENCE' | 'OPERATIONS' | 'TRAINING';
  noClock: number;
  keeping: number;
  past: number;
}

const DAY = Prisma.sql`::date`;

/**
 * One line per record of art. 17/أ, each saying whether it is about life insurance, about general
 * insurance, about both or about neither. The count and the list read this one query, so a number on
 * the screen and the rows it opens cannot disagree.
 *
 * The type of a record is the type of the policy it hangs on. An agreement is with a company, so it
 * takes the lines that company offers; a customer and a letter to him take the lines of his policies.
 */
const RECORDS = Prisma.sql`
  pol AS (
    SELECT p."id", p."customerId", p."insurerId", p."policyNumber", p."createdAt",
           COALESCE(l."category", ol."category")::text AS cat
      FROM "Policy" p
      LEFT JOIN "InsuranceLine" l ON l."id" = p."insuranceLineId"
      LEFT JOIN "OfficeInsuranceLine" ol ON ol."id" = p."officeInsuranceLineId"
     WHERE p."discardedAt" IS NULL
  ), cust AS (
    SELECT "customerId", COALESCE(bool_or(cat = 'LIFE'), false) AS life,
           COALESCE(bool_or(cat = 'GENERAL'), false) AS general
      FROM pol GROUP BY "customerId"
  ), offers AS (
    SELECT o."insurerId",
           COALESCE(bool_or(COALESCE(l."category", ol."category")::text = 'LIFE'), false) AS life,
           COALESCE(bool_or(COALESCE(l."category", ol."category")::text = 'GENERAL'), false) AS general
      FROM "InsurerOfferedLine" o
      LEFT JOIN "InsuranceLine" l ON l."id" = o."insuranceLineId"
      LEFT JOIN "OfficeInsuranceLine" ol ON ol."id" = o."officeInsuranceLineId"
     GROUP BY o."insurerId"
  ), mline AS (
    SELECT m."mandateId",
           COALESCE(bool_or(COALESCE(l."category", ol."category")::text = 'LIFE'), false) AS life,
           COALESCE(bool_or(COALESCE(l."category", ol."category")::text = 'GENERAL'), false) AS general
      FROM "MandateLine" m
      LEFT JOIN "InsuranceLine" l ON l."id" = m."insuranceLineId"
      LEFT JOIN "OfficeInsuranceLine" ol ON ol."id" = m."officeInsuranceLineId"
     GROUP BY m."mandateId"
  ), recs AS (
    SELECT 'AGREEMENT' AS part, a."id", a."agreementReference" AS reference,
           COALESCE(a."startsOn", a."createdAt")${DAY} AS on_day, NULL::text AS customer_id,
           a."insurerId" AS insurer_id, COALESCE(o.life, false) AS life, COALESCE(o.general, false) AS general
      FROM "InsurerAgreement" a LEFT JOIN offers o ON o."insurerId" = a."insurerId"
    UNION ALL
    SELECT 'CUSTOMER', c."id", NULL, c."createdAt"${DAY}, c."id", NULL,
           COALESCE(k.life, false), COALESCE(k.general, false)
      FROM "Customer" c LEFT JOIN cust k ON k."customerId" = c."id"
    UNION ALL
    SELECT 'MANDATE', m."id", NULL, m."startsOn"${DAY}, m."customerId", NULL,
           COALESCE(x.life, false), COALESCE(x.general, false)
      FROM "Mandate" m LEFT JOIN mline x ON x."mandateId" = m."id"
    UNION ALL
    SELECT 'CONTACT_NOTE', i."id", NULL, i."occurredAt"${DAY}, i."customerId", NULL,
           COALESCE(k.life, false), COALESCE(k.general, false)
      FROM "Interaction" i LEFT JOIN cust k ON k."customerId" = i."customerId"
    UNION ALL
    SELECT 'MESSAGE', g."id", NULL, g."createdAt"${DAY}, g."customerId", NULL,
           COALESCE(k.life, false), COALESCE(k.general, false)
      FROM "CommunicationLog" g LEFT JOIN cust k ON k."customerId" = g."customerId"
    UNION ALL
    SELECT 'APPLICATION', a."id", a."applicationReference", a."receivedByInsurerOn", op."customerId", a."insurerId",
           COALESCE(COALESCE(l."category", ol."category")::text = 'LIFE', false),
           COALESCE(COALESCE(l."category", ol."category")::text = 'GENERAL', false)
      FROM "InsuranceApplication" a
      JOIN "Quotation" q ON q."id" = a."quotationId"
      JOIN "RFQ" r ON r."id" = q."rfqId"
      JOIN "Opportunity" op ON op."id" = r."opportunityId"
      LEFT JOIN "InsuranceLine" l ON l."id" = r."insuranceLineId"
      LEFT JOIN "OfficeInsuranceLine" ol ON ol."id" = r."officeInsuranceLineId"
    UNION ALL
    SELECT 'RECEIVED_DOCUMENT', d."id", d."fileName", d."createdAt"${DAY}, COALESCE(d."customerId", p."customerId"), NULL,
           CASE WHEN d."policyId" IS NOT NULL THEN COALESCE(p.cat = 'LIFE', false) ELSE COALESCE(k.life, false) END,
           CASE WHEN d."policyId" IS NOT NULL THEN COALESCE(p.cat = 'GENERAL', false) ELSE COALESCE(k.general, false) END
      FROM "Document" d LEFT JOIN pol p ON p."id" = d."policyId" LEFT JOIN cust k ON k."customerId" = d."customerId"
     WHERE d."category" IN ('APPLICATION_PROPOSAL', 'RISK_SURVEY', 'CLIENT_APPROVAL')
       AND (d."customerId" IS NOT NULL OR d."policyId" IS NOT NULL)
    UNION ALL
    SELECT 'POLICY', p."id", p."policyNumber", p."createdAt"${DAY}, p."customerId", p."insurerId",
           COALESCE(p.cat = 'LIFE', false), COALESCE(p.cat = 'GENERAL', false) FROM pol p
    UNION ALL
    SELECT 'ENDORSEMENT', e."id", p."policyNumber", COALESCE(e."effectiveFrom", e."createdAt")${DAY}, p."customerId", p."insurerId",
           COALESCE(p.cat = 'LIFE', false), COALESCE(p.cat = 'GENERAL', false)
      FROM "Endorsement" e JOIN pol p ON p."id" = e."policyId" WHERE e."discardedAt" IS NULL
    UNION ALL
    SELECT 'CERTIFICATE', d."id", p."policyNumber", d."createdAt"${DAY}, p."customerId", p."insurerId",
           COALESCE(p.cat = 'LIFE', false), COALESCE(p.cat = 'GENERAL', false)
      FROM "Document" d JOIN pol p ON p."id" = d."policyId" WHERE d."category" = 'CERTIFICATE_OF_INSURANCE'
    UNION ALL
    SELECT 'INVOICE', i."id",
           COALESCE(i."numberYear" || '/' || i."numberInSeries", ob."oldReference", p."policyNumber"), i."createdAt"${DAY}, i."customerId", p."insurerId",
           COALESCE(p.cat = 'LIFE', false), COALESCE(p.cat = 'GENERAL', false)
      FROM "Invoice" i LEFT JOIN pol p ON p."id" = i."policyId"
      LEFT JOIN "OpeningBalance" ob ON ob."invoiceId" = i."id"
    UNION ALL
    SELECT 'RECEIPT', r."id", r."reference", r."receivedAt"${DAY}, i."customerId", p."insurerId",
           COALESCE(p.cat = 'LIFE', false), COALESCE(p.cat = 'GENERAL', false)
      FROM "Receipt" r JOIN "Invoice" i ON i."id" = r."invoiceId" LEFT JOIN pol p ON p."id" = i."policyId"
     WHERE r."cancelsReceiptId" IS NULL
    UNION ALL
    SELECT 'REMITTANCE', m."id", COALESCE(r."reference", v."reference"), m."remittedAt"${DAY}, i."customerId", m."insurerId",
           COALESCE(p.cat = 'LIFE', false), COALESCE(p.cat = 'GENERAL', false)
      FROM "Remittance" m JOIN "InvoiceInstalment" n ON n."id" = m."instalmentId"
      JOIN "Invoice" i ON i."id" = n."invoiceId"
      -- One the office paid out of its own money has no receipt behind it, and its paper's reference.
      LEFT JOIN "Receipt" r ON r."id" = m."receiptId" LEFT JOIN "Voucher" v ON v."id" = m."voucherId" LEFT JOIN pol p ON p."id" = i."policyId"
    UNION ALL
    SELECT 'COMMISSION', c."id", c."year" || '/' || c."number", c."occurredOn", p."customerId", c."insurerId",
           c."series"::text = 'LIFE', c."series"::text = 'GENERAL'
      FROM "CommissionMovement" c JOIN pol p ON p."id" = c."policyId"
    UNION ALL
    SELECT 'REFUND', f."id", p."policyNumber", f."createdAt"${DAY}, p."customerId", p."insurerId",
           COALESCE(p.cat = 'LIFE', false), COALESCE(p.cat = 'GENERAL', false)
      FROM "Refund" f JOIN "Endorsement" e ON e."id" = f."endorsementId" JOIN pol p ON p."id" = e."policyId"
    UNION ALL
    SELECT 'VOUCHER', v."id", v."year" || '/' || v."number", v."occurredOn", v."customerId", v."insurerId",
           v."series"::text = 'LIFE', v."series"::text = 'GENERAL'
      FROM "Voucher" v
    UNION ALL
    SELECT 'BANK_STATEMENT', s."id", d."fileName", s."periodTo", NULL, NULL,
           a."serves"::text IN ('LIFE', 'BOTH'), a."serves"::text IN ('GENERAL', 'BOTH')
      FROM "TrustAccountStatement" s JOIN "TrustAccount" a ON a."id" = s."trustAccountId"
      JOIN "Document" d ON d."id" = s."documentId"
    UNION ALL
    SELECT 'COMPLAINT', c."id",
           CASE WHEN c."serialNumber" IS NULL THEN NULL ELSE c."serialYear" || '/' || c."serialNumber" END,
           c."createdAt"${DAY}, c."customerId", NULL,
           COALESCE(COALESCE(p.cat, cp.cat) = 'LIFE', false), COALESCE(COALESCE(p.cat, cp.cat) = 'GENERAL', false)
      FROM "Complaint" c LEFT JOIN pol p ON p."id" = c."policyId"
      LEFT JOIN "Claim" cl ON cl."id" = c."claimId" LEFT JOIN pol cp ON cp."id" = cl."policyId"
  )`;

@Injectable()
export class OfficeRecordsRepository {
  constructor(private readonly prisma: PrismaService) {}

  countParts(): Promise<PartCount[]> {
    return this.prisma.client.$queryRaw<PartCount[]>`
      WITH ${RECORDS}
      SELECT part, count(*)::int AS total,
             count(*) FILTER (WHERE life)::int AS life,
             count(*) FILTER (WHERE general)::int AS general,
             count(*) FILTER (WHERE NOT life AND NOT general)::int AS unsorted
        FROM recs GROUP BY part`;
  }

  async listPart(input: {
    part: NineRecordPart;
    type: 'LIFE' | 'GENERAL' | 'UNSORTED' | null;
    take: number;
    skip: number;
  }): Promise<{ items: NineRecordRow[]; total: number }> {
    const ofType =
      input.type === 'LIFE'
        ? Prisma.sql`AND r.life`
        : input.type === 'GENERAL'
          ? Prisma.sql`AND r.general`
          : input.type === 'UNSORTED'
            ? Prisma.sql`AND NOT r.life AND NOT r.general`
            : Prisma.empty;
    const rows = await this.prisma.client.$queryRaw<
      (NineRecordRow & { whole: number })[]
    >`
      WITH ${RECORDS}
      SELECT r.part, r."id", r.reference, r.on_day AS "recordedOn",
             CASE WHEN c."blockedOn" IS NULL AND c."identityErasedAt" IS NULL THEN c."legalName" END AS "customerName",
             c."customerNumber", c."identityErasedAt" IS NOT NULL AS "customerErased",
             c."blockedOn" IS NOT NULL AS "customerBlocked",
             COALESCE(i."legalNameAr", im."legalNameAr") AS "insurerNameAr",
             COALESCE(i."legalName", im."legalName") AS "insurerNameEn",
             r.life, r.general, (count(*) OVER ())::int AS whole
        FROM recs r
        LEFT JOIN "Customer" c ON c."id" = r.customer_id
        LEFT JOIN "Insurer" i ON i."id" = r.insurer_id
        LEFT JOIN "InsurerMaster" im ON im."id" = i."insurerMasterId"
       WHERE r.part = ${input.part} ${ofType}
       ORDER BY r.on_day DESC NULLS LAST, r."id"
       LIMIT ${input.take} OFFSET ${input.skip}`;
    return {
      items: rows.map(({ whole, ...row }) => {
        void whole;
        return row;
      }),
      total: rows[0]?.whole ?? 0,
    };
  }

  /**
   * The contracts that stay after the period the office set: an extension of the customer's file still
   * running, or a court hold on him not released. One line per contract, because an auditor asks about
   * a contract. A customer with no contract still has a line, or his file would be kept in silence.
   */
  keptLonger(): Promise<KeptContractRow[]> {
    return this.prisma.client.$queryRaw<KeptContractRow[]>`
      WITH kept AS (
        SELECT 'EXTENSION' AS cause, x."id" AS "causeId", x."recordId" AS customer_id,
               x."basis"::text AS basis, x."note" AS reason, x."extendedUntil" AS "keptUntil",
               x."extendedByUserId" AS "byUserId", x."extendedAt" AS "decidedAt"
          FROM "RetentionExtension" x
          LEFT JOIN "ConsentRecord" cr ON cr."id" = x."consentRecordId"
         WHERE lower(replace(replace(x."recordCategory", ' ', ''), '_', '')) = 'customerfile'
           AND x."extendedUntil" > now()
           -- An extension that stood on his consent ends the day he takes the consent back.
           AND (x."basis" <> 'CUSTOMER_EXPLICIT_CONSENT' OR (cr."granted" AND cr."withdrawnAt" IS NULL))
        UNION ALL
        SELECT 'COURT_HOLD', h."id", COALESCE(h."customerId", ip."customerId"), NULL, h."reason", NULL, NULL, h."placedAt"
          FROM "LegalHold" h LEFT JOIN "InsuredPerson" ip ON ip."id" = h."insuredPersonId"
         WHERE h."releasedAt" IS NULL AND COALESCE(h."customerId", ip."customerId") IS NOT NULL
      )
      SELECT k.cause, k."causeId", p."id" AS "policyId", p."policyNumber", c."customerNumber",
             CASE WHEN c."blockedOn" IS NULL AND c."identityErasedAt" IS NULL THEN c."legalName" END AS "customerName",
             c."identityErasedAt" IS NOT NULL AS "customerErased",
             p."expiryDate" AS "policyEndedOn", k.basis, k.reason, k."keptUntil", k."byUserId", k."decidedAt"
        FROM kept k
        JOIN "Customer" c ON c."id" = k.customer_id
        LEFT JOIN "Policy" p ON p."customerId" = c."id" AND p."discardedAt" IS NULL
       ORDER BY k."decidedAt" DESC, c."customerNumber", p."expiryDate" DESC NULLS LAST, p."id"`;
  }

  documentsWithoutAnOwner(
    organizationId: string,
  ): Promise<OwnerlessDocumentRow[]> {
    return this.prisma.client.$queryRaw<OwnerlessDocumentRow[]>`
      SELECT d."id", d."fileName", d."category"::text AS category, d."uploadedByUserId", d."createdAt"
        FROM "documents_without_an_owner"(${organizationId}) o
        JOIN "Document" d ON d."id" = o."documentId"
       ORDER BY d."createdAt", d."id"`;
  }

  async periods(categories: readonly string[]) {
    return this.prisma.client.retentionScheduleItem.findMany({
      where: { recordCategory: { in: [...categories] } },
      select: {
        recordCategory: true,
        retentionPeriodMonths: true,
        confirmedByLegalCounselAt: true,
      },
    });
  }

  /**
   * MODULE 11 item 3 — each record of art. 17 of the anti-money-laundering instructions against its own
   * start: due diligence and operations from the end of the relationship or of the last policy, training
   * from the end of the programme. No end recorded means no clock.
   */
  async countAmlKinds(
    organizationId: string,
    months: { dueDiligence: number; operations: number; training: number },
  ): Promise<AmlKindCount[]> {
    return this.prisma.client.$queryRaw<AmlKindCount[]>`
      WITH ended AS (
        SELECT "customerId", "endedOn" FROM "customer_relationship"(${organizationId})
      ), starts AS (
        SELECT 'DUE_DILIGENCE' AS kind, e."endedOn" AS starts, ${months.dueDiligence}::int AS months
          FROM "KYCRecord" k JOIN ended e ON e."customerId" = k."customerId"
        UNION ALL
        SELECT 'OPERATIONS', e."endedOn", ${months.operations}::int
          FROM "Policy" p JOIN ended e ON e."customerId" = p."customerId" WHERE p."discardedAt" IS NULL
        UNION ALL
        SELECT 'TRAINING', COALESCE(c."endsOn", c."completedAt"::date), ${months.training}::int
          FROM "TrainingCourse" c WHERE c."kind" = 'AML' AND c."withdrawnAt" IS NULL
      )
      SELECT kind,
             count(*) FILTER (WHERE starts IS NULL OR starts > "today_in_jordan"())::int AS "noClock",
             count(*) FILTER (WHERE starts <= "today_in_jordan"()
               AND starts + make_interval(months => months) > "today_in_jordan"())::int AS "keeping",
             count(*) FILTER (WHERE starts + make_interval(months => months) <= "today_in_jordan"())::int AS "past"
        FROM starts GROUP BY kind`;
  }

  listBackupRequests() {
    return this.prisma.client.backupDeletionRequest.findMany({
      orderBy: { requestedAt: 'desc' },
      include: { combinedDutyAct: true },
    });
  }

  findBackupRequest(id: string) {
    return this.prisma.client.backupDeletionRequest.findUnique({
      where: { id },
    });
  }

  createBackupRequest(input: {
    backupReference: string;
    backupTakenOn: Date;
    reason: string;
    requestedByUserId: string;
  }) {
    return this.prisma.client.backupDeletionRequest.create({ data: input });
  }

  /** Conditional on the request still being open, so two answers cannot both be written. */
  async decideBackupRequest(
    id: string,
    data: {
      decision: 'APPROVED' | 'REFUSED';
      decisionReason: string | null;
      decidedByUserId: string;
      combinedDutyActId: string | null;
    },
  ): Promise<boolean> {
    const { count } = await this.prisma.client.backupDeletionRequest.updateMany(
      {
        where: { id, decision: null },
        data: { ...data, decidedAt: new Date() },
      },
    );
    return count === 1;
  }
}
