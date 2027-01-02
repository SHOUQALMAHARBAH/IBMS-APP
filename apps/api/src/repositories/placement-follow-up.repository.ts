import { type WorkScope, ownedBy } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { storeUploadedFile } from './document.repository';
import {
  INSURER_IDENTITY_SELECT,
  insurerPrintedName,
} from './insurer-identity';

const APPLICATION_INCLUDE = {
  responses: { orderBy: { respondedOn: 'asc' } },
  // Module 19 part 0 item 5 — in the order they were made: the LAST dated one is the date in force.
  corrections: { orderBy: { createdAt: 'asc' } },
  insurer: { select: INSURER_IDENTITY_SELECT },
  quotation: {
    select: {
      id: true,
      rfqId: true,
      rfq: {
        select: {
          requestNumber: true,
          opportunity: {
            select: { customer: { select: { id: true, legalName: true } } },
          },
        },
      },
    },
  },
} as const satisfies Prisma.InsuranceApplicationInclude;

export type ApplicationWithContext = Prisma.InsuranceApplicationGetPayload<{
  include: typeof APPLICATION_INCLUDE;
}>;

const COVER_NOTE_INCLUDE = {
  document: { select: { id: true, fileName: true } },
  quotation: {
    select: {
      id: true,
      insurer: { select: INSURER_IDENTITY_SELECT },
      rfq: {
        select: {
          requestNumber: true,
          opportunityId: true,
          opportunity: {
            select: { customer: { select: { id: true, legalName: true } } },
          },
        },
      },
    },
  },
} as const satisfies Prisma.CoverNoteInclude;

export type CoverNoteWithContext = Prisma.CoverNoteGetPayload<{
  include: typeof COVER_NOTE_INCLUDE;
}>;

/** MODULE 6, PART 3 — the application, the two letters and the cover note. */
@Injectable()
export class PlacementFollowUpRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** What decides «the customer agreed, and to THIS quotation»: three narrow reads in one. */
  async acceptanceFacts(quotationId: string): Promise<{
    quotation: {
      id: string;
      rfqId: string;
      insurerId: string;
      opportunityId: string;
      customerId: string;
      requestNumber: string;
      insurerName: string;
    };
    customerAccepted: boolean;
    /** True when this quotation is of the chain the customer accepted. */
    isTheAcceptedOne: boolean;
  } | null> {
    const quotation = await this.prisma.client.quotation.findUnique({
      where: { id: quotationId },
      select: {
        id: true,
        rfqId: true,
        insurerId: true,
        insurer: { select: INSURER_IDENTITY_SELECT },
        rfq: {
          select: {
            requestNumber: true,
            opportunityId: true,
            opportunity: { select: { customerId: true } },
          },
        },
      },
    });
    if (quotation === null) return null;
    const opportunityId = quotation.rfq.opportunityId;
    const [decision, recommendation] = await Promise.all([
      this.prisma.client.clientDecision.findUnique({
        where: { opportunityId },
        select: { decision: true },
      }),
      this.prisma.client.recommendation.findFirst({
        where: { opportunityId, discardedAt: null },
        select: {
          recommendedQuotation: { select: { rfqId: true, insurerId: true } },
        },
      }),
    ]);
    const customerAccepted = decision?.decision === 'ACCEPT';
    const chosen = recommendation?.recommendedQuotation ?? null;
    return {
      quotation: {
        id: quotation.id,
        rfqId: quotation.rfqId,
        insurerId: quotation.insurerId,
        opportunityId,
        customerId: quotation.rfq.opportunity.customerId,
        requestNumber: quotation.rfq.requestNumber,
        insurerName: insurerPrintedName(quotation.insurer),
      },
      customerAccepted,
      isTheAcceptedOne:
        customerAccepted &&
        chosen !== null &&
        chosen.rfqId === quotation.rfqId &&
        chosen.insurerId === quotation.insurerId,
    };
  }

  createApplication(data: {
    quotationId: string;
    insurerId: string;
    opportunityId: string;
    applicationReference: string | null;
    receivedByInsurerOn: Date;
    recordedByUserId: string;
  }) {
    return this.prisma.client.insuranceApplication.create({ data });
  }

  findApplication(id: string): Promise<ApplicationWithContext | null> {
    return this.prisma.client.insuranceApplication.findUnique({
      where: { id },
      include: APPLICATION_INCLUDE,
    });
  }

  /** `ownerUserId` null ⟶ the whole book; otherwise only that owner's customers. */
  listApplications(filter: {
    opportunityId?: string;
    ownerUserId: WorkScope | null;
  }): Promise<ApplicationWithContext[]> {
    return this.prisma.client.insuranceApplication.findMany({
      where: {
        ...(filter.opportunityId
          ? { opportunityId: filter.opportunityId }
          : {}),
        ...(filter.ownerUserId !== null
          ? {
              quotation: {
                rfq: {
                  opportunity: {
                    customer: ownedBy(filter.ownerUserId),
                  },
                },
              },
            }
          : {}),
      },
      include: APPLICATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
  }

  createResponse(data: {
    applicationId: string;
    kind: 'ACCEPTED' | 'REFUSED';
    respondedOn: Date;
    inWriting: boolean;
    note: string | null;
    recordedByUserId: string;
  }) {
    return this.prisma.client.insuranceApplicationResponse.create({ data });
  }

  /** Applications the sweep has not yet given a notice for, and with nothing from the company. */
  /**
   * 🔴 A correction is a NEW ROW beside the application: the date first typed and the answer
   * first recorded are never rewritten (the database refuses both). `responseId` is unique, so
   * an answer is withdrawn once.
   */
  createCorrection(data: {
    applicationId: string;
    responseId: string | null;
    previousReceivedOn: Date | null;
    correctedReceivedOn: Date | null;
    reason: string;
    correctedByUserId: string;
  }) {
    return this.prisma.client.insuranceApplicationCorrection.create({ data });
  }

  /** Decision 221/2 — the office's own hours before a cover note's end. */
  async coverNoteAlertHours(organizationId: string): Promise<number> {
    const office = await this.prisma.client.organization.findUnique({
      where: { id: organizationId },
      select: { coverNoteAlertHours: true },
    });
    return office?.coverNoteAlertHours ?? 48;
  }

  findApplicationsAwaitingNotice(): Promise<ApplicationWithContext[]> {
    return this.prisma.client.insuranceApplication.findMany({
      where: { deemedAcceptanceNotifiedAt: null },
      include: APPLICATION_INCLUDE,
      take: 1000,
    });
  }

  /** STATUS-CONDITIONAL: stamps once. `count` 0 means another run already did. */
  async stampDeemedNotice(id: string, at: Date): Promise<number> {
    const result = await this.prisma.client.insuranceApplication.updateMany({
      where: { id, deemedAcceptanceNotifiedAt: null },
      data: { deemedAcceptanceNotifiedAt: at },
    });
    return result.count;
  }

  listLetters(quotationIds: readonly string[]) {
    return this.prisma.client.quotationLetter.findMany({
      where: { quotationId: { in: [...quotationIds] } },
      orderBy: { issuedAt: 'asc' },
    });
  }

  findLetter(id: string) {
    return this.prisma.client.quotationLetter.findUnique({
      where: { id },
      include: {
        quotation: {
          select: {
            insurer: { select: INSURER_IDENTITY_SELECT },
            rfq: { select: { requestNumber: true } },
          },
        },
      },
    });
  }

  createLetter(data: {
    quotationId: string;
    kind: 'ACCEPTANCE' | 'APOLOGY';
    bodyText: string;
    issuedByUserId: string;
  }) {
    return this.prisma.client.quotationLetter.create({ data });
  }

  /** The cover note and its stamped file are written together or not at all. */
  createCoverNote(input: {
    quotationId: string;
    coverNoteNumber: string | null;
    issuedAt: Date;
    expiresAt: Date;
    recordedByUserId: string;
    file: { fileName: string; contentType: string; bytes: Buffer };
  }) {
    return this.prisma.client.$transaction(async (tx) => {
      const stored = await storeUploadedFile(tx, {
        category: 'COVER_NOTE',
        ...input.file,
        uploadedByUserId: input.recordedByUserId,
      });
      return tx.coverNote.create({
        data: {
          quotationId: input.quotationId,
          coverNoteNumber: input.coverNoteNumber,
          issuedAt: input.issuedAt,
          expiresAt: input.expiresAt,
          recordedByUserId: input.recordedByUserId,
          documentId: stored.id,
        },
      });
    });
  }

  findCoverNote(id: string): Promise<CoverNoteWithContext | null> {
    return this.prisma.client.coverNote.findUnique({
      where: { id },
      include: COVER_NOTE_INCLUDE,
    });
  }

  listCoverNotes(filter: {
    opportunityId?: string;
    ownerUserId: WorkScope | null;
  }): Promise<CoverNoteWithContext[]> {
    return this.prisma.client.coverNote.findMany({
      where: {
        quotation: {
          rfq: {
            ...(filter.opportunityId
              ? { opportunityId: filter.opportunityId }
              : {}),
            ...(filter.ownerUserId !== null
              ? {
                  opportunity: {
                    customer: ownedBy(filter.ownerUserId),
                  },
                }
              : {}),
          },
        },
      },
      include: COVER_NOTE_INCLUDE,
      orderBy: { expiresAt: 'asc' },
      take: 500,
    });
  }
}
