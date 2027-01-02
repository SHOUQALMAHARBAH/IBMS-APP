import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

const CUSTOMER = {
  select: {
    customerNumber: true,
    legalName: true,
    blockedOn: true,
    identityErasedAt: true,
  },
} as const;
const PERSON = {
  select: { fullName: true, customer: CUSTOMER },
} as const;
const IN_ORDER = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

/** The rows of the office's registers of data protection, each in the order it was written. */
@Injectable()
export class PrivacyRegisterRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Every consent that was given, withdrawn ones included; a refusal is not one. */
  consents() {
    return this.prisma.client.consentRecord.findMany({
      where: { OR: [{ granted: true }, { withdrawnAt: { not: null } }] },
      include: {
        customer: CUSTOMER,
        insuredPerson: PERSON,
        lead: { select: { fullName: true, identityErasedAt: true } },
        insurer: { select: INSURER_IDENTITY_SELECT },
      },
      orderBy: IN_ORDER,
    });
  }

  requests() {
    return this.prisma.client.dataSubjectRequest.findMany({
      include: { customer: CUSTOMER, insuredPerson: PERSON },
      orderBy: IN_ORDER,
    });
  }

  /** An incident that was found to touch no personal data is not a breach of it. */
  breaches() {
    return this.prisma.client.incidentReport.findMany({
      where: {
        OR: [{ touchesPersonalData: null }, { touchesPersonalData: true }],
      },
      include: { notices: { orderBy: { givenAt: 'asc' } } },
      orderBy: IN_ORDER,
    });
  }

  vendors() {
    return this.prisma.client.vendor.findMany({
      include: {
        dataProcessingAgreements: {
          where: { signedAt: { not: null } },
          select: { expiresAt: true },
        },
        reviews: {
          select: { reviewedOn: true },
          orderBy: { reviewedOn: 'desc' },
          take: 1,
        },
        filledForms: {
          where: { operation: 'THIRD_PARTY', state: 'DRAFT' },
          select: { id: true },
          take: 1,
        },
      },
      orderBy: IN_ORDER,
    });
  }

  disposals() {
    return this.prisma.client.disposalBatch.findMany({
      include: {
        items: {
          where: { cancelledAt: null },
          select: { customerId: true, leadId: true },
        },
        certificateOfDestruction: { select: { issuedAt: true } },
        filledForms: {
          where: { operation: 'DESTRUCTION' },
          select: { serialYear: true, serialNumber: true },
          take: 1,
        },
      },
      orderBy: IN_ORDER,
    });
  }

  /**
   * The batches an order of a court stops today. Whom an order covers is the database's own answer,
   * the one the erasure obeys; an order on the batch's own kind of record stops it as a whole.
   */
  async batchesUnderHold(organizationId: string): Promise<ReadonlySet<string>> {
    const rows = await this.prisma.client.$queryRaw<{ id: string }[]>`
      SELECT b."id" FROM "DisposalBatch" b
       WHERE b."organizationId" = ${organizationId}
         AND b."status" NOT IN ('EXECUTED', 'CLOSED')
         AND (EXISTS (SELECT 1 FROM "LegalHold" h
                       WHERE h."retentionScheduleItemId" = b."retentionScheduleItemId" AND h."releasedAt" IS NULL)
              OR EXISTS (SELECT 1 FROM "DisposalBatchItem" i
                          WHERE i."disposalBatchId" = b."id" AND i."cancelledAt" IS NULL AND i."executedAt" IS NULL
                            AND ((i."customerId" IS NOT NULL AND "customer_is_under_hold"(${organizationId}, i."customerId"))
                                 OR (SELECT s."standing" FROM "lead_erasure_standing"(${organizationId}, i."leadId") s) = 'COURT_HOLD'))
              OR (NOT EXISTS (SELECT 1 FROM "DisposalBatchItem" i WHERE i."disposalBatchId" = b."id" AND i."cancelledAt" IS NULL)
                  AND "holds_that_stop_everyone"(${organizationId}) > 0))`;
    return new Set(rows.map((r) => r.id));
  }
}
