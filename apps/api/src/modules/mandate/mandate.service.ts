import { workScope } from '../../common/work-cover';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Customer, MandateKind } from '@ibms/db';
import { uploadedName } from '../../common/content-disposition.util';
import { refusal } from '../../common/domain-refusal-codes';
import {
  PIPELINE_PAGE_SIZE,
  pageWindow,
  type Paginated,
} from '../../common/pagination';
import {
  canReadAllCustomerOwners,
  isCustomerVisibleTo,
} from '../../common/rbac-visibility.util';
import type { StoredFileInput } from '../../repositories/broker-relations.repository';
import {
  DocumentRepository,
  STORED_FILE_MAX_BYTES,
} from '../../repositories/document.repository';
import {
  MandateRepository,
  type CreateMandateInput,
  type MandateListView,
  type MandateRow,
} from '../../repositories/mandate.repository';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { signedCopyContentType } from '../insurer/insurer-agreement.config';
import type {
  ListMandatesQuery,
  MandatePaperDto,
  RequestMandateDto,
} from './dto/mandate.dto';
import { identityFieldOf } from './customer-identity';
import {
  MANDATE_ENDING_SOON_WORKFLOW,
  canBeWithdrawn,
  mandateState,
  officeDay,
  textKindOf,
} from './mandate.config';
import { SlaTimerService } from '../sla/sla-timer.service';
import { MandateLinkService, type LinkSent } from './mandate-link.service';
import { MandateTextService } from './mandate-text.service';
import { MandateWarningService } from './mandate-warning.service';
import { refuseStopped } from '../../common/stopped-reference';

function isoDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** PART 1 — the mandate, from its request to its withdrawal. */
@Injectable()
export class MandateService {
  private readonly logger = new Logger(MandateService.name);

  constructor(
    private readonly rows: MandateRepository,
    private readonly texts: MandateTextService,
    private readonly links: MandateLinkService,
    private readonly warnings: MandateWarningService,
    private readonly mailbox: OrganizationEmailIntegrationRepository,
    private readonly organizations: OrganizationRepository,
    private readonly documents: DocumentRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
    private readonly durations: SlaTimerService,
  ) {}

  // ─── Reading ─────────────────────────────────────────────────────────────────────────────

  async list(
    query: ListMandatesQuery,
    actor: AuthenticatedUser,
  ): Promise<
    Paginated<ReturnType<typeof mandateView>> & {
      counts: Record<MandateListView, number>;
      endingBy: string | null;
    }
  > {
    const now = new Date();
    const today = officeDay(now);
    const window = pageWindow(query.page, PIPELINE_PAGE_SIZE);
    const view = query.view ?? 'WAITING';
    const endingBy = await this.endingBy(now);
    const { rows, counts } = await this.rows.page({
      view,
      ownerUserId: canReadAllCustomerOwners(actor)
        ? null
        : workScope(actor, 'customers'),
      today,
      endingBy,
      skip: window.skip,
      take: window.take,
    });
    return {
      items: rows.map((row) => mandateView(row, now)),
      total: counts[view],
      counts,
      page: window.page,
      pageSize: window.take,
      /** «about to end» means up to this day; `null` while the office has stopped that duration. */
      endingBy: endingBy?.toISOString().slice(0, 10) ?? null,
    };
  }

  /** The office's own figure, from its durations table (owner decision 236). ⚠️ Counted from this
   * instant, not from midnight: a duration written this morning was not in force at midnight. */
  private async endingBy(now: Date): Promise<Date | null> {
    try {
      return officeDay(
        await this.durations.computeDueAt(MANDATE_ENDING_SOON_WORKFLOW, now),
      );
    } catch (error) {
      // The list itself never waits for a duration somebody switched off.
      if (error instanceof UnprocessableEntityException) return null;
      throw error;
    }
  }

  /** Everything the customer's file shows under «التفويض». */
  async forCustomer(customerId: string, actor: AuthenticatedUser) {
    const customer = await this.visibleCustomer(customerId, actor);
    const now = new Date();
    const rows = await this.rows.forCustomer(customerId);
    return {
      /** Named here: a reader of mandates may not hold the customer's file itself. */
      customerName: customer.legalName,
      mandates: rows.map((row) => mandateView(row, now)),
      warnings: await this.warnings.ofCustomer(customerId),
      requests: (await this.rows.customerRequests(customerId)).map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
      })),
      lines: await this.rows.allLines(),
      texts: await this.currentTexts(),
      /** What stops a request to this customer, or nothing. */
      missing: this.missingForLink(customer),
      channels: await this.channels(),
    };
  }

  private async currentTexts() {
    const mandate = await this.texts.inForce('MANDATE');
    const collection = await this.texts.inForce('CLAIMS_COLLECTION');
    return {
      MANDATE: {
        versionNumber: mandate.versionNumber,
        bodyAr: mandate.bodyAr,
      },
      CLAIMS_COLLECTION: {
        versionNumber: collection.versionNumber,
        bodyAr: collection.bodyAr,
      },
    };
  }

  /** Item 13: the paper is open exactly while the office's mailbox is not connected. */
  async channels() {
    const integration = await this.mailbox.find();
    return {
      emailConnected: integration?.status === 'ACTIVE',
      smsEnabled: this.warnings.smsEnabled,
    };
  }

  private missingForLink(customer: Customer): ('EMAIL' | 'IDENTITY')[] {
    return [
      ...(customer.contactEmailEnc === null ? (['EMAIL'] as const) : []),
      ...(identityFieldOf(customer) === null ? (['IDENTITY'] as const) : []),
    ];
  }

  async paper(id: string, actor: AuthenticatedUser) {
    const mandate = await this.visibleMandate(id, actor);
    if (mandate.signedDocumentId === null) {
      throw new NotFoundException('This mandate has no signed paper');
    }
    const document = await this.documents.findById(mandate.signedDocumentId);
    const stored = await this.documents.findStoredContent(
      mandate.signedDocumentId,
    );
    if (document === null || stored === null) {
      throw new NotFoundException('The signed paper was not found');
    }
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'Mandate',
      entityId: id,
      afterValue: { signedPaperOpened: true },
      isSensitiveDataAccess: true,
    });
    return { ...stored, fileName: document.fileName };
  }

  // ─── Asking ──────────────────────────────────────────────────────────────────────────────

  async request(
    dto: RequestMandateDto,
    actor: AuthenticatedUser,
  ): Promise<LinkSent & { id: string }> {
    const customer = await this.visibleCustomer(dto.customerId, actor);
    const missing = this.missingForLink(customer);
    if (missing.includes('EMAIL')) {
      throw new UnprocessableEntityException(
        refusal(
          'MANDATE_CUSTOMER_HAS_NO_EMAIL',
          'The customer has no registered e-mail, so there is nowhere to send the link.',
        ),
      );
    }
    if (missing.includes('IDENTITY')) {
      throw new UnprocessableEntityException(
        refusal(
          'MANDATE_CUSTOMER_HAS_NO_IDENTITY',
          'The customer has no national, passport or registration number, so he could not open the page.',
        ),
      );
    }
    const input = await this.terms(dto, dto.kind, customer, actor);
    const link = await this.links.prepare('CONFIRM', actor.id);
    const created = await this.rows.createRequested(input, link.row);
    if (created === null) {
      throw new ConflictException(
        refusal(
          'MANDATE_REQUEST_ALREADY_WAITING',
          'The customer has already been asked for this mandate and has not answered yet.',
        ),
      );
    }
    await this.recordCreation(created.id, input, 'CUSTOMER_LINK', actor);
    const sent = await this.links.send({
      mandateId: created.id,
      linkId: created.linkId,
      link,
      customer,
      customerName: input.customerNameShown,
      officeName: input.officeNameShown,
      actorUserId: actor.id,
    });
    return { id: created.id, ...sent };
  }

  /** Item 4 always, and item 13 only while the office's mailbox is not connected. */
  async recordPaper(
    dto: MandatePaperDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ): Promise<{ id: string }> {
    const customer = await this.visibleCustomer(dto.customerId, actor);
    if (dto.kind !== 'CLAIMS_COLLECTION') {
      const { emailConnected } = await this.channels();
      if (emailConnected) {
        throw new UnprocessableEntityException(
          refusal(
            'MANDATE_PAPER_CLOSED_MAILBOX_CONNECTED',
            "The office's mailbox is connected, so the customer confirms from the link sent to him.",
          ),
        );
      }
    }
    const stored = this.signedPaper(file);
    const input = await this.terms(
      { ...dto, lineIds: dto.lineIds.split(',') },
      dto.kind,
      customer,
      actor,
    );
    const created = await this.rows.createOnPaper(input, stored);
    await this.recordCreation(created.id, input, 'SIGNED_PAPER', actor);
    return created;
  }

  private signedPaper(file: Express.Multer.File | undefined): StoredFileInput {
    if (!file || file.buffer.byteLength === 0) {
      throw new UnprocessableEntityException(
        refusal('MANDATE_PAPER_MISSING', "Attach the customer's signed paper."),
      );
    }
    if (file.buffer.byteLength > STORED_FILE_MAX_BYTES) {
      throw new UnprocessableEntityException(
        refusal(
          'MANDATE_PAPER_TOO_LARGE',
          'The file is larger than 2 MB, which is the most a stored paper may be.',
        ),
      );
    }
    const contentType = signedCopyContentType(file.buffer);
    if (contentType === null) {
      throw new UnprocessableEntityException(
        refusal(
          'MANDATE_PAPER_NOT_PDF_OR_IMAGE',
          'The paper must be a PDF or an image (PNG or JPEG). It is read by its content, not its name.',
        ),
      );
    }
    return {
      fileName: uploadedName(file.originalname) || 'signed-mandate',
      contentType,
      bytes: file.buffer,
    };
  }

  /** The terms, checked: the lines, the dates, the request, and the mandate it replaces. */
  private async terms(
    dto: {
      opportunityId?: string;
      lineIds: string[];
      startsOn?: string;
      endsOn?: string;
      replacesMandateId?: string;
    },
    kind: MandateKind,
    customer: Customer,
    actor: AuthenticatedUser,
  ): Promise<CreateMandateInput> {
    const lineIds = [...new Set(dto.lineIds.map((id) => id.toLowerCase()))];
    const known = await this.rows.namedLines(lineIds);
    const lines = lineIds.flatMap((id) => known.get(id) ?? []);
    if (lines.length === 0 || lines.length !== lineIds.length) {
      throw new UnprocessableEntityException(
        refusal(
          'MANDATE_LINE_UNKNOWN',
          "Choose one line of insurance or more from this office's list.",
        ),
      );
    }

    const today = officeDay(new Date());
    const startsOn = dto.startsOn
      ? new Date(`${dto.startsOn.slice(0, 10)}T00:00:00.000Z`)
      : today;
    const endsOn = dto.endsOn
      ? new Date(`${dto.endsOn.slice(0, 10)}T00:00:00.000Z`)
      : null;
    if (endsOn !== null && (endsOn < startsOn || endsOn < today)) {
      throw new UnprocessableEntityException(
        refusal(
          'MANDATE_DATES_OUT_OF_ORDER',
          'The end date is before the start date, or has already passed.',
        ),
      );
    }

    let opportunityId: string | null = null;
    // The lines its request or the mandate it replaces already names are not chosen today.
    const heldLines: (string | null)[] = [];
    if (kind === 'ONE_REQUEST') {
      const opportunity = dto.opportunityId
        ? await this.rows.findOpportunity(dto.opportunityId)
        : null;
      if (opportunity === null || opportunity.customerId !== customer.id) {
        throw new UnprocessableEntityException(
          refusal(
            'MANDATE_REQUEST_NOT_CHOSEN',
            'Choose the request of this customer that the mandate is for.',
          ),
        );
      }
      opportunityId = opportunity.id;
      heldLines.push(
        ...(opportunity.insuranceProgram?.lines ?? []).map(
          (line) => line.insuranceLineId,
        ),
      );
    }

    let replacesMandateId: string | null = null;
    if (dto.replacesMandateId) {
      const old = await this.rows.find(dto.replacesMandateId);
      if (
        old === null ||
        old.customerId !== customer.id ||
        old.kind !== kind ||
        !canBeWithdrawn(mandateState(old, new Date()))
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'MANDATE_NOT_REPLACEABLE',
            'The mandate being changed is no longer in force. Ask for a new one.',
          ),
        );
      }
      replacesMandateId = old.id;
      heldLines.push(...old.lines.map((line) => line.insuranceLineId));
    }
    refuseStopped(await this.rows.stoppedLines(lineIds), heldLines);

    const office = await this.organizations.findById(customer.organizationId);
    return {
      customerId: customer.id,
      kind,
      opportunityId,
      text: await this.texts.inForce(textKindOf(kind)),
      customerNameShown: customer.legalName,
      officeNameShown: office?.legalNameAr ?? office?.legalName ?? '',
      startsOn,
      endsOn,
      replacesMandateId,
      lines,
      actor: await this.named(actor),
    };
  }

  /** A new link: the confirmation again while he has not answered, the withdrawal once he has. */
  async sendAgain(
    id: string,
    actor: AuthenticatedUser,
    evenIfArrived = false,
  ): Promise<LinkSent> {
    const mandate = await this.visibleMandate(id, actor);
    const state = mandateState(mandate, new Date());
    const purpose =
      state === 'AWAITING_CUSTOMER' && mandate.method === 'CUSTOMER_LINK'
        ? 'CONFIRM'
        : canBeWithdrawn(state)
          ? 'WITHDRAW'
          : null;
    if (purpose === null) {
      throw new UnprocessableEntityException(
        refusal(
          'MANDATE_LINK_NOT_NEEDED',
          'This mandate has ended or was answered, so there is no link to send for it.',
        ),
      );
    }
    const customer = await this.visibleCustomer(mandate.customerId, actor);
    if (this.missingForLink(customer).length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'MANDATE_CUSTOMER_HAS_NO_EMAIL',
          'The customer has no registered e-mail, so there is nowhere to send the link.',
        ),
      );
    }
    // Asked before a new link closes the one he may be holding.
    if (!evenIfArrived) await this.links.refuseOneCutOff(mandate.id, purpose);
    const link = await this.links.prepare(purpose, actor.id);
    const created = await this.rows.createLink(mandate.id, link.row);
    const sent = await this.links.send({
      mandateId: mandate.id,
      evenIfArrived,
      linkId: created.id,
      link,
      customer,
      customerName: mandate.customerNameShown,
      officeName: mandate.officeNameShown,
      actorUserId: actor.id,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'MandateLink',
      entityId: created.id,
      afterValue: { mandateId: mandate.id, purpose, outcome: sent.outcome },
    });
    return sent;
  }

  // ─── Ending ──────────────────────────────────────────────────────────────────────────────

  async cancel(id: string, actor: AuthenticatedUser): Promise<void> {
    const mandate = await this.visibleMandate(id, actor);
    const done = await this.rows.cancelRequest(
      mandate.id,
      await this.named(actor),
    );
    if (!done) {
      throw new ConflictException(
        refusal(
          'MANDATE_ALREADY_ANSWERED',
          'The customer has already answered, or the request was already cancelled.',
        ),
      );
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Mandate',
      entityId: mandate.id,
      afterValue: { event: 'REQUEST_CANCELLED' },
    });
  }

  /** Item 3 — at any time, with no condition: a note is offered and never asked for. */
  async withdraw(
    id: string,
    note: string | undefined,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const mandate = await this.visibleMandate(id, actor);
    if (!canBeWithdrawn(mandateState(mandate, new Date()))) {
      throw new ConflictException(
        refusal(
          'MANDATE_NOT_IN_FORCE',
          'This mandate is not in force, so there is nothing to withdraw.',
        ),
      );
    }
    const done = await this.rows.recordWithdrawal(
      mandate.id,
      await this.named(actor),
      note?.trim() || null,
    );
    if (!done) {
      throw new ConflictException(
        refusal(
          'MANDATE_NOT_IN_FORCE',
          'This mandate is not in force, so there is nothing to withdraw.',
        ),
      );
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Mandate',
      entityId: mandate.id,
      afterValue: { event: 'WITHDRAWAL_RECORDED' },
    });
  }

  // ─── Shared ──────────────────────────────────────────────────────────────────────────────

  private async named(actor: AuthenticatedUser) {
    const names = await this.users.displayNamesForUserIds([actor.id]);
    return { id: actor.id, name: names.get(actor.id) ?? actor.email };
  }

  private async visibleCustomer(id: string, actor: AuthenticatedUser) {
    const customer = await this.rows.findCustomer(id);
    if (customer === null || !isCustomerVisibleTo(customer, actor)) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  private async visibleMandate(id: string, actor: AuthenticatedUser) {
    const mandate = await this.rows.find(id);
    if (mandate === null || !isCustomerVisibleTo(mandate.customer, actor)) {
      throw new NotFoundException('Mandate not found');
    }
    return mandate;
  }

  private recordCreation(
    id: string,
    input: CreateMandateInput,
    method: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    return this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Mandate',
      entityId: id,
      afterValue: {
        customerId: input.customerId,
        kind: input.kind,
        method,
        textVersion: input.text.versionNumber,
        lines: input.lines.length,
        startsOn: isoDay(input.startsOn),
        endsOn: input.endsOn === null ? null : isoDay(input.endsOn),
        replacesMandateId: input.replacesMandateId,
      },
    });
  }

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (error) {
      this.logger.error(
        `Audit row for ${input.entityType} ${input.entityId} failed after the act was saved: ${(error as Error).message}`,
      );
    }
  }
}

/** One mandate as an employee's screen reads it. ⛔ Never a token, a hash or a link. */
export function mandateView(row: MandateRow, now: Date) {
  const state = mandateState(row, now);
  const purpose = state === 'AWAITING_CUSTOMER' ? 'CONFIRM' : 'WITHDRAW';
  const link = row.links.find((l) => l.purpose === purpose);
  return {
    id: row.id,
    customer: { id: row.customer.id, name: row.customer.legalName },
    kind: row.kind,
    onPaper: row.method === 'SIGNED_PAPER',
    state,
    lines: row.lines.map((line) => ({
      id: line.insuranceLineId ?? line.officeInsuranceLineId ?? line.id,
      nameAr: line.nameShown,
    })),
    opportunity:
      row.opportunity === null
        ? null
        : {
            id: row.opportunity.id,
            createdAt: row.opportunity.createdAt.toISOString(),
          },
    textVersionNumber: row.textVersion.versionNumber,
    textShown: row.textShown,
    startsOn: isoDay(row.startsOn),
    endsOn: row.endsOn === null ? null : isoDay(row.endsOn),
    signedPaper:
      row.signedDocument === null ? null : row.signedDocument.fileName,
    replacesMandateId: row.replacesMandateId,
    createdByName: row.createdByNameShown,
    createdAt: row.createdAt.toISOString(),
    canWithdraw: canBeWithdrawn(state),
    link:
      link === undefined
        ? null
        : {
            state:
              link.closedAt !== null
                ? (link.closeReason ?? 'ANSWERED')
                : link.expiresAt !== null && link.expiresAt <= now
                  ? 'EXPIRED'
                  : 'OPEN',
            sent: link.sendOutcome === 'SENT',
            // Its message began to leave and what became of it was never recorded.
            mayHaveArrived: link.sendOutcome === null,
            sentAt: link.sentAt?.toISOString() ?? null,
            expiresAt: link.expiresAt?.toISOString() ?? null,
          },
    events: row.events.map((event) => ({
      kind: event.kind,
      at: event.at.toISOString(),
      byName: event.actorNameShown,
      note: event.note,
    })),
  };
}
