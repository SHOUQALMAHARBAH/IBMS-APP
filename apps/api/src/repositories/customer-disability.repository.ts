import { Injectable } from '@nestjs/common';
import { Prisma, type CustomerDisability } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { storeUploadedFile } from './document.repository';

export type CustomerDisabilityRow = CustomerDisability & {
  reportDocument: { createdAt: Date } | null;
};

const WITH_REPORT = {
  reportDocument: { select: { createdAt: true } },
} as const;

/** MODULE 3 item 5. Every write is conditional on the row the reader saw, so two people at once
 * leave one answer and one refusal, never a mixture. */
@Injectable()
export class CustomerDisabilityRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(customerId: string): Promise<CustomerDisabilityRow | null> {
    return this.prisma.client.customerDisability.findUnique({
      where: { customerId },
      include: WITH_REPORT,
    });
  }

  /** False when somebody else recorded an answer first. */
  async create(data: {
    id: string;
    customerId: string;
    payloadEnc: string;
    recordedByUserId: string;
  }): Promise<boolean> {
    try {
      await this.prisma.client.customerDisability.create({ data });
      return true;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      )
        return false;
      throw err;
    }
  }

  /** False when the row changed after it was read; nothing is written then. */
  async update(
    row: { id: string; updatedAt: Date },
    data: {
      payloadEnc?: string;
      recordedByUserId?: string;
      reportSeenByUserId?: string | null;
      reportSeenAt?: Date | null;
      reportDocumentId?: null;
    },
  ): Promise<boolean> {
    const { count } = await this.prisma.client.customerDisability.updateMany({
      where: { id: row.id, updatedAt: row.updatedAt },
      data,
    });
    return count === 1;
  }

  /** The encrypted file and the pointer to it, together or not at all. */
  async storeReport(
    row: {
      id: string;
      customerId: string;
      updatedAt: Date;
      reportDocumentId: string | null;
    },
    file: {
      bytes: Buffer;
      encryptionKeyId: string;
      contentType: string;
      fileName: string;
      uploadedByUserId: string;
    },
    clearSeen: boolean,
  ): Promise<string | null> {
    return this.prisma.client
      .$transaction(async (tx) => {
        const document = await storeUploadedFile(tx, {
          category: 'CUSTOMER_MEDICAL_REPORT',
          classification: 'HIGHLY_CONFIDENTIAL',
          ...file,
        });
        const { count } = await tx.customerDisability.updateMany({
          where: { id: row.id, updatedAt: row.updatedAt },
          data: {
            reportDocumentId: document.id,
            ...(clearSeen
              ? { reportSeenByUserId: null, reportSeenAt: null }
              : {}),
          },
        });
        if (count !== 1) throw new ChangedMeanwhile();
        // Owner decision 234/9 — the one it replaced goes seven days from now, and not before.
        if (row.reportDocumentId !== null) {
          await tx.replacedMedicalReport.create({
            data: {
              customerId: row.customerId,
              documentId: row.reportDocumentId,
              replacedByUserId: file.uploadedByUserId,
            },
          });
        }
        return document.id;
      })
      .catch((err: unknown) => {
        if (err instanceof ChangedMeanwhile) return null;
        throw err;
      });
  }
}

class ChangedMeanwhile extends Error {}
