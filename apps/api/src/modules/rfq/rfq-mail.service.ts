import {
  ConflictException,
  HttpException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import {
  newPackagePassword,
  writeProtectedZip,
} from '../../common/protected-zip';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { insurerPrintedName } from '../../repositories/insurer-identity';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
import { RfqRepository } from '../../repositories/rfq.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CustomerMessageService } from '../email/customer-message.service';
import {
  deliveryResult,
  type DeliveryResult,
  type MessageAttachment,
} from '../email/email-provider.types';
import { OutboundEmailService } from '../email/outbound-email.service';
import type { SendRfqMailDto } from './dto/send-rfq-mail.dto';
import { RFQ_MAIL_KIND, RfqPackageService } from './rfq-package.service';
import { RfqService } from './rfq.service';

/** Both mailboxes refuse a heavier file with a message sent in one piece. */
const MAX_FILE_BYTES = 3 * 1024 * 1024;

export type RfqMailAddressOf = 'RFQ' | 'COMPANY' | 'CLAIMS' | 'RELATIONS';

/**
 * ط٥٩ — a request for quotes leaves from the office's own mailbox, to one company, with the same file
 * the employee would have downloaded: locked, and its password told to him and never written in it.
 *
 * It goes through module 17's outbox (`CustomerMessageService.deliver`), so it is never sent twice in
 * silence; and a request the mailbox accepted is marked sent by the act that marks any other.
 */
@Injectable()
export class RfqMailService {
  constructor(
    private readonly rfqs: RfqService,
    private readonly rows: RfqRepository,
    private readonly packages: RfqPackageService,
    private readonly messages: CustomerMessageService,
    private readonly email: OutboundEmailService,
    private readonly mailbox: OrganizationEmailIntegrationRepository,
  ) {}

  async draft(submissionId: string, actor: AuthenticatedUser) {
    const line = await this.rfqs.findVisibleSubmission(submissionId, actor);
    const [{ insurer, officeName }, mailbox, cut] = await Promise.all([
      this.rows.mailParties(line.insurerId, actor.organizationId),
      this.mailbox.find(),
      this.messages.cutOff(RFQ_MAIL_KIND, submissionId),
    ]);
    const number = line.rfq.requestNumber;
    const cover = insuranceLineNameAr(line.rfq) ?? line.rfq.insuranceLine;
    return {
      addresses: addressesOf(insurer),
      fromAddress: mailbox?.status === 'ACTIVE' ? mailbox.connectedEmail : null,
      mayHaveArrived: cut,
      // ⛔ The request's number, and never the customer's name: this part is read on the way.
      subject: `طلب عرض سعر رقم ${number} - ${cover}`,
      body: [
        `السادة ${insurerPrintedName(line.insurer)} المحترمين،`,
        '',
        `نرفق لكم طلب عرض سعر رقم ${number} لتأمين ${cover}.`,
        'الملف المرفق مقفل، وكلمة السر تصلكم منا بطريقة أخرى.',
        'نرجو أن ترسلوا عرضكم إلى هذا البريد.',
        '',
        'مع الشكر،',
        officeName,
      ].join('\n'),
    };
  }

  /**
   * @returns the password whenever the file left or may have left: whoever holds the file cannot open
   *          it without it. ⛔ It is in this answer and nowhere else (ط٢٠٢).
   */
  async send(
    submissionId: string,
    dto: SendRfqMailDto,
    actor: AuthenticatedUser,
  ): Promise<{ outcome: DeliveryResult; password: string | null }> {
    const { submission: line, customerId } =
      await this.rfqs.requireDisclosureConsent(submissionId, actor);
    const password = newPackagePassword();
    let file: MessageAttachment | null = null;
    let asked = false;
    try {
      const outcome = await this.messages.deliver({
        message: {
          customerId,
          insurerId: line.insurerId,
          toAddress: dto.to,
          kind: RFQ_MAIL_KIND,
          aboutEntityType: 'RFQInsurer',
          aboutEntityId: submissionId,
          sentByUserId: actor.id,
        },
        evenIfArrived: dto.evenIfArrived === true,
        check: async () => {
          await this.mayLeave(submissionId, dto.to, actor);
          file = await this.lockedFile(submissionId, password, actor);
        },
        send: async () => {
          if (file === null) return 'SEND_FAILED';
          asked = true;
          const result = await this.email.send({
            to: dto.to,
            language: 'AR',
            actorUserId: actor.id,
            customerId,
            insurerId: line.insurerId,
            template: {
              kind: RFQ_MAIL_KIND,
              params: {
                subject: dto.subject.trim(),
                body: dto.body.trim(),
                files: [file],
              },
            },
          });
          return deliveryResult(result);
        },
        record: async (sent) => {
          if (sent === 'SENT') {
            await this.packages.markSent(submissionId, actor, 'OFFICE_MAILBOX');
          }
          return sent;
        },
      });
      return { outcome, password: outcome === 'SENT' ? password : null };
    } catch (error) {
      if (codeOf(error) !== 'CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED') throw error;
      if (asked) return { outcome: 'MAY_HAVE_ARRIVED', password };
      throw new ConflictException(
        refusal(
          'RFQ_MAIL_MAY_HAVE_ARRIVED',
          'This request may have reached the company: it began to leave and its result was never recorded.',
        ),
      );
    }
  }

  async arrived(submissionId: string, actor: AuthenticatedUser) {
    await this.rfqs.requireDisclosureConsent(submissionId, actor);
    const done = await this.messages.arrived(
      RFQ_MAIL_KIND,
      submissionId,
      async () => {
        await this.packages.markSent(submissionId, actor, 'OFFICE_MAILBOX');
        return { arrived: true };
      },
    );
    if (done === null) {
      throw new ConflictException(
        refusal(
          'RFQ_MAIL_NOTHING_TO_ANSWER',
          'No message about this request is waiting for an answer.',
        ),
      );
    }
    return done;
  }

  private async lockedFile(
    submissionId: string,
    password: string,
    actor: AuthenticatedUser,
  ): Promise<MessageAttachment> {
    const built = await this.packages.buildPackage(submissionId, actor);
    const bytes = writeProtectedZip(
      new Map([[`${built.stem}.docx`, built.bytes]]),
      password,
    );
    if (bytes.length > MAX_FILE_BYTES) {
      throw new UnprocessableEntityException(
        refusal(
          'RFQ_MAIL_FILE_TOO_LARGE',
          'The package is heavier than a mailbox sends in one message.',
        ),
      );
    }
    return {
      fileName: `${built.stem}.zip`,
      contentType: 'application/zip',
      bytes,
    };
  }

  /** Asked under the lock of this message, before anything is written. */
  private async mayLeave(
    submissionId: string,
    to: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const line = await this.rfqs.findVisibleSubmission(submissionId, actor);
    if (line.status !== 'READY_TO_SEND') {
      throw new ConflictException(
        refusal(
          'RFQ_MAIL_ALREADY_SENT',
          'This request was already sent to this company.',
        ),
      );
    }
    if ((await this.rows.insurersOnPortal([line.insurerId])).size > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'RFQ_MAIL_COMPANY_IS_ON_PORTAL',
          'This company receives its requests through the portal, and not by mail.',
        ),
      );
    }
    if ((await this.mailbox.find())?.status !== 'ACTIVE') {
      throw new UnprocessableEntityException(
        refusal(
          'RFQ_MAIL_NEEDS_MAILBOX',
          "The office's mailbox is not connected, so nothing can be sent from it.",
        ),
      );
    }
    const { insurer } = await this.rows.mailParties(
      line.insurerId,
      actor.organizationId,
    );
    if (!addressesOf(insurer).some((row) => row.email === to)) {
      throw new UnprocessableEntityException(
        refusal(
          'RFQ_MAIL_ADDRESS_NOT_RECORDED',
          "This address is not on the company's record.",
        ),
      );
    }
  }
}

function codeOf(error: unknown): string | undefined {
  if (!(error instanceof HttpException)) return undefined;
  return (error.getResponse() as { code?: string }).code;
}

/** The address that receives requests first, then whatever else the record holds, each once. */
export function addressesOf(
  insurer: {
    companyEmail: string | null;
    rfqContactName: string | null;
    rfqContactEmail: string | null;
    claimsContactName: string | null;
    claimsContactEmail: string | null;
    brokerRelationsEmail: string | null;
  } | null,
): { of: RfqMailAddressOf; name: string | null; email: string }[] {
  if (insurer === null) return [];
  const seen = new Set<string>();
  return (
    [
      ['RFQ', insurer.rfqContactName, insurer.rfqContactEmail],
      ['COMPANY', null, insurer.companyEmail],
      ['RELATIONS', null, insurer.brokerRelationsEmail],
      ['CLAIMS', insurer.claimsContactName, insurer.claimsContactEmail],
    ] as const
  ).flatMap(([of, name, raw]) => {
    const email = raw?.trim() ?? '';
    if (email === '' || seen.has(email.toLowerCase())) return [];
    seen.add(email.toLowerCase());
    return [{ of, name: name?.trim() || null, email }];
  });
}
