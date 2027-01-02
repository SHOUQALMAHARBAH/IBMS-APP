import { type WorkScope, ownedBy } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

export const MESSAGE_STAGES = [
  'ALL',
  'FAILED',
  'MAY_HAVE_ARRIVED',
  'SENT',
] as const;
export type MessageStage = (typeof MESSAGE_STAGES)[number];

export type MessageState =
  | 'SENT'
  | 'FAILED'
  | 'SENDING'
  /** Its result was never written: it may have reached him. */
  | 'MAY_HAVE_ARRIVED'
  /** The same, and another was sent after it. */
  | 'SENT_AGAIN';

export interface CustomerMessageRow {
  id: string;
  kind: string;
  /** The day alone where a person wrote down the day, the instant where the system sent it. */
  at: Date;
  dayOnly: boolean;
  channel: string;
  state: MessageState;
  byName: string | null;
  byUserId: string | null;
  customer: { id: string; legalName: string; customerNumber: number };
  about: { type: string; id: string };
}

const CUSTOMER = {
  select: { id: true, legalName: true, customerNumber: true },
} as const;
/** The sender holds the message for a minute; after it, nobody is sending it any more. */
const ON_ITS_WAY_MS = 60_000;

function stateOf(
  row: { state: string; claimedAt: Date; answeredAt?: Date | null },
  now: Date,
): MessageState {
  if (row.state === 'FAILED') return 'FAILED';
  if (row.state !== 'SENDING') return 'SENT';
  if (row.answeredAt) return 'SENT_AGAIN';
  return row.claimedAt.getTime() < now.getTime() - ON_ITS_WAY_MS
    ? 'MAY_HAVE_ARRIVED'
    : 'SENDING';
}

/**
 * MODULE 17 item 7 — «who was sent what, when, by which channel, and what failed», in one list.
 *
 * Five registers already hold it, each with its own act; this reads them and writes none of them.
 */
@Injectable()
export class CustomerMessageListRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Every message about these records, the newest first. */
  async about(aboutEntityType: string, ids: string[], now: Date) {
    const rows = await this.prisma.client.customerMessage.findMany({
      where: { aboutEntityType, aboutEntityId: { in: ids } },
      orderBy: [{ claimedAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map((m) => ({
      id: m.id,
      aboutEntityId: m.aboutEntityId,
      at: m.claimedAt,
      state: stateOf(m, now),
      byName: m.sentByNameShown,
    }));
  }

  async list(input: {
    stage: MessageStage;
    customerId?: string;
    search?: string;
    ownerUserId: WorkScope | null;
    now: Date;
    skip: number;
    take: number;
  }): Promise<{
    rows: CustomerMessageRow[];
    counts: Record<MessageStage, number>;
  }> {
    const customer: Prisma.CustomerWhereInput = {
      // A blocked file leaves this list too. The three registers kept by hand reach him by a longer way.
      blockedOn: null,
      ...(input.customerId ? { id: input.customerId } : {}),
      ...ownedBy(input.ownerUserId),
      ...(input.search
        ? { legalName: { contains: input.search, mode: 'insensitive' } }
        : {}),
    };
    const lastMinute = new Date(input.now.getTime() - ON_ITS_WAY_MS);
    // Each stage, as each register says it. The three kept by hand hold only what was handed over.
    // ⛔ One that went to a company about his request is not a message he was sent (ط٥٩).
    const his = { customer, insurerId: null };
    const messages: Record<MessageStage, Prisma.CustomerMessageWhereInput> = {
      ALL: his,
      FAILED: { ...his, state: 'FAILED' },
      SENT: { ...his, state: 'SENT' },
      MAY_HAVE_ARRIVED: {
        ...his,
        state: 'SENDING',
        answeredAt: null,
        claimedAt: { lt: lastMinute },
      },
    };
    const notices: Record<
      MessageStage,
      Prisma.PrivacyNoticeDeliveryWhereInput
    > = {
      ALL: { customer },
      FAILED: { customer, state: 'FAILED' },
      SENT: { customer, state: 'TOLD' },
      MAY_HAVE_ARRIVED: {
        customer,
        state: 'SENDING',
        claimedAt: { lt: lastMinute },
      },
    };
    const byHand = input.stage === 'ALL' || input.stage === 'SENT';
    const page = { take: input.skip + input.take } as const;
    const db = this.prisma.client;
    const handedWhere = { statement: { customer } };
    const endWhere = { messageText: null, policy: { customer } };
    const claimWhere = { claim: { policy: { customer } } };

    // What a person handed over has no result to wait for, so two of the four lists hold none of it.
    const handPage = byHand ? page : { take: 0 };
    const [sent, privacy, handed, ends, claims, handCount, ...stageCounts] =
      await Promise.all([
        db.customerMessage.findMany({
          where: messages[input.stage],
          orderBy: [{ claimedAt: 'desc' }, { id: 'asc' }],
          include: { customer: CUSTOMER },
          ...page,
        }),
        db.privacyNoticeDelivery.findMany({
          where: notices[input.stage],
          orderBy: [{ claimedAt: 'desc' }, { id: 'asc' }],
          include: { customer: CUSTOMER },
          ...page,
        }),
        db.customerStatementHandOver.findMany({
          where: handedWhere,
          orderBy: [{ handedOn: 'desc' }, { id: 'asc' }],
          include: {
            statement: { select: { id: true, customer: CUSTOMER } },
          },
          ...handPage,
        }),
        db.policyEndNotice.findMany({
          where: endWhere,
          orderBy: [{ toldOn: 'desc' }, { id: 'asc' }],
          include: { policy: { select: { id: true, customer: CUSTOMER } } },
          ...handPage,
        }),
        db.claimCustomerNotice.findMany({
          where: claimWhere,
          orderBy: [{ toldAt: 'desc' }, { id: 'asc' }],
          include: {
            claim: {
              select: {
                id: true,
                policy: { select: { customer: CUSTOMER } },
              },
            },
          },
          ...handPage,
        }),
        Promise.all([
          db.customerStatementHandOver.count({ where: handedWhere }),
          db.policyEndNotice.count({ where: endWhere }),
          db.claimCustomerNotice.count({ where: claimWhere }),
        ]).then((n) => n.reduce((a, b) => a + b, 0)),
        ...MESSAGE_STAGES.map(async (stage) => {
          const [a, b] = await Promise.all([
            db.customerMessage.count({ where: messages[stage] }),
            db.privacyNoticeDelivery.count({ where: notices[stage] }),
          ]);
          return a + b;
        }),
      ]);

    const rows: CustomerMessageRow[] = [
      ...sent.map((m) => ({
        id: m.id,
        kind: m.kind,
        at: m.claimedAt,
        dayOnly: false,
        channel: 'EMAIL',
        state: stateOf(m, input.now),
        byName: m.sentByNameShown,
        byUserId: null,
        customer: m.customer,
        about: { type: m.aboutEntityType, id: m.aboutEntityId.split(':')[0] },
      })),
      ...privacy.map((m) => ({
        id: m.id,
        kind: 'privacy_notice_change',
        at: m.claimedAt,
        dayOnly: false,
        channel: m.channel,
        state: stateOf(m, input.now),
        byName: m.sentByNameShown,
        byUserId: null,
        customer: m.customer,
        about: { type: 'PrivacyNotice', id: m.privacyNoticeId },
      })),
      ...handed.map((m) => ({
        id: m.id,
        kind: 'customer_statement',
        at: m.handedOn,
        dayOnly: true,
        channel: m.channel,
        state: 'SENT' as const,
        byName: m.recordedByNameShown,
        byUserId: null,
        customer: m.statement.customer,
        about: { type: 'CustomerStatement', id: m.statement.id },
      })),
      ...ends.map((m) => ({
        id: m.id,
        kind: 'policy_end_notice',
        at: m.toldOn,
        dayOnly: true,
        channel: m.channel,
        state: 'SENT' as const,
        byName: null,
        byUserId: m.recordedByUserId,
        customer: m.policy.customer,
        about: { type: 'Policy', id: m.policy.id },
      })),
      ...claims.map((m) => ({
        id: m.id,
        kind: 'claim_decision',
        at: m.toldAt,
        dayOnly: false,
        channel: m.channel,
        state: 'SENT' as const,
        byName: null,
        byUserId: m.toldByUserId,
        customer: m.claim.policy.customer,
        about: { type: 'Claim', id: m.claim.id },
      })),
    ]
      .sort(
        (a, b) => b.at.getTime() - a.at.getTime() || a.id.localeCompare(b.id),
      )
      .slice(input.skip, input.skip + input.take);

    const [all, failed, mayHaveArrived, delivered] = stageCounts;
    return {
      rows,
      counts: {
        ALL: all + handCount,
        FAILED: failed,
        MAY_HAVE_ARRIVED: mayHaveArrived,
        SENT: delivered + handCount,
      },
    };
  }
}
