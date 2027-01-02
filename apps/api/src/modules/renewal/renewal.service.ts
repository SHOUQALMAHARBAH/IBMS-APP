import {
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  Prisma,
  type ClaimNoticeChannel,
  type PolicyEndNoticeKind,
  type RenewalCase,
  type RenewalLostReason,
  type RenewalOutcome,
  type RenewalStatementAct,
  type RenewalStatementKind,
  type RenewalStatus,
} from '@ibms/db';
import {
  RenewalCaseRepository,
  type HeldPolicyRow,
  type RenewalCaseWithContext,
  type RenewalWindow,
  type RenewalWorkFilter,
} from '../../repositories/renewal-case.repository';
import { EndorsementRepository } from '../../repositories/endorsement.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { RetentionCaseRepository } from '../../repositories/retention-case.repository';
import { insurerNamePair } from '../../repositories/insurer-identity';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import { LossRatioService } from '../loss-ratio/loss-ratio.service';
import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { businessDayOptionsFor } from '../calendar/working-calendar.config';
import { premiumInForce } from '../endorsement/endorsement.config';
import { scheduleInForce } from '../policy/policy-content.config';
import {
  coverageTermsForLine,
  type CoverageTermLists,
} from '../quotation/coverage-terms.config';
import {
  jordanDayBounds,
  todayInJordan,
} from '../regulatory-returns/regulatory-shared';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import { MONEY_STRING, NO_FULL_ACCOUNT_NUMBER } from '../../common/dto.util';
import { ARTICLE_15_D_LEGAL_VALUE_CODES } from '../compliance-risk/article-15-d.config';
import { isGroupMedical } from '../compliance-risk/group-medical.config';
import {
  deriveRenewalCaseView,
  isOpenRenewalStatus,
  issuedForRenewal,
  policyOnRenewal,
  OPEN_RENEWAL_STATUSES,
  RENEWAL_WINDOW_WORKFLOW,
  renewalCaseAuditSnapshot,
  renewalDueAt,
  workingDaysUntil,
  type RenewalCaseView,
  type RenewalViewContext,
} from './renewal.config';
import {
  addDays,
  amountsOf,
  compareTerms,
  daysBetween,
  iso,
  RENEWAL_LEGAL_CODES,
  RENEWAL_NOTE_MIN_LENGTH,
  renewalRatePercent,
  renewedOutcome,
  termsAreWorse,
  worseKinds,
  type RateCounts,
  type RenewalFigure,
  type TermKind,
  type TermRow,
  type TermsSide,
  newestInsurerNotice,
  unreadableNoticeTerms,
} from './renewal-rules.config';
import { LicenseGateService } from '../compliance-risk/license-gate.service';
import {
  RenewalChainReader,
  type RenewalChainReading,
} from './renewal-chain.reader';
import { refusal } from '../../common/domain-refusal-codes';
import { refuseStopped } from '../../common/stopped-reference';

export interface RenewalSweepResult {
  scanned: number;
  opened: number;
  skippedAlreadyOpen: number;
  failed: number;
  /** Module 18 — open cases that got the renewal opportunity they never had. */
  opportunitiesAttached: number;
  /** Module 18 — cases whose new policy was already issued and that were closed as renewed. */
  settled: number;
}

export interface RenewalCaseRecord extends RenewalCaseView {
  /** Item 7 — the old terms beside the offered ones. */
  terms: TermRow[];
  /** The day the old terms are read on: the policy's last day. */
  termsAsOf: string | null;
  /** Where the old deductible and exclusions come from, where they are known. */
  oldDeductibleAsAtPlacement: boolean;
  worseKinds: TermKind[];
  insurerNotices: {
    id: string;
    receivedOn: string;
    wishesToRenew: boolean;
    premium: string | null;
    hasPaper: boolean;
    /** Module 19 — the company sent it from its portal, at this moment, with these beside its premium. */
    fromCompany: boolean;
    sentAt: string | null;
    taxes: string | null;
    fees: string | null;
    conditions: string | null;
    /** Null when the company sent it. */
    recordedByName: string | null;
    recordedAt: string;
  }[];
  endNotices: {
    id: string;
    kind: PolicyEndNoticeKind;
    toldOn: string;
    channel: ClaimNoticeChannel;
    messageText: string | null;
    recordedByName: string | null;
    recordedAt: string;
  }[];
  /** Newest first: each time the terms or the risk were stated, and each withdrawal. */
  statements: {
    id: string;
    kind: RenewalStatementKind;
    act: RenewalStatementAct;
    reason: string | null;
    /** The insurer's own notice raised it, and nobody had to state it. */
    raisedByNotice: boolean;
    /** …and that notice came from the company itself: nobody of this office wrote it down. */
    raisedByCompany: boolean;
    /** NULL, with the time, on a statement whose author the audit trail does not name. */
    byName: string | null;
    at: string | null;
  }[];
  /** The sums insured, perils and extensions this line is written with, to choose a new one from. */
  coverageTerms: CoverageTermLists;
  chain: RenewalChainReading;
  outcomeNote: string | null;
  notRemarketedReason: string | null;
  /** The fewest insurers a request must reach (art. 15/د), for the outcome form's own check. */
  minInsurers: number | null;
}

export interface HeldPolicyWorkRow {
  id: string;
  customerId: string;
  customerLegalName: string;
  customerNumber: number;
  policyNumber: string | null;
  insurerName: string;
  insurerNameAr: string | null;
  insuranceLine: string | null;
  insuranceLineAr: string | null;
  endsOn: string;
  daysToEnd: number;
  workingDaysToEnd: number;
  renewalOpportunityId: string | null;
}

export interface RenewalRateGroup {
  key: string;
  name: string;
  nameAr: string | null;
  counts: RateCounts;
  ratePercent: number | null;
  /** Of the cases counted, those of a customer whose file is blocked today: counted, not listed. */
  notListed: number;
}

@Injectable()
export class RenewalService {
  private readonly logger = new Logger(RenewalService.name);

  constructor(
    private readonly cases: RenewalCaseRepository,
    private readonly workflow: WorkflowTransitionService,
    private readonly sla: SlaTimerService,
    private readonly lossRatio: LossRatioService,
    private readonly audit: AuditService,
    private readonly licenseGate: LicenseGateService,
    // Module 18 — appended, so a spec that builds this service by hand keeps its positions.
    private readonly legalValues: LegalValueRepository,
    private readonly calendars: WorkingCalendarService,
    private readonly retention: RetentionCaseRepository,
    private readonly endorsements: EndorsementRepository,
    private readonly chains: RenewalChainReader,
  ) {}

  // ─── What the insurers sent from their portal (module 19, item 12) ────────────────────────

  private readCompanyNotices: () => Promise<void> = () => Promise.resolve();

  /**
   * A notice a company sent before the office's renewal was open waits for it. Whoever holds those
   * notices is handed in here, because that module reads this one and not the other way round.
   */
  companyNoticesComeFrom(read: () => Promise<void>): void {
    this.readCompanyNotices = read;
  }

  /** ⛔ Never the caller's failure: what did not land waits, and the next read lands it. */
  private async takeCompanyNotices(): Promise<void> {
    try {
      await this.readCompanyNotices();
    } catch (err) {
      this.logger.warn(
        `Notices from the insurers' portal did not land and will be retried — ${(err as Error).name}`,
      );
    }
  }

  /** One renewal as it is opened on the screen, with whatever its insurer sent meanwhile. */
  async open(id: string): Promise<RenewalCaseRecord> {
    await this.takeCompanyNotices();
    return this.get(id);
  }

  // ─── The office's own window (item 2) ────────────────────────────────────────────────────

  /**
   * How far ahead the office starts on a renewal: its own durations row for every line, and its
   * own figure for each line it named. NULL where the office has no such row in force — then
   * nothing is opened, because no figure of the code stands in for the office's.
   */
  async window(now: Date = new Date()): Promise<RenewalWindow | null> {
    const today = todayInJordan(now);
    let officeWideEnd: Date;
    try {
      // 🔴 COUNTED FROM THIS INSTANT, NOT FROM MIDNIGHT. A row written this morning was not in
      // force at midnight, so an office registered today — or one that changed its window today —
      // read as an office with no window until tomorrow. The demo built from nothing found it.
      officeWideEnd = todayInJordan(
        await this.sla.computeDueAt(RENEWAL_WINDOW_WORKFLOW, now),
      );
    } catch (err) {
      this.logger.warn(
        `Renewal sweep: no renewal window is in force for this office — ${(err as Error).message}`,
      );
      return null;
    }
    const lines = await this.cases.findWindowLines();
    return {
      officeWideEnd,
      perLine: lines.map((line) => ({
        insuranceLineId: line.insuranceLineId,
        windowEnd: addDays(today, line.daysBeforeEnd),
      })),
    };
  }

  async settings() {
    const today = todayInJordan();
    const [lines, standard, window] = await Promise.all([
      this.cases.findWindowLines(),
      this.cases.findStandardLines(),
      this.window(),
    ]);
    const names = await this.cases.userNames(lines.map((l) => l.setByUserId));
    const named = new Set(lines.map((l) => l.insuranceLineId));
    return {
      /** The office-wide window in days, as its durations row counts it from today. */
      officeWideDays:
        window === null ? null : daysBetween(today, window.officeWideEnd),
      lines: lines.map((line) => ({
        insuranceLineId: line.insuranceLineId,
        nameAr: line.insuranceLine.nameAr,
        name: line.insuranceLine.nameEn,
        daysBeforeEnd: line.daysBeforeEnd,
        setByName: names.get(line.setByUserId) ?? null,
        setAt: line.setAt.toISOString(),
      })),
      /** The lines that still follow the office-wide window. */
      otherLines: standard
        .filter((line) => !named.has(line.id))
        .map((line) => ({
          insuranceLineId: line.id,
          nameAr: line.nameAr,
          name: line.nameEn,
        })),
    };
  }

  async setWindowLine(
    insuranceLineId: string,
    daysBeforeEnd: number,
    actorUserId: string,
  ) {
    const line = await this.cases.findStandardLine(insuranceLineId);
    if (!line) {
      throw new NotFoundException(
        `Insurance line ${insuranceLineId} not found.`,
      );
    }
    const before = await this.cases.findWindowLine(insuranceLineId);
    if (!line.isActive && !before) {
      refuseStopped([{ value: line.id, nameAr: line.nameAr }]);
    }
    const row = await this.cases.setWindowLine({
      insuranceLineId,
      daysBeforeEnd,
      setByUserId: actorUserId,
    });
    await this.safeAudit({
      userId: actorUserId,
      action: before ? 'UPDATE' : 'CREATE',
      entityType: 'RenewalWindowLine',
      entityId: row.id,
      beforeValue: before
        ? { insuranceLineId, daysBeforeEnd: before.daysBeforeEnd }
        : undefined,
      afterValue: { insuranceLineId, daysBeforeEnd },
    });
    return this.settings();
  }

  async clearWindowLine(insuranceLineId: string, actorUserId: string) {
    const before = await this.cases.findWindowLine(insuranceLineId);
    if (before && (await this.cases.clearWindowLine(insuranceLineId))) {
      await this.safeAudit({
        userId: actorUserId,
        action: 'DELETE',
        entityType: 'RenewalWindowLine',
        entityId: before.id,
        beforeValue: { insuranceLineId, daysBeforeEnd: before.daysBeforeEnd },
      });
    }
    return this.settings();
  }

  // ─── The sweep ───────────────────────────────────────────────────────────────────────────

  /**
   * The detection sweep: opens a renewal case, WITH its renewal opportunity, for every policy in
   * force whose end falls inside the office's window. Nightly and on demand.
   */
  async runSweep(actorUserId: string): Promise<RenewalSweepResult> {
    const today = todayInJordan();
    const result: RenewalSweepResult = {
      scanned: 0,
      opened: 0,
      skippedAlreadyOpen: 0,
      failed: 0,
      opportunitiesAttached: 0,
      settled: 0,
    };

    const window = await this.window();
    if (window !== null) {
      const candidates = await this.cases.findRenewalCandidates(window);
      result.scanned = candidates.length;
      const lineDays = new Map(
        window.perLine.map((line) => [
          line.insuranceLineId,
          daysBetween(today, line.windowEnd),
        ]),
      );
      const officeDays = daysBetween(today, window.officeWideEnd);
      for (const candidate of candidates) {
        try {
          const opened = await this.openCase(
            {
              policyId: candidate.id,
              customerId: candidate.customerId,
              responsibleUserId: candidate.customer.ownerUserId,
              leadTimeDays:
                (candidate.insuranceLineId
                  ? lineDays.get(candidate.insuranceLineId)
                  : undefined) ?? officeDays,
            },
            actorUserId,
          );
          if (opened) result.opened += 1;
          else result.skippedAlreadyOpen += 1;
        } catch (err) {
          result.failed += 1;
          this.logger.error(
            `Renewal sweep: policy ${candidate.id} failed — ${(err as Error).name}`,
          );
        }
      }
    }

    // A case opened before module 18 has no renewal opportunity: it gets one now.
    for (const orphan of await this.cases.findOpenWithoutOpportunity(
      OPEN_RENEWAL_STATUSES,
    )) {
      try {
        await this.cases.attachOpportunity({
          renewalCaseId: orphan.id,
          customerId: orphan.policy.customerId,
          responsibleUserId: orphan.policy.customer.ownerUserId,
          actorUserId,
        });
        result.opportunitiesAttached += 1;
      } catch (err) {
        result.failed += 1;
        this.logger.error(
          `Renewal sweep: case ${orphan.id} got no renewal opportunity — ${(err as Error).name}`,
        );
      }
    }

    await this.takeCompanyNotices();
    result.settled = await this.settleIssued(actorUserId);

    this.logger.log(
      `Renewal sweep: scanned=${result.scanned} opened=${result.opened} skipped=${result.skippedAlreadyOpen} attached=${result.opportunitiesAttached} settled=${result.settled} failed=${result.failed}`,
    );
    return result;
  }

  /**
   * Closes as renewed every open case whose renewal opportunity already has its policy issued,
   * where nothing more is asked of a person. One that still owes a written reason waits for it.
   */
  private async settleIssued(actorUserId: string): Promise<number> {
    // The ids first: settling takes a case off the open list, and a list read by page while it
    // shrinks skips what moved up into a page already read.
    const due: { id: string; half: boolean }[] = [];
    for (let page = 0; ; page += 1) {
      const { rows } = await this.cases.findWorkPage(
        { open: true },
        OPEN_RENEWAL_STATUSES,
        page,
        200,
      );
      for (const row of rows) {
        if (row.outcome !== null) due.push({ id: row.id, half: true });
        else if (issuedForRenewal(row) !== null)
          due.push({ id: row.id, half: false });
      }
      if (rows.length < 200) break;
    }
    let settled = 0;
    for (const one of due) {
      try {
        if (one.half) {
          // Its outcome was written and its last move was not: finished here, counted nowhere.
          await this.finishHalfEnded(one.id, actorUserId);
          continue;
        }
        await this.recordOutcome(one.id, { outcome: 'RENEWED' }, actorUserId);
        settled += 1;
      } catch (err) {
        // It asks something of a person (a reason, a licence): it stays on the list for them.
        if (!(err instanceof HttpException)) {
          this.logger.error(
            `Renewal sweep: case ${one.id} was not settled — ${(err as Error).name}`,
          );
        }
      }
    }
    return settled;
  }

  private async openCase(
    input: {
      policyId: string;
      customerId: string;
      leadTimeDays: number;
      responsibleUserId: string | null;
    },
    actorUserId: string,
  ): Promise<boolean> {
    let created: RenewalCase & { opportunityId: string };
    try {
      created = await this.cases.create({ ...input, actorUserId });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        return false;
      }
      throw err;
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'RenewalCase',
      entityId: created.id,
      afterValue: renewalCaseAuditSnapshot(created),
    });
    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'Opportunity',
      entityId: created.opportunityId,
      afterValue: {
        opportunityId: created.opportunityId,
        isRenewal: true,
        renewalCaseId: created.id,
        policyId: input.policyId,
      },
    });

    // Both of the following are best-effort: the case row is the authoritative record and has
    // already committed, so neither a timer nor a loss-ratio failure may turn a successful open
    // into a reported error.
    await this.startRenewalTimer(
      created.id,
      input.policyId,
      input.leadTimeDays,
      actorUserId,
    );
    await this.recomputeLossRatio(input.policyId, actorUserId);
    return true;
  }

  private async startRenewalTimer(
    renewalCaseId: string,
    policyId: string,
    leadTimeDays: number,
    actorUserId: string,
  ): Promise<void> {
    try {
      const withPolicy = await this.cases.findByPolicyId(policyId);
      // The deadline is «the renewal work must have STARTED by the window's first day» — a point
      // counted BACK from the end, not forward from now.
      const dueAt = renewalDueAt(
        withPolicy?.policy.expiryDate ?? null,
        leadTimeDays,
      );
      if (!dueAt) return;
      await this.sla.startTimer({
        entityType: 'RenewalCase',
        entityId: renewalCaseId,
        workflowName: RENEWAL_WINDOW_WORKFLOW,
        dueAt,
        baseDate: new Date(),
        actorUserId,
      });
    } catch (err) {
      this.logger.error(
        `Renewal case ${renewalCaseId}: its timer did not start — ${(err as Error).name}`,
      );
    }
  }

  private async recomputeLossRatio(
    policyId: string,
    actorUserId: string,
  ): Promise<void> {
    try {
      await this.lossRatio.recomputeForPolicy(
        policyId,
        { reason: 'renewal-case-opened' },
        actorUserId,
      );
    } catch (err) {
      this.logger.error(
        `Renewal case for policy ${policyId}: loss-ratio recompute failed — ${(err as Error).name}`,
      );
    }
  }

  // ─── Reads ───────────────────────────────────────────────────────────────────────────────

  private async figure(code: string, at: Date): Promise<RenewalFigure | null> {
    const row = await this.legalValues.findInForce(code, at);
    if (row === null || row.numericValue === null) return null;
    return {
      value: row.numericValue.toNumber(),
      article: row.sourceArticle,
      instrument: row.sourceInstrument,
      effectiveFrom: row.effectiveFrom,
    };
  }

  private async context(
    rows: readonly RenewalCaseWithContext[],
  ): Promise<RenewalViewContext> {
    const now = new Date();
    const today = todayInJordan(now);
    const [customerNoticeMonths, insurerNoticeDays, requestMinDays, deemed] =
      await Promise.all([
        this.figure(RENEWAL_LEGAL_CODES.customerNoticeMonths, today),
        this.figure(RENEWAL_LEGAL_CODES.insurerNoticeDays, today),
        this.figure(RENEWAL_LEGAL_CODES.requestMinDays, today),
        this.figure(RENEWAL_LEGAL_CODES.deemedAcceptanceDays, today),
      ]);
    const [calendar, names] = await Promise.all([
      this.calendars.forOffice(now),
      this.cases.userNames(
        rows.flatMap((row) => [
          row.responsibleUserId,
          row.outcomeByUserId,
          ...row.insurerNotices.map((n) => n.recordedByUserId),
          ...row.policy.endNotices.map((n) => n.recordedByUserId),
          ...row.statements.map((s) => s.byUserId),
        ]),
      ),
    ]);
    return {
      today,
      calendar: businessDayOptionsFor(calendar),
      figures: {
        customerNoticeMonths,
        insurerNoticeDays,
        requestMinDays,
        deemedAcceptanceDays: deemed,
      },
      names,
    };
  }

  /**
   * MODULE 18 ITEM 10 — the work list: nearest end first, on the working calendar, each with its
   * next step. Item 9's policies held through another broker stand beside it, read and never
   * written, and in no figure.
   */
  async work(query: {
    view?: 'open' | 'ended';
    page?: number;
    pageSize?: number;
    customerId?: string;
    insurerId?: string;
    insuranceLineId?: string;
    officeInsuranceLineId?: string;
    responsibleUserId?: string;
    outcome?: RenewalOutcome | 'NONE';
    year?: number;
  }) {
    const view = query.view ?? 'open';
    const page = Math.max(0, query.page ?? 0);
    const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 25));
    const span =
      view === 'ended' && query.year !== undefined
        ? this.yearSpan(query.year)
        : null;
    const filter: RenewalWorkFilter = {
      open: view === 'open',
      customerId: query.customerId,
      insurerId: query.insurerId,
      insuranceLineId: query.insuranceLineId,
      officeInsuranceLineId: query.officeInsuranceLineId,
      responsibleUserId: query.responsibleUserId,
      outcome:
        query.outcome === undefined || query.outcome === 'NONE'
          ? undefined
          : query.outcome,
      endedWithNoOutcome: query.outcome === 'NONE',
      endedFrom: span?.from,
      endedTo: span?.to,
    };
    const [{ rows, total }, openTotal, endedTotal, withoutEnd] =
      await Promise.all([
        this.cases.findWorkPage(filter, OPEN_RENEWAL_STATUSES, page, pageSize),
        this.cases.countWork({ open: true }, OPEN_RENEWAL_STATUSES),
        this.cases.countWork({ open: false }, OPEN_RENEWAL_STATUSES),
        this.cases.countPoliciesWithoutEndDate(),
      ]);
    const context = await this.context(rows);
    return {
      items: rows.map((row) => deriveRenewalCaseView(row, context)),
      total,
      page,
      pageSize,
      counts: { open: openTotal, ended: endedTotal },
      /** Policies in force with no end date: no renewal clock runs for them. */
      policiesWithoutEndDate: withoutEnd,
      heldElsewhere:
        view === 'open' && page === 0 && !this.narrowed(query)
          ? await this.heldElsewhere(context)
          : [],
    };
  }

  /** How many renewals are open — the figure the work list's own strip shows. */
  openCount(): Promise<number> {
    return this.cases.countWork({ open: true }, OPEN_RENEWAL_STATUSES);
  }

  private narrowed(query: object): boolean {
    return [
      'customerId',
      'insurerId',
      'insuranceLineId',
      'officeInsuranceLineId',
      'responsibleUserId',
      'outcome',
    ].some((key) => (query as Record<string, unknown>)[key] !== undefined);
  }

  /**
   * MODULE 18 ITEM 9 — a customer who came from another broker: his current policy is a date to
   * work towards. ⛔ Read here and never written; it is no `Policy` row and enters no figure.
   */
  private async heldElsewhere(
    context: RenewalViewContext,
  ): Promise<HeldPolicyWorkRow[]> {
    const rows = await this.cases.findHeldPolicies();
    return rows
      .filter((row) => daysBetween(context.today, row.endsOn) >= 0)
      .map((row) => this.heldView(row, context));
  }

  private heldView(
    row: HeldPolicyRow,
    context: RenewalViewContext,
  ): HeldPolicyWorkRow {
    const insurer = insurerNamePair(row.insurer);
    const line = row.officeInsuranceLine ?? row.insuranceLine;
    return {
      id: row.id,
      customerId: row.customerId,
      customerLegalName: row.customer.legalName,
      customerNumber: row.customer.customerNumber,
      policyNumber: row.policyNumber,
      insurerName: insurer.legalName,
      insurerNameAr: insurer.legalNameAr,
      insuranceLine: line?.nameEn ?? null,
      insuranceLineAr: line?.nameAr ?? null,
      endsOn: iso(row.endsOn),
      daysToEnd: daysBetween(context.today, row.endsOn),
      workingDaysToEnd: workingDaysUntil(
        context.today,
        row.endsOn,
        context.calendar,
      ),
      renewalOpportunityId: row.renewalOpportunity?.id ?? null,
    };
  }

  private async found(id: string): Promise<RenewalCaseWithContext> {
    const row = await this.cases.findById(id);
    if (!row) throw new NotFoundException(`Renewal case ${id} not found.`);
    return row;
  }

  /** The old terms as they stand on the policy's LAST day, after every endorsement. */
  private async oldTerms(row: RenewalCaseWithContext): Promise<{
    side: TermsSide;
    asAtPlacement: boolean;
  }> {
    const lastDay = row.policy.expiryDate ?? new Date();
    const schedule = scheduleInForce(row.policy.schedules, lastDay);
    const [adjustments, placed] = await Promise.all([
      this.endorsements.sumAppliedPremiumAdjustments(row.policyId),
      this.cases.findPlacedQuotationTerms(row.policyId),
    ]);
    return {
      side: {
        premium:
          row.policy.issuedPremium === null
            ? null
            : premiumInForce({
                issuedPremium: row.policy.issuedPremium,
                appliedAdjustments: adjustments,
              }),
        deductible: placed?.deductible ?? null,
        limits: amountsOf(schedule?.limits),
        sumsInsured: amountsOf(schedule?.sumsInsured),
        namedPerils: schedule?.namedPerils ?? [],
        extensions: schedule?.extensions ?? [],
        exclusions: placed?.exclusions ?? null,
      },
      asAtPlacement: placed !== null,
    };
  }

  private offeredTerms(row: RenewalCaseWithContext): TermsSide | null {
    // The terms the insurer offered LAST: a revised offer replaces the one before it.
    const notice = newestInsurerNotice(
      row.insurerNotices.filter((n) => n.wishesToRenew && n.premium !== null),
    );
    if (!notice) return null;
    return {
      premium: notice.premium,
      deductible: notice.deductible,
      limits: amountsOf(notice.limits),
      sumsInsured: amountsOf(notice.sumsInsured),
      namedPerils: notice.namedPerils,
      extensions: notice.extensions,
      exclusions: notice.exclusions,
    };
  }

  async get(id: string): Promise<RenewalCaseRecord> {
    const row = await this.found(id);
    const context = await this.context([row]);
    const today = context.today;
    const [old, chain, minInsurers] = await Promise.all([
      this.oldTerms(row),
      this.chains.forPolicy(row.policyId),
      this.figure(ARTICLE_15_D_LEGAL_VALUE_CODES.minInsurers, today),
    ]);
    const terms = compareTerms(old.side, this.offeredTerms(row));
    return {
      ...deriveRenewalCaseView(row, context),
      terms,
      termsAsOf: row.policy.expiryDate ? iso(row.policy.expiryDate) : null,
      oldDeductibleAsAtPlacement: old.asAtPlacement,
      worseKinds: worseKinds(terms),
      insurerNotices: row.insurerNotices.map((n) => ({
        id: n.id,
        receivedOn: iso(n.receivedOn),
        wishesToRenew: n.wishesToRenew,
        premium: n.premium?.toFixed(3) ?? null,
        hasPaper: n.documentId !== null,
        // Module 19 — sent by the company itself: nobody of this office wrote it down.
        fromCompany: n.source === 'INSURER_PORTAL',
        sentAt: n.sentAt?.toISOString() ?? null,
        taxes: n.taxes?.toFixed(3) ?? null,
        fees: n.fees?.toFixed(3) ?? null,
        conditions: n.conditions,
        recordedByName:
          n.source === 'INSURER_PORTAL'
            ? null
            : (context.names.get(n.recordedByUserId) ?? null),
        recordedAt: n.recordedAt.toISOString(),
      })),
      endNotices: row.policy.endNotices.map((n) => ({
        id: n.id,
        kind: n.kind,
        toldOn: iso(n.toldOn),
        channel: n.channel,
        messageText: n.messageText,
        recordedByName: context.names.get(n.recordedByUserId) ?? null,
        recordedAt: n.recordedAt.toISOString(),
      })),
      statements: row.statements.map((s) => {
        const raisedByCompany = row.insurerNotices.some(
          (n) => n.id === s.fromNoticeId && n.source === 'INSURER_PORTAL',
        );
        return {
          id: s.id,
          kind: s.kind,
          act: s.act,
          reason: s.reason,
          raisedByNotice: s.fromNoticeId !== null,
          raisedByCompany,
          byName:
            s.byUserId === null || raisedByCompany
              ? null
              : (context.names.get(s.byUserId) ?? null),
          at: s.at?.toISOString() ?? null,
        };
      }),
      coverageTerms: coverageTermsForLine(
        row.policy.insuranceLine_managed?.code ?? null,
      ),
      // The years left of the group-medical exemption are a fact about a group medical policy alone.
      chain: isGroupMedical({
        lineCode: row.policy.insuranceLine_managed?.code,
        customerType: row.policy.customer.customerType,
      })
        ? chain
        : { ...chain, groupMedicalYearsLeft: null },
      outcomeNote: row.outcomeNote,
      notRemarketedReason: row.notRemarketedReason,
      minInsurers: minInsurers?.value ?? null,
    };
  }

  // ─── Item 10 — the rate ──────────────────────────────────────────────────────────────────

  private yearSpan(year: number): { from: Date; to: Date } {
    // The office's own year: from the first instant of 1 January in Jordan to that of the next.
    return {
      from: jordanDayBounds(dayFromIso(`${year}-01-01`)).from,
      to: jordanDayBounds(dayFromIso(`${year + 1}-01-01`)).from,
    };
  }

  /**
   * Renewal rate per line, insurer or employee, for one calendar year. A policy held through
   * another broker is in none of it: it is no renewal case of this office.
   */
  async rate(by: 'line' | 'insurer' | 'employee', year?: number) {
    const chosen = year ?? todayInJordan().getUTCFullYear();
    const span = this.yearSpan(chosen);
    const rows = await this.cases.findEndedForRate(span.from, span.to);
    const names = await this.cases.userNames(
      rows.map((row) => row.responsibleUserId),
    );
    const empty = (): RateCounts => ({
      renewedSameInsurer: 0,
      renewedOtherInsurer: 0,
      lost: 0,
      notWanted: 0,
      endedWithNoOutcome: 0,
    });
    const groups = new Map<
      string,
      {
        name: string;
        nameAr: string | null;
        counts: RateCounts;
        notListed: number;
      }
    >();
    const whole = empty();
    let wholeNotListed = 0;
    for (const row of rows) {
      let key: string;
      let name: string;
      let nameAr: string | null;
      if (by === 'insurer') {
        const insurer = insurerNamePair(row.policy.insurer);
        key = row.policy.insurerId;
        name = insurer.legalName;
        nameAr = insurer.legalNameAr;
      } else if (by === 'employee') {
        key = row.responsibleUserId ?? 'NONE';
        name =
          row.responsibleUserId === null
            ? ''
            : (names.get(row.responsibleUserId) ?? '');
        nameAr = null;
      } else {
        const line =
          row.policy.officeInsuranceLine ?? row.policy.insuranceLine_managed;
        key = row.policy.officeInsuranceLineId
          ? `office:${row.policy.officeInsuranceLineId}`
          : row.policy.insuranceLineId
            ? `std:${row.policy.insuranceLineId}`
            : 'NONE';
        name = line?.nameEn ?? row.policy.insuranceLine;
        nameAr = line?.nameAr ?? null;
      }
      const group = groups.get(key) ?? {
        name,
        nameAr,
        counts: empty(),
        notListed: 0,
      };
      groups.set(key, group);
      if (row.policy.customer.blockedOn !== null) {
        group.notListed += 1;
        wholeNotListed += 1;
      }
      for (const counts of [group.counts, whole]) {
        if (row.outcome === 'RENEWED_SAME_INSURER')
          counts.renewedSameInsurer += 1;
        else if (row.outcome === 'RENEWED_OTHER_INSURER')
          counts.renewedOtherInsurer += 1;
        else if (row.outcome === 'LOST') counts.lost += 1;
        else if (row.outcome === 'NOT_WANTED') counts.notWanted += 1;
        else counts.endedWithNoOutcome += 1;
      }
    }
    const list: RenewalRateGroup[] = [...groups.entries()].map(
      ([key, group]) => ({
        key,
        name: group.name,
        nameAr: group.nameAr,
        counts: group.counts,
        ratePercent: renewalRatePercent(group.counts),
        notListed: group.notListed,
      }),
    );
    list.sort(
      (a, b) =>
        (b.ratePercent ?? -1) - (a.ratePercent ?? -1) ||
        a.key.localeCompare(b.key),
    );
    return {
      by,
      year: chosen,
      whole: {
        counts: whole,
        ratePercent: renewalRatePercent(whole),
        notListed: wholeNotListed,
      },
      groups: list,
    };
  }

  // ─── Lifecycle ───────────────────────────────────────────────────────────────────────────

  private assertOpen(row: RenewalCaseWithContext): void {
    if (!isOpenRenewalStatus(row.status)) {
      throw new UnprocessableEntityException(
        refusal(
          'RENEWAL_CASE_IS_CLOSED',
          `Renewal case ${row.id} is ${row.status}; it has ended and takes no further act.`,
        ),
      );
    }
  }

  /**
   * A move between the WORKING stages. How a renewal ENDS is its outcome, with its reason, and
   * is recorded through `recordOutcome` alone.
   */
  async transition(
    id: string,
    toStatus: RenewalStatus,
    actorUserId: string,
  ): Promise<RenewalCaseView> {
    const row = await this.found(id);
    if (!isOpenRenewalStatus(toStatus)) {
      throw new UnprocessableEntityException(
        refusal(
          'RENEWAL_ENDS_BY_ITS_OUTCOME',
          'A renewal ends by recording its outcome — renewed, lost with its reason, or not wanted — and not by moving its stage.',
        ),
      );
    }
    if (row.status !== toStatus) {
      await this.workflow.transition({
        entityType: 'RenewalCase',
        entityId: id,
        toStatus,
        actorUserId,
      });
    }
    return this.get(id);
  }

  async setFlags(
    id: string,
    flags: {
      riskChangedSinceLastRenewal?: boolean;
      insurerTermsWorsened?: boolean;
    },
    actorUserId: string,
  ): Promise<RenewalCaseView> {
    const row = await this.found(id);
    if (
      flags.riskChangedSinceLastRenewal === undefined &&
      flags.insurerTermsWorsened === undefined
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'REMARKETING_NEEDS_A_TRIGGER',
          'Supply at least one of riskChangedSinceLastRenewal / insurerTermsWorsened.',
        ),
      );
    }
    // OWNER DECISION 243/3 — what was stated is withdrawn with a reason, never switched off.
    if (
      flags.riskChangedSinceLastRenewal === false ||
      flags.insurerTermsWorsened === false
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'RENEWAL_STATEMENT_IS_WITHDRAWN_WITH_A_REASON',
          'A statement about the terms or the risk is not switched off. Withdraw it with a written reason; both stay on the record.',
        ),
      );
    }
    this.assertOpen(row);

    for (const [stated, kind, flag] of [
      [flags.insurerTermsWorsened, 'TERMS_WORSENED', 'insurerTermsWorsened'],
      [
        flags.riskChangedSinceLastRenewal,
        'RISK_CHANGED',
        'riskChangedSinceLastRenewal',
      ],
    ] as const) {
      // Stated already, by whoever it was: the first statement stands and nothing is added.
      if (!stated || row[flag]) continue;
      if (
        await this.changeStatement(row, { kind, act: 'STATED' }, actorUserId)
      ) {
        continue;
      }
      // Not written: somebody stated it a moment ago, or the renewal ended meanwhile and says so.
      const fresh = await this.found(id);
      if (!fresh[flag]) {
        this.assertNoOutcome(fresh);
        this.assertOpen(fresh);
      }
    }
    return this.get(id);
  }

  /** The flag and the row that says who, in one transaction. `false`: it was already so. */
  private async changeStatement(
    row: RenewalCaseWithContext,
    statement: {
      kind: RenewalStatementKind;
      act: RenewalStatementAct;
      reason?: string;
      fromNoticeId?: string;
    },
    actorUserId: string,
  ): Promise<boolean> {
    const updated = await this.cases.writeStatement(
      row.id,
      { ...statement, byUserId: actorUserId },
      OPEN_RENEWAL_STATUSES,
    );
    if (updated === null) return false;
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'RenewalCase',
      entityId: row.id,
      beforeValue: renewalCaseAuditSnapshot(row),
      afterValue: renewalCaseAuditSnapshot(updated),
    });
    return true;
  }

  /**
   * OWNER DECISION 243/3 — «الموظف الذي أقرّ بأن الشروط ساءت أو أن الخطر تغيّر خطأً يقدر أن يسحب
   * إقراره بسبب مكتوب، ويبقى الاثنان في السجل». New quotations stop being asked for on its account;
   * a later statement, or a notice with worse terms, asks for them again.
   */
  async withdrawStatement(
    id: string,
    dto: { kind: RenewalStatementKind; reason: string },
    actorUserId: string,
  ): Promise<RenewalCaseRecord> {
    const row = await this.found(id);
    // The outcome first: a renewal that has one is over, even while its last move is unfinished.
    this.assertNoOutcome(row);
    this.assertOpen(row);
    const withdrawn = await this.changeStatement(
      row,
      { kind: dto.kind, act: 'WITHDRAWN', reason: dto.reason },
      actorUserId,
    );
    if (!withdrawn) {
      this.assertNoOutcome(await this.found(id));
      throw new ConflictException(
        refusal(
          'RENEWAL_STATEMENT_NOT_STANDING',
          'There is no such statement to withdraw: it was not made, or somebody withdrew it a moment ago.',
        ),
      );
    }
    return this.get(id);
  }

  private assertNoOutcome(row: RenewalCaseWithContext): void {
    if (row.outcome !== null) {
      throw new ConflictException(
        refusal(
          'RENEWAL_OUTCOME_ALREADY_RECORDED',
          'The outcome of this renewal was recorded before, and it is not recorded twice.',
        ),
      );
    }
  }

  // ─── Item 4 — the insurer's renewal notice ───────────────────────────────────────────────

  async recordInsurerNotice(
    id: string,
    dto: {
      receivedOn: string;
      wishesToRenew: boolean;
      premium?: string;
      deductible?: string;
      sumsInsured?: Record<string, string>;
      limits?: Record<string, string>;
      namedPerils?: string[];
      extensions?: string[];
      exclusions?: string;
      paperId?: string;
    },
    actorUserId: string,
    /** Module 19 — sent by the company from its own portal, on the day and at the hour it was sent. */
    fromCompany?: {
      gateNoticeId: string;
      sentAt: Date;
      taxes: Prisma.Decimal | null;
      fees: Prisma.Decimal | null;
      conditions: string | null;
    },
  ): Promise<RenewalCaseRecord> {
    const row = await this.found(id);
    this.assertOpen(row);
    const receivedOn = dayFromIso(dto.receivedOn);
    this.assertNotAhead(receivedOn);
    const withTerms = dto.wishesToRenew && dto.premium !== undefined;
    const unreadable = unreadableNoticeTerms(dto, {
      money: MONEY_STRING,
      noLongDigitRun: NO_FULL_ACCOUNT_NUMBER,
    });
    if (unreadable !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'RENEWAL_NOTICE_TERMS_NOT_READABLE',
          `The offered terms are not readable in ${unreadable}: each limit or sum is a short name with its amount as a decimal string, and no name or item carries a long run of digits.`,
        ),
      );
    }

    const notice = await this.cases.createInsurerNotice(
      {
        renewalCaseId: id,
        receivedOn,
        wishesToRenew: dto.wishesToRenew,
        premium: withTerms ? new Prisma.Decimal(dto.premium!) : null,
        deductible:
          withTerms && dto.deductible !== undefined
            ? new Prisma.Decimal(dto.deductible)
            : null,
        sumsInsured: withTerms ? (dto.sumsInsured ?? {}) : Prisma.JsonNull,
        limits: withTerms ? (dto.limits ?? {}) : Prisma.JsonNull,
        namedPerils: withTerms ? (dto.namedPerils ?? []) : [],
        extensions: withTerms ? (dto.extensions ?? []) : [],
        exclusions: withTerms ? dto.exclusions?.trim() || null : null,
        recordedByUserId: actorUserId,
        ...(fromCompany ? { source: 'INSURER_PORTAL', ...fromCompany } : {}),
      },
      dto.paperId
        ? {
            paperId: dto.paperId,
            customerId: row.policy.customerId,
            policyId: row.policyId,
          }
        : null,
    );
    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'RenewalInsurerNotice',
      entityId: notice.id,
      // Ids, dates and figures: the exclusions are a text a person typed and are not here.
      afterValue: {
        renewalCaseId: id,
        receivedOn: dto.receivedOn,
        wishesToRenew: dto.wishesToRenew,
        hasTerms: withTerms,
        hasPaper: notice.documentId !== null,
        gateNoticeId: notice.gateNoticeId,
      },
    });

    // Item 7 — terms that got worse ask for new quotations by themselves, and the record says
    // which terms. It is only ever raised here: a person withdraws it, with a written reason.
    if (withTerms && !row.insurerTermsWorsened) {
      const fresh = await this.found(id);
      const old = await this.oldTerms(fresh);
      if (termsAreWorse(compareTerms(old.side, this.offeredTerms(fresh)))) {
        await this.changeStatement(
          row,
          { kind: 'TERMS_WORSENED', act: 'STATED', fromNoticeId: notice.id },
          actorUserId,
        );
      }
    }
    return this.get(id);
  }

  private assertNotAhead(day: Date): void {
    if (day.getTime() > todayInJordan().getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'RENEWAL_DATE_IN_FUTURE',
          'This date has not come yet. Record what has already happened.',
        ),
      );
    }
  }

  // ─── Item 5 — the customer knows his end date ────────────────────────────────────────────

  private async endNoticeViews(policyId: string) {
    const rows = await this.cases.findEndNotices(policyId);
    const names = await this.cases.userNames(
      rows.map((n) => n.recordedByUserId),
    );
    return rows.map((n) => ({
      id: n.id,
      kind: n.kind,
      toldOn: iso(n.toldOn),
      channel: n.channel,
      messageText: n.messageText,
      recordedByName: names.get(n.recordedByUserId) ?? null,
      recordedAt: n.recordedAt.toISOString(),
    }));
  }

  async endNotices(policyId: string) {
    const policy = await this.cases.findPolicyForEndNotice(policyId);
    if (!policy) throw new NotFoundException(`Policy ${policyId} not found.`);
    return {
      expiryDate: policy.expiryDate ? iso(policy.expiryDate) : null,
      notices: await this.endNoticeViews(policyId),
    };
  }

  async recordEndNotice(
    policyId: string,
    dto: {
      kind: PolicyEndNoticeKind;
      toldOn: string;
      channel: ClaimNoticeChannel;
    },
    actorUserId: string,
  ) {
    await this.tellable(policyId, dto.kind);
    // «قرارات ٩ تشرين الأول» رقم ٤٤ — WhatsApp is not an approved way of telling a customer.
    if (dto.channel === 'WHATSAPP') {
      throw new UnprocessableEntityException(
        refusal(
          'RENEWAL_NOTICE_CHANNEL_NOT_APPROVED',
          'WhatsApp is not an approved way of telling the customer. Choose the way he was actually told.',
        ),
      );
    }
    const toldOn = dayFromIso(dto.toldOn);
    this.assertNotAhead(toldOn);
    return this.fileEndNotice({ policyId, ...dto, toldOn }, actorUserId);
  }

  /** What must be true before the customer is told, by hand or by e-mail alike. */
  async tellable(policyId: string, kind: PolicyEndNoticeKind) {
    const policy = await this.cases.findPolicyForEndNotice(policyId);
    if (!policy || policy.discardedAt !== null) {
      throw new NotFoundException(`Policy ${policyId} not found.`);
    }
    if (policy.expiryDate === null) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_HAS_NO_END_DATE_TO_TELL',
          'This policy has no end date recorded, so there is no date the customer could have been told. Record the end date on the policy first.',
        ),
      );
    }
    if (kind !== 'INSURER_WISHES_TO_RENEW') {
      return { expiryDate: policy.expiryDate, insurerNotices: [] };
    }
    // There is nothing to pass on until the insurer has said it wishes to renew.
    const insurerNotices =
      (await this.cases.findByPolicyId(policyId))?.insurerNotices ?? [];
    if (!insurerNotices.some((n) => n.wishesToRenew)) {
      throw new UnprocessableEntityException(
        refusal(
          'RENEWAL_INTENT_NOT_RECEIVED_YET',
          'No notice from the insurer saying it wishes to renew is recorded for this policy, so there is nothing to tell the customer yet. Record the insurer’s notice first.',
        ),
      );
    }
    return { expiryDate: policy.expiryDate, insurerNotices };
  }

  /** Writes that he was told. ⛔ Its two callers have already asked `tellable`. */
  async fileEndNotice(
    told: {
      policyId: string;
      kind: PolicyEndNoticeKind;
      toldOn: Date;
      channel: ClaimNoticeChannel;
      messageText?: string;
    },
    actorUserId: string,
  ) {
    const notice = await this.cases.createEndNotice({
      ...told,
      recordedByUserId: actorUserId,
    });
    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'PolicyEndNotice',
      entityId: notice.id,
      // ⛔ Not the text he was sent: it carries his name, and this row cannot be erased.
      afterValue: {
        policyId: told.policyId,
        kind: told.kind,
        toldOn: iso(told.toldOn),
        channel: told.channel,
      },
    });
    return this.endNotices(told.policyId);
  }

  // ─── Item 6 — the renewal request of art. 29/ج ───────────────────────────────────────────

  async recordRenewalRequest(
    id: string,
    dto: {
      requestedOn?: string | null;
      reachedInsurerOn?: string | null;
      answer?: 'ACCEPTED' | 'REFUSED' | null;
      answeredOn?: string | null;
      agreedOtherwise?: boolean;
    },
    actorUserId: string,
  ): Promise<RenewalCaseRecord> {
    const row = await this.found(id);
    this.assertOpen(row);
    const day = (value: string | null | undefined, kept: Date | null) =>
      value === undefined ? kept : value === null ? null : dayFromIso(value);
    const next = {
      renewalRequestedOn: day(dto.requestedOn, row.renewalRequestedOn),
      requestReachedInsurerOn: day(
        dto.reachedInsurerOn,
        row.requestReachedInsurerOn,
      ),
      insurerAnswer: dto.answer === undefined ? row.insurerAnswer : dto.answer,
      insurerAnsweredOn: day(dto.answeredOn, row.insurerAnsweredOn),
      agreedOtherwise: dto.agreedOtherwise ?? row.agreedOtherwise,
    };
    for (const value of [
      next.renewalRequestedOn,
      next.requestReachedInsurerOn,
      next.insurerAnsweredOn,
    ]) {
      if (value !== null) this.assertNotAhead(value);
    }
    // The order of the three facts, said before the database's own CHECK would say it in English.
    const outOfOrder =
      (next.requestReachedInsurerOn !== null &&
        (next.renewalRequestedOn === null ||
          next.requestReachedInsurerOn.getTime() <
            next.renewalRequestedOn.getTime())) ||
      (next.insurerAnswer === null) !== (next.insurerAnsweredOn === null) ||
      (next.insurerAnswer !== null &&
        (next.requestReachedInsurerOn === null ||
          next.insurerAnsweredOn!.getTime() <
            next.requestReachedInsurerOn.getTime()));
    if (outOfOrder) {
      throw new UnprocessableEntityException(
        refusal(
          'RENEWAL_REQUEST_OUT_OF_ORDER',
          'A renewal request is recorded in its order: the day it was made, then the day it reached the insurer, then the insurer’s answer with its day.',
        ),
      );
    }
    const written = await this.cases.updateRenewalRequest(
      id,
      {
        renewalRequestedOn: row.renewalRequestedOn,
        requestReachedInsurerOn: row.requestReachedInsurerOn,
        insurerAnswer: row.insurerAnswer,
        insurerAnsweredOn: row.insurerAnsweredOn,
        agreedOtherwise: row.agreedOtherwise,
      },
      next,
      OPEN_RENEWAL_STATUSES,
    );
    if (!written) {
      throw new ConflictException(
        refusal(
          'RENEWAL_REQUEST_CHANGED_MEANWHILE',
          `Renewal case ${id}: somebody else recorded something about this renewal at the same moment; nothing was written over it.`,
        ),
      );
    }
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'RenewalCase',
      entityId: id,
      afterValue: {
        renewalCaseId: id,
        renewalRequestedOn: next.renewalRequestedOn
          ? iso(next.renewalRequestedOn)
          : null,
        requestReachedInsurerOn: next.requestReachedInsurerOn
          ? iso(next.requestReachedInsurerOn)
          : null,
        insurerAnswer: next.insurerAnswer,
        insurerAnsweredOn: next.insurerAnsweredOn
          ? iso(next.insurerAnsweredOn)
          : null,
        agreedOtherwise: next.agreedOtherwise,
      },
    });
    return this.get(id);
  }

  // ─── Item 8 — the outcome ────────────────────────────────────────────────────────────────

  /**
   * How the renewal ended: renewed (with the same insurer or another — read off the policy that
   * was issued for it, never typed), lost with its reason, or not wanted.
   *
   * ⛔ It issues nothing. «Renewed» is recorded only where the renewal opportunity already has its
   * policy; a deemed acceptance under art. 29/ج is a state on the screen, not a policy.
   */
  async recordOutcome(
    id: string,
    dto: {
      outcome: 'RENEWED' | 'LOST' | 'NOT_WANTED';
      reason?: RenewalLostReason;
      note?: string;
      notRemarketedReason?: string;
    },
    actorUserId: string,
    /** MODULE 13 — the customer left on this line: the one caller that may end it as lost
     * whatever stands on its opportunity. */
    fromDeparture = false,
  ): Promise<RenewalCaseRecord> {
    const row = await this.found(id);
    if (row.outcome !== null) {
      // Written, and the move to its last state never made: finished now, and still said as
      // already recorded — whoever asks did not record this one.
      if (isOpenRenewalStatus(row.status)) {
        await this.finishHalfEnded(id, actorUserId);
      }
      throw new ConflictException(
        refusal(
          'RENEWAL_OUTCOME_ALREADY_RECORDED',
          'The outcome of this renewal is already recorded. It is not recorded twice.',
        ),
      );
    }
    this.assertOpen(row);
    const note = dto.note?.trim() || null;
    /*
     * A renewal whose new policy is ISSUED is renewed, and is not recorded as lost or not wanted:
     * it would be counted lost in the rate, open a retention case for a customer who renewed, and
     * stand on the sales board as renewal premium all at once.
     */
    if (
      dto.outcome !== 'RENEWED' &&
      !fromDeparture &&
      issuedForRenewal(row) !== null
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'RENEWAL_HAS_A_NEW_POLICY',
          'A new policy is already issued for this renewal. Record it as renewed.',
        ),
      );
    }

    let outcome: RenewalOutcome;
    let toStatus: RenewalStatus;
    let renewedPolicyId: string | null = null;
    let notRemarketedReason: string | null = null;

    if (dto.outcome === 'RENEWED') {
      const issued = issuedForRenewal(row);
      if (issued === null) {
        throw new UnprocessableEntityException(
          refusal(
            'RENEWAL_HAS_NO_NEW_POLICY',
            'No policy has been issued for this renewal yet. A renewal is recorded as renewed once its new policy is issued through the renewal opportunity.',
          ),
        );
      }
      // Item 7 — worse terms or a changed risk ask for new quotations. Where the office renewed
      // without reaching the instruction's number of insurers, it writes why.
      const requiresRemarketing =
        row.riskChangedSinceLastRenewal || row.insurerTermsWorsened;
      const minInsurers = await this.figure(
        ARTICLE_15_D_LEGAL_VALUE_CODES.minInsurers,
        todayInJordan(),
      );
      const asked = (row.opportunity?.rfqs ?? []).reduce(
        (most, rfq) => Math.max(most, rfq._count.insurerSubmissions),
        0,
      );
      if (
        requiresRemarketing &&
        minInsurers !== null &&
        asked < minInsurers.value
      ) {
        notRemarketedReason = dto.notRemarketedReason?.trim() || null;
        if (
          notRemarketedReason === null ||
          notRemarketedReason.length < RENEWAL_NOTE_MIN_LENGTH
        ) {
          throw new UnprocessableEntityException(
            refusal(
              'RENEWAL_NEEDS_REASON_FOR_NO_NEW_QUOTATIONS',
              `The terms got worse or the risk changed, and this renewal reached ${asked} insurers where ${minInsurers.value} are asked for. Write why new quotations were not gathered.`,
              { asked, min: minInsurers.value },
            ),
          );
        }
      }
      // Art. 21/b/5 — the expiring policy's own line, already loaded with the case.
      await this.licenseGate.assertMayPractise(
        'RENEW_POLICY',
        row.policy,
        undefined,
        undefined,
        { entity: 'RenewalCase', entityId: id, actorUserId },
      );
      outcome = renewedOutcome(row.policy.insurerId, issued.insurerId);
      toStatus = 'RENEWED';
      renewedPolicyId = issued.id;
    } else if (dto.outcome === 'LOST') {
      if (dto.reason === undefined) {
        throw new UnprocessableEntityException(
          refusal(
            'RENEWAL_LOST_NEEDS_A_REASON',
            'A lost renewal is recorded with its reason. Choose why it was lost.',
          ),
        );
      }
      if (
        dto.reason === 'OTHER' &&
        (note === null || note.length < RENEWAL_NOTE_MIN_LENGTH)
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'RENEWAL_LOST_OTHER_NEEDS_A_NOTE',
            'Where the reason is none of the listed ones, write what it was.',
          ),
        );
      }
      outcome = 'LOST';
      toStatus = 'LAPSED';
    } else {
      outcome = 'NOT_WANTED';
      toStatus = 'CANCELLED';
    }

    const written = await this.cases.recordOutcome(id, {
      outcome,
      outcomeReason: outcome === 'LOST' ? dto.reason! : null,
      outcomeNote: note,
      outcomeByUserId: actorUserId,
      renewedPolicyId,
      notRemarketedReason,
    });
    if (!written) {
      // Somebody else recorded it between the read and the write.
      throw new ConflictException(
        refusal(
          'RENEWAL_OUTCOME_ALREADY_RECORDED',
          'The outcome of this renewal is already recorded. It is not recorded twice.',
        ),
      );
    }
    try {
      await this.workflow.transition({
        entityType: 'RenewalCase',
        entityId: id,
        toStatus,
        actorUserId,
      });
    } catch (err) {
      // Taken back only while the case is still open: if somebody finished it meanwhile, the
      // outcome stands with the state it belongs to.
      await this.cases.clearOutcome(id, OPEN_RENEWAL_STATUSES);
      throw err;
    }
    await this.afterEnded(
      row,
      {
        toStatus,
        outcome,
        outcomeReason: outcome === 'LOST' ? dto.reason! : null,
        renewedPolicyId,
      },
      actorUserId,
    );
    return this.get(id);
  }

  /**
   * 🔴 AN OUTCOME WRITTEN WITHOUT ITS LAST MOVE IS FINISHED, NEVER LEFT.
   *
   * The outcome and the final state are two writes. A process that dies between them would leave
   * a renewal that says how it ended and still stands on the open list — refused as «already
   * recorded» by every later attempt, and counted in the rate while somebody is asked to work it.
   * The night's sweep, and anybody who tries to record it again, finishes the move the outcome
   * asks for.
   */
  private async finishHalfEnded(
    id: string,
    actorUserId: string,
  ): Promise<void> {
    const row = await this.found(id);
    if (row.outcome === null || !isOpenRenewalStatus(row.status)) return;
    const toStatus: RenewalStatus =
      row.outcome === 'LOST'
        ? 'LAPSED'
        : row.outcome === 'NOT_WANTED'
          ? 'CANCELLED'
          : 'RENEWED';
    await this.workflow.transition({
      entityType: 'RenewalCase',
      entityId: id,
      toStatus,
      actorUserId,
    });
    await this.afterEnded(
      row,
      {
        toStatus,
        outcome: row.outcome,
        outcomeReason: row.outcomeReason,
        renewedPolicyId: row.renewedPolicyId,
      },
      actorUserId,
    );
  }

  /** What follows a renewal's end: its opportunity, its timer, the trail, the retention case. */
  private async afterEnded(
    row: RenewalCaseWithContext,
    ended: {
      toStatus: RenewalStatus;
      outcome: RenewalOutcome;
      outcomeReason: RenewalCaseWithContext['outcomeReason'];
      renewedPolicyId: string | null;
    },
    actorUserId: string,
  ): Promise<void> {
    const id = row.id;
    const { toStatus, outcome, renewedPolicyId } = ended;

    /*
     * A renewal that ended without a new policy closes its renewal opportunity as lost. Left open,
     * it would stand on the sales board for good, and the customer would never read as a former
     * one: the relationship's clock counts an open opportunity as work in hand.
     */
    if (
      outcome !== 'RENEWED_SAME_INSURER' &&
      outcome !== 'RENEWED_OTHER_INSURER' &&
      row.opportunity !== null &&
      row.opportunity.status !== 'CLOSED_LOST' &&
      row.opportunity.status !== 'PLACEMENT' &&
      policyOnRenewal(row) === null
    ) {
      try {
        await this.workflow.transition({
          entityType: 'Opportunity',
          entityId: row.opportunity.id,
          toStatus: 'CLOSED_LOST',
          actorUserId,
        });
      } catch (err) {
        this.logger.error(
          `Renewal case ${id}: its renewal opportunity was not closed — ${(err as Error).name}`,
        );
      }
    }

    try {
      await this.sla.resolve({
        entityType: 'RenewalCase',
        entityId: id,
        workflowName: RENEWAL_WINDOW_WORKFLOW,
        actorUserId,
      });
    } catch (err) {
      this.logger.error(
        `Renewal case ${id}: its timer did not resolve — ${(err as Error).name}`,
      );
    }
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'RenewalCase',
      entityId: id,
      beforeValue: renewalCaseAuditSnapshot({
        ...row,
        outcome: null,
        outcomeReason: null,
        renewedPolicyId: null,
      }),
      // The reason is a CODE; the note a person typed is not in the trail.
      afterValue: renewalCaseAuditSnapshot({
        ...row,
        status: toStatus,
        outcome,
        outcomeReason: ended.outcomeReason,
        renewedPolicyId,
      }),
    });

    // A lost renewal goes to the retention screen that exists, now and not at night.
    if (outcome === 'LOST') {
      try {
        const retention = await this.retention.escalateAndCreateRetentionCase({
          renewalCaseId: id,
          escalatedAt: new Date(),
          customerId: row.policy.customerId,
          reason: 'lapse_risk',
        });
        if (retention !== null) {
          await this.safeAudit({
            userId: actorUserId,
            action: 'CREATE',
            entityType: 'RetentionCase',
            entityId: retention.id,
            afterValue: {
              retentionCaseId: retention.id,
              customerId: retention.customerId,
              reason: retention.reason,
              status: retention.status,
            },
          });
        }
      } catch (err) {
        // The nightly retention sweep takes every lapsed case that has none.
        this.logger.error(
          `Renewal case ${id}: no retention case was opened now — ${(err as Error).name}`,
        );
      }
    }
  }

  /**
   * MODULE 13 item 5 — the customer left on this line: the open renewal ends as lost, for that
   * reason. Never throws for a case that already ended.
   */
  async closeForDeparture(id: string, actorUserId: string): Promise<void> {
    const row = await this.found(id);
    if (!isOpenRenewalStatus(row.status)) return;
    await this.recordOutcome(
      id,
      { outcome: 'LOST', reason: 'MOVED_TO_ANOTHER_BROKER' },
      actorUserId,
      true,
    );
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Renewal audit record (${input.action} ${input.entityType} ${input.entityId}) failed after the operation already committed: ${(err as Error).name}`,
      );
    }
  }
}
