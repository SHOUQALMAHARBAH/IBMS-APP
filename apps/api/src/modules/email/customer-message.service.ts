import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import {
  CustomerMessageRepository,
  type NewCustomerMessage,
} from '../../repositories/customer-message.repository';
import { UserRepository } from '../../repositories/user.repository';
import type { DeliveryResult, EmailSendOutcome } from './email-provider.types';

/** Longer than the slowest mailbox: the lock is what says that nobody is sending it any more. */
const LOCK_MS = 60_000;

/**
 * MODULE 17 (owner decision 247/3) — A MESSAGE TO A CUSTOMER IS NEVER SENT TWICE IN SILENCE.
 *
 * «يُكتب سطر «قيد الإرسال» قبل الإرسال. إن انقطع بعدها تقول الشاشة إن الرسالة ربما وصلت، وتسأل قبل
 * إرسالها ثانية.» The row is written before the message leaves and settled after everything the message
 * changes was recorded, so a cut at any point between leaves a row still «on its way». Whoever sends one
 * message holds its lock: one found on its way by the next holder was cut off, and is not still leaving.
 */
@Injectable()
export class CustomerMessageService {
  private readonly logger = new Logger(CustomerMessageService.name);

  constructor(
    private readonly rows: CustomerMessageRepository,
    private readonly users: UserRepository,
  ) {}

  /** For a screen that offers the message: when the last one was cut off, and whose it was. */
  async cutOff(kind: string, aboutEntityId: string) {
    const row = await this.rows.cutOff(kind, aboutEntityId);
    return row === null
      ? null
      : { at: row.claimedAt.toISOString(), byName: row.sentByNameShown };
  }

  /**
   * The other answer to «it may have arrived»: it did. What stands because it left is recorded first,
   * and the row is closed after it, so a cut between the two leaves the question asked again.
   */
  arrived<T>(
    kind: string,
    aboutEntityId: string,
    record: () => Promise<T>,
  ): Promise<T | null> {
    return this.users.withCapabilityLocked(
      `customer-message:${kind}:${aboutEntityId}`,
      async () => {
        const cut = await this.rows.cutOff(kind, aboutEntityId);
        if (cut === null) return null;
        const recorded = await record();
        await this.rows.settle(cut.id, 'SENT');
        return recorded;
      },
      LOCK_MS,
    );
  }

  async refuseOneCutOff(kind: string, aboutEntityId: string): Promise<void> {
    if ((await this.rows.cutOff(kind, aboutEntityId)) !== null) {
      throw this.mayHaveArrived();
    }
  }

  /**
   * @param check    asked under the lock, before anything is written
   * @param send     the message itself; one that throws did not leave, and one the mailbox never
   *                 answered for stays «on its way» until somebody is asked
   * @param record   what stands because it left; a failure here leaves it «may have arrived»
   */
  deliver<T>(input: {
    message: Omit<NewCustomerMessage, 'sentByNameShown'>;
    /** He was told that it may have arrived, and sends it again. */
    evenIfArrived: boolean;
    check?: () => Promise<void>;
    send: () => Promise<DeliveryResult>;
    record: (outcome: EmailSendOutcome) => Promise<T>;
  }): Promise<T> {
    const { kind, aboutEntityId, sentByUserId } = input.message;
    return this.users.withCapabilityLocked(
      `customer-message:${kind}:${aboutEntityId}`,
      async () => {
        await input.check?.();
        const cut = await this.rows.cutOff(kind, aboutEntityId);
        if (cut !== null && !input.evenIfArrived) throw this.mayHaveArrived();
        const names = await this.users.displayNamesForUserIds([sentByUserId]);
        const { id } = await this.rows.claim(
          {
            ...input.message,
            sentByNameShown: names.get(sentByUserId) ?? '',
          },
          cut?.id ?? null,
        );
        const outcome = await input.send().catch((error: Error) => {
          this.logger.error(
            `Message ${kind} about ${aboutEntityId} did not leave: ${error.name}`,
          );
          return 'SEND_FAILED' as const;
        });
        if (outcome === 'MAY_HAVE_ARRIVED') throw this.mayHaveArrived();
        try {
          const recorded = await input.record(outcome);
          await this.rows.settle(id, outcome === 'SENT' ? 'SENT' : 'FAILED');
          return recorded;
        } catch (error) {
          if (outcome !== 'SENT') {
            // Nothing left, whatever became of the record of it.
            await this.rows.settle(id, 'FAILED');
            throw error;
          }
          this.logger.error(
            `Message ${kind} about ${aboutEntityId} left and was not recorded: ${(error as Error).name}`,
          );
          throw this.mayHaveArrived();
        }
      },
      LOCK_MS,
    );
  }

  private mayHaveArrived() {
    return new ConflictException(
      refusal(
        'CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED',
        'This message may have reached the customer: it began to leave and its result was never recorded.',
      ),
    );
  }
}
