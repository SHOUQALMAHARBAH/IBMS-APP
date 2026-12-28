import { Injectable } from '@nestjs/common';
import type { Prisma, PrivacyNoticeChannel } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

/** Whom a change concerns: every customer whose file is not closed. */
const STILL_A_CUSTOMER = {
  status: { not: 'CLOSED' },
} satisfies Prisma.CustomerWhereInput;

/** A claim older than this belongs to a request that died: nobody knows whether its message left. */
export const DELIVERY_CLAIM_LIVES_MS = 10 * 60_000;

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
      privacyNoticeDeliveries: {
        none: { privacyNoticeId: noticeId, state: 'TOLD' },
      },
    };
  }

  async counts(noticeId: string) {
    const told = await this.prisma.client.privacyNoticeDelivery.count({
      where: { privacyNoticeId: noticeId, state: 'TOLD' },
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
      ? {
          privacyNoticeDeliveries: {
            some: { privacyNoticeId: noticeId, state: 'TOLD' },
          },
        }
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
          select: {
            state: true,
            claimedAt: true,
            channel: true,
            sentAt: true,
            sentByNameShown: true,
          },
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
        ...STILL_A_CUSTOMER,
        // ⛔ A claim that was never answered is left out: nobody knows whether that message left, and
        // a second one would tell him twice. The list says so, and he is told another way.
        privacyNoticeDeliveries: {
          none: {
            privacyNoticeId: noticeId,
            state: { in: ['TOLD', 'SENDING'] },
          },
        },
        contactEmailEnc: { not: null },
        ...(afterCustomerId === null ? {} : { id: { gt: afterCustomerId } }),
      },
      select: { id: true, legalName: true, contactEmailEnc: true },
      orderBy: { id: 'asc' },
      take,
    });
  }

  /**
   * Takes this customer for one message, BEFORE anything is sent. False when somebody else holds him
   * or he was told: two employees pressing together are two of these, and the database lets one in.
   */
  async claim(input: {
    privacyNoticeId: string;
    customerId: string;
    sentByUserId: string;
    sentByNameShown: string;
  }): Promise<boolean> {
    const { count } = await this.prisma.client.privacyNoticeDelivery.createMany(
      {
        data: [{ ...input, channel: 'EMAIL', state: 'SENDING' }],
        skipDuplicates: true,
      },
    );
    if (count === 1) return true;
    const again = await this.prisma.client.privacyNoticeDelivery.updateMany({
      where: {
        privacyNoticeId: input.privacyNoticeId,
        customerId: input.customerId,
        state: 'FAILED',
      },
      data: {
        state: 'SENDING',
        claimedAt: new Date(),
        sentByUserId: input.sentByUserId,
        sentByNameShown: input.sentByNameShown,
      },
    });
    return again.count === 1;
  }

  /** What became of a claimed message. */
  async settle(
    privacyNoticeId: string,
    customerId: string,
    state: 'TOLD' | 'FAILED',
  ): Promise<void> {
    await this.prisma.client.privacyNoticeDelivery.updateMany({
      where: { privacyNoticeId, customerId, state: 'SENDING' },
      data: { state, sentAt: state === 'TOLD' ? new Date() : null },
    });
  }

  /** He was told another way. False when he had been told already, or is being told right now. */
  async recordTold(input: {
    privacyNoticeId: string;
    customerId: string;
    channel: PrivacyNoticeChannel;
    toldAt: Date;
    sentByUserId: string;
    sentByNameShown: string;
  }): Promise<boolean> {
    const { toldAt, ...row } = input;
    const told = { ...row, state: 'TOLD', sentAt: toldAt } as const;
    return this.prisma.client.$transaction(async (tx) => {
      const { count } = await tx.privacyNoticeDelivery.updateMany({
        where: {
          privacyNoticeId: input.privacyNoticeId,
          customerId: input.customerId,
          OR: [
            { state: 'FAILED' },
            {
              state: 'SENDING',
              claimedAt: { lt: new Date(Date.now() - DELIVERY_CLAIM_LIVES_MS) },
            },
          ],
        },
        data: told,
      });
      if (count === 1) return true;
      const created = await tx.privacyNoticeDelivery.createMany({
        data: [told],
        skipDuplicates: true,
      });
      return created.count === 1;
    });
  }

  findCustomer(customerId: string) {
    return this.prisma.client.customer.findFirst({
      where: { id: customerId, ...STILL_A_CUSTOMER },
      select: { id: true },
    });
  }
}
