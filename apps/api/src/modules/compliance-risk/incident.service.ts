import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import {
  IncidentRepository,
  type IncidentReportWithAct,
} from '../../repositories/incident.repository';
import {
  deriveIncidentReportView,
  type IncidentReportRow,
  incidentReportAuditSnapshot,
  requiresContainmentSla,
  INCIDENT_READ_LIMIT,
  type IncidentRegulator,
  type IncidentReportView,
  regulatorsWithANotice,
} from './incident.config';
import type { CreateIncidentDto } from './dto/create-incident.dto';
import type { ClassifyIncidentDto } from './dto/classify-incident.dto';
import type { ContainIncidentDto } from './dto/contain-incident.dto';
import type { AssessIncidentImpactDto } from './dto/assess-incident-impact.dto';
import type { NotifyRegulatorsDto } from './dto/notify-regulators.dto';
import type { CloseIncidentDto } from './dto/close-incident.dto';
import type {
  RecordIncidentEradicationDto,
  RecordIncidentToldInsideDto,
} from './dto/incident-step.dto';
import type { ListIncidentsQueryDto } from './dto/list-incidents-query.dto';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { refusal } from '../../common/domain-refusal-codes';
import { parseHistoricalInstant } from '../../common/historical-instant.util';
import { firstNoticeAt, readBreachHours } from './breach-clocks.config';
import { LegalValueService } from './legal-value.service';
import type {
  AnswerSeriousHarmDto,
  RecordIncidentDiscoveryDto,
  RecordIncidentNoticeDto,
} from './dto/breach-notice.dto';

const INCIDENT_CONTAINMENT_WORKFLOW = 'incident_containment';
const INCIDENT_SENIOR_MANAGEMENT_WORKFLOW =
  'incident_senior_management_notification';

/** A moment the clocks count from or are measured by: a day alone would be midnight, a guess. */
function momentWithItsHour(raw: string, label: string): Date {
  if (!/T\d{2}:\d{2}/.test(raw)) {
    throw new UnprocessableEntityException(
      refusal(
        'INCIDENT_MOMENT_NEEDS_THE_HOUR',
        `${label} needs its hour as well as its day.`,
      ),
    );
  }
  return parseHistoricalInstant(raw, label);
}

function occurredBefore(
  raw: string | undefined,
  discoveredAt: Date | null,
): Date | null {
  if (!raw) return null;
  const occurredAt = momentWithItsHour(raw, 'occurredAt');
  if (discoveredAt !== null && occurredAt > discoveredAt) {
    throw new UnprocessableEntityException(
      refusal(
        'INCIDENT_OCCURRED_AFTER_DISCOVERY',
        'An incident happens before it is discovered, or at the same moment.',
      ),
    );
  }
  return occurredAt;
}

function toldAfter(
  raw: string | undefined,
  discoveredAt: Date | null,
): Date | null {
  if (!raw) return null;
  const toldAt = momentWithItsHour(raw, 'toldAt');
  if (discoveredAt !== null && toldAt < discoveredAt) {
    throw new UnprocessableEntityException(
      refusal(
        'INCIDENT_TOLD_BEFORE_DISCOVERY',
        'Nobody can have been told of an incident before it was discovered.',
      ),
    );
  }
  return toldAt;
}

function sameRegulatorSet(a: string[], b: string[]): boolean {
  const sortedA = [...a].sort().join('|');
  const sortedB = [...b].sort().join('|');
  return sortedA === sortedB;
}

/**
 * Process 55/Part 6.2/Part 7.4 — the unified security + personal-data
 * breach workflow (backlog Part C #55). Four permissions gate the seven
 * status-changing actions plus two non-status stamps:
 * `incident.report` (deliberately broad — anyone may be first to notice),
 * `incident.contain` (ADMIN/COMPLIANCE — the operational response:
 * contain, assess impact, recover, close), `incident.classify`
 * (DPO **and** Executive Management — see `classify`/`coSign` below for why
 * this ONE permission covers two role-specific sub-actions), and
 * `incident.notify-regulator` (DPO/COMPLIANCE — the external filing).
 *
 * **Material classification maker/checker**: `classify()` (DPO-only, role-
 * checked beyond the coarse permission since `incident.classify` is ALSO
 * held by Executive Management) stamps `classifiedByDpoUserId`; for a
 * MATERIAL incident, `coSign()` (Executive-Management-only) must stamp a
 * DIFFERENT `seniorManagementCoSignUserId` before `notifyRegulators()` can
 * drive the workflow past CLASSIFIED — `assertDifferentActors` +
 * the `IncidentReport_classification_maker_checker_distinct` CHECK
 * (migration 20260906120000) both enforce this.
 *
 * **The "senior management notification (job)" backlog checkbox reuses the
 * pre-existing generic `SlaTimerScheduler`** (runs every 15 minutes,
 * backlog A.8) — no bespoke scheduler exists here. `classify()` starts the
 * `incident_senior_management_notification` SLA timer (1 hour) the moment
 * classification becomes MATERIAL; `notifySeniorManagement()` (a manual
 * stamp — this codebase has no real email/SMS channel anywhere, the
 * `CommunicationLog` "logs what happened, does not send" shape) resolves
 * it. If that manual duty is missed, the ALREADY-RUNNING generic escalation
 * sweep is the "job" that catches it and surfaces it on the #43 SLA
 * dashboard — building a second, bespoke scheduler here would duplicate
 * infrastructure that already exists and already includes `IncidentReport`
 * in `SLA_DASHBOARD_SENSITIVE_ENTITY_TYPES`.
 */
@Injectable()
export class IncidentService {
  private readonly logger = new Logger(IncidentService.name);

  constructor(
    private readonly repo: IncidentRepository,
    private readonly workflow: WorkflowTransitionService,
    private readonly slaTimer: SlaTimerService,
    private readonly audit: AuditService,
    private readonly dutySegregation: DutySegregationService,
    /** Decision 48 — the ONE place that answers *who did this*. Used only for the
     *  containment log's actor; never for an audit-trail row, which records what was
     *  STORED and must not change its answer when an HR record is corrected. */
    private readonly users: UserRepository,
    /** The two notice periods are rows of the register, read for the day of each discovery. */
    private readonly legalValues: LegalValueService,
  ) {}

  /**
   * ONE QUERY PER VIEW, and the log's actor resolved through decision 48.
   *
   * `deriveIncidentReportView` takes the name map as a REQUIRED argument, which is why
   * the compiler named all seventeen call sites when it was added rather than leaving one
   * of them projecting a nameless log. These two helpers are the only places that build
   * the map, so there is one answer to *who contained this* rather than seventeen.
   */
  private async view(row: IncidentReportRow): Promise<IncidentReportView> {
    return deriveIncidentReportView(
      row,
      new Date(),
      await this.actorNames([row]),
      await readBreachHours(this.legalValues),
    );
  }

  /** The list form — ONE read for every action across every row, because per-row
   *  resolution on a register is one query per incident. */
  private async viewMany(
    rows: readonly IncidentReportRow[],
    now: Date,
  ): Promise<IncidentReportView[]> {
    const names = await this.actorNames(rows);
    const hoursAt = await readBreachHours(this.legalValues);
    return rows.map((r) => deriveIncidentReportView(r, now, names, hoursAt));
  }

  private actorNames(
    rows: readonly IncidentReportRow[],
  ): Promise<ReadonlyMap<string, string>> {
    return this.users.displayNamesForUserIds(
      rows.flatMap((r) => [
        ...r.containmentActions.map((a) => a.actionTakenByUserId),
        ...r.notices.map((n) => n.recordedByUserId),
        ...(r.reportedByUserId === null ? [] : [r.reportedByUserId]),
      ]),
    );
  }

  async create(
    dto: CreateIncidentDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const discoveredAt = momentWithItsHour(dto.discoveredAt, 'discoveredAt');
    const occurredAt = occurredBefore(dto.occurredAt, discoveredAt);
    const officerToldAt = toldAfter(dto.officerToldAt, discoveredAt);
    const technicalToldAt = toldAfter(dto.technicalToldAt, discoveredAt);
    const row = await this.repo.create({
      title: dto.title,
      description: dto.description,
      severity: dto.severity,
      discoveredAt,
      occurredAt,
      reportedByUserId: actorUserId,
      dataCategoriesAffected: dto.dataCategoriesAffected || null,
      subjectsAffectedEstimate: dto.subjectsAffectedEstimate ?? null,
      reporterPhone: dto.reporterPhone || null,
      officerToldAt,
      technicalToldAt,
    });

    if (requiresContainmentSla(row.severity)) {
      await this.startSlaTimerBestEffort(
        row.id,
        INCIDENT_CONTAINMENT_WORKFLOW,
        await this.slaTimer.computeDueAt(
          INCIDENT_CONTAINMENT_WORKFLOW,
          row.reportedAt,
        ),
        // `reportedAt`, the same date the deadline is computed from — an incident reported
        // under last year's containment policy is governed by last year's policy.
        row.reportedAt,
        actorUserId,
      );
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'IncidentReport',
      entityId: row.id,
      afterValue: incidentReportAuditSnapshot(row),
      isSensitiveDataAccess: true,
    });

    return this.view(row);
  }

  // --- 2. contain (REPORTED -> CONTAINED) ------------------------------

  /**
   * OWNER DECISION 56. The owner pressed this and reported «بس بغيّر الحالة إلى تم
   * احتوائه» — the route took no body and wrote a bare timestamp.
   *
   * IT APPENDS, AND THE IDEMPOTENT SHORT-CIRCUIT IS GONE. The old first line was
   * `if (status === 'CONTAINED') return` — which made a SECOND press succeed having done
   * nothing, a third reading of her sentence that nobody had named. `PRIV-SRS-02` types
   * `containment_actions` as a timestamped LOG and `PRIV-SOP-09` step 3 is «عزل الأنظمة
   * أو الحسابات المتأثرة», which is routinely more than one action — isolate the server,
   * then disable the account. So a second containment action is a NEW ENTRY, not a repeat,
   * and the only thing that happens once is the STATUS TRANSITION.
   *
   * ORDER MATTERS AND IS NOT INCIDENTAL: the action is written FIRST, because
   * `IncidentReport_contained_needs_an_action` refuses to stamp `containedAt` with an
   * empty log. The trigger is what makes her sentence unrepresentable rather than merely
   * refused here.
   */
  async contain(
    id: string,
    dto: ContainIncidentDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    const alreadyContained = incident.status === 'CONTAINED';

    // The log entry, always — this is the act, and it is what the dictionary requires.
    await this.repo.appendContainmentAction({
      incidentReportId: id,
      description: dto.description,
      actionTakenByUserId: actorUserId,
    });

    if (!alreadyContained) {
      try {
        await this.workflow.transition({
          entityType: 'IncidentReport',
          entityId: id,
          toStatus: 'CONTAINED',
          actorUserId,
          data: { containedAt: new Date() },
          sideEffect: () =>
            this.resolveSlaTimerBestEffort(
              id,
              INCIDENT_CONTAINMENT_WORKFLOW,
              actorUserId,
            ),
        });
      } catch (err) {
        if (err instanceof ConflictException) {
          // Another request transitioned it between the load and here. The action above
          // still belongs on the log, which is why it is not rolled back.
          const now = await this.load(id);
          if (now.status === 'CONTAINED') {
            return this.reloadAndAuditUpdate(id, actorUserId);
          }
        }
        throw err;
      }
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- 3. assess-impact (CONTAINED -> IMPACT_ASSESSED) -----------------

  /**
   * OWNER DECISION 56. «بس بظهرلي إنه تم تقييم أثره وأنا ما قيّمت ولا عملت شي» — the
   * route took no body and wrote a bare `impactAssessedAt`.
   *
   * The three fields are `PRIV-SOP-09` step 4's own outputs, not a design: whether
   * personal data is touched, the categories, and the approximate number of subjects.
   * They are written IN THE SAME TRANSITION as the timestamp, so
   * `IncidentReport_impact_assessment_complete` can never see a half-written row.
   *
   * THE SHORT-CIRCUIT IS KEPT HERE AND REMOVED FROM `contain`, which is a real asymmetry
   * rather than an oversight: an impact assessment is ONE conclusion about the incident's
   * scope, so a second call is a repeat; a containment ACTION is one of several things
   * somebody did, so a second call is a new entry. Correcting an assessment is a separate
   * act nobody has asked for, and inventing one here would be the cheap version.
   */
  async assessImpact(
    id: string,
    dto: AssessIncidentImpactDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    if (incident.status === 'IMPACT_ASSESSED') {
      return this.view(incident);
    }
    const occurredAt = occurredBefore(dto.occurredAt, incident.discoveredAt);

    try {
      await this.workflow.transition({
        entityType: 'IncidentReport',
        entityId: id,
        toStatus: 'IMPACT_ASSESSED',
        actorUserId,
        data: {
          impactAssessedAt: new Date(),
          touchesPersonalData: dto.touchesPersonalData,
          dataCategoriesAffected: dto.dataCategoriesAffected,
          subjectsAffectedEstimate: dto.subjectsAffectedEstimate,
          ...(occurredAt === null ? {} : { occurredAt }),
        },
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (now.status === 'IMPACT_ASSESSED') {
          return this.view(now);
        }
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- step 5 of PRIV-SOP-09, and who was told inside the office: neither moves the status ---

  async recordEradication(
    id: string,
    dto: RecordIncidentEradicationDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const before = await this.load(id);
    const { count } = await this.repo.recordEradication(
      id,
      dto.eradicationNote,
    );
    if (count === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_ERADICATION_OUT_OF_ORDER',
          'The cause is dealt with after the incident is contained and before it is closed.',
        ),
      );
    }
    return this.reloadAndAuditUpdate(id, actorUserId, before);
  }

  async recordToldInside(
    id: string,
    dto: RecordIncidentToldInsideDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    const field =
      dto.toldWhom === 'OFFICER' ? 'officerToldAt' : 'technicalToldAt';
    const toldAt = toldAfter(dto.toldAt, incident.discoveredAt);
    if (!(await this.repo.recordTold(id, field, toldAt))) {
      throw new ConflictException(
        refusal(
          'INCIDENT_TOLD_ALREADY_RECORDED',
          'The moment this side was told is recorded already and is not changed.',
        ),
      );
    }
    return this.reloadAndAuditUpdate(id, actorUserId, incident);
  }

  // --- 4. classify (IMPACT_ASSESSED -> CLASSIFIED) ---------------------
  //
  // Who may do this is the guard's job now: `incident.classify` is granted to
  // the DPO alone. Until Phase 2 that code was ALSO the co-sign's gate, so this
  // method had to refuse a non-DPO caller by role NAME — which no custom role
  // could ever satisfy.

  async classify(
    id: string,
    dto: ClassifyIncidentDto,
    actor: AuthenticatedUser,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    const inDoubt = dto.inDoubt === true;
    if (inDoubt && dto.classification !== 'MATERIAL') {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_IN_DOUBT_IS_MATERIAL',
          'An incident nobody is sure about is treated as material.',
        ),
      );
    }
    if (dto.classification === 'NON_MATERIAL' && !dto.reason) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_LIGHTER_ANSWER_NEEDS_REASON',
          'Say why this incident is not material.',
        ),
      );
    }
    if (
      incident.status === 'CLASSIFIED' &&
      incident.classifiedInDoubt &&
      !inDoubt
    ) {
      return this.settleDoubt(id, dto, actor.id);
    }
    if (incident.status === 'CLASSIFIED') {
      if (incident.classification === dto.classification) {
        return this.view(incident);
      }
      throw new ConflictException(
        `Incident ${id} is already classified ${incident.classification}, not ${dto.classification}.`,
      );
    }
    try {
      await this.workflow.transition({
        entityType: 'IncidentReport',
        entityId: id,
        toStatus: 'CLASSIFIED',
        actorUserId: actor.id,
        data: {
          classification: dto.classification,
          classifiedByDpoUserId: actor.id,
          classifiedInDoubt: inDoubt,
          classificationReason:
            dto.classification === 'NON_MATERIAL' ? (dto.reason ?? null) : null,
        },
        // async, because the deadline is now read from the configured SLA
        // policy rather than a compile-time constant.
        sideEffect: async () => {
          if (dto.classification !== 'MATERIAL') return;
          const classifiedAt = new Date();
          await this.startSlaTimerBestEffort(
            id,
            INCIDENT_SENIOR_MANAGEMENT_WORKFLOW,
            await this.slaTimer.computeDueAt(
              INCIDENT_SENIOR_MANAGEMENT_WORKFLOW,
              classifiedAt,
            ),
            classifiedAt,
            actor.id,
          );
        },
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (
          now.status === 'CLASSIFIED' &&
          now.classification === dto.classification
        ) {
          return this.view(now);
        }
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actor.id);
  }

  /** The doubt is settled. NON_MATERIAL stops the hour management had to be told within. */
  private async settleDoubt(
    id: string,
    dto: ClassifyIncidentDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const settled = await this.repo.settleDoubt(
      id,
      dto.classification,
      actorUserId,
      dto.classification === 'NON_MATERIAL' ? (dto.reason ?? null) : null,
    );
    if (!settled) {
      throw new ConflictException(
        refusal(
          'INCIDENT_CLASSIFICATION_IS_SETTLED',
          'The classification of this incident was settled already, or management has co-signed it.',
        ),
      );
    }
    if (dto.classification === 'NON_MATERIAL') {
      await this.resolveSlaTimerBestEffort(
        id,
        INCIDENT_SENIOR_MANAGEMENT_WORKFLOW,
        actorUserId,
      );
    }
    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- co-sign (Material only) -----------------------------------------
  // NOT an engine transition — status stays CLASSIFIED.
  //
  // Gated by its own `incident.classification.co-sign`, so the role name no
  // longer has to distinguish this from classification. `assertDifferentActors`
  // below is the control that does NOT depend on how the permissions were
  // granted: even a caller holding both halves cannot co-sign a classification
  // they recorded themselves.

  async coSign(
    id: string,
    actor: AuthenticatedUser,
    /** Part 4 — present only when the checker is also the maker in an office that declared COMBINED. */
    combinedDutyReason?: string,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    if (incident.classification !== 'MATERIAL') {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_COSIGN_ONLY_FOR_MATERIAL',
          `Incident ${id} is ${incident.classification} — only a MATERIAL incident needs the Senior Management co-sign.`,
        ),
      );
    }
    if (incident.seniorManagementCoSignUserId) {
      return this.view(incident); // idempotent
    }
    // Fail CLOSED, not open — the same #42/M04 "processed but no recorded
    // processor" guard: if somehow classified without a recorded classifier,
    // the segregation check has nothing to compare against.
    if (!incident.classifiedByDpoUserId) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_HAS_NO_CLASSIFIER',
          `Incident ${id} is classified but has no recorded classifier — co-sign segregation cannot be verified.`,
        ),
      );
    }
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'IncidentReport_classification_maker_checker_distinct',
      makerId: incident.classifiedByDpoUserId,
      checkerId: actor.id,
      entityId: id,
      context: 'IncidentReport.co-sign',
      actorUserId: actor.id,
      reason: combinedDutyReason,
    });

    const res = await this.repo.recordCoSign(id, actor.id, combinedDutyActId);
    if (res.count === 0) {
      throw new ConflictException(
        `Incident ${id} changed concurrently — reload and retry.`,
      );
    }

    return this.reloadAndAuditUpdate(id, actor.id);
  }

  // --- notify-senior-management (Material only) — a manual stamp; this
  // codebase has no real notification channel anywhere (the CommunicationLog
  // "logs what happened" shape) — resolves the SLA timer classify() started.

  async notifySeniorManagement(
    id: string,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    if (incident.classification !== 'MATERIAL') {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_NOTIFICATION_ONLY_FOR_MATERIAL',
          `Incident ${id} is ${incident.classification} — only a MATERIAL incident requires Senior Management notification.`,
        ),
      );
    }
    if (incident.seniorManagementNotifiedAt) {
      return this.view(incident); // idempotent
    }

    const res = await this.repo.recordSeniorManagementNotified(id, new Date());
    if (res.count === 0) {
      throw new ConflictException(
        `Incident ${id} changed concurrently — reload and retry.`,
      );
    }
    await this.resolveSlaTimerBestEffort(
      id,
      INCIDENT_SENIOR_MANAGEMENT_WORKFLOW,
      actorUserId,
    );

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- MODULE 11 item 10: the discovery, the serious-harm answer, the notices ---
  //
  // None of the three moves the status and none waits for it: the hours run from the
  // discovery whatever step the office has reached, so a notice is recorded when it is given.

  async recordDiscovery(
    id: string,
    dto: RecordIncidentDiscoveryDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    const discoveredAt = momentWithItsHour(dto.discoveredAt, 'discoveredAt');
    if (discoveredAt > incident.reportedAt) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_DISCOVERY_AFTER_REPORT',
          'An incident is discovered before it is reported, or at the same moment.',
        ),
      );
    }
    if (incident.notices.some((n) => n.givenAt < discoveredAt)) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_DISCOVERY_AFTER_NOTICE',
          'A notice already recorded was given before this moment.',
        ),
      );
    }
    const res = await this.repo.recordDiscovery(id, discoveredAt);
    if (res.count === 0) {
      throw new ConflictException(
        refusal(
          'INCIDENT_DISCOVERY_ALREADY_RECORDED',
          'The moment of discovery is recorded already and is not changed.',
        ),
      );
    }
    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  async answerSeriousHarm(
    id: string,
    dto: AnswerSeriousHarmDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const before = await this.load(id);
    await this.repo.answerSeriousHarm(id, dto.likely, dto.reason);
    return this.reloadAndAuditUpdate(id, actorUserId, before);
  }

  async recordNotice(
    id: string,
    dto: RecordIncidentNoticeDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    const givenAt = momentWithItsHour(dto.givenAt, 'givenAt');
    if (incident.discoveredAt !== null && givenAt < incident.discoveredAt) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_NOTICE_BEFORE_DISCOVERY',
          'A notice cannot have been given before the incident was discovered.',
        ),
      );
    }
    await this.repo.appendNotice({
      incidentReportId: id,
      party: dto.party,
      givenAt,
      channel: dto.channel,
      text: dto.text,
      recordedByUserId: actorUserId,
    });
    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- 6. notify-regulators (CLASSIFIED -> NOTIFIED) -------------------

  async notifyRegulators(
    id: string,
    dto: NotifyRegulatorsDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    if (incident.status === 'NOTIFIED') {
      if (sameRegulatorSet(incident.notifiedRegulators, dto.regulators)) {
        return this.view(incident);
      }
      throw new ConflictException(
        `Incident ${id} was already notified to a different set of regulators.`,
      );
    }
    // Live-recompute before the irreversible step — the #16/#51 pattern: a
    // Material incident cannot proceed past CLASSIFIED without the
    // Senior Management co-sign, re-checked here rather than trusted from
    // whenever classify() ran.
    if (
      incident.classification === 'MATERIAL' &&
      !incident.seniorManagementCoSignUserId
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_REGULATOR_NEEDS_COSIGN',
          `Incident ${id} is classified MATERIAL — the Senior Management co-sign must be recorded before regulators can be notified.`,
        ),
      );
    }

    // One register: the step records the bodies that HAVE a notice, and names none that has not.
    const told = regulatorsWithANotice(incident.notices);
    if (dto.regulators.some((r) => !told.includes(r as IncidentRegulator))) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_REGULATOR_HAS_NO_NOTICE',
          'No notice to one of these bodies is recorded. Record the notice first: when, by which channel, and its text.',
        ),
      );
    }

    // Safe to rely on the engine's own status-conditional `updateMany`
    // (`WHERE id, status: 'CLASSIFIED'`) here without ALSO re-asserting
    // `seniorManagementCoSignUserId` in that same write: classification and
    // the co-sign are both write-once/monotonic fields on this entity (once
    // set, `IncidentRepository.recordCoSign`'s own write-once guard means
    // neither can be UN-set), so the live-recompute guard immediately above
    // is not exposed to a TOCTOU window a concurrent write could exploit —
    // unlike `applyExtension` (#52/M04) or `findCurrent` (#53-54), nothing
    // here can change between this check and the transition call in a way
    // that would make an already-passed guard wrong in retrospect.
    try {
      await this.workflow.transition({
        entityType: 'IncidentReport',
        entityId: id,
        toStatus: 'NOTIFIED',
        actorUserId,
        data: {
          notifiedRegulators: told,
          notifiedAt: new Date(),
        },
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (
          now.status === 'NOTIFIED' &&
          sameRegulatorSet(now.notifiedRegulators, dto.regulators)
        ) {
          return this.view(now);
        }
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- notify-affected-subjects (PDPL breach-notification obligation;
  // M09's own scope, not one of #55's three named checkboxes, but the
  // model's own field) — legal once classification is decided, and subject
  // to the SAME live-recomputed Material co-sign gate as notifyRegulators
  // (a @code-reviewer MINOR: this and the regulator filing are equally
  // consequential, irreversible external actions for a Material incident —
  // there is no reason the co-sign requirement should protect one and not
  // the other).

  async notifyAffectedSubjects(
    id: string,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    if (incident.classification === 'NOT_YET_CLASSIFIED') {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_NEEDS_CLASSIFICATION',
          `Incident ${id} has not been classified yet — classify it before notifying affected data subjects.`,
        ),
      );
    }
    if (
      incident.classification === 'MATERIAL' &&
      !incident.seniorManagementCoSignUserId
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_SUBJECTS_NEED_COSIGN',
          `Incident ${id} is classified MATERIAL — the Senior Management co-sign must be recorded before affected data subjects can be notified.`,
        ),
      );
    }
    if (incident.affectedDataSubjectsNotifiedAt) {
      return this.view(incident); // idempotent
    }

    // The moment is the notice's own, not the moment somebody pressed the button.
    const toldAt = firstNoticeAt(incident.notices, 'PEOPLE_CONCERNED');
    if (toldAt === null) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_SUBJECTS_HAVE_NO_NOTICE',
          'No notice to the people concerned is recorded. Record it first: when, by which channel, and its text.',
        ),
      );
    }
    const res = await this.repo.recordAffectedSubjectsNotified(id, toldAt);
    if (res.count === 0) {
      throw new ConflictException(
        `Incident ${id} changed concurrently — reload and retry.`,
      );
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- 6/7. recover (NOTIFIED -> RECOVERED, and CLASSIFIED -> RECOVERED when NON_MATERIAL) ---

  async recover(id: string, actorUserId: string): Promise<IncidentReportView> {
    const incident = await this.load(id);
    if (incident.status === 'RECOVERED') {
      return this.view(incident);
    }
    if (
      incident.status === 'CLASSIFIED' &&
      incident.classification !== 'NON_MATERIAL'
    ) {
      // PRIV-SOP-09, exception 1 covers only what is not material.
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_MATERIAL_NEEDS_NOTICE',
          'A material incident is recovered after the bodies concerned were told.',
        ),
      );
    }
    if (incident.status === 'CLASSIFIED' || incident.status === 'NOTIFIED') {
      this.assertHarmIsSettled(incident);
    }

    try {
      await this.workflow.transition({
        entityType: 'IncidentReport',
        entityId: id,
        toStatus: 'RECOVERED',
        actorUserId,
        data: { recoveredAt: new Date() },
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (now.status === 'RECOVERED') return this.view(now);
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  /**
   * Somebody answered whether serious harm is likely, and where it is, the Unit and the people
   * concerned were both told. An incident found to touch no personal data has nobody to harm by it.
   */
  private assertHarmIsSettled(incident: IncidentReportWithAct): void {
    const { seriousHarmLikely, touchesPersonalData, notices } = incident;
    if (seriousHarmLikely === null && touchesPersonalData !== false) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_HARM_NEEDS_AN_ANSWER',
          'Nobody has answered whether serious harm to the people concerned is likely.',
        ),
      );
    }
    if (seriousHarmLikely !== true) return;
    if (firstNoticeAt(notices, 'DATA_PROTECTION_UNIT') === null) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_HARM_LIKELY_NEEDS_NOTICE',
          'Serious harm to people is recorded as likely, and no notice to the Unit is recorded.',
        ),
      );
    }
    if (firstNoticeAt(notices, 'PEOPLE_CONCERNED') === null) {
      throw new UnprocessableEntityException(
        refusal(
          'INCIDENT_PEOPLE_CONCERNED_NOT_TOLD',
          'Serious harm to people is recorded as likely, and no notice to them is recorded.',
        ),
      );
    }
  }

  // --- 7. close (RECOVERED -> CLOSED, root cause mandatory) ------------

  async close(
    id: string,
    dto: CloseIncidentDto,
    actorUserId: string,
  ): Promise<IncidentReportView> {
    const incident = await this.load(id);
    if (incident.status === 'CLOSED') {
      if (
        incident.rootCauseAnalysis === dto.rootCauseAnalysis &&
        incident.correctiveActions === dto.correctiveActions
      ) {
        return this.view(incident);
      }
      throw new ConflictException(
        `Incident ${id} is already closed with other words on record.`,
      );
    }
    // The answer may have changed since the recovery, and older incidents were recovered without one.
    if (incident.status === 'RECOVERED') this.assertHarmIsSettled(incident);

    try {
      await this.workflow.transition({
        entityType: 'IncidentReport',
        entityId: id,
        toStatus: 'CLOSED',
        actorUserId,
        data: {
          rootCauseAnalysis: dto.rootCauseAnalysis,
          correctiveActions: dto.correctiveActions,
          closedAt: new Date(),
        },
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (
          now.status === 'CLOSED' &&
          now.rootCauseAnalysis === dto.rootCauseAnalysis &&
          now.correctiveActions === dto.correctiveActions
        ) {
          return this.view(now);
        }
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- reads -----------------------------------------------------

  async get(id: string, actorUserId: string): Promise<IncidentReportView> {
    const incident = await this.load(id);
    await this.safeAudit({
      userId: actorUserId,
      action: 'READ',
      entityType: 'IncidentReport',
      entityId: id,
      afterValue: { incidentReportId: id },
      isSensitiveDataAccess: true,
    });
    return this.view(incident);
  }

  /**
   * 🔴 WALK FINDING A14 · Q7 — ONE NUMBER FOR INCIDENTS OVERDUE, FOR ANY SCREEN.
   *
   * ⛔ A READ OF ITS OWN rather than a field on the list's answer, and that is her sentence's
   * own shape: «one number … on every screen». A figure folded into one list is a figure only
   * the screen that loads that list can show, and the next screen that wants it counts again —
   * which is how two screens start disagreeing about the same fact.
   *
   * ⚠️ IT IS COUNTED IN THE DATABASE. The tile used to count `isContainmentOverdue` across the
   * rows it had loaded, and this service truncates at `INCIDENT_READ_LIMIT` with nothing but a
   * log line — so on an office past that limit the one screen reporting overdue containments
   * reported a number taken from a subset, silently and always too low.
   *
   * ⛔ NO AUDIT ROW. `list` writes one because it reads incident CONTENT; this reads a count
   * and no record is opened by it.
   */
  /**
   * 🔴 WALK 2 ROW 26 — BOTH CONTAINMENT FIGURES, FROM ONE READ.
   *
   * «How many still need containing» and «how many have missed the deadline» are two questions and
   * the home screen asked the first while `/incidents` drew only the second. ⟶ One call answers
   * both, so the screen the home item opens shows the number the home printed.
   *
   * ⚠️ ONE CLOCK FOR THE PAIR. `now` is read once, here, rather than inside either query — two
   * `new Date()`s would make two figures on one screen answerable as at two different instants,
   * which is `HomeService`'s own stated rule for `collection_overdue`.
   */
  async containmentCounts(
    query: ListIncidentsQueryDto,
  ): Promise<{ overdue: number; awaiting: number }> {
    const scope = {
      status: query.status,
      severity: query.severity,
      classification: query.classification,
    };
    const now = new Date();
    const [overdue, awaiting] = await Promise.all([
      this.repo.countContainmentOverdue(scope, now),
      this.repo.countAwaitingContainment(scope),
    ]);
    return { overdue, awaiting };
  }

  async list(
    query: ListIncidentsQueryDto,
    actorUserId: string,
  ): Promise<IncidentReportView[]> {
    const now = new Date();
    const rows = await this.repo.findMany(
      {
        status: query.status,
        severity: query.severity,
        classification: query.classification,
      },
      INCIDENT_READ_LIMIT,
    );
    if (rows.length >= INCIDENT_READ_LIMIT) {
      this.logger.warn(
        `Incident list truncated at ${INCIDENT_READ_LIMIT} rows — narrow with status / severity / classification.`,
      );
    }
    await this.safeAudit({
      userId: actorUserId,
      action: 'READ',
      entityType: 'IncidentReport',
      entityId: 'list',
      afterValue: { count: rows.length },
      isSensitiveDataAccess: rows.length > 0,
    });
    return this.viewMany(rows, now);
  }

  // --- helpers -------------------------------------------------

  private async load(id: string): Promise<IncidentReportWithAct> {
    const incident = await this.repo.findById(id);
    if (!incident) {
      throw new NotFoundException(`Incident report ${id} not found.`);
    }
    return incident;
  }

  private async reloadAndAuditUpdate(
    id: string,
    actorUserId: string,
    before?: IncidentReportWithAct,
  ): Promise<IncidentReportView> {
    const after = await this.load(id);
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'IncidentReport',
      entityId: after.id,
      ...(before ? { beforeValue: incidentReportAuditSnapshot(before) } : {}),
      afterValue: incidentReportAuditSnapshot(after),
      isSensitiveDataAccess: true,
    });
    return this.view(after);
  }

  private async startSlaTimerBestEffort(
    id: string,
    workflowName: string,
    dueAt: Date,
    /** The transaction's own date — which `SlaPolicy` row governed this act. See
     *  `StartSlaTimerParams.baseDate`. */
    baseDate: Date,
    actorUserId: string,
  ): Promise<void> {
    try {
      await this.slaTimer.startTimer({
        entityType: 'IncidentReport',
        entityId: id,
        workflowName,
        dueAt,
        baseDate,
        actorUserId,
      });
    } catch (err) {
      this.logger.warn(
        `IncidentReport ${id}: failed to start its ${workflowName} SLA timer: ${(err as Error).message}`,
      );
    }
  }

  private async resolveSlaTimerBestEffort(
    id: string,
    workflowName: string,
    actorUserId: string,
  ): Promise<void> {
    try {
      await this.slaTimer.resolve({
        entityType: 'IncidentReport',
        entityId: id,
        workflowName,
        actorUserId,
      });
    } catch (err) {
      this.logger.warn(
        `IncidentReport ${id}: failed to resolve its ${workflowName} SLA timer (non-fatal): ${(err as Error).message}`,
      );
    }
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Incident audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}
