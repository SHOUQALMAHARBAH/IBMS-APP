import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const LINE_NAMES = {
  insuranceLine: {
    select: { id: true, code: true, nameEn: true, nameAr: true },
  },
  officeInsuranceLine: { select: { id: true, nameEn: true, nameAr: true } },
} as const;

/**
 * MODULE 6, PART 0 ITEMS (e) AND (f) — two dated chains: an insurer's product reference number
 * per line of insurance (owner decision 219), and the office's own split of its paid-up capital
 * (field 45 of the v5 field report). In both, a change CLOSES the row in force and writes a new
 * one in the same transaction, so the earlier value keeps its dates.
 */
@Injectable()
export class Module6SmallItemsRepository {
  constructor(private readonly prisma: PrismaService) {}

  offeredLinesOf(insurerId: string) {
    return this.prisma.client.insurerOfferedLine.findMany({
      where: { insurerId },
      include: LINE_NAMES,
      orderBy: { createdAt: 'asc' },
    });
  }

  productReferencesOf(insurerId: string) {
    return this.prisma.client.insurerProductReference.findMany({
      where: { insurerId },
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  setProductReference(input: {
    insurerId: string;
    insurerOfferedLineId: string;
    referenceNumber: string | null;
    recordedByUserId: string;
    at: Date;
  }) {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.insurerProductReference.updateMany({
        where: {
          insurerOfferedLineId: input.insurerOfferedLineId,
          effectiveTo: null,
        },
        data: { effectiveTo: input.at },
      });
      return tx.insurerProductReference.create({
        data: {
          insurerId: input.insurerId,
          insurerOfferedLineId: input.insurerOfferedLineId,
          referenceNumber: input.referenceNumber,
          recordedByUserId: input.recordedByUserId,
          effectiveFrom: input.at,
        },
      });
    });
  }

  async paidUpCapital(organizationId: string): Promise<Prisma.Decimal | null> {
    const office = await this.prisma.client.organization.findUnique({
      where: { id: organizationId },
      select: { paidUpCapital: true },
    });
    return office?.paidUpCapital ?? null;
  }

  capitalSplits() {
    return this.prisma.client.organizationCapitalSplit.findMany({
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  setCapitalSplit(input: {
    generalAmount: Prisma.Decimal;
    lifeAmount: Prisma.Decimal;
    recordedByUserId: string;
    at: Date;
  }) {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.organizationCapitalSplit.updateMany({
        where: { effectiveTo: null },
        data: { effectiveTo: input.at },
      });
      return tx.organizationCapitalSplit.create({
        data: {
          generalAmount: input.generalAmount,
          lifeAmount: input.lifeAmount,
          recordedByUserId: input.recordedByUserId,
          effectiveFrom: input.at,
        },
      });
    });
  }

  async setQuotationValidityDays(
    organizationId: string,
    days: number | null,
  ): Promise<number | null> {
    const office = await this.prisma.client.organization.update({
      where: { id: organizationId },
      data: { quotationValidityDays: days },
      select: { quotationValidityDays: true },
    });
    return office.quotationValidityDays;
  }

  /** Owner decision 221 ruling 1 — the office turns its commission on, or off again. */
  async setShowCommissionOnCustomerPaper(
    organizationId: string,
    show: boolean,
  ): Promise<boolean> {
    const office = await this.prisma.client.organization.update({
      where: { id: organizationId },
      data: { showCommissionOnCustomerPaper: show },
      select: { showCommissionOnCustomerPaper: true },
    });
    return office.showCommissionOnCustomerPaper;
  }

  /** Owner decision 221 ruling 2 — the office's own hours before a cover note's end. */
  async setCoverNoteAlertHours(
    organizationId: string,
    hours: number,
  ): Promise<number> {
    const office = await this.prisma.client.organization.update({
      where: { id: organizationId },
      data: { coverNoteAlertHours: hours },
      select: { coverNoteAlertHours: true },
    });
    return office.coverNoteAlertHours;
  }
}
