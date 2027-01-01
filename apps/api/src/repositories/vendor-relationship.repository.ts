import { Injectable } from '@nestjs/common';
import type { VendorReviewResult } from '@ibms/db';
import { filePaper } from '../modules/paper/file-paper';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { PrismaService } from '../prisma/prisma.service';

/** A paper of the office's privacy work: an agreement, a vendor's confirmation, his certificate. */
export async function filePrivacyPaper(
  tx: TenantTransactionClient,
  paperId: string,
  userId: string,
): Promise<string> {
  const { id } = await filePaper(tx, {
    paperId,
    uploadedByUserId: userId,
    category: 'PRIVACY_PAPER',
    classification: 'CONFIDENTIAL',
  });
  return id;
}

/** PRIV-SOP-10 — what the office records of a party from its contract to its end. */
@Injectable()
export class VendorRelationshipRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(id: string) {
    return this.prisma.client.vendor.findUnique({
      where: { id },
      include: {
        returnProofDocument: { select: { fileName: true } },
        reviews: { orderBy: [{ reviewedOn: 'desc' }, { recordedAt: 'desc' }] },
        subProcessors: { orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }] },
      },
    });
  }

  /** Medium and high, still in the relationship: whether an agreement in force was signed. */
  mediumAndHigh(today: Date) {
    return this.prisma.client.vendor.findMany({
      where: {
        riskTier: { in: ['medium', 'high'] },
        terminationDataReturnConfirmedAt: null,
      },
      select: {
        id: true,
        dataProcessingAgreements: {
          where: {
            signedAt: { not: null },
            OR: [{ expiresAt: null }, { expiresAt: { gte: today } }],
          },
          select: { id: true },
          take: 1,
        },
      },
    });
  }

  async setContract(id: string, contractStartedOn: Date): Promise<void> {
    await this.prisma.client.vendor.update({
      where: { id },
      data: { contractStartedOn },
    });
  }

  async setDisposalChecks(id: string, disposalChecks: string[]): Promise<void> {
    await this.prisma.client.vendor.update({
      where: { id },
      data: { disposalChecks },
    });
  }

  async addReview(
    vendorId: string,
    review: {
      reviewedOn: Date;
      result: VendorReviewResult;
      refusedUpdatedAgreement: boolean;
      note: string | null;
      recordedByUserId: string;
    },
    nextDueAt: Date,
  ): Promise<string> {
    return this.prisma.client.$transaction(async (tx) => {
      const { id } = await tx.vendorReview.create({
        data: { vendorId, ...review },
      });
      await tx.vendor.update({
        where: { id: vendorId },
        data: { annualReviewDueAt: nextDueAt },
      });
      return id;
    });
  }

  async addSubProcessor(
    vendorId: string,
    input: { name: string; service: string; outsideJordan: boolean },
    recordedByUserId: string,
  ): Promise<string> {
    return this.prisma.client.$transaction(async (tx) => {
      const { id } = await tx.vendorSubProcessor.create({
        data: { vendorId, ...input, recordedByUserId },
      });
      await tx.vendor.update({
        where: { id: vendorId },
        data: { usesSubProcessors: true },
      });
      return id;
    });
  }

  subProcessor(vendorId: string, id: string) {
    return this.prisma.client.vendorSubProcessor.findFirst({
      where: { id, vendorId },
    });
  }

  /** False: somebody answered it first. */
  async approveSubProcessor(
    id: string,
    approvedOn: Date,
    approvedByUserId: string,
  ): Promise<boolean> {
    const { count } = await this.prisma.client.vendorSubProcessor.updateMany({
      where: { id, approvedOn: null, endedOn: null },
      data: { approvedOn, approvedByUserId },
    });
    return count === 1;
  }

  /** Ended before it was ever approved is the office's objection; after it, the end of its work. */
  async endSubProcessor(
    id: string,
    endedOn: Date,
    was: 'WAITING' | 'APPROVED',
  ): Promise<boolean> {
    const { count } = await this.prisma.client.vendorSubProcessor.updateMany({
      where: {
        id,
        endedOn: null,
        approvedOn: was === 'WAITING' ? null : { not: null },
      },
      data: { endedOn },
    });
    return count === 1;
  }

  /** Once: what the vendor confirmed is not replaced. */
  async fileReturnProof(
    vendorId: string,
    paperId: string,
    userId: string,
  ): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Vendor" WHERE "id" = ${vendorId} FOR UPDATE`;
      const waiting = await tx.vendor.count({
        where: {
          id: vendorId,
          returnProofDocumentId: null,
          terminationDataReturnConfirmedAt: { not: null },
        },
      });
      if (waiting === 0) return false;
      await tx.vendor.update({
        where: { id: vendorId },
        data: {
          returnProofDocumentId: await filePrivacyPaper(tx, paperId, userId),
        },
      });
      return true;
    });
  }
}
