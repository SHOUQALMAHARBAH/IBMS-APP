import {
  ConflictException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { PolicyEndNoticeKind } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { insurerNamePair } from '../../repositories/insurer-identity';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { RenewalCaseRepository } from '../../repositories/renewal-case.repository';
import { UserRepository } from '../../repositories/user.repository';
import { OutboundEmailService } from '../email/outbound-email.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { EncryptionService } from '../security/encryption.service';
import { policyEndMessage } from './policy-end-message.config';
import { newestInsurerNotice } from './renewal-rules.config';
import { RenewalService } from './renewal.service';

/**
 * OWNER DECISION 243/2 — the customer is told the end of his policy from the office's own mailbox.
 *
 * ⛔ Nothing leaves here by itself: an employee opens the ready text, reads it and presses. The
 * notice is recorded only after the message left; one that did not leave is told as not sent.
 */
@Injectable()
export class PolicyEndMessageService {
  private readonly logger = new Logger(PolicyEndMessageService.name);

  constructor(
    private readonly renewal: RenewalService,
    private readonly cases: RenewalCaseRepository,
    private readonly mailbox: OrganizationEmailIntegrationRepository,
    private readonly organizations: OrganizationRepository,
    private readonly email: OutboundEmailService,
    private readonly encryption: EncryptionService,
    private readonly users: UserRepository,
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
    };
  }

  /**
   * Checked, sent and recorded under one lock for the policy: two employees pressing together send
   * one message, and the second is told that he was told today. The lock outlives a slow mailbox.
   */
  send(
    policyId: string,
    dto: { kind: PolicyEndNoticeKind; body: string },
    actorUserId: string,
  ) {
    return this.users.withCapabilityLocked(
      `policy-end-notice:${policyId}`,
      () => this.sendOnce(policyId, dto, actorUserId),
      60_000,
    );
  }

  private async sendOnce(
    policyId: string,
    dto: { kind: PolicyEndNoticeKind; body: string },
    actorUserId: string,
  ) {
    const { customer, subject } = await this.ready(policyId, dto.kind);
    const today = todayInJordan();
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
    const to = await this.encryption.decrypt('pii', customer.contactEmailEnc, {
      userId: actorUserId,
      entityType: 'Customer',
      entityId: customer.id,
      field: 'contactEmailEnc',
    });
    const outcome = await this.email
      .send({
        to,
        language: 'AR',
        actorUserId,
        // Names the record in the audit trail, so his address is never written there.
        customerId: customer.id,
        template: {
          kind: 'policy_end_notice',
          params: { subject, body: dto.body },
        },
      })
      .then((result) => result.outcome)
      .catch((error: Error) => {
        this.logger.error(
          `The end-of-policy message for policy ${policyId} did not leave: ${error.name}`,
        );
        return 'SEND_FAILED' as const;
      });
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
