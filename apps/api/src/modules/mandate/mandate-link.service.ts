import { Injectable } from '@nestjs/common';
import type { MandateLinkPurpose } from '@ibms/db';
import { MandateRepository } from '../../repositories/mandate.repository';
import { TokenService } from '../auth/services/token.service';
import {
  deliveryResult,
  type EmailSendOutcome,
} from '../email/email-provider.types';
import { CustomerMessageService } from '../email/customer-message.service';
import { OutboundEmailService } from '../email/outbound-email.service';
import { EncryptionService } from '../security/encryption.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import { MANDATE_LINK_EXPIRY_WORKFLOW } from './mandate.config';

/** The customer's page. The token travels after `#`, so no server and no log ever sees it. */
export const CUSTOMER_PAGE_PATH = '/customer-page';

const messageKind = (purpose: MandateLinkPurpose) =>
  purpose === 'CONFIRM' ? 'mandate_request' : 'mandate_withdrawal_link';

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
  constructor(
    private readonly rows: MandateRepository,
    private readonly tokens: TokenService,
    private readonly email: OutboundEmailService,
    private readonly encryption: EncryptionService,
    private readonly messages: CustomerMessageService,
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

  /** Asked before a new link closes the one that may have reached him. */
  refuseOneCutOff(mandateId: string, purpose: MandateLinkPurpose) {
    return this.messages.refuseOneCutOff(messageKind(purpose), mandateId);
  }

  async send(input: {
    mandateId: string;
    linkId: string;
    link: PreparedLink;
    customer: { id: string; contactEmailEnc: string | null };
    customerName: string;
    officeName: string;
    actorUserId: string;
    /** Asked «it may have arrived», and sends another. */
    evenIfArrived?: boolean;
  }): Promise<LinkSent> {
    const url = `${this.email.appBaseUrl}${CUSTOMER_PAGE_PATH}#${input.link.raw}`;
    const kind = messageKind(input.link.row.purpose);
    const outcome = await this.messages.deliver({
      message: {
        customerId: input.customer.id,
        kind,
        aboutEntityType: 'Mandate',
        aboutEntityId: input.mandateId,
        sentByUserId: input.actorUserId,
      },
      evenIfArrived: input.evenIfArrived ?? false,
      send: async () => {
        if (input.customer.contactEmailEnc === null) return 'SEND_FAILED';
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
            kind === 'mandate_request'
              ? {
                  kind,
                  params: {
                    ...params,
                    expiresAt: input.link.row.expiresAt ?? new Date(),
                  },
                }
              : { kind, params },
        });
        return deliveryResult(result);
      },
      // The mandate and its link stand either way; the screen says when the message did not leave.
      record: async (result) => {
        await this.rows.recordSend(input.linkId, result);
        return result;
      },
    });
    const shown =
      process.env.ENABLE_DEV_RESET_TOKEN === 'true' &&
      process.env.NODE_ENV !== 'production';
    return { outcome, ...(shown ? { devLink: url } : {}) };
  }
}
