import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

/** Whom a change concerns: every customer whose file is not closed. */
const STILL_A_CUSTOMER = {
  status: { not: 'CLOSED' },
} satisfies Prisma.CustomerWhereInput;

/** MODULE 4 item 15 — who has been told of a new privacy notice, one row per customer. */
@Injectable()
export class PrivacyNoticeDeliveryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The notice in force at each touchpoint, once it has replaced an earlier one. */
  changedNotices() {
    return this.prisma.client.privacyNotice.findMany({
      where: { versionNumber: { gt: 1 } },
      distinct: ['touchpoint'],
      orderBy: [{ touchpoint: 'asc' }, { versionNumber: 'desc' }],
    });
  }

  private notTold(noticeId: string): Prisma.CustomerWhereInput {
    return {
      ...STILL_A_CUSTOMER,
      privacyNoticeDeliveries: { none: { privacyNoticeId: noticeId } },
    };
  }

  async counts(noticeId: string) {
    const told = await this.prisma.client.privacyNoticeDelivery.count({
      where: { privacyNoticeId: noticeId },
    });
    const notTold = await this.prisma.client.customer.count({
      where: this.notTold(noticeId),
    });
    const noEmail = await this.prisma.client.customer.count({
      where: { ...this.notTold(noticeId), contactEmailEnc: null },
    });
    return { told, notTold, noEmail };
  }

  async page(noticeId: string, told: boolean, skip: number, take: number) {
    const where: Prisma.CustomerWhereInput = told
      ? { privacyNoticeDeliveries: { some: { privacyNoticeId: noticeId } } }
      : this.notTold(noticeId);
    const total = await this.prisma.client.customer.count({ where });
    const rows = await this.prisma.client.customer.findMany({
      where,
      select: {
        id: true,
        legalName: true,
        contactEmailEnc: true,
        privacyNoticeDeliveries: {
          where: { privacyNoticeId: noticeId },
          select: { sentAt: true, sentByNameShown: true },
        },
      },
      orderBy: [{ legalName: 'asc' }, { id: 'asc' }],
      skip,
      take,
    });
    return { rows, total };
  }

  /** The next few to tell, walking the customers once so that one bad address never stops the rest. */
  nextToTell(noticeId: string, afterCustomerId: string | null, take: number) {
    return this.prisma.client.customer.findMany({
      where: {
        ...this.notTold(noticeId),
        contactEmailEnc: { not: null },
        ...(afterCustomerId === null ? {} : { id: { gt: afterCustomerId } }),
      },
      select: { id: true, legalName: true, contactEmailEnc: true },
      orderBy: { id: 'asc' },
      take,
    });
  }

  async recordSent(input: {
    privacyNoticeId: string;
    customerId: string;
    sentByUserId: string;
    sentByNameShown: string;
  }): Promise<void> {
    await this.prisma.client.privacyNoticeDelivery.createMany({
      data: [{ ...input, channel: 'EMAIL' }],
      skipDuplicates: true,
    });
  }
}
