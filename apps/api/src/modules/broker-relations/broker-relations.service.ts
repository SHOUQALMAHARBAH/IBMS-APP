import { RecordDeletionRepository } from '../../repositories/record-deletion.repository';
import {
  LOOSE_PAPER_WORKFLOW,
  NOTICE_LEAD_WORKFLOW,
  RecordDeletionService,
} from '../record-life/record-deletion.service';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { refusal } from '../../common/domain-refusal-codes';
import { isCustomerVisibleTo } from '../../common/rbac-visibility.util';
import { pageWindow } from '../../common/pagination';
import { uploadedName } from '../../common/content-disposition.util';
import { signedCopyContentType } from '../insurer/insurer-agreement.config';
import {
  DocumentRepository,
  STORED_FILE_MAX_BYTES,
} from '../../repositories/document.repository';
import { insurerNamePair } from '../../repositories/insurer-identity';
import { RenewalCaseRepository } from '../../repositories/renewal-case.repository';
import { RegulatoryActionRepository } from '../../repositories/regulatory-action.repository';
import { OPEN_RENEWAL_STATUSES } from '../renewal/renewal.config';
import { RenewalService } from '../renewal/renewal.service';
import { LicenseGateService } from '../compliance-risk/license-gate.service';
import { LegalValueService } from '../compliance-risk/legal-value.service';
import { calendarDay } from '../finance/money-day';
import {
  BrokerRelationsRepository,
  AnotherPartnerError,
  PaperGoneError,
  type AppointmentRow,
  type ArrivalRow,
  type BrokerListFilter,
  type CoBrokerageRow,
  type DepartureRow,
  type HeldPolicyRow,
  type LineRef,
  type StoredFileInput,
  type WindDownPolicyRow,
  type WindDownScanRow,
} from '../../repositories/broker-relations.repository';
import {
  ARRIVAL_AUTHORIZATION_KIND,
  BROKER_MOVE_MANAGE,
  CO_BROKERAGE_MANAGE,
  LICENSE_WIND_DOWN_MANAGE,
  WIND_DOWN_MAX_MONTHS_CODE,
  WRITTEN_REASON_MIN,
  customerOwnerScope,
  daysBetween,
  isIssued,
  isoDay,
  relationshipEnd,
  splitIsWhole,
  startOfDay,
  windDownServiceEnd,
} from './broker-relations.config';
import type {
  BrokerListQuery,
  BrokerMovesQuery,
  BrokerMoveTab,
  CoBrokerageConditionsDto,
  CoBrokerageListQuery,
  CompleteCoBrokerageDto,
  RecordAppointmentDto,
  RecordArrivalCompanyDto,
  RecordArrivalDto,
  RecordCoBrokerageDto,
  RecordDepartureDto,
  RecordHeldPolicyDto,
  RecordWindDownArrangementDto,
  WindDownListQuery,
} from './dto/broker-relations.dto';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { refuseStopped } from '../../common/stopped-reference';

type LineNameRow = {
  insuranceLine: { id: string; nameAr: string; nameEn: string } | null;
  officeInsuranceLine: { id: string; nameAr: string; nameEn: string } | null;
};

function lineView(row: LineNameRow) {
  const line = row.insuranceLine ?? row.officeInsuranceLine;
  return line === null
    ? null
    : { id: line.id, nameAr: line.nameAr, nameEn: line.nameEn };
}

function linesView(rows: LineNameRow[]) {
  return rows.flatMap((row) => {
    const view = lineView(row);
    return view === null ? [] : [view];
  });
}

function paperView(document: { id: string; fileName: string } | null) {
  return document === null
    ? null
    : { documentId: document.id, fileName: document.fileName };
}

function dayOrNull(value: Date | null): string | null {
  return value === null ? null : isoDay(value);
}

/**
 * What is still owed for a contract, from its latest arrangement. ONE function for the row that
 * is drawn and for the sorting of the list into its two states, so the two cannot disagree.
 */
function windDownMissing(
  arrangement: {
    kind: 'OTHER_LICENSED_BROKER' | 'INSURER';
    customerConsentDocumentId: string | null;
    insurerToldOn: Date | null;
  } | null,
) {
  return {
    arrangement: arrangement === null,
    customerConsent:
      arrangement !== null &&
      arrangement.kind === 'OTHER_LICENSED_BROKER' &&
      arrangement.customerConsentDocumentId === null,
    insurerTold: arrangement !== null && arrangement.insurerToldOn === null,
  };
}

function windDownIsOpen(row: WindDownScanRow): boolean {
  const missing = windDownMissing(row.windDownArrangements[0] ?? null);
  return missing.arrangement || missing.customerConsent || missing.insurerTold;
}

function hasReason(value: string | null | undefined): boolean {
  return (value ?? '').trim().length >= WRITTEN_REASON_MIN;
}

/**
 * MODULE 13 part 1 — customers moving between brokers, co-brokerage, and the contracts served
 * after a licence is suspended or cancelled.
 *
 * Three things hold everywhere below:
 *  - ⛔ a letter from this office is never the customer's authorization (item 1);
 *  - nothing here is a `Policy`, an invoice or a commission entry, so nothing here enters the
 *    office's premiums, commission or figures (item 2);
 *  - no method reads or names another office of this system (owner decision 224/1).
 */
@Injectable()
export class BrokerRelationsService {
  private readonly logger = new Logger(BrokerRelationsService.name);

  constructor(
    private readonly rows: BrokerRelationsRepository,
    private readonly documents: DocumentRepository,
    private readonly audit: AuditService,
    private readonly renewalCases: RenewalCaseRepository,
    private readonly renewal: RenewalService,
    private readonly licenseGate: LicenseGateService,
    private readonly legalValues: LegalValueService,
    private readonly regulatoryActions: RegulatoryActionRepository,
    private readonly deletionRows: RecordDeletionRepository,
    private readonly deletions: RecordDeletionService,
  ) {}

  // ─── Shared checks ───────────────────────────────────────────────────────────────────────

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Broker relations: audit row for ${input.entityType} ${input.entityId} failed: ${(err as Error).message}`,
      );
    }
  }

  /** The customer, when this actor may see him — otherwise «not found», never «not yours». */
  private async visibleCustomer(id: string, actor: AuthenticatedUser) {
    const customer = await this.rows.findCustomer(id);
    if (customer === null || !isCustomerVisibleTo(customer, actor)) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  private async knownInsurer(id: string): Promise<void> {
    if (!(await this.rows.insurerExists(id))) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_INSURER_UNKNOWN',
          "The chosen insurance company is not in this office's list.",
        ),
      );
    }
  }

  private async knownLines(ids: readonly string[]): Promise<LineRef[]> {
    const unique = [...new Set(ids.map((id) => id.toLowerCase()))];
    const known = await this.rows.knownLines(unique);
    const refs = unique.map((id) => known.get(id));
    if (refs.some((ref) => ref === undefined)) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_LINE_UNKNOWN',
          "One of the chosen lines of insurance is not in this office's list.",
        ),
      );
    }
    refuseStopped(await this.rows.stoppedLines(unique));
    return refs as LineRef[];
  }

  private notInFuture(value: Date, now: Date): void {
    if (startOfDay(value) > todayInJordan(now)) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_DATE_IN_FUTURE',
          'This date has not come yet. Record what has already happened.',
        ),
      );
    }
  }

  private inOrder(earlier: Date, later: Date): void {
    if (startOfDay(later) < startOfDay(earlier)) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_DATES_OUT_OF_ORDER',
          'The dates are out of order: a step is dated before the step that comes before it.',
        ),
      );
    }
  }

  private fileFrom(
    file: Express.Multer.File | undefined,
    fallbackStem: string,
  ): StoredFileInput | null {
    if (!file || file.buffer.byteLength === 0) return null;
    if (file.buffer.byteLength > STORED_FILE_MAX_BYTES) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_FILE_TOO_LARGE',
          'The file is larger than 2 MB, which is the most a stored paper may be.',
        ),
      );
    }
    const contentType = signedCopyContentType(file.buffer);
    if (contentType === null) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_FILE_NOT_PDF_OR_IMAGE',
          'The paper must be a PDF or an image (PNG or JPEG). The file is read by its content, not by its name.',
        ),
      );
    }
    const extension =
      contentType === 'application/pdf'
        ? 'pdf'
        : contentType === 'image/png'
          ? 'png'
          : 'jpg';
    return {
      fileName:
        uploadedName(file.originalname) || `${fallbackStem}.${extension}`,
      contentType,
      bytes: file.buffer,
    };
  }

  // ─── Views ───────────────────────────────────────────────────────────────────────────────

  private arrivalView(row: ArrivalRow, names: Map<string, string>) {
    return {
      id: row.id,
      customer: { id: row.customer.id, name: row.customer.legalName },
      insurer: { id: row.insurerId, ...insurerNamePair(row.insurer) },
      lines: linesView(row.lines),
      authorizationSignedOn: isoDay(row.authorizationSignedOn),
      authorizationPaper: paperView(row.authorizationDocument),
      customerToldCompanyOn: dayOrNull(row.customerToldCompanyOn),
      companyAnswer: row.companyAnswer,
      companyAnsweredOn: dayOrNull(row.companyAnsweredOn),
      companyAnswerNote: row.companyAnswerNote,
      recordedByName: names.get(row.recordedByUserId) ?? null,
      recordedAt: row.recordedAt.toISOString(),
    };
  }

  private heldView(row: HeldPolicyRow, now: Date) {
    return {
      id: row.id,
      customer: { id: row.customer.id, name: row.customer.legalName },
      insurer: { id: row.insurerId, ...insurerNamePair(row.insurer) },
      line: lineView(row),
      policyNumber: row.policyNumber,
      endsOn: isoDay(row.endsOn),
      daysLeft: daysBetween(now, row.endsOn),
      renewalOpportunityId: row.renewalOpportunityId,
      renewalRaisedAt: row.renewalRaisedAt?.toISOString() ?? null,
      recordedAt: row.recordedAt.toISOString(),
    };
  }

  private appointmentView(row: AppointmentRow, names: Map<string, string>) {
    return {
      id: row.id,
      customer: { id: row.customer.id, name: row.customer.legalName },
      lines: linesView(row.lines),
      signedOn: isoDay(row.signedOn),
      validFrom: isoDay(row.validFrom),
      validTo: dayOrNull(row.validTo),
      letter: paperView(row.document),
      recordedByName: names.get(row.recordedByUserId) ?? null,
      recordedAt: row.recordedAt.toISOString(),
    };
  }

  private async departureViews(
    rows: DepartureRow[],
    names: Map<string, string>,
  ) {
    const inForce = await this.rows.policiesInForce(
      rows.map((row) => row.customerId),
    );
    return rows.map((row) => {
      const platform = new Set(
        row.lines.flatMap((l) =>
          l.insuranceLineId ? [l.insuranceLineId] : [],
        ),
      );
      const office = new Set(
        row.lines.flatMap((l) =>
          l.officeInsuranceLineId ? [l.officeInsuranceLineId] : [],
        ),
      );
      const mine = inForce.filter((p) => p.customerId === row.customerId);
      const served = mine.filter(
        (p) =>
          (p.insuranceLineId !== null && platform.has(p.insuranceLineId)) ||
          (p.officeInsuranceLineId !== null &&
            office.has(p.officeInsuranceLineId)),
      );
      const end = relationshipEnd({
        leftOn: row.leftOn,
        servedPolicyEnds: served.map((p) => p.expiryDate),
        remainingPolicies: mine.length - served.length,
      });
      return {
        id: row.id,
        customer: { id: row.customer.id, name: row.customer.legalName },
        lines: linesView(row.lines),
        leftOn: isoDay(row.leftOn),
        note: row.note,
        paper: paperView(row.document),
        /** The policies still served until they end — nothing was deleted or closed. */
        servedPolicies: served.map((p) => ({
          id: p.id,
          policyNumber: p.policyNumber,
          insuranceLine: p.insuranceLine,
          // The stored word is English: the Arabic screen is sent the line's Arabic name.
          insuranceLineAr: insuranceLineNameAr(p),
          expiryDate: dayOrNull(p.expiryDate),
        })),
        /**
         * When the relationship ends — which is when the retention period starts counting. It is
         * the end of the last served policy, never the day of the leaving note.
         */
        relationship:
          end.state === 'ENDS'
            ? { state: end.state, on: isoDay(end.on) }
            : { state: end.state, on: null },
        recordedByName: names.get(row.recordedByUserId) ?? null,
        recordedAt: row.recordedAt.toISOString(),
      };
    });
  }

  // ─── Reading ─────────────────────────────────────────────────────────────────────────────

  /**
   * Everything recorded about customers and other brokers — for one customer, or for every
   * customer this actor may see.
   */
  /** The lines and companies a recording form chooses from, each by its name. */
  private async choices() {
    const { lines, insurers } = await this.rows.choices();
    return {
      lines,
      insurers: insurers
        .map((row) => ({ id: row.id, ...insurerNamePair(row.identity) }))
        .sort((x, y) =>
          (x.legalNameAr ?? x.legalName).localeCompare(
            y.legalNameAr ?? y.legalName,
            'ar',
          ),
        ),
    };
  }

  /** What this reader's lists are narrowed by — visibility included, in the query itself. */
  private listFilter(
    query: BrokerListQuery,
    actor: AuthenticatedUser,
  ): BrokerListFilter {
    return {
      ownerUserId: customerOwnerScope(actor),
      customerId: query.customerId,
      search: query.search,
    };
  }

  private async movePage(
    tab: BrokerMoveTab,
    filter: BrokerListFilter,
    window: { take: number; skip: number },
    now: Date,
  ) {
    if (tab === 'held') {
      const rows = await this.rows.pageHeldPolicies(filter, window);
      return rows.map((row) => this.heldView(row, now));
    }
    if (tab === 'departures') {
      const rows = await this.rows.pageDepartures(filter, window);
      return this.departureViews(
        rows,
        await this.rows.userNames(rows.map((r) => r.recordedByUserId)),
      );
    }
    if (tab === 'appointments') {
      const rows = await this.rows.pageAppointments(filter, window);
      const names = await this.rows.userNames(
        rows.map((r) => r.recordedByUserId),
      );
      return rows.map((row) => this.appointmentView(row, names));
    }
    const rows = await this.rows.pageArrivals(filter, window);
    const names = await this.rows.userNames(
      rows.map((r) => r.recordedByUserId),
    );
    return rows.map((row) => this.arrivalView(row, names));
  }

  /**
   * ONE page of ONE of the four lists — arrivals unless another is asked for — with the count
   * of all four, for one customer or for every customer this actor may see.
   *
   * MODULE 13 LEFTOVER 4: the search (the customer's name), the reader's visibility and the
   * page window are all in the query. Pages are counted from ZERO, as everywhere.
   */
  async overview(query: BrokerMovesQuery, actor: AuthenticatedUser) {
    if (query.customerId) await this.visibleCustomer(query.customerId, actor);
    const filter = this.listFilter(query, actor);
    const tab: BrokerMoveTab = query.tab ?? 'arrivals';
    const window = pageWindow(query.page, query.pageSize);
    const now = new Date();
    const mayManage = actor.permissions.has(BROKER_MOVE_MANAGE);
    const [counts, items] = await Promise.all([
      this.rows.moveCounts(filter),
      this.movePage(tab, filter, window, now),
    ]);
    // Item 4 — a customer may be with two brokers on different lines. For ONE customer the
    // office's own policies in force are sent beside the ones he holds through another broker,
    // so the screen shows both sides at once — whichever list and page is being read.
    const [own, heldElsewhere] = query.customerId
      ? await Promise.all([
          this.rows.policiesInForce([query.customerId]),
          this.rows.heldPoliciesOfCustomer(query.customerId),
        ])
      : [[], []];
    return {
      mayManage,
      ownPoliciesInForce: own.map((p) => ({
        id: p.id,
        policyNumber: p.policyNumber,
        insuranceLine: p.insuranceLine,
        // The stored word is English: the Arabic screen is sent the line's Arabic name.
        insuranceLineAr: insuranceLineNameAr(p),
        expiryDate: dayOrNull(p.expiryDate),
      })),
      heldElsewhere: heldElsewhere.map((row) => this.heldView(row, now)),
      renewalLeadDays: await this.renewalLeadDays(now),
      choices: mayManage ? await this.choices() : null,
      tab,
      counts,
      items,
      total: counts[tab],
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  // ─── Item 1 — a customer arrives from another broker ─────────────────────────────────────

  async recordArrival(
    dto: RecordArrivalDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    /*
     * ⛔ THE ANTI-POACHING RULE, AND THE FIRST CHECK ON PURPOSE. The customer tells the company
     * himself, with a written authorization he signed. A letter from the new office is never
     * that authorization: if it were, any office could move another office's customers by
     * writing a letter, and this system would be the tool. Refused before anything is read.
     */
    if (
      dto.authorizationKind !== undefined &&
      dto.authorizationKind !== ARRIVAL_AUTHORIZATION_KIND
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_NEW_OFFICE_LETTER_NOT_ACCEPTED',
          "A letter from the new office is never accepted as the customer's authorization. The customer tells the company himself, with a written authorization he signed.",
        ),
      );
    }
    const stored = this.fileFrom(file, 'customer-authorization');
    if (stored === null) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_AUTHORIZATION_FILE_REQUIRED',
          'Attach the written authorization the customer signed. Without the signed file the arrival is not recorded.',
        ),
      );
    }
    const customer = await this.visibleCustomer(dto.customerId, actor);
    await this.knownInsurer(dto.insurerId);
    const lines = await this.knownLines(dto.lineIds.split(','));
    const now = new Date();
    const signedOn = new Date(dto.authorizationSignedOn);
    this.notInFuture(signedOn, now);
    const toldOn = dto.customerToldCompanyOn
      ? new Date(dto.customerToldCompanyOn)
      : null;
    if (toldOn !== null) {
      this.notInFuture(toldOn, now);
      this.inOrder(signedOn, toldOn);
    }

    const row = await this.rows.createArrival({
      customerId: customer.id,
      insurerId: dto.insurerId,
      authorizationSignedOn: startOfDay(signedOn),
      customerToldCompanyOn: toldOn === null ? null : startOfDay(toldOn),
      lines,
      file: stored,
      recordedByUserId: actor.id,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'BrokerArrival',
      entityId: row.id,
      afterValue: {
        customerId: row.customerId,
        insurerId: row.insurerId,
        authorizationSignedOn: isoDay(row.authorizationSignedOn),
        authorizationDocumentId: row.authorizationDocumentId,
        lineCount: row.lines.length,
      },
    });
    return this.arrivalView(row, await this.rows.userNames([actor.id]));
  }

  /** The date the customer told the company, and the company's answer when it comes. */
  async recordArrivalCompany(
    id: string,
    dto: RecordArrivalCompanyDto,
    actor: AuthenticatedUser,
  ) {
    const arrival = await this.rows.findArrival(id);
    if (arrival === null || !isCustomerVisibleTo(arrival.customer, actor)) {
      throw new NotFoundException('Arrival record not found');
    }
    const now = new Date();
    // Decision 235/11 — `null` is the reader emptying the box: the date is cleared. Not sent, it
    // stays as it is.
    const clearsToldOn = dto.customerToldCompanyOn === null;
    const toldOn = clearsToldOn
      ? null
      : dto.customerToldCompanyOn
        ? new Date(dto.customerToldCompanyOn)
        : arrival.customerToldCompanyOn;
    if (dto.customerToldCompanyOn && toldOn !== null) {
      this.notInFuture(toldOn, now);
      this.inOrder(arrival.authorizationSignedOn, toldOn);
    }
    if (
      (dto.companyAnswer === undefined) !==
      (dto.companyAnsweredOn === undefined)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_ANSWER_NEEDS_DATE',
          "Record the company's answer together with the date it answered.",
        ),
      );
    }
    const answeredOn = dto.companyAnsweredOn
      ? new Date(dto.companyAnsweredOn)
      : null;
    if (answeredOn !== null) {
      this.notInFuture(answeredOn, now);
      this.inOrder(toldOn ?? arrival.authorizationSignedOn, answeredOn);
    }
    const row = await this.rows.updateArrivalCompany(id, {
      ...(clearsToldOn ? { customerToldCompanyOn: null } : {}),
      ...(dto.customerToldCompanyOn && toldOn !== null
        ? { customerToldCompanyOn: startOfDay(toldOn) }
        : {}),
      ...(dto.companyAnswer && answeredOn !== null
        ? {
            companyAnswer: dto.companyAnswer,
            companyAnsweredOn: startOfDay(answeredOn),
            companyAnswerNote: dto.companyAnswerNote ?? null,
          }
        : {}),
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'BrokerArrival',
      entityId: row.id,
      beforeValue: {
        customerToldCompanyOn: dayOrNull(arrival.customerToldCompanyOn),
        companyAnswer: arrival.companyAnswer,
        companyAnsweredOn: dayOrNull(arrival.companyAnsweredOn),
      },
      afterValue: {
        customerToldCompanyOn: dayOrNull(row.customerToldCompanyOn),
        companyAnswer: row.companyAnswer,
        companyAnsweredOn: dayOrNull(row.companyAnsweredOn),
      },
    });
    return this.arrivalView(
      row,
      await this.rows.userNames([row.recordedByUserId]),
    );
  }

  // ─── Item 2 — a policy held through another broker ───────────────────────────────────────

  async recordHeldPolicy(dto: RecordHeldPolicyDto, actor: AuthenticatedUser) {
    const customer = await this.visibleCustomer(dto.customerId, actor);
    await this.knownInsurer(dto.insurerId);
    const [line] = await this.knownLines([dto.lineId]);
    const now = new Date();
    const endsOn = startOfDay(new Date(dto.endsOn));
    if (endsOn < todayInJordan(now)) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_HELD_POLICY_ALREADY_ENDED',
          'This policy has already ended. Only a policy still in force is recorded as held through another broker.',
        ),
      );
    }
    if (dto.arrivalId) {
      const arrival = await this.rows.findArrival(dto.arrivalId);
      if (arrival === null || arrival.customerId !== customer.id) {
        throw new UnprocessableEntityException(
          refusal(
            'BROKER_MOVE_ARRIVAL_NOT_THIS_CUSTOMER',
            'The arrival record named belongs to another customer.',
          ),
        );
      }
    }
    const row = await this.rows.createHeldPolicy({
      customerId: customer.id,
      arrivalId: dto.arrivalId ?? null,
      insurerId: dto.insurerId,
      line,
      policyNumber: dto.policyNumber?.trim() || null,
      endsOn,
      recordedByUserId: actor.id,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'PolicyHeldThroughAnotherBroker',
      entityId: row.id,
      afterValue: {
        customerId: row.customerId,
        insurerId: row.insurerId,
        endsOn: isoDay(row.endsOn),
      },
    });
    // Already inside the window: the opportunity is raised now rather than tonight.
    await this.raiseDueRenewals(actor.id, now);
    const fresh = await this.rows.findHeldPolicy(row.id);
    return this.heldView(fresh ?? row, now);
  }

  /** The office-wide renewal window in days, as its durations row counts it. NULL with none. */
  private async renewalLeadDays(now: Date): Promise<number | null> {
    const today = todayInJordan(now);
    const window = await this.renewal.window(now);
    return window === null
      ? null
      : Math.round(
          (window.officeWideEnd.getTime() - today.getTime()) / 86_400_000,
        );
  }

  /**
   * Raise a renewal opportunity for every held policy that ends within the lead time and has
   * none yet. Run nightly per office, and once on recording. ⛔ The opportunity carries no
   * premium and belongs to no policy: it is a reminder that this customer's cover elsewhere is
   * about to end, and it enters no premium, commission or loss figure.
   */
  async raiseDueRenewals(
    actorUserId: string,
    now: Date = new Date(),
  ): Promise<{ raised: number }> {
    const today = todayInJordan(now);
    // MODULE 18 ITEM 2 — the office's own window, and its own figure for a line it named. With
    // no window in force nothing is raised: no figure of the code stands in for the office's.
    const window = await this.renewal.window(now);
    if (window === null) return { raised: 0 };
    const lineEnd = new Map(
      window.perLine.map((line) => [line.insuranceLineId, line.windowEnd]),
    );
    const latest = window.perLine.reduce(
      (end, line) => (line.windowEnd > end ? line.windowEnd : end),
      window.officeWideEnd,
    );
    const due = (
      await this.rows.heldPoliciesDueForRenewal(latest, today)
    ).filter(
      (held) =>
        held.endsOn.getTime() <=
        (
          (held.insuranceLineId
            ? lineEnd.get(held.insuranceLineId)
            : undefined) ?? window.officeWideEnd
        ).getTime(),
    );
    let raised = 0;
    for (const held of due) {
      try {
        const opportunityId = await this.rows.raiseRenewalOpportunity({
          heldPolicyId: held.id,
          customerId: held.customerId,
          createdByUserId: actorUserId,
          now,
        });
        if (opportunityId === null) continue;
        raised += 1;
        await this.safeAudit({
          userId: actorUserId,
          action: 'CREATE',
          entityType: 'Opportunity',
          entityId: opportunityId,
          afterValue: {
            customerId: held.customerId,
            isRenewal: true,
            raisedForPolicyHeldThroughAnotherBroker: held.id,
          },
        });
      } catch (err) {
        this.logger.error(
          `Held policy ${held.id}: renewal opportunity not raised — ${(err as Error).message}`,
        );
      }
    }
    return { raised };
  }

  // ─── Item 5 — a customer leaves ──────────────────────────────────────────────────────────

  async recordDeparture(
    dto: RecordDepartureDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    const stored = this.fileFrom(file, 'customer-leaving');
    const customer = await this.visibleCustomer(dto.customerId, actor);
    const lines = await this.knownLines(dto.lineIds.split(','));
    const now = new Date();
    const leftOn = new Date(dto.leftOn);
    this.notInFuture(leftOn, now);

    const row = await this.rows.createDeparture({
      customerId: customer.id,
      leftOn: startOfDay(leftOn),
      note: dto.note?.trim() || null,
      lines,
      file: stored,
      recordedByUserId: actor.id,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CustomerDeparture',
      entityId: row.id,
      afterValue: {
        customerId: row.customerId,
        leftOn: isoDay(row.leftOn),
        lineCount: row.lines.length,
        documentId: row.documentId,
      },
    });

    /*
     * The renewal reminders for these lines stop. Two halves: the nightly sweep opens no NEW
     * case for a departed line (`RenewalCaseRepository.findRenewalCandidates`), and a case
     * ALREADY open is moved to «lapsed» here, through the renewal workflow's own transition —
     * which also resolves its deadline. ⛔ The policy itself is not touched: it stays in force
     * and served until it ends, and nothing is deleted.
     */
    const open = await this.renewalCases.findOpenCasesOnLines(
      customer.id,
      lines,
      [...OPEN_RENEWAL_STATUSES],
    );
    for (const renewalCase of open) {
      try {
        await this.renewal.closeForDeparture(renewalCase.id, actor.id);
      } catch (err) {
        this.logger.error(
          `Departure ${row.id}: renewal case ${renewalCase.id} was not lapsed — ${(err as Error).message}`,
        );
      }
    }
    const [view] = await this.departureViews(
      [row],
      await this.rows.userNames([actor.id]),
    );
    return { ...view, renewalCasesStopped: open.length };
  }

  // ─── Item 7 — the sole-broker appointment letter ─────────────────────────────────────────

  async recordAppointment(
    dto: RecordAppointmentDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    const stored = this.fileFrom(file, 'appointment-letter');
    if (stored === null) {
      throw new UnprocessableEntityException(
        refusal(
          'BROKER_MOVE_LETTER_FILE_REQUIRED',
          'Attach the appointment letter the customer signed. The letter is stored as it is and is never generated here.',
        ),
      );
    }
    const customer = await this.visibleCustomer(dto.customerId, actor);
    const lines = await this.knownLines(dto.lineIds.split(','));
    const now = new Date();
    const signedOn = new Date(dto.signedOn);
    const validFrom = new Date(dto.validFrom);
    const validTo = dto.validTo ? new Date(dto.validTo) : null;
    this.notInFuture(signedOn, now);
    if (validTo !== null) this.inOrder(validFrom, validTo);

    const row = await this.rows.createAppointment({
      customerId: customer.id,
      signedOn: startOfDay(signedOn),
      validFrom: startOfDay(validFrom),
      validTo: validTo === null ? null : startOfDay(validTo),
      lines,
      file: stored,
      recordedByUserId: actor.id,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'SoleBrokerAppointment',
      entityId: row.id,
      afterValue: {
        customerId: row.customerId,
        signedOn: isoDay(row.signedOn),
        validFrom: isoDay(row.validFrom),
        validTo: dayOrNull(row.validTo),
        documentId: row.documentId,
        lineCount: row.lines.length,
      },
    });
    return this.appointmentView(row, await this.rows.userNames([actor.id]));
  }

  /** A paper of a customer's move — served only here, to a reader of that customer, audited. */
  async movePaper(documentId: string, actor: AuthenticatedUser) {
    const owner = await this.rows.customerOfMovePaper(documentId);
    if (
      owner === null ||
      !isCustomerVisibleTo(
        { id: owner.customerId, ownerUserId: owner.ownerUserId },
        actor,
      )
    ) {
      throw new NotFoundException('Paper not found');
    }
    return this.servedFile(documentId, owner.kind, actor);
  }

  private async servedFile(
    documentId: string,
    entityType: string,
    actor: AuthenticatedUser,
  ) {
    const [document, stored] = await Promise.all([
      this.documents.findById(documentId),
      this.documents.findStoredContent(documentId),
    ]);
    if (document === null || stored === null) {
      throw new NotFoundException('Paper not found');
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'READ',
      entityType,
      entityId: documentId,
      isSensitiveDataAccess: true,
      afterValue: { documentId },
    });
    return { ...stored, fileName: document.fileName };
  }

  // ─── Item 8 — co-brokerage (art. 16/ط) ───────────────────────────────────────────────────

  private coBrokerageView(row: CoBrokerageRow, names: Map<string, string>) {
    const licensed =
      !!row.otherBrokerLicenseNumber?.trim() &&
      row.otherBrokerLicenseExpiresOn !== null;
    const today = todayInJordan();
    const conditions = {
      otherBrokerLicensed: {
        met: licensed,
        licenseNumber: row.otherBrokerLicenseNumber,
        licenseExpiresOn: dayOrNull(row.otherBrokerLicenseExpiresOn),
        /** Declared, never blocked: the licence on record has passed its expiry date. */
        licenseExpired:
          row.otherBrokerLicenseExpiresOn !== null &&
          row.otherBrokerLicenseExpiresOn < today,
        missingReason: licensed ? null : row.licenseMissingReason,
      },
      customerConsent: {
        met: row.customerConsentDocumentId !== null,
        paper: paperView(row.customerConsentDocument),
        missingReason:
          row.customerConsentDocumentId !== null
            ? null
            : row.customerConsentMissingReason,
      },
      insurerConsent: {
        met: row.insurerConsentDocumentId !== null,
        paper: paperView(row.insurerConsentDocument),
        missingReason:
          row.insurerConsentDocumentId !== null
            ? null
            : row.insurerConsentMissingReason,
      },
      signedAgreement: {
        met: row.agreementDocumentId !== null,
        paper: paperView(row.agreementDocument),
        missingReason:
          row.agreementDocumentId !== null ? null : row.agreementMissingReason,
      },
    };
    return {
      id: row.id,
      customer: { id: row.customer.id, name: row.customer.legalName },
      insurer: { id: row.insurerId, ...insurerNamePair(row.insurer) },
      subject: row.subject,
      otherBrokerName: row.otherBrokerName,
      conditions,
      conditionsMet: Object.values(conditions).filter((c) => c.met).length,
      duties: row.duties,
      partner: { id: row.partner.id, name: row.partner.name },
      signedOn: dayOrNull(row.signedOn),
      /** The policies whose received commission it splits, and since when it governs each. */
      policies: row.splits.map((s) => ({
        splitId: s.id,
        id: s.policy.id,
        policyNumber: s.policy.policyNumber,
        issued: isIssued(s.policy),
        governsFrom: dayOrNull(s.governsFrom),
      })),
      /** A policy is issued under it: its split, its partner, its paper and its day do not change any more. */
      splitIsFixed: row.splits.some((s) => isIssued(s.policy)),
      ourSharePercent: row.ourSharePercent?.toString() ?? null,
      otherSharePercent: row.otherSharePercent?.toString() ?? null,
      recordedByName: names.get(row.recordedByUserId) ?? null,
      recordedAt: row.recordedAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private refuseSecondBroker(dto: CoBrokerageConditionsDto): void {
    if (dto.secondBrokerNumberOnSchedule !== undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'CO_BROKERAGE_SECOND_BROKER_ON_SCHEDULE_REFUSED',
          'One broker registration number is fixed on a policy schedule. A second broker is never added to it; joint work is recorded in this agreement instead.',
        ),
      );
    }
  }

  /** Item 4 of part 2 — a split is two percentages that come to a hundred, or is not recorded yet. */
  private checkSplit(ours: string | null, theirs: string | null): void {
    if (ours === null && theirs === null) return;
    if (!splitIsWhole(ours, theirs)) {
      throw new UnprocessableEntityException(
        refusal(
          'CO_BROKERAGE_SPLIT_NOT_WHOLE',
          'The two shares are both above zero and come to exactly one hundred percent.',
        ),
      );
    }
  }

  private signedDay(day: string | null | undefined): Date | null | undefined {
    if (day === null || day === undefined) return day;
    const signedOn = calendarDay(day);
    if (signedOn > todayInJordan()) {
      throw new UnprocessableEntityException(
        refusal(
          'CO_BROKERAGE_SIGNED_DAY_STILL_TO_COME',
          'An agreement is recorded once it has been signed.',
        ),
      );
    }
    return signedOn;
  }

  /**
   * Item 4 of part 2 — once a policy is issued under an agreement, its split changes only by a new signed one.
   * Before that it may be put right, and still has to be a signed split that comes to a hundred.
   */
  private checkTiedSplit(
    row: CoBrokerageRow,
    next: {
      ourSharePercent: string | null;
      otherSharePercent: string | null;
      otherBrokerLicenseNumber: string | null;
      signedOn: Date | null;
    },
    newPaper: boolean,
  ): void {
    if (row.splits.length === 0) return;
    const same = (a: string | null, b: { toString(): string } | null) =>
      a === null || b === null ? a === b : Number(a) === Number(b.toString());
    const changes =
      newPaper ||
      !same(next.ourSharePercent, row.ourSharePercent) ||
      !same(next.otherSharePercent, row.otherSharePercent) ||
      next.signedOn?.getTime() !== row.signedOn?.getTime() ||
      // A number added where there was none names the same broker.
      (row.otherBrokerLicenseNumber !== null &&
        next.otherBrokerLicenseNumber !== null &&
        next.otherBrokerLicenseNumber !== row.otherBrokerLicenseNumber);
    if (!changes) return;
    if (row.splits.some((s) => isIssued(s.policy))) throw this.splitIsFixed();
    if (
      next.signedOn === null ||
      !splitIsWhole(next.ourSharePercent, next.otherSharePercent)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CO_BROKERAGE_SPLIT_IS_IN_USE',
          'This agreement shares the commission of a policy: it keeps its signing day and two percentages that come to a hundred.',
        ),
      );
    }
  }

  /** Each of the four conditions has its evidence, or a written reason it is missing. */
  private checkConditions(state: {
    licenseNumber: string | null;
    licenseExpiresOn: Date | null;
    licenseMissingReason: string | null;
    customerConsent: boolean;
    customerConsentMissingReason: string | null;
    insurerConsent: boolean;
    insurerConsentMissingReason: string | null;
    agreement: boolean;
    agreementMissingReason: string | null;
  }): void {
    const ok =
      ((!!state.licenseNumber?.trim() && state.licenseExpiresOn !== null) ||
        hasReason(state.licenseMissingReason)) &&
      (state.customerConsent ||
        hasReason(state.customerConsentMissingReason)) &&
      (state.insurerConsent || hasReason(state.insurerConsentMissingReason)) &&
      (state.agreement || hasReason(state.agreementMissingReason));
    if (!ok) {
      throw new UnprocessableEntityException(
        refusal(
          'CO_BROKERAGE_CONDITION_NEEDS_EVIDENCE_OR_REASON',
          'Each of the four conditions needs its evidence, or a written reason of at least ten characters for why it is missing.',
        ),
      );
    }
  }

  /**
   * One page of agreements: all of them, or — `tab` — the ones still missing a condition or the
   * ones missing none. Both counts come with every answer, on the same search.
   */
  async listCoBrokerage(query: CoBrokerageListQuery, actor: AuthenticatedUser) {
    if (query.customerId) await this.visibleCustomer(query.customerId, actor);
    const filter = this.listFilter(query, actor);
    const window = pageWindow(query.page, query.pageSize);
    const [incomplete, complete, rows] = await Promise.all([
      this.rows.countCoBrokerage(filter, 'incomplete'),
      this.rows.countCoBrokerage(filter, 'complete'),
      this.rows.pageCoBrokerage(filter, query.tab, window),
    ]);
    const names = await this.rows.userNames(
      rows.map((r) => r.recordedByUserId),
    );
    const counts = { incomplete, complete };
    return {
      mayManage: actor.permissions.has(CO_BROKERAGE_MANAGE),
      choices: actor.permissions.has(CO_BROKERAGE_MANAGE)
        ? { ...(await this.choices()), partners: await this.rows.partners() }
        : null,
      tab: query.tab ?? null,
      counts,
      items: rows.map((row) => this.coBrokerageView(row, names)),
      total: query.tab ? counts[query.tab] : incomplete + complete,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  async recordCoBrokerage(dto: RecordCoBrokerageDto, actor: AuthenticatedUser) {
    this.refuseSecondBroker(dto);
    const customer = await this.customerOfAgreement(dto, actor);
    await this.knownInsurer(dto.insurerId);
    const papers = await this.claimedPapers(dto, customer.id);
    const expiresOn = dto.otherBrokerLicenseExpiresOn
      ? startOfDay(new Date(dto.otherBrokerLicenseExpiresOn))
      : null;
    this.checkConditions({
      licenseNumber: dto.otherBrokerLicenseNumber ?? null,
      licenseExpiresOn: expiresOn,
      licenseMissingReason: dto.licenseMissingReason ?? null,
      customerConsent: papers.customerConsent !== null,
      customerConsentMissingReason: dto.customerConsentMissingReason ?? null,
      insurerConsent: papers.insurerConsent !== null,
      insurerConsentMissingReason: dto.insurerConsentMissingReason ?? null,
      agreement: papers.agreement !== null,
      agreementMissingReason: dto.agreementMissingReason ?? null,
    });
    this.checkSplit(dto.ourSharePercent ?? null, dto.otherSharePercent ?? null);
    const signedOn = this.signedDay(dto.signedOn) ?? null;

    const row = await this.rows
      .createCoBrokerage({
        customerId: customer.id,
        customerConsentDocumentId: papers.customerConsent,
        insurerConsentDocumentId: papers.insurerConsent,
        agreementDocumentId: papers.agreement,
        insurerId: dto.insurerId,
        subject: dto.subject.trim(),
        otherBrokerName: dto.otherBrokerName.trim(),
        otherBrokerLicenseNumber: dto.otherBrokerLicenseNumber?.trim() || null,
        otherBrokerLicenseExpiresOn: expiresOn,
        licenseMissingReason: dto.licenseMissingReason?.trim() || null,
        customerConsentMissingReason:
          dto.customerConsentMissingReason?.trim() || null,
        insurerConsentMissingReason:
          dto.insurerConsentMissingReason?.trim() || null,
        agreementMissingReason: dto.agreementMissingReason?.trim() || null,
        duties: dto.duties?.trim() || null,
        ourSharePercent: dto.ourSharePercent ?? null,
        otherSharePercent: dto.otherSharePercent ?? null,
        signedOn,
        partnerId: dto.partnerId,
        recordedByUserId: actor.id,
      })
      .catch((err: unknown) => this.paperGone(err));
    if (row === null) throw new NotFoundException('Partner broker not found');
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CoBrokerageAgreement',
      entityId: row.id,
      afterValue: {
        customerId: row.customerId,
        insurerId: row.insurerId,
        otherBrokerName: row.otherBrokerName,
        partnerId: row.partnerId,
        signedOn: dayOrNull(row.signedOn),
        ourSharePercent: row.ourSharePercent?.toString() ?? null,
        otherSharePercent: row.otherSharePercent?.toString() ?? null,
      },
    });
    return this.coBrokerageView(row, await this.rows.userNames([actor.id]));
  }

  private changedSinceOpened(): ConflictException {
    return new ConflictException(
      refusal(
        'CO_BROKERAGE_CHANGED_SINCE_OPENED',
        'This agreement was changed by somebody else after you opened it. Nothing of yours was saved. Open it again to see the change, then save.',
      ),
    );
  }

  /** Complete an agreement: evidence that arrived later, or a corrected reason or split. */
  async completeCoBrokerage(
    id: string,
    dto: CompleteCoBrokerageDto,
    actor: AuthenticatedUser,
  ) {
    this.refuseSecondBroker(dto);
    const existing = await this.rows.findCoBrokerage(id);
    if (
      existing === null ||
      !(
        isCustomerVisibleTo(existing.customer, actor) ||
        (await this.bringsPapersOf(dto, existing.customerId))
      )
    ) {
      throw new NotFoundException('Co-brokerage agreement not found');
    }
    /*
     * 🔴 TWO PEOPLE, ONE AGREEMENT. The editor sends the `updatedAt` of the record as it was
     * opened. A record that has moved since is refused here, before anything is read or claimed —
     * and the write below is conditional on the same instant, so two saves that both pass this
     * line still cannot both land.
     */
    const openedAt = new Date(dto.expectedUpdatedAt);
    if (existing.updatedAt.getTime() !== openedAt.getTime()) {
      throw this.changedSinceOpened();
    }
    const papers = await this.claimedPapers(dto, existing.customerId);
    /*
     * MODULE 12 leftovers (owner decision 235, question 11) — CLEARING A BOX CLEARS IT.
     *
     * A field that is NOT SENT keeps what the record holds. A field sent as `null` — which is
     * what the editor sends for a box the reader emptied — is stored empty. Before this, an
     * emptied box was dropped on the way and the old value stayed in silence.
     *
     * ⛔ A box the agreement cannot do without still refuses to be emptied: `checkConditions`
     * below runs over what would be stored, so a licence number emptied with no written reason
     * in its place is refused, exactly as on a new agreement.
     */
    const pick = <T>(
      next: T | null | undefined,
      current: T | null,
    ): T | null => (next === undefined ? current : next);
    const text = (value: string | null | undefined) =>
      value === undefined || value === null ? value : value.trim() || null;
    const expiresOn =
      dto.otherBrokerLicenseExpiresOn === undefined
        ? existing.otherBrokerLicenseExpiresOn
        : dto.otherBrokerLicenseExpiresOn === null
          ? null
          : startOfDay(new Date(dto.otherBrokerLicenseExpiresOn));
    const next = {
      otherBrokerLicenseNumber: pick(
        text(dto.otherBrokerLicenseNumber),
        existing.otherBrokerLicenseNumber,
      ),
      otherBrokerLicenseExpiresOn: expiresOn,
      licenseMissingReason: pick(
        text(dto.licenseMissingReason),
        existing.licenseMissingReason,
      ),
      customerConsentMissingReason: pick(
        text(dto.customerConsentMissingReason),
        existing.customerConsentMissingReason,
      ),
      insurerConsentMissingReason: pick(
        text(dto.insurerConsentMissingReason),
        existing.insurerConsentMissingReason,
      ),
      agreementMissingReason: pick(
        text(dto.agreementMissingReason),
        existing.agreementMissingReason,
      ),
      duties: pick(text(dto.duties), existing.duties),
      ourSharePercent: pick(
        dto.ourSharePercent,
        existing.ourSharePercent?.toString() ?? null,
      ),
      otherSharePercent: pick(
        dto.otherSharePercent,
        existing.otherSharePercent?.toString() ?? null,
      ),
      signedOn: pick(this.signedDay(dto.signedOn), existing.signedOn),
    };
    this.checkConditions({
      licenseNumber: next.otherBrokerLicenseNumber,
      licenseExpiresOn: next.otherBrokerLicenseExpiresOn,
      licenseMissingReason: next.licenseMissingReason,
      customerConsent:
        papers.customerConsent !== null ||
        existing.customerConsentDocumentId !== null,
      customerConsentMissingReason: next.customerConsentMissingReason,
      insurerConsent:
        papers.insurerConsent !== null ||
        existing.insurerConsentDocumentId !== null,
      insurerConsentMissingReason: next.insurerConsentMissingReason,
      agreement:
        papers.agreement !== null || existing.agreementDocumentId !== null,
      agreementMissingReason: next.agreementMissingReason,
    });
    this.checkTiedSplit(existing, next, papers.agreement !== null);
    // A split recorded before this rule stays as it is until somebody touches it.
    if (
      dto.ourSharePercent !== undefined ||
      dto.otherSharePercent !== undefined
    ) {
      this.checkSplit(next.ourSharePercent, next.otherSharePercent);
    }
    const licence = next.otherBrokerLicenseNumber;
    const namesAnother =
      licence !== null && licence !== existing.otherBrokerLicenseNumber;

    const row = await this.rows
      .updateCoBrokerageIfUnchanged(
        id,
        openedAt,
        {
          ...next,
          ...(papers.customerConsent
            ? { customerConsentDocumentId: papers.customerConsent }
            : {}),
          ...(papers.insurerConsent
            ? { insurerConsentDocumentId: papers.insurerConsent }
            : {}),
          ...(papers.agreement
            ? { agreementDocumentId: papers.agreement }
            : {}),
        },
        namesAnother
          ? {
              partnerId: existing.partnerId,
              name: existing.otherBrokerName,
              licenseNumber: licence,
              byUserId: actor.id,
            }
          : null,
      )
      .catch((err: unknown) => this.paperGone(err));
    if (row === null) throw this.changedSinceOpened();
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'CoBrokerageAgreement',
      entityId: row.id,
      beforeValue: {
        conditionsMet: this.coBrokerageView(existing, new Map()).conditionsMet,
        ourSharePercent: existing.ourSharePercent?.toString() ?? null,
        otherSharePercent: existing.otherSharePercent?.toString() ?? null,
      },
      afterValue: {
        conditionsMet: this.coBrokerageView(row, new Map()).conditionsMet,
        signedOn: dayOrNull(row.signedOn),
        partnerId: row.partnerId,
        ourSharePercent: row.ourSharePercent?.toString() ?? null,
        otherSharePercent: row.otherSharePercent?.toString() ?? null,
      },
    });
    return this.coBrokerageView(
      row,
      await this.rows.userNames([row.recordedByUserId]),
    );
  }

  /**
   * One paper of a co-brokerage case, uploaded on its own (one file per request) and named by
   * the agreement afterwards. Until then it stands in the list of unattached papers.
   */
  async uploadCoBrokeragePaper(
    file: Express.Multer.File | undefined,
    customerId: string,
    actor: AuthenticatedUser,
  ) {
    const customer = await this.visibleCustomer(customerId, actor);
    const stored = this.fileFrom(file, 'co-brokerage-paper');
    if (stored === null) {
      throw new UnprocessableEntityException(
        refusal(
          'CO_BROKERAGE_PAPER_FILE_REQUIRED',
          'Choose the file of the paper.',
        ),
      );
    }
    const saved = await this.rows.storeCoBrokeragePaper(
      stored,
      customer.id,
      actor.id,
    );
    return { documentId: saved.id, fileName: saved.fileName };
  }

  /**
   * The customer a case is recorded for: one this reader sees, or one whose unattached paper he brings —
   * every holder of `co-brokerage.manage` is shown those papers and may attach them (decision 233/2).
   */
  private async customerOfAgreement(
    dto: RecordCoBrokerageDto,
    actor: AuthenticatedUser,
  ) {
    if (await this.bringsPapersOf(dto, dto.customerId)) {
      const customer = await this.rows.findCustomer(dto.customerId);
      if (customer !== null) return customer;
    }
    return this.visibleCustomer(dto.customerId, actor);
  }

  private async bringsPapersOf(
    dto: {
      customerConsentDocumentId?: string;
      insurerConsentDocumentId?: string;
      agreementDocumentId?: string;
    },
    customerId: string,
  ): Promise<boolean> {
    const ids = [
      dto.customerConsentDocumentId,
      dto.insurerConsentDocumentId,
      dto.agreementDocumentId,
    ].filter((id): id is string => !!id);
    if (ids.length === 0) return false;
    const free = await this.rows.unclaimedCoBrokeragePapers(ids, customerId);
    return ids.every((id) => free.has(id));
  }

  private papersNotFree(): UnprocessableEntityException {
    return new UnprocessableEntityException(
      refusal(
        'CO_BROKERAGE_PAPER_NOT_YOURS_TO_ATTACH',
        'A paper named here was not uploaded for this agreement, or is already on another one.',
      ),
    );
  }

  private splitIsFixed(): ConflictException {
    return new ConflictException(
      refusal(
        'CO_BROKERAGE_SPLIT_IS_FIXED',
        'A policy is issued under this agreement, so its split changes only by a new signed agreement.',
      ),
    );
  }

  /** The nightly deletion took the paper between the check and the write. */
  private paperGone(err: unknown): never {
    if (err instanceof PaperGoneError) throw this.papersNotFree();
    if (err instanceof AnotherPartnerError) throw this.splitIsFixed();
    throw err;
  }

  /**
   * The papers a request names, each checked to be one uploaded for THIS customer's co-brokerage and
   * that no agreement holds yet. Anything else is refused by name — so a document id from another
   * screen, or another customer's paper, cannot be attached by typing its id.
   */
  private async claimedPapers(
    dto: {
      customerConsentDocumentId?: string;
      insurerConsentDocumentId?: string;
      agreementDocumentId?: string;
    },
    customerId: string,
  ): Promise<{
    customerConsent: string | null;
    insurerConsent: string | null;
    agreement: string | null;
  }> {
    const named = {
      customerConsent: dto.customerConsentDocumentId || null,
      insurerConsent: dto.insurerConsentDocumentId || null,
      agreement: dto.agreementDocumentId || null,
    };
    const ids = Object.values(named).filter((id): id is string => id !== null);
    const free = await this.rows.unclaimedCoBrokeragePapers(ids, customerId);
    if (new Set(ids).size !== ids.length || ids.some((id) => !free.has(id))) {
      throw this.papersNotFree();
    }
    return named;
  }

  async coBrokeragePaper(documentId: string, actor: AuthenticatedUser) {
    const row = await this.rows.findCoBrokerageByPaper(documentId);
    if (row === null) {
      const loose = await this.rows.findLoosePaper(documentId);
      if (loose === null || !this.mayReadLoose(loose, actor)) {
        throw new NotFoundException('Paper not found');
      }
      return this.servedFile(documentId, 'CoBrokeragePaper', actor);
    }
    if (!isCustomerVisibleTo(row.customer, actor)) {
      throw new NotFoundException('Paper not found');
    }
    return this.servedFile(documentId, 'CoBrokerageAgreement', actor);
  }

  /** «يراها من رفعها ومن يحمل إدارة الوساطة المشتركة» (decision 233/2). */
  private mayReadLoose(
    paper: { uploadedByUserId: string },
    actor: AuthenticatedUser,
  ): boolean {
    return (
      paper.uploadedByUserId === actor.id ||
      actor.permissions.has(CO_BROKERAGE_MANAGE)
    );
  }

  /** Papers no agreement names, with the days each has left. */
  async loosePapers(actor: AuthenticatedUser) {
    const manages = actor.permissions.has(CO_BROKERAGE_MANAGE);
    const [rows, days, perPaper, lead] = await Promise.all([
      this.deletionRows.loosePapers(manages ? null : actor.id),
      this.deletions.days(LOOSE_PAPER_WORKFLOW),
      this.deletions.daysByStart(LOOSE_PAPER_WORKFLOW),
      this.deletions.daysByStart(NOTICE_LEAD_WORKFLOW),
    ]);
    const now = Date.now();
    const names = await this.rows.userNames(
      rows.map((r) => r.uploadedByUserId),
    );
    return {
      days,
      mayAttach: manages,
      items: rows.map((r) => {
        // Never before its notice is old enough, so a late notice moves the day.
        const deletedOn = new Date(
          Math.max(
            r.uploadedAt.getTime() + perPaper.for(r.uploadedAt) * 86_400_000,
            (r.noticeWrittenAt?.getTime() ?? now) +
              lead.for(r.noticeWrittenAt ?? new Date(now)) * 86_400_000,
          ),
        );
        return {
          id: r.id,
          documentId: r.documentId,
          fileName: r.fileName,
          customerId: r.customerId,
          customerNumber: r.customerNumber,
          customerName: r.customerName,
          uploadedByName: names.get(r.uploadedByUserId) ?? null,
          uploadedAt: r.uploadedAt.toISOString(),
          deletedOn: deletedOn.toISOString(),
          daysLeft: Math.max(
            0,
            Math.ceil((deletedOn.getTime() - now) / 86_400_000),
          ),
          noticeWrittenAt: r.noticeWrittenAt?.toISOString() ?? null,
        };
      }),
    };
  }

  // ─── Item 6 — after the licence is suspended or cancelled (art. 22/ي) ────────────────────

  /**
   * The act the office-wide standing rests on, and the day it took effect. Null when the
   * licence is neither suspended nor cancelled — then there is nothing to wind down.
   */
  private async stoppedSince(now: Date): Promise<{
    status: 'SUSPENDED' | 'CANCELLED';
    since: Date | null;
    decisionRef: string | null;
  } | null> {
    const standing = await this.licenseGate.standing(now);
    if (standing.status !== 'SUSPENDED' && standing.status !== 'CANCELLED') {
      return null;
    }
    const acts = await this.regulatoryActions.findAll();
    // The act the standing itself cites. A suspension that ran past the art. 14/ج limit reads
    // CANCELLED and still cites the SUSPENSION, so the act is found by its reference, not by
    // the status word.
    const act = acts
      .filter(
        (a) =>
          (a.kind === 'SUSPENSION' || a.kind === 'CANCELLATION') &&
          a.scopeLines.length === 0 &&
          a.scopeBranches.length === 0 &&
          a.decisionRef === standing.standingActDecisionRef,
      )
      .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime())[0];
    return {
      status: standing.status,
      since: act?.effectiveFrom ?? null,
      decisionRef: standing.standingActDecisionRef,
    };
  }

  private async maxMonths(now: Date): Promise<number | null> {
    const row = (await this.legalValues.listInForce(now)).find(
      (value) => value.code === WIND_DOWN_MAX_MONTHS_CODE,
    );
    const months = row?.numericValue == null ? NaN : Number(row.numericValue);
    return Number.isFinite(months) ? months : null;
  }

  private windDownRow(
    policy: WindDownPolicyRow,
    since: Date,
    months: number,
    now: Date,
    names: Map<string, string>,
  ) {
    const end = windDownServiceEnd({
      since,
      maxMonths: months,
      policyEndsOn: policy.expiryDate,
    });
    const arrangement = policy.windDownArrangements[0] ?? null;
    return {
      policyId: policy.id,
      policyNumber: policy.policyNumber,
      insuranceLine: policy.insuranceLine,
      // The stored word is English: the Arabic screen is sent the line's Arabic name.
      insuranceLineAr: insuranceLineNameAr(policy),
      customer: { id: policy.customer.id, name: policy.customer.legalName },
      insurer: { id: policy.insurer.id, ...insurerNamePair(policy.insurer) },
      policyEndsOn: dayOrNull(policy.expiryDate),
      servedUntil: isoDay(end.servedUntil),
      endsBy: end.endsBy,
      daysLeft: daysBetween(now, end.servedUntil),
      arrangement:
        arrangement === null
          ? null
          : {
              kind: arrangement.kind,
              otherBrokerName: arrangement.otherBrokerName,
              otherBrokerLicenseNumber: arrangement.otherBrokerLicenseNumber,
              customerConsent: paperView(arrangement.customerConsentDocument),
              insurerToldOn: dayOrNull(arrangement.insurerToldOn),
              note: arrangement.note,
              recordedByName: names.get(arrangement.recordedByUserId) ?? null,
              recordedAt: arrangement.recordedAt.toISOString(),
            },
      /** What is still owed for this contract — a warning, never a block. */
      missing: windDownMissing(arrangement),
    };
  }

  /**
   * One page of the contracts served after the licence stopped: all of them, or — `tab` — the
   * ones something is still owed for, or the ones nothing is. Both counts come with every
   * answer, on the same search (the customer's name).
   */
  async windDown(query: WindDownListQuery, actor: AuthenticatedUser) {
    const now = new Date();
    const [stopped, months] = await Promise.all([
      this.stoppedSince(now),
      this.maxMonths(now),
    ]);
    const mayManage = actor.permissions.has(LICENSE_WIND_DOWN_MANAGE);
    const window = pageWindow(query.page, query.pageSize);
    const nothing = {
      tab: query.tab ?? null,
      counts: { open: 0, arranged: 0 },
      items: [],
      total: 0,
      page: window.page,
      pageSize: window.pageSize,
    };
    if (stopped === null) {
      return {
        mayManage,
        stoppedAs: 'NOT_STOPPED' as const,
        since: null,
        decisionRef: null,
        maxMonths: months,
        ...nothing,
      };
    }
    if (stopped.since === null || months === null) {
      // The act's date or the legal figure is not on record: say so, and count nothing.
      return {
        mayManage,
        stoppedAs: stopped.status,
        since: dayOrNull(stopped.since),
        decisionRef: stopped.decisionRef,
        maxMonths: months,
        ...nothing,
      };
    }
    const since = stopped.since;
    const scan = await this.rows.windDownScan(since, query.search);
    const open = scan.filter(windDownIsOpen);
    const arranged = scan.filter((row) => !windDownIsOpen(row));
    const pool =
      query.tab === 'open' ? open : query.tab === 'arranged' ? arranged : scan;
    const policies = await this.rows.windDownPolicies(
      pool.slice(window.skip, window.skip + window.take).map((row) => row.id),
    );
    const names = await this.rows.userNames(
      policies.flatMap((p) =>
        p.windDownArrangements.map((a) => a.recordedByUserId),
      ),
    );
    return {
      mayManage,
      stoppedAs: stopped.status,
      since: isoDay(since),
      decisionRef: stopped.decisionRef,
      maxMonths: months,
      tab: query.tab ?? null,
      counts: { open: open.length, arranged: arranged.length },
      items: policies.map((policy) =>
        this.windDownRow(policy, since, months, now, names),
      ),
      total: pool.length,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  async recordWindDownArrangement(
    policyId: string,
    dto: RecordWindDownArrangementDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    const now = new Date();
    const stopped = await this.stoppedSince(now);
    if (stopped === null || stopped.since === null) {
      throw new UnprocessableEntityException(
        refusal(
          'WIND_DOWN_LICENSE_NOT_STOPPED',
          "The office's licence is neither suspended nor cancelled, so there is no contract to arrange for.",
        ),
      );
    }
    const onList = await this.rows.isServedAfter(stopped.since, policyId);
    if (!onList) {
      throw new UnprocessableEntityException(
        refusal(
          'WIND_DOWN_POLICY_NOT_ON_LIST',
          'This policy is not among the contracts made before the licence was suspended or cancelled.',
        ),
      );
    }
    if (dto.kind === 'OTHER_LICENSED_BROKER' && !dto.otherBrokerName?.trim()) {
      throw new UnprocessableEntityException(
        refusal(
          'WIND_DOWN_OTHER_BROKER_NEEDS_NAME',
          'Name the licensed broker who will follow this contract.',
        ),
      );
    }
    const stored = this.fileFrom(file, 'customer-consent');
    const toldOn = dto.insurerToldOn ? new Date(dto.insurerToldOn) : null;
    if (toldOn !== null) this.notInFuture(toldOn, now);
    // ⛔ A missing consent or a missing date is recorded as missing. It warns; it never blocks.
    const row = await this.rows.createWindDownArrangement({
      policyId,
      kind: dto.kind,
      otherBrokerName:
        dto.kind === 'OTHER_LICENSED_BROKER'
          ? (dto.otherBrokerName?.trim() ?? null)
          : null,
      otherBrokerLicenseNumber:
        dto.kind === 'OTHER_LICENSED_BROKER'
          ? dto.otherBrokerLicenseNumber?.trim() || null
          : null,
      insurerToldOn: toldOn === null ? null : startOfDay(toldOn),
      note: dto.note?.trim() || null,
      file: stored,
      recordedByUserId: actor.id,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'LicenseWindDownArrangement',
      entityId: row.id,
      afterValue: {
        policyId,
        kind: row.kind,
        customerConsentDocumentId: row.customerConsentDocumentId,
        insurerToldOn: dayOrNull(row.insurerToldOn),
      },
    });
    // The first page of the whole list, as before — the screen reads its own page again.
    return this.windDown({}, actor);
  }

  async windDownPaper(documentId: string, actor: AuthenticatedUser) {
    if (!(await this.rows.windDownConsentExists(documentId))) {
      throw new NotFoundException('Paper not found');
    }
    return this.servedFile(documentId, 'LicenseWindDownArrangement', actor);
  }
}
