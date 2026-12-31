import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface NewCustomerMessage {
  customerId: string;
  /** The template's own name (`email-templates.ts`). */
  kind: string;
  /** The record it is about: two messages of one kind about one record are the same message. */
  aboutEntityType: string;
  aboutEntityId: string;
  sentByUserId: string;
  sentByNameShown: string;
}

/** MODULE 17 (owner decision 247/3) — a message to a customer, written before it leaves. */
@Injectable()
export class CustomerMessageRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** One whose result was never written, and that nobody was asked about yet. */
  cutOff(kind: string, aboutEntityId: string) {
    return this.prisma.client.customerMessage.findFirst({
      where: { kind, aboutEntityId, state: 'SENDING', answeredAt: null },
      select: { id: true, claimedAt: true, sentByNameShown: true },
    });
  }

  /** «قيد الإرسال». One that was cut off, and that the employee answered for, is closed with it. */
  claim(message: NewCustomerMessage, answeredId: string | null) {
    return this.prisma.client.$transaction(async (tx) => {
      if (answeredId !== null) {
        await tx.customerMessage.update({
          where: { id: answeredId },
          data: { answeredAt: new Date() },
        });
      }
      return tx.customerMessage.create({
        data: message,
        select: { id: true },
      });
    });
  }

  async settle(id: string, state: 'SENT' | 'FAILED'): Promise<void> {
    await this.prisma.client.customerMessage.update({
      where: { id },
      data: { state, settledAt: new Date() },
    });
  }
}
