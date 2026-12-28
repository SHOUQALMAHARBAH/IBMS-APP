import { Injectable, Logger } from '@nestjs/common';
import type { MandateLinkPurpose } from '@ibms/db';
import { MandateRepository } from '../../repositories/mandate.repository';
import { TokenService } from '../auth/services/token.service';
import type { EmailSendOutcome } from '../email/email-provider.types';
import { OutboundEmailService } from '../email/outbound-email.service';
import { EncryptionService } from '../security/encryption.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import { MANDATE_LINK_EXPIRY_WORKFLOW } from './mandate.config';

/** The customer's page. The token travels after `#`, so no server and no log ever sees it. */
export const CUSTOMER_PAGE_PATH = '/customer-page';

export interface PreparedLink {
  raw: string;
  row: {
    purpose: MandateLinkPurpose;
    tokenHash: string;
    expiresAt: Date | null;
    createdByUserId: string | null;
  };
}

export interface LinkSent {
  outcome: EmailSendOutcome;
  /** Present ONLY under the existing development switch, and never in production (item 12). */
  devLink?: string;
}

/**
 * ITEMS 6, 11 AND 12 — the link and its message.
 *
 * It leaves from the office's own mailbox or not at all: `OutboundEmailService` resolves the mailbox of
 * the office in context, and there is no other sender to fall back to.
 */
@Injectable()
export class MandateLinkService {
  private readonly logger = new Logger(MandateLinkService.name);

  constructor(
    private readonly rows: MandateRepository,
    private readonly tokens: TokenService,
    private readonly email: OutboundEmailService,
    private readonly encryption: EncryptionService,
    private readonly durations: SlaTimerService,
  ) {}

  /** A withdrawal link never expires: the customer may withdraw at any time (item 3). */
  async prepare(
    purpose: MandateLinkPurpose,
    createdByUserId: string | null,
  ): Promise<PreparedLink> {
    const token = this.tokens.issueOpaqueSecret();
    const expiresAt =
      purpose === 'CONFIRM'
        ? await this.durations.computeDueAt(
            MANDATE_LINK_EXPIRY_WORKFLOW,
            new Date(),
          )
        : null;
    return {
      raw: token.raw,
      row: { purpose, tokenHash: token.hash, expiresAt, createdByUserId },
    };
  }

  async send(input: {
    linkId: string;
    link: PreparedLink;
    customer: { id: string; contactEmailEnc: string | null };
    customerName: string;
    officeName: string;
    actorUserId: string;
  }): Promise<LinkSent> {
    const url = `${this.email.appBaseUrl}${CUSTOMER_PAGE_PATH}#${input.link.raw}`;
    let outcome: EmailSendOutcome = 'SEND_FAILED';
    try {
      if (input.customer.contactEmailEnc !== null) {
        const to = await this.encryption.decrypt(
          'pii',
          input.customer.contactEmailEnc,
          {
            userId: input.actorUserId,
            entityType: 'Customer',
            entityId: input.customer.id,
            field: 'contactEmailEnc',
          },
        );
        const params = {
          customerName: input.customerName,
          officeName: input.officeName,
          url,
        };
        const result = await this.email.send({
          to,
          language: 'AR',
          actorUserId: input.actorUserId,
          customerId: input.customer.id,
          template:
            input.link.row.purpose === 'CONFIRM'
              ? {
                  kind: 'mandate_request',
                  params: {
                    ...params,
                    expiresAt: input.link.row.expiresAt ?? new Date(),
                  },
                }
              : { kind: 'mandate_withdrawal_link', params },
        });
        outcome = result.outcome;
      }
    } catch (error) {
      // The mandate and its link stand; the screen says that the message did not leave.
      this.logger.error(
        `Mandate link ${input.linkId} was not sent: ${(error as Error).message}`,
      );
    }
    await this.rows.recordSend(input.linkId, outcome);
    const shown =
      process.env.ENABLE_DEV_RESET_TOKEN === 'true' &&
      process.env.NODE_ENV !== 'production';
    return { outcome, ...(shown ? { devLink: url } : {}) };
  }
}
