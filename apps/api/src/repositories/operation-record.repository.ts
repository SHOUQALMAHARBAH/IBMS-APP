import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

const SUBJECT = {
  customer: true,
  insuredPerson: true,
} as const;

/** The records whose papers are the ten privacy forms, each with what its paper asks. */
@Injectable()
export class OperationRecordRepository {
  constructor(private readonly prisma: PrismaService) {}

  request(id: string) {
    return this.prisma.client.dataSubjectRequest.findFirst({
      where: { id },
      include: {
        ...SUBJECT,
        corrections: { orderBy: { correctedAt: 'desc' }, take: 1 },
        outcomes: { orderBy: { recordedAt: 'desc' }, take: 1 },
      },
    });
  }

  consent(id: string) {
    return this.prisma.client.consentRecord.findFirst({
      where: { id },
      include: {
        ...SUBJECT,
        lead: true,
        insurer: { select: INSURER_IDENTITY_SELECT },
        consentTextVersionRow: true,
      },
    });
  }

  incident(id: string) {
    return this.prisma.client.incidentReport.findFirst({
      where: { id },
      include: {
        containmentActions: { orderBy: { takenAt: 'asc' } },
        reportedByUser: {
          select: {
            fullName: true,
            employee: {
              select: {
                fullName: true,
                department: { select: { nameAr: true } },
              },
            },
          },
        },
      },
    });
  }

  vendor(id: string) {
    return this.prisma.client.vendor.findFirst({
      where: { id },
      include: {
        subProcessors: { where: { endedOn: null }, orderBy: { name: 'asc' } },
        dataProcessingAgreements: {
          orderBy: [{ signedAt: 'desc' }, { id: 'desc' }],
          take: 1,
        },
      },
    });
  }

  screening(id: string) {
    return this.prisma.client.dpiaScreening.findFirst({ where: { id } });
  }

  sharing(id: string) {
    return this.prisma.client.dataSharingApproval.findFirst({
      where: { id },
      include: {
        vendor: { select: { name: true, crossBorderTransfer: true } },
      },
    });
  }

  disposal(id: string) {
    return this.prisma.client.disposalBatch.findFirst({
      where: { id },
      include: {
        retentionScheduleItem: { select: { recordCategory: true } },
        certificateOfDestruction: true,
        _count: { select: { items: { where: { cancelledAt: null } } } },
      },
    });
  }
}
