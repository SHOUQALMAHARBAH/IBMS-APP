import {
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { PolicyEndNoticeKind } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { insurerNamePair } from '../../repositories/insurer-identity';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { RenewalCaseRepository } from '../../repositories/renewal-case.repository';
import { CustomerMessageService } from '../email/customer-message.service';
import { deliveryResult } from '../email/email-provider.types';
import { OutboundEmailService } from '../email/outbound-email.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { EncryptionService } from '../security/encryption.service';
import type { SendPolicyEndMessageDto } from './dto/renewal-module-18.dto';
import { policyEndMessage } from './policy-end-message.config';
import { newestInsurerNotice } from './renewal-rules.config';
import { RenewalService } from './renewal.service';

const MESSAGE_KIND = 'policy_end_notice';
/** Two notices are told about one policy, and each is a message of its own. */
const about = (policyId: string, kind: PolicyEndNoticeKind) =>
  `${policyId}:${kind}`;

/**
 * OWNER DECISION 243/2 — the customer is told the end of his policy from the office's own mailbox.
 *
 * ⛔ Nothing leaves here by itself: an employee opens the ready text, reads it and presses. The
 * notice is recorded only after the message left; one that did not leave is told as not sent.
 */
@Injectable()
export class PolicyEndMessageService {
  constructor(
    private readonly renewal: RenewalService,
    private readonly cases: RenewalCaseRepository,
    private readonly mailbox: OrganizationEmailIntegrationRepository,
    private readonly organizations: OrganizationRepository,
    private readonly email: OutboundEmailService,
    private readonly encryption: EncryptionService,
    private readonly messages: CustomerMessageService,
  ) {}

  async message(policyId: string, kind: PolicyEndNoticeKind) {
    const { customer, subject, body } = await this.ready(policyId, kind);
    return {
      mailboxConnected: await this.connected(),
      hasAddress: customer.contactEmailEnc !== null,
      // Whose file holds the address, where one is missing.
      customerId: customer.id,
      subject,
      body,
      // The last one began to leave and its result was never recorded: he may have it already.
      mayHaveArrived: await this.messages.cutOff(
        MESSAGE_KIND,
        about(policyId, kind),
      ),
    };
  }

  /**
   * Checked, sent and recorded under one lock for the message: two employees pressing together send
   * one, and the second is told that he was told today. The notice is filed only once it left.
   */
  async send(
    policyId: string,
    dto: SendPolicyEndMessageDto,
    actorUserId: string,
  ) {
    const { customer, subject } = await this.ready(policyId, dto.kind);
    const today = todayInJordan();
    return this.messages.deliver({
      message: {
        customerId: customer.id,
        kind: MESSAGE_KIND,
        aboutEntityType: 'Policy',
        aboutEntityId: about(policyId, dto.kind),
        sentByUserId: actorUserId,
      },
      evenIfArrived: dto.evenIfArrived === true,
      check: async () => {
        if (await this.cases.emailedEndNoticeOn(policyId, dto.kind, today)) {
          throw new ConflictException(
            refusal(
              'POLICY_END_NOTICE_ALREADY_SENT_TODAY',
              'The customer was told this by e-mail today, and it is recorded. It is not sent to him twice in one day.',
            ),
          );
        }
        if (!(await this.connected())) {
          throw new UnprocessableEntityException(
            refusal(
              'POLICY_END_NOTICE_NEEDS_MAILBOX',
              "The office's mailbox is not connected, so nothing can be sent.",
            ),
          );
        }
        if (customer.contactEmailEnc === null) {
          throw new UnprocessableEntityException(
            refusal(
              'POLICY_END_NOTICE_NEEDS_ADDRESS',
              'No e-mail address is recorded for this customer, so there is nowhere to send it.',
            ),
          );
        }
      },
      send: async () => {
        const to = await this.encryption.decrypt(
          'pii',
          customer.contactEmailEnc ?? '',
          {
            userId: actorUserId,
            entityType: 'Customer',
            entityId: customer.id,
            field: 'contactEmailEnc',
          },
        );
        const result = await this.email.send({
          to,
          language: 'AR',
          actorUserId,
          // Names the record in the audit trail, so his address is never written there.
          customerId: customer.id,
          template: {
            kind: MESSAGE_KIND,
            params: { subject, body: dto.body },
          },
        });
        return deliveryResult(result);
      },
      record: (outcome) => {
        if (outcome !== 'SENT') {
          throw new UnprocessableEntityException(
            refusal(
              'POLICY_END_NOTICE_NOT_SENT',
              'The message did not reach the customer, so nothing was recorded.',
            ),
          );
        }
        return this.renewal.fileEndNotice(
          {
            policyId,
            kind: dto.kind,
            toldOn: today,
            channel: 'EMAIL',
            messageText: dto.body,
          },
          actorUserId,
        );
      },
    });
  }

  private async ready(policyId: string, kind: PolicyEndNoticeKind) {
    const { expiryDate, insurerNotices } = await this.renewal.tellable(
      policyId,
      kind,
    );
    const policy = await this.cases.findPolicyForEndMessage(policyId);
    const office = await this.organizations.findById(policy.organizationId);
    const insurer = insurerNamePair(policy.insurer);
    const { subject, body } = policyEndMessage(kind, {
      customerName: policy.customer.legalName,
      officeName: office?.legalNameAr ?? office?.legalName ?? '',
      insurerName: insurer.legalNameAr ?? insurer.legalName,
      lineNameAr: insuranceLineNameAr(policy),
      policyNumber: policy.policyNumber,
      endsOn: expiryDate,
      // What it offers is what its newest notice that wishes to renew says.
      offeredPremium:
        newestInsurerNotice(insurerNotices.filter((n) => n.wishesToRenew))
          ?.premium ?? null,
      today: todayInJordan(),
    });
    return { customer: policy.customer, subject, body };
  }

  private async connected(): Promise<boolean> {
    return (await this.mailbox.find())?.status === 'ACTIVE';
  }
}
