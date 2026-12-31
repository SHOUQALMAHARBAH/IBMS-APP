import { Injectable } from '@nestjs/common';
import type { InsurerAgreement } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { storeUploadedFile } from './document.repository';

/** The terms of one row — everything an office records, and nothing the chain itself sets. */
export interface InsurerAgreementTerms {
  agreementReference: string | null;
  startsOn: Date | null;
  endsOn: Date | null;
  signedFileRef: string | null;
  premiumCollectionBy: InsurerAgreement['premiumCollectionBy'];
  remittanceDays: number | null;
  remittanceBasis: InsurerAgreement['remittanceBasis'];
  maxClientCreditDays: number | null;
  quoteResponseDays: number | null;
  claimResponseDays: number | null;
  commissionPaymentDays: number | null;
  commissionSettlementCycle: InsurerAgreement['commissionSettlementCycle'];
  commissionEarning: InsurerAgreement['commissionEarning'];
}

/**
 * MODULE 5 PART 1 — the office's agreement with one insurer, as a chain of dated rows.
 *
 * Tenant-scoped by `tenantScopeExtension` (the model carries `organizationId`), so no method here
 * takes an office id — a method that accepted one could be asked for another office's terms.
 *
 * ⛔ THERE IS NO `update` AND NO `delete` ON THIS REPOSITORY, by design and backed by the database
 * (`InsurerAgreement_no_rewrite`). The only write is `recordVersion`, which closes the row in
 * force and inserts its successor in one transaction.
 */
/** The signed copy's NAME and size travel with a row; its bytes only with the download. */
const SIGNED_COPY_INCLUDE = {
  signedCopyDocument: {
    select: { fileName: true, content: { select: { byteSize: true } } },
  },
} as const;
export type InsurerAgreementWithCopy = InsurerAgreement & {
  signedCopyDocument: {
    fileName: string;
    content: { byteSize: number } | null;
  } | null;
};

@Injectable()
export class InsurerAgreementRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The row in force, or null when the office has recorded no agreement with this company. */
  findInForce(insurerId: string): Promise<InsurerAgreement | null> {
    return this.prisma.client.insurerAgreement.findFirst({
      where: { insurerId, effectiveTo: null },
    });
  }

  /** Every row for this insurer, newest first — the row in force is the first when there is one. */
  listChain(insurerId: string): Promise<InsurerAgreementWithCopy[]> {
    return this.prisma.client.insurerAgreement.findMany({
      where: { insurerId },
      orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }],
      include: SIGNED_COPY_INCLUDE,
    });
  }

  /** One row of one insurer's chain — the insurer is part of the key on purpose. */
  findRow(insurerId: string, rowId: string): Promise<InsurerAgreement | null> {
    return this.prisma.client.insurerAgreement.findFirst({
      where: { id: rowId, insurerId },
    });
  }

  /** The insurers whose agreement in force is «موقوفة» — ids only, for the list's mark. */
  async suspendedInsurerIds(): Promise<string[]> {
    const rows = await this.prisma.client.insurerAgreement.findMany({
      where: { effectiveTo: null, suspended: true },
      select: { insurerId: true },
    });
    return rows.map((row) => row.insurerId);
  }

  /**
   * Close the row in force (if any) AT `at` and insert the new one FROM `at`, in one transaction.
   *
   * The same instant on both sides is the point: the chain has no gap in which the office had
   * «no agreement», and no overlap in which it had two. Two concurrent saves cannot both win —
   * the partial unique index `InsurerAgreement_one_in_force_per_insurer` makes the second insert
   * fail with P2002, which the service turns into a 409.
   */
  recordVersion(input: {
    insurerId: string;
    terms: InsurerAgreementTerms;
    changeNote: string | null;
    /** Owner decision 217 — whether the agreement is «موقوفة» from this row on, and the reason. */
    suspended: boolean;
    suspensionNote: string | null;
    /** Owner decision 215 item 6 — the signed copy this row points at: one carried forward… */
    signedCopyDocumentId: string | null;
    /** …or a NEW file, stored in this same transaction and pointed at instead. */
    signedCopyFile?: { fileName: string; contentType: string; bytes: Buffer };
    createdByUserId: string;
    at: Date;
  }): Promise<InsurerAgreement> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.insurerAgreement.updateMany({
        where: { insurerId: input.insurerId, effectiveTo: null },
        data: { effectiveTo: input.at },
      });
      const stored =
        input.signedCopyFile === undefined
          ? null
          : await storeUploadedFile(tx, {
              category: 'INSURER_AGREEMENT_SIGNED_COPY',
              ...input.signedCopyFile,
              uploadedByUserId: input.createdByUserId,
            });
      return tx.insurerAgreement.create({
        data: {
          insurerId: input.insurerId,
          ...input.terms,
          changeNote: input.changeNote,
          suspended: input.suspended,
          suspensionNote: input.suspensionNote,
          signedCopyDocumentId: stored?.id ?? input.signedCopyDocumentId,
          createdByUserId: input.createdByUserId,
          effectiveFrom: input.at,
        },
      });
    });
  }
}
