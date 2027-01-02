import { workScope } from '../../common/work-cover';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { pageWindow } from '../../common/pagination';
import {
  canReadAllCustomerOwners,
  isCustomerVisibleTo,
} from '../../common/rbac-visibility.util';
import { CustomerMessageListRepository } from '../../repositories/customer-message-list.repository';
import {
  CustomerStatementRepository,
  type StatementListRow,
} from '../../repositories/customer-statement.repository';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { TokenService } from '../auth/services/token.service';
import { pickCurrentTerm } from '../compliance-risk/broker-license.config';
import { ComplaintMechanismService } from '../customer-service/complaint-mechanism.service';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { CustomerMessageService } from '../email/customer-message.service';
import {
  deliveryResult,
  type EmailSendOutcome,
} from '../email/email-provider.types';
import { OutboundEmailService } from '../email/outbound-email.service';
import { calendarDay, isoDay } from '../finance/money-day';
import { identityFieldOf } from '../mandate/customer-identity';
import { MANDATE_LINK_EXPIRY_WORKFLOW } from '../mandate/mandate.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { EncryptionService } from '../security/encryption.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import type {
  HandOverStatementDto,
  ListStatementsQuery,
  PrepareStatementDto,
  RecordChannelConsentDto,
  StatementScheduleDto,
  WithdrawChannelConsentDto,
} from './dto/customer-statement.dto';
import { statementFacts } from './statement-facts';
import { statementSheet, type StatementContent } from './statement-sheet';
import { buildStatementHtml } from './statement.template';

/** The template's own name, and the kind under which the office's list of messages shows it. */
export const STATEMENT_MESSAGE_KIND = 'customer_statement';
export const CUSTOMER_STATEMENT_PAGE_PATH = '/customer-page/statement';

type StatementCustomer = NonNullable<
  Awaited<ReturnType<CustomerStatementRepository['findCustomer']>>
>;

/** ⛔ Never in production: a demo has no mailbox, so whoever tries it out is given the link on the screen. */
const linkIsShownHere = () =>
  process.env.ENABLE_DEV_RESET_TOKEN === 'true' &&
  process.env.NODE_ENV !== 'production';

/**
 * MODULE 17 — THE STATEMENT OF ACCOUNT.
 *
 * Built from the movements of money the moment it is prepared and kept as it was read then, encrypted:
 * what the customer opens a week later is what the employee saw, whatever moved since.
 */
@Injectable()
export class CustomerStatementService {
  private readonly logger = new Logger(CustomerStatementService.name);

  constructor(
    private readonly rows: CustomerStatementRepository,
    private readonly complaints: ComplaintMechanismService,
    private readonly encryption: EncryptionService,
    private readonly pdf: PdfRendererService,
    private readonly messages: CustomerMessageService,
    private readonly sentMessages: CustomerMessageListRepository,
    private readonly email: OutboundEmailService,
    private readonly mailbox: OrganizationEmailIntegrationRepository,
    private readonly tokens: TokenService,
    private readonly durations: SlaTimerService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  // ─── Reading ─────────────────────────────────────────────────────────────────────────────

  async list(query: ListStatementsQuery, actor: AuthenticatedUser) {
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total } = await this.rows.list({
      customerId: query.customerId,
      search: query.q?.trim() || undefined,
      ownerUserId: canReadAllCustomerOwners(actor)
        ? null
        : workScope(actor, 'customers'),
      skip: window.skip,
      take: window.take,
    });
    return {
      items: await this.views(rows),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /** Rows as the office reads them, each with what became of every message about it. */
  private async views(rows: StatementListRow[]) {
    const messages = await this.sentMessages.about(
      'CustomerStatement',
      rows.map((r) => r.id),
      new Date(),
    );
    return rows.map((row) => ({
      ...view(
        row,
        messages.filter((m) => m.aboutEntityId === row.id),
      ),
      messages: messages
        .filter((m) => m.aboutEntityId === row.id)
        .map((m) => ({
          id: m.id,
          at: m.at.toISOString(),
          state: m.state,
          byName: m.byName,
        })),
    }));
  }

  /** One statement, with the sheet as the customer reads it and what may be done with it now. */
  async read(id: string, actor: AuthenticatedUser) {
    const { statement, customer, content } = await this.opened(id, actor);
    return {
      ...(await this.views([statement]))[0],
      sheet: statementSheet(
        content,
        languageOf(statement.language),
        statement.largeType,
      ),
      sending: await this.sending(customer),
      mayHaveArrived: await this.messages.cutOff(STATEMENT_MESSAGE_KIND, id),
      consent: await this.consentView(customer.id),
    };
  }

  async file(id: string, large: boolean | undefined, actor: AuthenticatedUser) {
    const { statement, content } = await this.opened(id, actor);
    const buffer = await this.printed(
      content,
      languageOf(statement.language),
      large ?? statement.largeType,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'CustomerStatement',
      entityId: id,
      isSensitiveDataAccess: true,
    });
    return {
      buffer,
      fileName: `statement-of-account-${isoDay(statement.periodTo)}.pdf`,
    };
  }

  printed(
    content: StatementContent,
    language: 'ar' | 'en',
    large: boolean,
  ): Promise<Buffer> {
    return this.pdf.renderHtmlToPdf(
      buildStatementHtml(statementSheet(content, language, large)),
    );
  }

  /** The kept text of a statement, or NULL once the customer's identity was erased. */
  async contentOf(
    statement: { id: string; contentEnc: string | null },
    userId: string,
  ): Promise<StatementContent | null> {
    if (statement.contentEnc === null) return null;
    return JSON.parse(
      await this.encryption.decrypt('pii', statement.contentEnc, {
        userId,
        entityType: 'CustomerStatement',
        entityId: statement.id,
        field: 'contentEnc',
      }),
    ) as StatementContent;
  }

  private async opened(id: string, actor: AuthenticatedUser) {
    const statement = await this.rows.find(id);
    const customer = statement
      ? await this.visible(statement.customer.id, actor)
      : null;
    const content = statement
      ? await this.contentOf(statement, actor.id)
      : null;
    if (statement === null || customer === null || content === null) {
      throw new NotFoundException('Statement not found');
    }
    return { statement, customer, content };
  }

  private async visible(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<StatementCustomer> {
    const customer = await this.rows.findCustomer(id);
    if (customer === null || !isCustomerVisibleTo(customer, actor)) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  /** What stops a link to this customer, or nothing. */
  private async sending(customer: StatementCustomer) {
    return {
      mailboxConnected: await this.mailboxConnected(),
      linkIsShownHere: linkIsShownHere(),
      missing: [
        ...(customer.contactEmailEnc === null ? (['EMAIL'] as const) : []),
        ...(identityFieldOf(customer) === null ? (['IDENTITY'] as const) : []),
      ],
    };
  }

  private async mailboxConnected(): Promise<boolean> {
    return (await this.mailbox.find())?.status === 'ACTIVE';
  }

  // ─── Preparing ───────────────────────────────────────────────────────────────────────────

  async prepare(dto: PrepareStatementDto, actor: AuthenticatedUser) {
    const customer = await this.visible(dto.customerId, actor);
    const from = calendarDay(dto.from);
    const to = calendarDay(dto.to);
    if (to < from) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_PERIOD_ENDS_BEFORE_IT_STARTS',
          'The last day of the period is before its first day.',
        ),
      );
    }
    if (to > todayInJordan()) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_PERIOD_STILL_TO_COME',
          'A statement covers days that have passed. Choose today or an earlier day as its last.',
        ),
      );
    }
    const { id } = await this.write(customer, from, to, {
      largeType: dto.largeType ?? false,
      scheduled: false,
      organizationId: actor.organizationId,
      userId: actor.id,
    });
    return { id };
  }

  /** @returns `empty`: nothing of his money or his policies falls in the period. */
  private async write(
    customer: StatementCustomer,
    from: Date,
    to: Date,
    input: {
      largeType: boolean;
      scheduled: boolean;
      organizationId: string;
      userId: string;
    },
  ): Promise<{ id: string }> {
    const content = await this.build(customer, from, to, input.organizationId);
    const names = await this.users.displayNamesForUserIds([input.userId]);
    const created = await this.rows.create({
      customerId: customer.id,
      periodFrom: from,
      periodTo: to,
      language: customer.languagePreference,
      largeType: input.largeType,
      contentEnc: await this.encryption.encrypt(
        'pii',
        JSON.stringify(content),
        {
          userId: input.userId,
          entityType: 'CustomerStatement',
          entityId: customer.id,
          field: 'contentEnc',
        },
      ),
      scheduled: input.scheduled,
      preparedByUserId: input.userId,
      preparedByNameShown: names.get(input.userId) ?? '',
    });
    await this.audit.record({
      userId: input.userId,
      action: 'CREATE',
      entityType: 'CustomerStatement',
      entityId: created.id,
      afterValue: {
        customerId: customer.id,
        periodFrom: isoDay(from),
        periodTo: isoDay(to),
        scheduled: input.scheduled,
      },
    });
    return created;
  }

  private async build(
    customer: StatementCustomer,
    from: Date,
    to: Date,
    organizationId: string,
  ): Promise<StatementContent> {
    const [rows, office, currencies, complaints] = await Promise.all([
      this.rows.rowsOf(customer.id),
      this.rows.office(organizationId),
      this.rows.currencyNames(),
      this.complaints.texts(organizationId),
    ]);
    return {
      ...statementFacts(rows, { from, to }),
      office: {
        name: { ar: office.legalNameAr, en: office.legalName },
        registrationNumber:
          pickCurrentTerm(office.licences)?.licenseNumber ?? null,
        phone: office.contact.complaintsContactPhone,
        email: office.contact.complaintsContactEmail,
        address: office.contact.complaintsContactAddress,
      },
      customer: { name: customer.legalName, number: customer.customerNumber },
      from: isoDay(from),
      to: isoDay(to),
      preparedOn: isoDay(todayInJordan()),
      currencyNames: Object.fromEntries(
        currencies.map((c) => [c.code, { ar: c.nameAr, en: c.nameEn }]),
      ),
      complaints,
    };
  }

  // ─── Sending: item 4, through module 4's channel and from the office's own mailbox ────────

  async send(id: string, evenIfArrived: boolean, actor: AuthenticatedUser) {
    const statement = await this.rows.find(id);
    if (statement === null || statement.contentEnc === null) {
      throw new NotFoundException('Statement not found');
    }
    const customer = await this.visible(statement.customer.id, actor);
    const { missing } = await this.sending(customer);
    if (missing.includes('EMAIL')) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_CUSTOMER_HAS_NO_EMAIL',
          'The customer has no registered e-mail, so there is nowhere to send the statement.',
        ),
      );
    }
    if (missing.includes('IDENTITY')) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_CUSTOMER_HAS_NO_IDENTITY',
          'The customer has no national, passport or registration number, so he could not open the page.',
        ),
      );
    }
    return this.sendLink(statement, customer, actor, evenIfArrived);
  }

  /** ⛔ The message carries the link and the office's name. No figure and no policy travels in it. */
  private async sendLink(
    statement: { id: string; language: 'AR' | 'EN' },
    customer: StatementCustomer,
    actor: { id: string; organizationId: string },
    evenIfArrived: boolean,
  ): Promise<{ outcome: EmailSendOutcome; devLink?: string }> {
    const office = await this.rows.office(actor.organizationId);
    let url = '';
    const outcome = await this.messages.deliver({
      message: {
        customerId: customer.id,
        kind: STATEMENT_MESSAGE_KIND,
        aboutEntityType: 'CustomerStatement',
        aboutEntityId: statement.id,
        sentByUserId: actor.id,
      },
      evenIfArrived,
      send: async () => {
        if (customer.contactEmailEnc === null) return 'SEND_FAILED';
        // Nothing can leave, so the link he holds from before stays as it is.
        if (!linkIsShownHere() && !(await this.mailboxConnected())) {
          return 'NOT_CONFIGURED';
        }
        // Written here, after «on its way»: a link that may have reached him is not closed before
        // somebody answered for it.
        const token = this.tokens.issueOpaqueSecret();
        const expiresAt = await this.durations.computeDueAt(
          MANDATE_LINK_EXPIRY_WORKFLOW,
          new Date(),
        );
        await this.rows.replaceLink({
          statementId: statement.id,
          tokenHash: token.hash,
          expiresAt,
        });
        // The page has to greet him in the language of this message before it knows who he is.
        const inEnglish = statement.language === 'EN' ? '?language=en' : '';
        url = `${this.email.appBaseUrl}${CUSTOMER_STATEMENT_PAGE_PATH}${inEnglish}#${token.raw}`;
        const result = await this.email.send({
          to: await this.encryption.decrypt('pii', customer.contactEmailEnc, {
            userId: actor.id,
            entityType: 'Customer',
            entityId: customer.id,
            field: 'contactEmailEnc',
          }),
          language: statement.language,
          actorUserId: actor.id,
          customerId: customer.id,
          template: {
            kind: STATEMENT_MESSAGE_KIND,
            params: {
              customerName: customer.legalName,
              officeName:
                statement.language === 'EN'
                  ? office.legalName
                  : office.legalNameAr || office.legalName,
              url,
              expiresAt,
            },
          },
        });
        return deliveryResult(result);
      },
      record: (result) => Promise.resolve(result),
    });
    return {
      outcome,
      ...(linkIsShownHere() && url !== '' ? { devLink: url } : {}),
    };
  }

  /** The paper in his hand, by post, or from the employee's own mailbox: what the system did not do. */
  async handOver(
    id: string,
    dto: HandOverStatementDto,
    actor: AuthenticatedUser,
  ) {
    const statement = await this.rows.find(id);
    if (statement === null) throw new NotFoundException('Statement not found');
    await this.visible(statement.customer.id, actor);
    const handedOn = calendarDay(dto.handedOn);
    if (
      handedOn > todayInJordan() ||
      handedOn < todayInJordan(statement.createdAt)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'STATEMENT_HAND_OVER_DAY_OUT_OF_RANGE',
          'It was handed over between the day it was prepared and today.',
        ),
      );
    }
    const names = await this.users.displayNamesForUserIds([actor.id]);
    const created = await this.rows.recordHandOver({
      statementId: id,
      handedOn,
      channel: dto.channel,
      recordedByUserId: actor.id,
      recordedByNameShown: names.get(actor.id) ?? '',
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CustomerStatementHandOver',
      entityId: created.id,
      afterValue: {
        statementId: id,
        handedOn: isoDay(handedOn),
        channel: dto.channel,
      },
    });
    return created;
  }

  // ─── His consent to the channel ──────────────────────────────────────────────────────────

  private async consentView(customerId: string) {
    const row = await this.rows.consentInForce(customerId);
    return row === null
      ? null
      : {
          givenOn: isoDay(row.givenOn),
          takenBy: row.takenBy,
          recordedByName: row.recordedByNameShown,
        };
  }

  async recordConsent(
    customerId: string,
    dto: RecordChannelConsentDto,
    actor: AuthenticatedUser,
  ) {
    const customer = await this.visible(customerId, actor);
    const givenOn = consentDay(dto.givenOn);
    const names = await this.users.displayNamesForUserIds([actor.id]);
    const created = await this.users.withCapabilityLocked(
      `customer-channel-consent:${customer.id}`,
      async () => {
        if ((await this.rows.consentInForce(customer.id)) !== null) {
          throw new ConflictException(
            refusal(
              'CHANNEL_CONSENT_ALREADY_RECORDED',
              'His consent to e-mail is recorded already and is still in force.',
            ),
          );
        }
        return this.rows.recordConsent({
          customerId: customer.id,
          givenOn,
          takenBy: dto.takenBy,
          recordedByUserId: actor.id,
          recordedByNameShown: names.get(actor.id) ?? '',
        });
      },
    );
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CustomerChannelConsent',
      entityId: created.id,
      afterValue: {
        customerId: customer.id,
        channel: 'EMAIL',
        givenOn: isoDay(givenOn),
        takenBy: dto.takenBy,
      },
    });
    return created;
  }

  async withdrawConsent(
    customerId: string,
    dto: WithdrawChannelConsentDto,
    actor: AuthenticatedUser,
  ) {
    const customer = await this.visible(customerId, actor);
    const withdrawnOn = consentDay(dto.withdrawnOn);
    const row = await this.rows.consentInForce(customer.id);
    const names = await this.users.displayNamesForUserIds([actor.id]);
    if (row !== null && withdrawnOn < row.givenOn) {
      throw new UnprocessableEntityException(
        refusal(
          'CHANNEL_CONSENT_WITHDRAWN_BEFORE_GIVEN',
          'The day he took it back is before the day he gave it.',
        ),
      );
    }
    if (
      row === null ||
      !(await this.rows.withdrawConsent(row.id, {
        withdrawnOn,
        withdrawnByUserId: actor.id,
        withdrawnByNameShown: names.get(actor.id) ?? '',
      }))
    ) {
      throw new ConflictException(
        refusal(
          'CHANNEL_CONSENT_NOT_IN_FORCE',
          'He has no consent to e-mail in force, so there is nothing to take back.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'CustomerChannelConsent',
      entityId: row.id,
      afterValue: { withdrawnOn: isoDay(withdrawnOn) },
    });
    return { withdrawn: true };
  }

  // ─── The office's own choice to send by itself ───────────────────────────────────────────

  async schedule() {
    const row = await this.rows.schedule();
    return {
      every: row?.statementSchedule ?? 'OFF',
      setAt: row?.statementScheduleSetAt?.toISOString() ?? null,
      customersWhoAgreed: await this.rows.consentsInForce(),
      mailboxConnected: await this.mailboxConnected(),
    };
  }

  async saveSchedule(dto: StatementScheduleDto, actor: AuthenticatedUser) {
    const before = (await this.rows.schedule())?.statementSchedule ?? 'OFF';
    await this.rows.saveSchedule({ every: dto.every, actorUserId: actor.id });
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'OfficeRegulatorySetting',
      entityId: actor.organizationId,
      beforeValue: { statementSchedule: before },
      afterValue: { statementSchedule: dto.every },
    });
    return this.schedule();
  }

  /**
   * One office's slice of the daily job: the last whole month or quarter, once per customer who agreed
   * to the channel. ⛔ Nothing leaves while the mailbox is not connected, and no period from before the
   * office chose this is sent.
   */
  async runSchedule(
    systemUserId: string,
    organizationId: string,
    now: Date = new Date(),
  ): Promise<{ sent: number; failed: number }> {
    const done = { sent: 0, failed: 0 };
    const setting = await this.rows.schedule();
    if (!setting?.statementScheduleSetAt) return done;
    const period = lastWholePeriod(
      setting.statementSchedule,
      todayInJordan(now),
    );
    if (
      period === null ||
      period.to < todayInJordan(setting.statementScheduleSetAt) ||
      !(await this.mailboxConnected())
    ) {
      return done;
    }
    const actor = { id: systemUserId, organizationId };
    const count = (outcome: EmailSendOutcome) => {
      if (outcome === 'SENT') done.sent += 1;
      else done.failed += 1;
    };
    const failed = (id: string, error: unknown) => {
      done.failed += 1;
      this.logger.error(
        `Scheduled statement for customer ${id} was not sent: ${(error as Error).name}`,
      );
    };
    for (const left of await this.rows.preparedAndNeverSent(
      period.from,
      period.to,
    )) {
      try {
        const customer = await this.rows.findCustomer(left.customerId);
        if (customer === null || customer.contactEmailEnc === null) continue;
        count((await this.sendLink(left, customer, actor, false)).outcome);
      } catch (error) {
        failed(left.customerId, error);
      }
    }
    const tried = new Set<string>();
    for (;;) {
      const due = (
        await this.rows.dueForSchedule(period.from, period.to, [...tried], 50)
      ).map((c) => c.id);
      if (due.length === 0) return done;
      for (const id of due) {
        tried.add(id);
        try {
          const customer = await this.rows.findCustomer(id);
          if (
            customer === null ||
            customer.contactEmailEnc === null ||
            identityFieldOf(customer) === null ||
            !(await this.somethingToSay(customer.id, period))
          ) {
            continue;
          }
          const created = await this.write(customer, period.from, period.to, {
            largeType: await this.rows.lastWasLarge(customer.id),
            scheduled: true,
            organizationId,
            userId: systemUserId,
          });
          const { outcome } = await this.sendLink(
            { id: created.id, language: customer.languagePreference },
            customer,
            actor,
            false,
          );
          count(outcome);
        } catch (error) {
          failed(id, error);
        }
      }
    }
  }

  private async somethingToSay(
    customerId: string,
    period: { from: Date; to: Date },
  ): Promise<boolean> {
    const facts = statementFacts(await this.rows.rowsOf(customerId), period);
    return (
      facts.policies.length +
        facts.otherParts.length +
        facts.payments.length +
        facts.refunds.length >
      0
    );
  }
}

const languageOf = (stored: 'AR' | 'EN') => (stored === 'EN' ? 'en' : 'ar');

function consentDay(day: string): Date {
  const parsed = calendarDay(day);
  if (parsed > todayInJordan()) {
    throw new UnprocessableEntityException(
      refusal(
        'CHANNEL_CONSENT_DAY_STILL_TO_COME',
        'His consent is recorded with a day that has come.',
      ),
    );
  }
  return parsed;
}

/** The last whole month or calendar quarter before this day. */
export function lastWholePeriod(
  every: 'OFF' | 'MONTHLY' | 'QUARTERLY',
  today: Date,
): { from: Date; to: Date } | null {
  if (every === 'OFF') return null;
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  const months = every === 'MONTHLY' ? 1 : 3;
  const end = every === 'MONTHLY' ? month : month - (month % 3);
  return {
    from: new Date(Date.UTC(year, end - months, 1)),
    to: new Date(Date.UTC(year, end, 0)),
  };
}

function view(row: StatementListRow, messages: { at: Date; state: string }[]) {
  const link = row.links[0];
  const last = messages.reduce<{ at: Date; state: string } | null>(
    (a, m) => (a === null || m.at > a.at ? m : a),
    null,
  );
  return {
    id: row.id,
    customer: {
      id: row.customer.id,
      name: row.customer.legalName,
      number: row.customer.customerNumber,
    },
    from: isoDay(row.periodFrom),
    to: isoDay(row.periodTo),
    language: row.language,
    largeType: row.largeType,
    scheduled: row.scheduled,
    preparedByName: row.preparedByNameShown,
    preparedAt: row.createdAt.toISOString(),
    /** The office's own day, not the universal one: the first day it can have been handed over. */
    preparedDay: isoDay(todayInJordan(row.createdAt)),
    link: link
      ? {
          expiresAt: link.expiresAt.toISOString(),
          openedAt: link.openedAt?.toISOString() ?? null,
          /** Owner decision 251: from its first opening it opens again until then. */
          readableUntil: link.readableUntil?.toISOString() ?? null,
          closedByWrongAnswers: link.closeReason === 'WRONG_ATTEMPTS',
          /** Written for a message that did not leave: he does not hold it, and the one before is closed. */
          neverLeft:
            !linkIsShownHere() &&
            link.closedAt === null &&
            last?.state === 'FAILED' &&
            link.createdAt >= last.at,
        }
      : null,
    handOvers: row.handOvers.map((h) => ({
      id: h.id,
      handedOn: isoDay(h.handedOn),
      channel: h.channel,
      recordedByName: h.recordedByNameShown,
    })),
  };
}
