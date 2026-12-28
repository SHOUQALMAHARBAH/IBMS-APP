import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { PIPELINE_PAGE_SIZE, pageWindow } from '../../common/pagination';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PrivacyNoticeDeliveryRepository } from '../../repositories/privacy-notice-delivery.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { OutboundEmailService } from '../email/outbound-email.service';
import { EncryptionService } from '../security/encryption.service';

export interface ChangedNoticeView {
  id: string;
  touchpoint: string;
  versionNumber: number;
  publishedAt: string;
  told: number;
  notTold: number;
  noEmail: number;
}

/** One request tells this many, so that it answers before a browser gives up. The screen asks again. */
const BATCH = 25;

/**
 * MODULE 4 item 15 — telling customers that the office changed how it handles their data.
 *
 * The notice in force at a touchpoint once it has REPLACED another is a change; the first one is not.
 * A row is written only after the message has left, so nobody is ever listed as told who was not.
 */
@Injectable()
export class PrivacyNoticeDeliveryService {
  private readonly logger = new Logger(PrivacyNoticeDeliveryService.name);

  constructor(
    private readonly rows: PrivacyNoticeDeliveryRepository,
    private readonly mailbox: OrganizationEmailIntegrationRepository,
    private readonly organizations: OrganizationRepository,
    private readonly email: OutboundEmailService,
    private readonly encryption: EncryptionService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  async overview() {
    const notices: ChangedNoticeView[] = [];
    for (const notice of await this.rows.changedNotices()) {
      notices.push({
        id: notice.id,
        touchpoint: notice.touchpoint,
        versionNumber: notice.versionNumber,
        publishedAt: notice.publishedAt.toISOString(),
        ...(await this.rows.counts(notice.id)),
      });
    }
    return { emailConnected: await this.connected(), notices };
  }

  async customers(noticeId: string, told: boolean, page: number | undefined) {
    await this.change(noticeId);
    const window = pageWindow(page, PIPELINE_PAGE_SIZE);
    const { rows, total } = await this.rows.page(
      noticeId,
      told,
      window.skip,
      window.take,
    );
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.legalName,
        hasEmail: row.contactEmailEnc !== null,
        toldAt: row.privacyNoticeDeliveries[0]?.sentAt.toISOString() ?? null,
        toldByName: row.privacyNoticeDeliveries[0]?.sentByNameShown ?? null,
      })),
      total,
      page: window.page,
      pageSize: window.take,
    };
  }

  async send(
    noticeId: string,
    afterCustomerId: string | null,
    actor: AuthenticatedUser,
  ) {
    const notice = await this.change(noticeId);
    if (!(await this.connected())) {
      throw new UnprocessableEntityException(
        refusal(
          'PRIVACY_NOTICE_SEND_NEEDS_MAILBOX',
          "The office's mailbox is not connected, so nothing can be sent.",
        ),
      );
    }
    const office = await this.organizations.findById(notice.organizationId);
    const officeName = office?.legalNameAr ?? office?.legalName ?? '';
    const names = await this.users.displayNamesForUserIds([actor.id]);
    const customers = await this.rows.nextToTell(
      noticeId,
      afterCustomerId,
      BATCH,
    );
    let sent = 0;
    let failed = 0;
    let stopped = false;
    let last: string | null = null;
    for (const customer of customers) {
      const outcome = await this.tell(
        customer,
        officeName,
        notice.textAr,
        actor.id,
      );
      if (outcome === 'NOT_CONFIGURED' || outcome === 'CREDENTIAL_REJECTED') {
        stopped = true;
        break;
      }
      last = customer.id;
      if (outcome !== 'SENT') {
        failed += 1;
        continue;
      }
      await this.rows.recordSent({
        privacyNoticeId: noticeId,
        customerId: customer.id,
        sentByUserId: actor.id,
        sentByNameShown: names.get(actor.id) ?? actor.email,
      });
      sent += 1;
    }
    if (sent + failed > 0) {
      await this.audit.record({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'PrivacyNoticeDelivery',
        entityId: noticeId,
        afterValue: { sent, failed },
      });
    }
    return {
      sent,
      failed,
      /** The mailbox refused us part-way: the rest were not tried. */
      stopped,
      next: !stopped && customers.length === BATCH ? last : null,
    };
  }

  private async tell(
    customer: { id: string; legalName: string; contactEmailEnc: string | null },
    officeName: string,
    noticeText: string,
    actorUserId: string,
  ) {
    try {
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
      const { outcome } = await this.email.send({
        to,
        language: 'AR',
        actorUserId,
        customerId: customer.id,
        template: {
          kind: 'privacy_notice_change',
          params: { customerName: customer.legalName, officeName, noticeText },
        },
      });
      return outcome;
    } catch (error) {
      this.logger.error(
        `Privacy notice was not sent to customer ${customer.id}: ${(error as Error).message}`,
      );
      return 'SEND_FAILED' as const;
    }
  }

  private async connected(): Promise<boolean> {
    return (await this.mailbox.find())?.status === 'ACTIVE';
  }

  private async change(noticeId: string) {
    const notice = (await this.rows.changedNotices()).find(
      (row) => row.id === noticeId,
    );
    if (notice === undefined) {
      throw new NotFoundException('Privacy notice change not found');
    }
    return notice;
  }
}
