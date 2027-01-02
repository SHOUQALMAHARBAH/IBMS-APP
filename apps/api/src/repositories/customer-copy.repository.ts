import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

const INSURER = { select: INSURER_IDENTITY_SELECT } as const;

/**
 * MODULE 11 ITEM 12 — everything one customer's own copy is made of, read by his id.
 *
 * ⛔ What is NOT read here is a decision and not an oversight: a report about a suspicion, a
 * screening result, warning or match, an alert, the file's risk rating and why, and a person other
 * than the customer. None is read and then dropped, so none can reach the file by mistake;
 * `customer-copy.inventory.spec.ts` reads this source and fails if one is named.
 */
@Injectable()
export class CustomerCopyRepository {
  constructor(private readonly prisma: PrismaService) {}

  async everythingAbout(customerId: string) {
    const c = this.prisma.client;
    const mine = { where: { customerId } } as const;
    const ofHisPolicies = { where: { policy: { customerId } } } as const;
    const [
      customer,
      disability,
      identityFiles,
      publicPositions,
      assessments,
      assets,
      policies,
      heldElsewhere,
      endorsements,
      claims,
      invoices,
      receipts,
      complaints,
      serviceRequests,
      messages,
      contacts,
      consents,
      mandates,
      transfers,
      noticeDeliveries,
      corrections,
      requests,
      papers,
      feedback,
      paymentChannels,
    ] = await Promise.all([
      c.customer.findUniqueOrThrow({
        where: { id: customerId },
        include: { legalForm: { select: { nameAr: true } } },
      }),
      c.customerDisability.findUnique({
        where: { customerId },
        select: { id: true, payloadEnc: true },
      }),
      c.kYCRecord.findMany({
        ...mine,
        select: { createdAt: true, approvedAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      c.customerPepDeclaration.findMany({
        ...mine,
        orderBy: { answeredOn: 'asc' },
      }),
      c.needsAssessment.findMany({
        where: { riskProfile: { customerId } },
        select: {
          createdAt: true,
          questionnaireAnswers: true,
          questionnaireVersion: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      c.asset.findMany({
        where: { riskProfile: { customerId } },
        include: { riskProfile: { select: { siteLabel: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      c.policy.findMany({
        ...mine,
        include: { insurer: INSURER, ...INSURANCE_LINE_NAME_INCLUDE },
        orderBy: { createdAt: 'asc' },
      }),
      c.policyHeldThroughAnotherBroker.findMany({
        ...mine,
        include: {
          insurer: INSURER,
          insuranceLine: { select: { nameAr: true } },
          officeInsuranceLine: { select: { nameAr: true } },
        },
        orderBy: { recordedAt: 'asc' },
      }),
      c.endorsement.findMany({
        ...ofHisPolicies,
        include: { policy: { select: { policyNumber: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      c.claim.findMany({
        ...mine,
        include: {
          policy: { select: { policyNumber: true } },
          companyDecisions: { orderBy: { recordedAt: 'desc' }, take: 1 },
        },
        orderBy: { createdAt: 'asc' },
      }),
      c.invoice.findMany({ ...mine, orderBy: { createdAt: 'asc' } }),
      c.receipt.findMany({
        where: { invoice: { customerId } },
        orderBy: { receivedAt: 'asc' },
      }),
      c.complaint.findMany({ ...mine, orderBy: { createdAt: 'asc' } }),
      c.serviceRequest.findMany({ ...mine, orderBy: { createdAt: 'asc' } }),
      c.communicationLog.findMany({
        ...mine,
        select: {
          sentAt: true,
          direction: true,
          channel: true,
          subject: true,
        },
        orderBy: { sentAt: 'asc' },
      }),
      c.interaction.findMany({
        ...mine,
        select: { occurredAt: true, channel: true },
        orderBy: { occurredAt: 'asc' },
      }),
      c.consentRecord.findMany({
        ...mine,
        include: { insurer: INSURER },
        orderBy: { createdAt: 'asc' },
      }),
      c.mandate.findMany({
        ...mine,
        include: { lines: { select: { nameShown: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      c.dataTransferRecord.findMany({
        ...mine,
        include: { insurer: INSURER },
        orderBy: { sentAt: 'asc' },
      }),
      c.privacyNoticeDelivery.findMany({ ...mine, orderBy: { sentAt: 'asc' } }),
      c.customerIdentifierCorrection.findMany({
        ...mine,
        orderBy: { correctedAt: 'asc' },
      }),
      c.dataSubjectRequest.findMany({
        ...mine,
        orderBy: { receivedAt: 'asc' },
      }),
      c.document.findMany({
        where: {
          category: { in: [...HIS_PAPERS] },
          OR: [
            { customerId },
            { policy: { customerId } },
            { claimDocuments: { some: { claim: { customerId } } } },
          ],
        },
        select: { category: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      c.customerFeedback.findMany({ ...mine, orderBy: { submittedAt: 'asc' } }),
      c.paymentChannel.findMany({ ...mine, orderBy: { createdAt: 'asc' } }),
    ]);
    return {
      customer,
      disability,
      identityFiles,
      publicPositions,
      assessments,
      assets,
      policies,
      heldElsewhere,
      endorsements,
      claims,
      invoices,
      receipts,
      complaints,
      serviceRequests,
      messages,
      contacts,
      consents,
      mandates,
      transfers,
      noticeDeliveries,
      corrections,
      requests,
      papers,
      feedback,
      paymentChannels,
    };
  }
}

/**
 * The kinds of paper his copy names — a list of what is IN, the same for every customer. A paper is
 * named by its kind and its day; its file name was typed by an employee and is not his data.
 */
export const HIS_PAPERS = [
  'APPLICATION_PROPOSAL',
  'RISK_SURVEY',
  'QUOTATION',
  'RECOMMENDATION',
  'CLIENT_APPROVAL',
  'POLICY',
  'ENDORSEMENT',
  'INVOICE',
  'RECEIPT',
  'CLAIM',
  'CLAIM_PAPER',
  'CLAIM_MEDICAL_PAPER',
  'CERTIFICATE_OF_INSURANCE',
  'COVER_NOTE',
  'BROKER_RELATIONSHIP_PAPER',
  'CUSTOMER_MEDICAL_REPORT',
  'SIGNED_MANDATE',
] as const;

export type CustomerCopyData = Awaited<
  ReturnType<CustomerCopyRepository['everythingAbout']>
>;
