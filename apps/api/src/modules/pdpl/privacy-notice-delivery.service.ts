import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { PIPELINE_PAGE_SIZE, pageWindow } from '../../common/pagination';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import {
  DELIVERY_CLAIM_LIVES_MS,
  PrivacyNoticeDeliveryRepository,
} from '../../repositories/privacy-notice-delivery.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { registerDay } from '../customer-service/complaint-register.config';
import { deliveryResult } from '../email/email-provider.types';
import { OutboundEmailService } from '../email/outbound-email.service';
import { EncryptionService } from '../security/encryption.service';
import type { RecordToldDto } from './dto/privacy-notice-delivery.dto';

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
 * A row is CLAIMED before the message leaves and reads as told only once it has: two employees pressing
 * together send one message, and nobody is listed as told who was not (module 7, left from module 4).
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
      items: rows.map((row) => {
        const delivery = row.privacyNoticeDeliveries.at(0);
        return {
          id: row.id,
          name: row.legalName,
          hasEmail: row.contactEmailEnc !== null,
          delivery: delivery === undefined ? 'NONE' : standing(delivery),
          toldAt: delivery?.sentAt?.toISOString() ?? null,
          toldBy: delivery?.channel ?? null,
          toldByName: delivery?.sentByNameShown ?? null,
        };
      }),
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
    const by = {
      sentByUserId: actor.id,
      sentByNameShown: names.get(actor.id) ?? actor.email,
    };
    for (const customer of customers) {
      last = customer.id;
      const claimed = await this.rows.claim({
        privacyNoticeId: noticeId,
        customerId: customer.id,
        ...by,
      });
      if (!claimed) continue;
      const outcome = await this.tell(
        customer,
        officeName,
        notice.textAr,
        actor.id,
      );
      // One the mailbox never answered for stays as it is: it may have arrived, and is asked about.
      if (outcome !== 'MAY_HAVE_ARRIVED') {
        await this.rows.settle(
          noticeId,
          customer.id,
          outcome === 'SENT' ? 'TOLD' : 'FAILED',
        );
      }
      if (outcome === 'NOT_CONFIGURED' || outcome === 'CREDENTIAL_REJECTED') {
        stopped = true;
        break;
      }
      if (outcome === 'SENT') sent += 1;
      else failed += 1;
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

  /** He was told by a call, a meeting or a letter: how, when, and who recorded it. */
  async recordTold(
    noticeId: string,
    customerId: string,
    dto: RecordToldDto,
    actor: AuthenticatedUser,
  ) {
    const notice = await this.change(noticeId);
    if ((await this.rows.findCustomer(customerId)) === null) {
      throw new NotFoundException('Customer not found');
    }
    const toldAt = new Date(`${dto.toldOn}T00:00:00.000Z`);
    if (
      Number.isNaN(toldAt.getTime()) ||
      toldAt < registerDay(notice.publishedAt) ||
      toldAt > registerDay(new Date())
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'PRIVACY_NOTICE_TOLD_DAY_NOT_POSSIBLE',
          'The day must be between the day this notice was published and today.',
        ),
      );
    }
    const names = await this.users.displayNamesForUserIds([actor.id]);
    const recorded = await this.rows.recordTold({
      privacyNoticeId: noticeId,
      customerId,
      channel: dto.channel,
      toldAt,
      sentByUserId: actor.id,
      sentByNameShown: names.get(actor.id) ?? actor.email,
    });
    if (!recorded) {
      throw new ConflictException(
        refusal(
          'PRIVACY_NOTICE_CUSTOMER_ALREADY_TOLD',
          'This customer is already recorded as told of this notice, or is being sent it now.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'PrivacyNoticeDelivery',
      entityId: noticeId,
      afterValue: { customerId, channel: dto.channel, toldOn: dto.toldOn },
    });
    return { customerId, toldAt: toldAt.toISOString() };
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
      const result = await this.email.send({
        to,
        language: 'AR',
        actorUserId,
        customerId: customer.id,
        template: {
          kind: 'privacy_notice_change',
          params: { customerName: customer.legalName, officeName, noticeText },
        },
      });
      return deliveryResult(result);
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

/** Where one customer stands. ⚠️ A claim nobody answered is its own state: it may have arrived. */
function standing(delivery: {
  state: 'SENDING' | 'FAILED' | 'TOLD';
  claimedAt: Date;
}): 'SENDING' | 'INTERRUPTED' | 'FAILED' | 'TOLD' {
  if (delivery.state !== 'SENDING') return delivery.state;
  return Date.now() - delivery.claimedAt.getTime() > DELIVERY_CLAIM_LIVES_MS
    ? 'INTERRUPTED'
    : 'SENDING';
}
