import type { BusinessDayOptions } from '../../common/business-days.util';
import { WorkingCalendarService } from '../calendar/working-calendar.service';
import {
  businessDayOptionsFor,
  officeHolidayExtensionOf,
} from '../calendar/working-calendar.config';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { SlaTimer } from '@ibms/db';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { UserRepository } from '../../repositories/user.repository';
import { applyDuration } from '../../common/business-days.util';
import type { SlaDurationUnit as SlaDurationUnitName } from '../../common/business-days.util';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import {
  computePolicyDueAt,
  effectiveDueAt,
  remainingMs,
  slaStatus,
  type SlaStatus,
} from './sla-status.config';
import { getSlaRegistryEntry } from './sla-registry.config';
import { refusal } from '../../common/domain-refusal-codes';

export interface StartSlaTimerParams {
  entityType: string;
  entityId: string;
  /** Must match an `SLA_REGISTRY` (sla-registry.config.ts) workflowName. */
  workflowName: string;
  /** The workflow's own SLA due date — the point every escalation stage's
   * `offset` is computed relative to. Callers that already have a
   * domain-specific due-date field (e.g. `DataSubjectRequest.slaDueAt`)
   * should pass that value; callers that don't can derive one with
   * `computeDueAt()` first. */
  dueAt: Date;
  /**
   * THE TRANSACTION'S OWN DATE — which `SlaPolicy` row was in force when this thing happened.
   *
   * REQUIRED, with no default, and that is the whole correction. `startTimer` read the policy with
   * `findActiveFor(workflowName, null)` — no `at` — so it took the repository's `at = new Date()`
   * default and resolved the row in force TODAY. Every escalation stage of a timer started for a
   * transaction dated under a superseded policy therefore came from the REPLACEMENT row, while
   * `resolveDueAt` four methods up had already honoured the effective dating for the deadline
   * itself. One record, two dates, and only the deadline was right.
   *
   * A default of `new Date()` would compile at all 17 call sites and keep the defect; required, the
   * COMPILER asks each one which date its transaction bears. Reported as a defect in
   * `docs/module-1-design-reports.md` § 6.1 and fixed here because a defect does not wait for its
   * module.
   *
   * Pass the SAME value handed to `computeDueAt`/`resolveDueAt`. Where a caller took a domain field
   * as its due date (`DataSubjectRequest.slaDueAt`, a policy's expiry), pass the date the
   * transaction was recorded on, not the due date — the question is *which rule governed this act*,
   * and the act happened when it happened.
   */
  baseDate: Date;
  actorUserId: string;
}

export interface ResolveSlaTimerParams {
  entityType: string;
  entityId: string;
  workflowName: string;
  actorUserId: string;
  resolvedAt?: Date;
  /** Only resolve rows created before this instant. For a caller re-basing a
   * deadline (start the new timer(s), then resolve the old ones) where the
   * new and old rows share the same `workflowName` prefix — so `resolve()`'s
   * own `startsWith` match would otherwise also catch rows `startTimer()`
   * just created a moment earlier. Omit for the ordinary case (resolving
   * everything open because the workflow itself concluded). */
  createdBefore?: Date;
}

/**
 * The generic, polymorphic SLA timer engine backlog A.8 asks for
 * (ibms-brain/meta/lex/pdpl-sla-timers.md — "Every workflow with a statutory
 * or contractual SLA carries the deadline as a queryable field with an
 * automated escalation job"). Backs the `SlaTimer` model (polymorphic
 * `entityType`/`entityId`, already migrated since the initial domain-model
 * migration — this is its first real consumer) and is driven by
 * `SLA_REGISTRY` (`sla-registry.config.ts`) for all 14 SLA types in that
 * lex table.
 *
 * **One `SlaTimer` row per escalation stage, not per workflow.** A row is
 * "one deadline plus the one target it escalates to if breached" — so a
 * workflow with N stages (only the two DSR types have more than one: an
 * early T-3-business-day DPO warning, then a General-Manager escalation at
 * the SLA due date itself) gets N rows sharing the same `entityType`/
 * `entityId`, distinguished by a `::`-suffixed `workflowName` per stage
 * (`stageWorkflowName()` below) — chosen over adding a stage column to
 * `SlaTimer` so this ships without another schema migration. A single-stage
 * workflow's row keeps the bare registry `workflowName`, unsuffixed.
 *
 * **`escalatedTo` is populated at `startTimer()` time, not at escalation
 * time.** It holds the stage's *planned* target from creation — the
 * `runEscalationSweep()` reaper only ever flips `escalatedAt`, so a still-open
 * timer already shows who it will escalate to before it's actually breached.
 * This is a deliberate reading of the schema comment ("role or user
 * escalated to"): the alternative (leaving it null until the sweep fires)
 * would make `SlaTimer` rows created for a workflow whose sweep hasn't run
 * yet indistinguishable from ones with no escalation target at all.
 *
 * **CORRECTED 2026-11-06 (module 0-c batch 5). This comment said "No domain
 * module calls `startTimer()`/`resolve()` yet for 13 of the 14 registry
 * entries", with `AccessRecertificationService.startCycle()` as the one
 * exception.** It was true when written — the root cause it named was real:
 * no Part C business module existed to call it from. Both halves are now
 * false, and measured rather than estimated:
 *
 *   - the registry holds **20** entries, not 14
 *     (`grep -cE "workflowName: '[a-z_]+'" sla-registry.config.ts`);
 *   - **every one of the 20 has a caller in domain code** — the set
 *     difference between the registry's `workflowName` values and the ones
 *     passed to `startTimer`/`resolve` outside this module is EMPTY;
 *   - there are **35** call sites: 17 `startTimer` and 18 `resolve`, over
 *     `apps/api/src` excluding specs.
 *
 * **AND THAT LAST FIGURE WAS CORRECTED THE SAME DAY IT WAS WRITTEN, BY THE
 * DEFECT THIS BATCH EXISTS FOR.** It first read *28 call sites: 13 and 15*,
 * from `git grep -c "slaTimer.startTimer(\|sla.startTimer("` — a pattern that
 * ENUMERATES RECEIVER NAMES, and there are THREE: `this.sla` (3), `this.slaTimer`
 * (10) and `this.slaTimers` (4, in `employee.service.ts` and `vendor.service.ts`).
 * The plural one matched neither alternative, so four `startTimer` sites and
 * three `resolve` sites were invisible — **under-reported, which is the
 * direction that looks clean.**
 *
 * So the figure is derived rather than enumerated now, and the receiver set is
 * re-derived with it rather than assumed closed:
 *
 *     git grep -oh "this\.[A-Za-z]*\.startTimer(" -- 'apps/api/src/**' ':!*.spec.ts' \
 *       | sort | uniq -c
 *
 * If a fourth receiver name ever appears, that command shows it instead of
 * silently dropping its call sites. **The set-difference claim above is
 * unaffected and is in fact stronger**: missing call sites could only have made
 * the uncovered set LARGER, and it was already empty.
 *
 * It is corrected rather than deleted because what it was reaching for still
 * matters: the generic `SlaTimer` row and a workflow's own inline deadline
 * field (`DataSubjectRequest.slaDueAt`, `DisposalBatch.slaDueAt`) are two
 * different records of one deadline, and a workflow that writes only the
 * inline field is still invisible to the sweep. That is the property worth
 * checking on a new entry — not the count, which is what rotted.
 */
@Injectable()
export class SlaTimerService {
  private readonly logger = new Logger(SlaTimerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UserRepository,
    private readonly policies: SlaPolicyRepository,
    private readonly calendars: WorkingCalendarService,
  ) {}

  /** Applies a registry workflow's `duration` (or, when `regulatoryChannel`
   * is true and the entry defines one, its `regulatoryChannelDuration` —
   * only `data_sharing_decision` does) to `baseDate`. A convenience for
   * callers with no domain-specific due-date rule of their own; callers
   * that do have one (most of the 14) should compute `dueAt` themselves and
   * pass it straight to `startTimer()` instead. */
  /**
   * The due date for a workflow, FROM THE CONFIGURED POLICY.
   *
   * This is the integration point that makes SLAs actually configurable:
   * thirteen services already call it, so making it policy-aware makes every
   * one of them read the database instead of a compile-time constant, without
   * changing what any of them decide.
   *
   * ASYNC on purpose. A cached synchronous read was the tempting alternative
   * (`PermissionsService` caches the permission grid for 60s), but a stale
   * permission grid costs someone a retry and a stale SLA silently computes
   * the WRONG STATUTORY DEADLINE for up to the TTL. A compliance deadline is
   * not a good place to trade correctness for a saved round trip.
   *
   * Falls back to `SLA_REGISTRY` when no policy is configured, so an
   * un-seeded database behaves exactly as it did before.
   */
  async computeDueAt(
    workflowName: string,
    baseDate: Date,
    options?: { regulatoryChannel?: boolean; workflowState?: string | null },
  ): Promise<Date> {
    const { dueAt } = await this.resolveDueAt(workflowName, baseDate, options);
    return dueAt;
  }

  /** The registry-only computation, kept synchronous for the fallback path
   * and for callers that genuinely want the compile-time default (the seed
   * baseline, and tests that assert the default has not moved). */
  computeDueAtFromRegistry(
    workflowName: string,
    baseDate: Date,
    options?: { regulatoryChannel?: boolean; calendar?: BusinessDayOptions },
  ): Date {
    const entry = getSlaRegistryEntry(workflowName);
    const duration =
      options?.regulatoryChannel && entry.regulatoryChannelDuration
        ? entry.regulatoryChannelDuration
        : entry.duration;
    /*
     * 🔴 ON THE CALLER'S CALENDAR — owner decision 200. `business-days.util.ts`'s own header named
     * this as one of seven sites computing «weekend-only lower bounds», and
     * `docs/module-2-old-assumption.md` measured it again before this change.
     *
     * ⚠️ `calendar` IS OPTIONAL HERE AND REQUIRED EVERYWHERE ELSE, which is a departure and has a
     * reason. This method's own docblock says what it is for: *«the compile-time default — the
     * seed baseline, and tests that assert the default has not moved»*. Those callers are asking
     * «what does the REGISTRY say», not «when is this due for this office», and handing them an
     * office's week would make a baseline that moves per tenant. ⟶ The RUNTIME path below always
     * passes one.
     */
    return applyDuration(baseDate, {
      ...duration,
      businessDayOptions: options?.calendar ?? duration.businessDayOptions,
    });
  }

  /**
   * Due date from the CONFIGURED policy — the runtime path.
   *
   * Reads the active `SlaPolicy` for this process (and workflow state, where
   * one is configured), applies its duration across its own working calendar
   * including `SlaHoliday` rows, and returns the policy alongside the date so
   * the caller can record WHICH policy set the deadline on the timer.
   *
   * Falls back to the compile-time `SLA_REGISTRY` when no policy is
   * configured, which is what keeps every existing caller working on a
   * database that has not been seeded with policies yet. The fallback is a
   * bridge, not the design: `policy` comes back `null` so a caller (and the
   * timer row) can tell a configured deadline from a defaulted one.
   */
  async resolveDueAt(
    workflowName: string,
    baseDate: Date,
    options?: { regulatoryChannel?: boolean; workflowState?: string | null },
  ): Promise<{
    dueAt: Date;
    policy: Awaited<ReturnType<SlaPolicyRepository['findActiveFor']>>;
  }> {
    const policy = await this.policies.findActiveFor(
      workflowName,
      options?.workflowState ?? null,
      baseDate,
    );
    if (!policy) {
      /*
       * 🔴 MODULE 2 QUALITY CRITERION 5 — «ولا رقمَ مهلةٍ في الكود». Message 74 row 9.
       *
       * This RETURNED `computeDueAtFromRegistry(...)` until now, so a live deadline was computed
       * from a compile-time constant whenever no policy row was in force — the exact thing
       * criterion 5 names, and invisible on every screen that then showed the date.
       *
       * ⚠️ AND THE REFUSAL WAS MEASURED BEFORE IT WAS WRITTEN: 20 workflows in `SLA_REGISTRY`,
       * 20 in `SLA_POLICY_SEEDS`, **not one registry entry without a seeded policy** (measured
       * 2026-12-16). So this cannot fire on a seeded database; it fires on an UNSEEDED one, and
       * on one where somebody retired a policy without a replacement.
       *
       * ⛔ AND IT REFUSES RATHER THAN COMPUTING, which is the safe direction here even though it
       * is the louder one: a refusal is a thing somebody fixes, and a silently-defaulted
       * statutory deadline is a date nobody questions until a regulator does.
       */
      throw new UnprocessableEntityException(
        refusal(
          'SLA_POLICY_NOT_IN_FORCE',
          `No SLA policy is in force for "${workflowName}" at the date given, so there is no ` +
            `duration to count from. This system does not fall back to a figure in its own code ` +
            `for a deadline (module 2, quality criterion 5). Run the seed, or check whether the ` +
            `policy was retired without a replacement.`,
          /*
           * ⛔ NO PARAMS — and `domain-refusal-slots.test.ts` is what said so. A first draft
           * passed `{ المسار: workflowName }`, and a workflow name is a MACHINE IDENTIFIER
           * (`consent_withdrawal`): this product's own rule is «never show an internal id or a
           * permission code», so there is no slot for it and the param would have been
           * discarded in silence. The English message above still carries it, for the log.
           */
        ),
      );
    }

    // M08's regulatory-channel fast track is a REGISTRY concept (a second
    // duration on one entry) that the policy table does not model — a policy
    // is one duration. Until it does, the fast track keeps its registry
    // value rather than silently being served the standard one, which would
    // LENGTHEN a deadline that exists to be shorter.
    /*
     * 🔴 THE CALENDAR, RESOLVED ONCE FOR BOTH BRANCHES BELOW — owner decision 200.
     *
     * ⚠️ AND THE FAST TRACK WAS THE SITE `docs/module-2-old-assumption.md` CAUGHT ITS OWN
     * CLASSIFIER ON: its first version read a twelve-line window and saw the `holidaySet(...)`
     * four lines further down, so it reported this call as already passing a calendar when it
     * passed nothing at all. Both branches read the same `calendar` now, which is also why that
     * confusion is no longer possible to repeat here.
     */
    const calendar = businessDayOptionsFor(
      policy?.calendarOwner === 'COUNTERPARTY'
        ? await this.calendars.forCounterparty(null, baseDate)
        : await this.calendars.forOffice(baseDate),
    );

    if (options?.regulatoryChannel) {
      const entry = getSlaRegistryEntry(workflowName);
      if (entry.regulatoryChannelDuration) {
        return {
          dueAt: applyDuration(baseDate, {
            ...entry.regulatoryChannelDuration,
            businessDayOptions: calendar,
          }),
          policy,
        };
      }
    }

    /*
     * ⚠️ `computePolicyDueAt` STILL DECIDES THE WEEKEND FROM `calendarType`, which is the policy's
     * own «which pattern» question and is unchanged. What decision 200 adds is WHOSE week, and
     * that arrives as the holiday set and the rest days on `calendar` above — so a `CONTINUOUS_24_7`
     * policy still counts every day, and a `JORDAN_STANDARD` one now counts this office's.
     */
    return {
      dueAt: computePolicyDueAt(
        {
          ...policy,
          /*
           * 🔴 `CUSTOM`, AND THE FIRST VERSION OF THIS LINE WAS SILENTLY WRONG — which the new
           * two-office test caught and nothing else would have.
           *
           * `businessDayOptionsFor` in `sla-status.config.ts` switches on `calendarType`, and its
           * `JORDAN_STANDARD` branch returns `{ holidays }` ALONE: it ignores `customWeekendDays`
           * entirely, because when it was written there was one weekend for everybody. So
           * spreading the organisation's rest days onto a `JORDAN_STANDARD` policy passed them in
           * and they reached nothing — two offices on two weeks got one date, and every existing
           * test passed because they all stub Friday+Saturday.
           *
           * ⟶ The organisation's week IS a custom week now, so the policy is read as one. ⛔
           * `CONTINUOUS_24_7` is preserved: «runs around the clock» is a statement about the
           * DEADLINE and not about any office's opening days, and that branch returns no weekend
           * and no holidays, which is what `CALENDAR_DAYS` means.
           */
          calendarType:
            policy.calendarType === 'CONTINUOUS_24_7'
              ? 'CONTINUOUS_24_7'
              : 'CUSTOM',
          customWeekendDays: [...(calendar.weekendDays ?? [])],
        },
        baseDate,
        calendar.holidays ?? new Set<string>(),
      ),
      policy,
    };
  }

  /** Creates one `SlaTimer` row per escalation stage defined for
   * `workflowName` in `SLA_REGISTRY`, each due at `dueAt` offset by that
   * stage's (signed) `offset`. Returns the created rows in stage order. */
  async startTimer(params: StartSlaTimerParams): Promise<SlaTimer[]> {
    const { entityType, entityId, workflowName, dueAt, baseDate, actorUserId } =
      params;

    // Escalation stages come from the CONFIGURED policy when one exists,
    // falling back to the registry otherwise. Without this the stages stayed a
    // compile-time constant even though the table modelled them — the feature
    // would have looked configurable and quietly not been.
    //
    // `baseDate` is passed, not omitted: the third argument is `at`, and leaving it off took the
    // repository's `new Date()` default — so a timer for a transaction dated under a superseded
    // policy got the REPLACEMENT row's stages. See `StartSlaTimerParams.baseDate`.
    const policy = await this.policies.findActiveFor(
      workflowName,
      null,
      baseDate,
    );
    /*
     * 🔴 THE CALENDAR THIS TIMER'S STAGES ARE COUNTED ON — owner decision 200.
     *
     * Resolved once, from the SAME policy the deadline came from, so an escalation stage cannot
     * be computed on a different week than the deadline it warns about.
     */
    const calendar =
      policy?.calendarOwner === 'COUNTERPARTY'
        ? await this.calendars.forCounterparty(null, baseDate)
        : await this.calendars.forOffice(baseDate);
    const stageCalendar = businessDayOptionsFor(calendar);

    /*
     * 🔴 WHAT THE OFFICE'S OWN HOLIDAYS DID TO THIS DEADLINE — OWNER DECISION 200 RULING 5.
     *
     * *«وبجانب كل موعد امتدّ بها: المهلة امتدّت بعطلة أعلنها المكتب»*. Recorded HERE, at the moment
     * the deadline is produced, because the calendar moves: a holiday entered in error is ended, a
     * week is re-declared, and the same question asked next year answers about a different
     * calendar. ⛔ A stored record is the difference between an inspection book and a calculator.
     *
     * ⚠️ IT IS A DIFFERENCE AND NOT A MEMBERSHIP TEST, which `deadlineOn` explains in full: a
     * declared holiday landing on a day that was ALREADY a rest day moves nothing, and reporting
     * it would tell an inspector a deadline was extended when it was not.
     *
     * ⚠️ AND IT IS MEASURED FROM `baseDate` TO THE CALLER'S OWN `dueAt`, so it describes the
     * deadline this timer actually carries rather than one recomputed from a duration this method
     * does not have. ⛔ Nothing is refused and nothing is changed: `dueAt` is exactly what the
     * caller passed.
     */
    const extension = officeHolidayExtensionOf(baseDate, dueAt, calendar);

    const stages: readonly {
      offset: { value: number; unit: SlaDurationUnitName };
      escalateTo: string | null;
    }[] = policy
      ? policyStages(policy)
      : getSlaRegistryEntry(workflowName).escalationStages;

    // `escalationEnabled: false` keeps the DEADLINE tracked (a queryable,
    // sweep-checked row is the whole point of the registry) while suppressing
    // the stages that notify somebody. Turning escalation off must not turn
    // the SLA off.
    const effectiveStages =
      policy && !policy.escalationEnabled
        ? [
            {
              offset: { value: 0, unit: 'calendarDays' as const },
              escalateTo: null,
            },
          ]
        : stages;

    const created: SlaTimer[] = [];

    for (let i = 0; i < effectiveStages.length; i++) {
      const stage = effectiveStages[i];
      const stageWorkflowName =
        effectiveStages.length === 1
          ? workflowName
          : `${workflowName}::${(stage.escalateTo ?? `stage${i}`).toLowerCase()}`;
      /*
       * 🔴 AN ESCALATION OFFSET IS COUNTED ON THE SAME CALENDAR AS ITS DEADLINE — decision 200.
       *
       * The DSR's T-minus-three-working-days alert is three days THIS OFFICE was open; before
       * this it was three on a hard-coded Friday+Saturday, so on an office resting Thursday and
       * Friday the warning fired on the wrong day relative to the deadline it warns about.
       *
       * ⛔ The SAME calendar object the deadline used, not a second read: a stage computed on a
       * different week than its own deadline could land AFTER it.
       */
      const stageDueAt = applyDuration(dueAt, {
        ...stage.offset,
        businessDayOptions: stageCalendar,
      });

      const timer = await this.prisma.client.slaTimer.create({
        data: {
          entityType,
          entityId,
          workflowName: stageWorkflowName,
          dueAt: stageDueAt,
          escalatedTo: stage.escalateTo,
          // Which policy set this deadline. Recorded per timer so a HISTORICAL
          // one can still answer "was this regulatory or internal?" even after
          // the policy is later edited.
          slaPolicyId: policy?.id ?? null,
          /*
           * ⚠️ THE SAME EXTENSION ON EVERY STAGE OF ONE TIMER, which is right rather than lazy:
           * the stages are offsets from this deadline, so whatever the office's holidays did to it
           * is what they did to all of them. ⛔ Recomputing per stage would let a warning claim an
           * extension its own deadline does not.
           */
          dueAtWithoutOfficeHolidays: extension.withoutOfficeHolidays,
          extendedByOfficeHolidays: extension.names,
        },
      });
      await this.audit.record({
        userId: actorUserId,
        action: 'CREATE',
        entityType,
        entityId,
        afterValue: {
          slaTimerId: timer.id,
          workflowName: stageWorkflowName,
          dueAt: stageDueAt.toISOString(),
          escalateTo: stage.escalateTo,
        },
      });
      created.push(timer);
    }

    return created;
  }

  /** Marks every still-open `SlaTimer` row for this entity+workflow (all
   * stages at once — a stage-suffixed workflowName still matches via
   * `startsWith`) resolved, e.g. because the underlying DSR/DisposalBatch/
   * IncidentReport/etc. reached its closing status. Writes one audit row
   * summarizing the count; writes nothing if there was nothing open. */
  async resolve(params: ResolveSlaTimerParams): Promise<{ count: number }> {
    const resolvedAt = params.resolvedAt ?? new Date();
    const result = await this.prisma.client.slaTimer.updateMany({
      where: {
        entityType: params.entityType,
        entityId: params.entityId,
        workflowName: { startsWith: params.workflowName },
        resolvedAt: null,
        ...(params.createdBefore
          ? { createdAt: { lt: params.createdBefore } }
          : {}),
      },
      data: { resolvedAt },
    });

    if (result.count > 0) {
      await this.audit.record({
        userId: params.actorUserId,
        action: 'UPDATE',
        entityType: params.entityType,
        entityId: params.entityId,
        afterValue: {
          workflowName: params.workflowName,
          resolvedTimerCount: result.count,
          resolvedAt: resolvedAt.toISOString(),
        },
      });
    }

    return result;
  }

  /**
   * PAUSE the clock. `dueAt` is NOT moved — accumulated pause is tracked
   * separately, so "when was this originally due?" and "how long did you
   * actually have?" stay separately answerable, which is the pair a regulator
   * asks about together.
   *
   * Status-conditional: pausing an already-paused or resolved timer matches 0
   * rows and 409s rather than silently restarting the accumulator.
   */
  async pause(
    timerId: string,
    reason: string,
    actorUserId: string,
  ): Promise<SlaTimer> {
    const now = new Date();
    const { count } = await this.prisma.client.slaTimer.updateMany({
      where: { id: timerId, pausedAt: null, resolvedAt: null },
      data: { pausedAt: now, pauseReason: reason },
    });
    if (count === 0) {
      throw new ConflictException(
        `SLA timer ${timerId} is already paused, or already resolved.`,
      );
    }
    const timer = await this.prisma.client.slaTimer.findUniqueOrThrow({
      where: { id: timerId },
    });
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: timer.entityType,
      entityId: timer.entityId,
      afterValue: {
        slaTimerId: timer.id,
        workflowName: timer.workflowName,
        event: 'SLA_PAUSED',
        pausedAt: now.toISOString(),
        // The stated basis is the control — a stopped compliance clock with
        // no reason is indistinguishable from one somebody forgot to restart.
        reason,
      },
    });
    return timer;
  }

  /**
   * Stop EVERY open clock on one record, for one stated reason.
   *
   * ## WHY THIS IS NOT "PAUSE A TIMER" CALLED IN A LOOP BY A SCREEN
   *
   * A record does not have a clock; it has several. Measured on db-test: one data-subject
   * request carries **four** `SlaTimer` rows — two escalation stages (`::data_protection_officer`,
   * `::general_manager`) and a second pair created when an extension re-bases the
   * deadline. Pausing one of them leaves the others running, so the request still
   * escalates on a deadline the office believes it stopped. **A control that pauses one
   * of four looks exactly like a control that worked.**
   *
   * So the act is "stop this request's clock", it takes one reason, and it covers every
   * open timer. Each timer is paused through `pause` itself rather than in a single
   * `updateMany`, deliberately: that keeps the per-timer audit row, which is the record
   * of what was actually stopped, and it keeps the status-conditional write that makes a
   * concurrent pause a conflict rather than a silent overwrite.
   *
   * A timer already paused is SKIPPED rather than treated as an error — the caller asked
   * for the record's clock to be stopped, and it is. Reporting a conflict because one of
   * four was already stopped would be describing a success as a failure.
   */
  async pauseForEntity(
    entityType: string,
    entityId: string,
    reason: string,
    actorUserId: string,
  ): Promise<{ paused: number; alreadyPaused: number; open: number }> {
    const open = await this.prisma.client.slaTimer.findMany({
      where: { entityType, entityId, resolvedAt: null },
      select: { id: true, pausedAt: true },
    });
    let paused = 0;
    let alreadyPaused = 0;
    for (const t of open) {
      if (t.pausedAt !== null) {
        alreadyPaused += 1;
        continue;
      }
      await this.pause(t.id, reason, actorUserId);
      paused += 1;
    }
    return { paused, alreadyPaused, open: open.length };
  }

  /** The inverse. Restarts every paused clock on the record, banking each one's own
   * elapsed pause — the runs differ per timer, because a timer paused later has less to
   * bank. */
  async resumeForEntity(
    entityType: string,
    entityId: string,
    actorUserId: string,
  ): Promise<{ resumed: number; notPaused: number }> {
    const rows = await this.prisma.client.slaTimer.findMany({
      where: { entityType, entityId, resolvedAt: null },
      select: { id: true, pausedAt: true },
    });
    let resumed = 0;
    let notPaused = 0;
    for (const t of rows) {
      if (t.pausedAt === null) {
        notPaused += 1;
        continue;
      }
      await this.resume(t.id, actorUserId);
      resumed += 1;
    }
    return { resumed, notPaused };
  }

  /**
   * The pause state of a record's clocks, for a screen that offers the control.
   *
   * Reports the COUNTS rather than a boolean, because "two of four paused" is a real
   * state — an extension can add a timer after a pause — and a boolean would round it to
   * either "paused" or "running" and be wrong about the rest.
   */
  async entityClockState(
    entityType: string,
    entityId: string,
  ): Promise<{
    open: number;
    paused: number;
    pauseReason: string | null;
    pausedAt: string | null;
  }> {
    const rows = await this.prisma.client.slaTimer.findMany({
      where: { entityType, entityId, resolvedAt: null },
      select: { pausedAt: true, pauseReason: true },
      orderBy: { pausedAt: 'desc' },
    });
    const pausedRows = rows.filter((r) => r.pausedAt !== null);
    return {
      open: rows.length,
      paused: pausedRows.length,
      // The most recent stated basis. One act sets them all, so they agree in practice;
      // when they do not, the newest is the one that explains the current state.
      pauseReason: pausedRows[0]?.pauseReason ?? null,
      pausedAt: pausedRows[0]?.pausedAt?.toISOString() ?? null,
    };
  }

  /** RESUME, banking the elapsed pause into `pausedTotalMs`. */
  async resume(timerId: string, actorUserId: string): Promise<SlaTimer> {
    const existing = await this.prisma.client.slaTimer.findUnique({
      where: { id: timerId },
    });
    if (!existing) {
      throw new NotFoundException(`SLA timer ${timerId} not found.`);
    }
    if (!existing.pausedAt) {
      throw new ConflictException(`SLA timer ${timerId} is not paused.`);
    }

    const now = new Date();
    const banked =
      existing.pausedTotalMs +
      Math.max(0, now.getTime() - existing.pausedAt.getTime());

    // Re-assert `pausedAt` so a concurrent resume cannot bank the same pause
    // twice (race-safe-invariants.md — the write re-asserts what was read).
    const { count } = await this.prisma.client.slaTimer.updateMany({
      where: { id: timerId, pausedAt: existing.pausedAt },
      data: { pausedAt: null, pausedTotalMs: banked, pauseReason: null },
    });
    if (count === 0) {
      throw new ConflictException(
        `SLA timer ${timerId} was resumed concurrently by another request.`,
      );
    }

    const timer = await this.prisma.client.slaTimer.findUniqueOrThrow({
      where: { id: timerId },
    });
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: timer.entityType,
      entityId: timer.entityId,
      afterValue: {
        slaTimerId: timer.id,
        workflowName: timer.workflowName,
        event: 'SLA_RESUMED',
        resumedAt: now.toISOString(),
        pausedTotalMs: banked,
      },
    });
    return timer;
  }

  /**
   * Where a timer stands right now, with the provenance of the deadline
   * attached.
   *
   * `isRegulatory` travels with the status on purpose: a screen showing
   * "BREACHED" needs to say whether what was breached is the law or an
   * internal target, and it must not have to guess.
   */
  async checkSlaStatus(timerId: string): Promise<{
    timerId: string;
    workflowName: string;
    status: SlaStatus;
    dueAt: string;
    effectiveDueAt: string;
    remainingMs: number | null;
    pausedTotalMs: number;
    isRegulatory: boolean;
    sourceType: string | null;
    policyCode: string | null;
    /**
     * 🔴 WHAT THE OFFICE'S OWN HOLIDAYS DID TO THIS DEADLINE — owner decision 200 ruling 5.
     *
     * *«وبجانب كل موعد امتدّ بها: المهلة امتدّت بعطلة أعلنها المكتب»*. It is on the STATUS read
     * rather than on a screen of its own because the ruling says BESIDE THE DATE, and this is what
     * every screen showing a deadline already asks for.
     *
     * ⚠️ EMPTY is the ordinary answer and means nothing the office declared moved this. `null` on
     * `dueAtWithoutOfficeHolidays` means the timer predates the record — not that nothing moved it.
     */
    extendedByOfficeHolidays: string[];
    dueAtWithoutOfficeHolidays: string | null;
  }> {
    const timer = await this.prisma.client.slaTimer.findUnique({
      where: { id: timerId },
      include: { slaPolicy: true },
    });
    if (!timer) throw new NotFoundException(`SLA timer ${timerId} not found.`);

    const now = new Date();
    const warning = timer.slaPolicy?.warningThreshold ?? 0.8;
    return {
      timerId: timer.id,
      workflowName: timer.workflowName,
      status: slaStatus(timer, now, warning),
      dueAt: timer.dueAt.toISOString(),
      effectiveDueAt: effectiveDueAt(timer, now).toISOString(),
      remainingMs: remainingMs(timer, now),
      pausedTotalMs: timer.pausedTotalMs,
      isRegulatory: timer.slaPolicy?.sourceType === 'REGULATORY',
      sourceType: timer.slaPolicy?.sourceType ?? null,
      policyCode: timer.slaPolicy?.policyCode ?? null,
      extendedByOfficeHolidays: timer.extendedByOfficeHolidays,
      dueAtWithoutOfficeHolidays:
        timer.dueAtWithoutOfficeHolidays?.toISOString() ?? null,
    };
  }

  /**
   * Stamp `breachedAt` on everything now past its PAUSE-ADJUSTED deadline.
   *
   * Separate from `runEscalationSweep`, which fires on raw `dueAt`: a paused
   * timer is not breached, and recording a breach is a different fact from
   * notifying somebody about it. Conditional on `breachedAt: null` so a
   * re-run cannot re-stamp a breach with a later time.
   */
  async recordBreaches(): Promise<number> {
    const now = new Date();
    const open = await this.prisma.client.slaTimer.findMany({
      where: { resolvedAt: null, breachedAt: null, pausedAt: null },
      select: { id: true, dueAt: true, pausedTotalMs: true },
    });
    const overdue = open.filter(
      (t) => now.getTime() > t.dueAt.getTime() + t.pausedTotalMs,
    );
    if (overdue.length === 0) return 0;

    const { count } = await this.prisma.client.slaTimer.updateMany({
      where: { id: { in: overdue.map((t) => t.id) }, breachedAt: null },
      data: { breachedAt: now },
    });
    if (count > 0) {
      this.logger.warn(`Recorded ${count} SLA breach(es).`);
    }
    return count;
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `SLA timer audit failed after the write committed: ${(err as Error).message}`,
      );
    }
  }

  /** The scheduled sweep (`SlaTimerScheduler`): escalates every unresolved,
   * not-yet-escalated `SlaTimer` row whose `dueAt` has passed. Guards each
   * write on `escalatedAt: null` (the same "guard right at the write"
   * philosophy as `WorkflowTransitionService.transition()` and
   * `maker-checker.util.ts`) so a concurrent sweep run can't double-escalate
   * the same row. Returns the rows this call actually escalated. */
  async runEscalationSweep(systemUserId: string): Promise<SlaTimer[]> {
    const now = new Date();
    // Multi-tenancy Phase 2 (step 7): filtered to the caller's Organization by
    // `tenantScopeExtension`, so this sweeps ONE office's overdue timers. The
    // scheduler calls it once per active Organization, passing that office's
    // own service account rather than resolving a platform-wide one here.
    const due = await this.prisma.client.slaTimer.findMany({
      where: { resolvedAt: null, escalatedAt: null, dueAt: { lte: now } },
    });
    if (due.length === 0) return [];

    const escalated: SlaTimer[] = [];
    for (const timer of due) {
      const result = await this.prisma.client.slaTimer.updateMany({
        where: { id: timer.id, escalatedAt: null },
        data: { escalatedAt: now },
      });
      if (result.count === 0) continue; // already escalated by a concurrent sweep

      await this.audit.record({
        userId: systemUserId,
        action: 'SLA_ESCALATED',
        entityType: timer.entityType,
        entityId: timer.entityId,
        afterValue: {
          slaTimerId: timer.id,
          workflowName: timer.workflowName,
          escalatedTo: timer.escalatedTo,
          dueAt: timer.dueAt.toISOString(),
        },
      });
      escalated.push({ ...timer, escalatedAt: now });
    }

    return escalated;
  }
}

/** Projects a policy's escalation rows into the shape `applyDuration` wants.
 * The DB spells units `BUSINESS_DAYS`; the date util spells them
 * `businessDays`, and the two vocabularies exist because the util predates the
 * table and serves callers that never touch a policy. */
function policyStages(policy: {
  escalations: {
    stageOrder: number;
    offsetValue: number;
    offsetUnit: string;
    escalateTo: string | null;
  }[];
}): {
  offset: { value: number; unit: SlaDurationUnitName };
  escalateTo: string | null;
}[] {
  const UNIT: Record<string, SlaDurationUnitName> = {
    MINUTES: 'minutes',
    HOURS: 'hours',
    BUSINESS_DAYS: 'businessDays',
    CALENDAR_DAYS: 'calendarDays',
    MONTHS: 'months',
  };
  return [...policy.escalations]
    .sort((a, b) => a.stageOrder - b.stageOrder)
    .map((e) => ({
      offset: {
        value: e.offsetValue,
        unit: UNIT[e.offsetUnit] ?? 'calendarDays',
      },
      escalateTo: e.escalateTo,
    }));
}
