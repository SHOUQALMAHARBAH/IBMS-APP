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

  /** What an order of a court stands on today: customers and categories, by their ids. */
  async held(): Promise<ReadonlySet<string>> {
    const holds = await this.prisma.client.legalHold.findMany({
      where: { releasedAt: null },
      select: { customerId: true, retentionScheduleItemId: true },
    });
    return new Set(
      holds
        .flatMap((h) => [h.customerId, h.retentionScheduleItemId])
        .filter((id): id is string => id !== null),
    );
  }
}
