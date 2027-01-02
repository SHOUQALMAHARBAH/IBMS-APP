import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { SlaHoliday, SlaPolicy, SlaPolicyStatus } from '@ibms/db';
import { JORDAN_MOVING_HOLIDAYS } from './jordan-public-holidays.config';
import {
  SlaPolicyRepository,
  type SlaPolicyWithEscalations,
} from '../../repositories/sla-policy.repository';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { refusal } from '../../common/domain-refusal-codes';
import { durationFloorOf, isBelowFloor } from './duration-floor.config';
import { durationLockOf } from './duration-lock.config';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { UserRepository } from '../../repositories/user.repository';
import { STATUTORY_DEADLINE_PLACES } from './statutory-deadline-places.config';
import type {
  CreateSlaPolicyDto,
  UpdateSlaPolicyDto,
} from './dto/sla-policy.dto';

/** One closed link: the figure, its last moment, and who ended it. */
export interface ClosedDurationView {
  id: string;
  durationValue: number;
  durationUnit: string;
  effectiveFrom: string;
  effectiveTo: string;
  fromTheBeginning: boolean;
  /** It was stopped and not changed: nothing was in force when it ended. */
  stopped: boolean;
  endedByName: string | null;
}

export interface SlaPolicyView {
  id: string;
  policyCode: string;
  policyName: string;
  processType: string;
  workflowState: string | null;
  description: string | null;
  durationValue: number;
  durationUnit: string;
  calendarType: string;
  customWeekendDays: number[];
  workingHoursStart: string | null;
  workingHoursEnd: string | null;
  timezone: string;
  sourceType: string;
  sourceReference: string | null;
  sourceDocument: string | null;
  sourceSection: string | null;
  /** True ONLY for `sourceType === 'REGULATORY'`. The UI must not present any
   * other source as legally required, so the distinction is computed once
   * here rather than re-derived (and eventually got wrong) per screen. */
  isRegulatory: boolean;
  /** Ready-to-render provenance, e.g. "Regulatory — PRIV-STD-01 §6.4" or
   * "Internal policy". */
  sourceLabel: string;
  /**
   * 🔴 OWNER DECISION 137 — IS THIS FIGURE THE OFFICE'S TO CHANGE? message 73 row 15.
   *
   * TRUE when the citation names a statute ARTICLE: the duration is read-only, because the
   * article states it and an office cannot shorten what the law requires.
   *
   * ⚠️ MEASURED FALSE FOR EVERY SHIPPED ROW. Of the twelve rows classified REGULATORY, not one
   * cites a statute — every citation is a `PRIV-STD-*` or `PRIV-SOP-*` section, which are the
   * office's OWN privacy-management documents. ⛔ Locking them because they look regulatory would
   * take twelve figures away from the people who wrote them.
   */
  durationLocked: boolean;
  /** The article that locks it, for the sentence beside the figure. NULL when nothing locks it. */
  lockedByArticle: string | null;
  /** The fewest calendar days the office may write here, or NULL (owner decisions 233/2, 234, 240). */
  durationFloorDays: number | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  /** True while nobody has changed it: it stands «منذ البداية», and older matters go by it too. */
  fromTheBeginning: boolean;
  /** What it was before, newest first (owner decision 137 rule 5). */
  chain: ClosedDurationView[];
  escalationEnabled: boolean;
  warningThreshold: number;
  status: SlaPolicyStatus;
  escalations: {
    stageOrder: number;
    offsetValue: number;
    offsetUnit: string;
    escalateTo: string | null;
  }[];
  createdByUserId: string;
  updatedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Fields whose change alters what the system CLAIMS about an SLA's legal
 * force. Gated on a separate permission from ordinary edits, because
 * "shorten this deadline" and "assert this deadline is the law" are different
 * decisions with different consequences. */
const REGULATORY_METADATA_FIELDS = [
  'sourceType',
  'sourceReference',
  'sourceDocument',
  'sourceSection',
] as const;

/**
 * Configurable SLA policies — the runtime source of every SLA duration.
 *
 * ## What this replaces, and what it does not
 *
 * `SLA_REGISTRY` stays in code: it is where a workflow DECLARES itself, it is
 * the seed baseline, and its `workflowName` list is what makes a typo in a
 * process type a compile error. What it stops being is the thing the
 * application reads at runtime to answer "how long do we have?".
 *
 * ## Why provenance is first-class
 *
 * A duration alone cannot tell you whether missing it breaks the law or misses
 * an internal target. The registry recorded that only as free text inside
 * `citation`, mixing genuine PDPL rows with five whose own citation read
 * "DRAFT, UNSOURCED" — indistinguishable to any query, API or screen. So
 * `sourceType` is structured, REGULATORY requires a named instrument (enforced
 * here AND by a DB CHECK), and `isRegulatory` is computed server-side so no UI
 * has to decide what counts as law.
 */
@Injectable()
export class SlaPolicyService {
  private readonly logger = new Logger(SlaPolicyService.name);

  constructor(
    private readonly policies: SlaPolicyRepository,
    private readonly audit: AuditService,
    /**
     * Module 2 §٤.٥ row 8 — the four places read whatever the OWNER has entered, never a
     * default of our own.
     *
     * ⚠️ THE REPOSITORY RATHER THAN `LegalValueService`, which is a dependency-shape choice with
     * a reason: this module is `@Global` and its own header records that importing another module
     * here closes a Nest cycle. The service pulls in `PrismaService` and `UserRepository` for the
     * WRITE side, and nothing here writes a legal value — the figures are entered on the
     * provider's screen (decision 138), which is its own door.
     */
    private readonly legalValues: LegalValueRepository,
    private readonly users: UserRepository,
  ) {}

  async list(filter: {
    processType?: string;
    status?: SlaPolicyStatus;
  }): Promise<SlaPolicyView[]> {
    return this.withChains(await this.policies.findMany(filter));
  }

  /** Each row with what it was before, and who changed it. */
  private async withChains(
    rows: SlaPolicyWithEscalations[],
  ): Promise<SlaPolicyView[]> {
    const closed = await this.policies.closedLinks(
      rows.map((r) => r.policyCode),
    );
    const names = await this.users.displayNamesForUserIds(
      closed.flatMap((c) => c.updatedByUserId ?? []),
    );
    return rows.map((row) => {
      const links = closed.filter((c) => c.policyCode === row.policyCode);
      return {
        ...toView(row),
        fromTheBeginning: links.length === 0,
        chain: links
          .map((link, i) => {
            const end = link.effectiveTo ?? link.updatedAt;
            return {
              id: link.id,
              durationValue: link.durationValue,
              durationUnit: link.durationUnit,
              effectiveFrom: link.effectiveFrom.toISOString(),
              effectiveTo: end.toISOString(),
              fromTheBeginning: i === 0,
              stopped: (links[i + 1] ?? row).effectiveFrom > end,
              endedByName: link.updatedByUserId
                ? (names.get(link.updatedByUserId) ?? null)
                : null,
            };
          })
          .reverse(),
      };
    });
  }

  private async viewOf(row: SlaPolicyWithEscalations): Promise<SlaPolicyView> {
    return (await this.withChains([row]))[0];
  }

  async get(id: string): Promise<SlaPolicyView> {
    const policy = await this.policies.findById(id);
    if (!policy) throw new NotFoundException(`SLA policy ${id} not found.`);
    return this.viewOf(policy);
  }

  async create(
    dto: CreateSlaPolicyDto,
    actor: AuthenticatedUser,
  ): Promise<SlaPolicyView> {
    /*
     * CREATING a policy already marked REGULATORY needs the same permission as CHANGING one to
     * REGULATORY. The stamp is a claim that the deadline is imposed by law, and whoever may make
     * that claim must be the same person in both directions.
     *
     * Measured 2026-09-28: `sla.policy.create` is held by BRANCH_DEPARTMENT_MANAGER,
     * COMPLIANCE_OFFICER and EXECUTIVE_MANAGEMENT; `sla.policy.regulatory` by COMPLIANCE_OFFICER
     * and the DPO. So two roles could not change a policy to REGULATORY and could create one that
     * way — the route having no web caller was the only reason nobody had.
     *
     * ## Why this is in the SERVICE and not on the route
     *
     * The boundary elsewhere in this controller is a ROUTE boundary, and that is the better shape
     * where it fits: `PATCH :id` vs `PATCH :id/source`. It cannot fit here. `PermissionsGuard` ORs
     * its codes (`required.some`), so `@RequirePermissions('sla.policy.create',
     * 'sla.policy.regulatory')` would let EITHER one through alone — the exact trap
     * `user-admin.service.ts` records for the person-plus-account write, which is checked in the
     * service for the same reason. Splitting into a second route for one conditional field would
     * be a bigger change than the condition deserves.
     *
     * ## Why a SERVER check rather than the screen's
     *
     * The screen already offers REGULATORY only to a holder, and that is not enough. Every office
     * defines its own roles, so nothing keeps `sla.policy.create` narrowly granted — and a
     * screen-only guard reopens the moment anyone adds another screen, an import or a script.
     *
     * ## Why only REGULATORY, and not every citation field
     *
     * On create, EVERY policy states a `sourceType`; choosing `INTERNAL_POLICY` is not a claim of
     * legal force. A `sourceReference` on a CONTRACTUAL policy names a contract, not a statute, so
     * gating the citation fields here would refuse ordinary work. The claim is `REGULATORY` and
     * nothing else — which is also exactly what the update path's `sourceType` disjunct catches.
     */
    if (
      dto.sourceType === 'REGULATORY' &&
      !actor.permissions.has('sla.policy.regulatory')
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'REGULATORY_SLA_NEEDS_PERMISSION',
          'Creating an SLA policy marked REGULATORY requires the sla.policy.regulatory permission. ' +
            'Asserting that a deadline is legally required is a different decision from defining ' +
            'the deadline, and is controlled separately — record it as INTERNAL_POLICY instead, or ' +
            'have somebody holding that permission create it.',
        ),
      );
    }

    // On creation too: a second row with a shorter wait, activated, would shorten it all the same.
    assertNotBelowFloor(dto.processType, dto.durationValue, dto.durationUnit);
    assertSourceTraceable(dto.sourceType, dto);

    let created: SlaPolicyWithEscalations;
    try {
      created = await this.policies.create(
        {
          policyCode: dto.policyCode,
          policyName: dto.policyName,
          processType: dto.processType,
          workflowState: dto.workflowState ?? null,
          description: dto.description ?? null,
          durationValue: dto.durationValue,
          durationUnit: dto.durationUnit,
          /*
           * 🔴 PASSED THROUGH WITH NO `??` — owner decision 200. Every other calendar field on
           * this call has a fallback and this one must not: a deadline that does not say whose
           * days it counts on is the thing module 2 §4.2 refuses to save, and a `?? 'OFFICE'`
           * here would answer it for whoever did not think about it.
           *
           * ⚠️ The DTO is what refuses, and `tsc` is what found every caller that had not been
           * told: making the column NOT NULL turned «somebody might forget» into a compile error.
           */
          calendarOwner: dto.calendarOwner,
          calendarType: dto.calendarType ?? 'JORDAN_STANDARD',
          customWeekendDays: dto.customWeekendDays ?? [],
          workingHoursStart: dto.workingHoursStart ?? null,
          workingHoursEnd: dto.workingHoursEnd ?? null,
          timezone: dto.timezone ?? 'Asia/Amman',
          sourceType: dto.sourceType,
          sourceReference: dto.sourceReference ?? null,
          sourceDocument: dto.sourceDocument ?? null,
          sourceSection: dto.sourceSection ?? null,
          effectiveFrom: dto.effectiveFrom
            ? new Date(dto.effectiveFrom)
            : new Date(),
          effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
          escalationEnabled: dto.escalationEnabled ?? true,
          warningThreshold: dto.warningThreshold ?? 0.8,
          // Never born ACTIVE: activation is its own audited decision, so a
          // new policy cannot silently displace the one in force.
          status: 'DRAFT',
          createdByUserId: actor.id,
        },
        (dto.escalations ?? []).map((e, i) => ({
          stageOrder: e.stageOrder ?? i,
          offsetValue: e.offsetValue,
          offsetUnit: e.offsetUnit,
          escalateTo: e.escalateTo ?? null,
        })),
      );
    } catch (err) {
      throw translateWriteError(err, dto.policyCode);
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'SlaPolicy',
      entityId: created.id,
      afterValue: auditSnapshot(created),
    });
    return this.viewOf(created);
  }

  async update(
    id: string,
    dto: UpdateSlaPolicyDto,
    actor: AuthenticatedUser,
    canChangeRegulatoryMetadata: boolean,
  ): Promise<SlaPolicyView> {
    const existing = await this.policies.findById(id);
    if (!existing) throw new NotFoundException(`SLA policy ${id} not found.`);
    assertNotClosed(existing);

    const touchesRegulatoryMetadata = REGULATORY_METADATA_FIELDS.some(
      (field) => dto[field] !== undefined && dto[field] !== existing[field],
    );
    /*
     * 🔴 OWNER DECISION 137 — A FIGURE A STATUTE ARTICLE STATES IS NOT THE OFFICE'S.
     *
     * ⛔ THE REFUSAL IS ON THE CITATION, NOT ON THE CLASSIFICATION. `sourceType: 'REGULATORY'` is a
     * judgement somebody recorded about where a figure came from; an ARTICLE either appears in the
     * citation or does not. Keying this on the first would make «we classified it regulatory»
     * enough to take a figure away from the office that wrote it — and measured, that is twelve
     * figures whose only citation is the office's own privacy standard.
     *
     * ⚠️ AND IT GUARDS THE DURATION ALONE. The description, the escalation stages and the calendar
     * owner stay the office's on a locked row: the article states HOW LONG, not how an office
     * warns itself on the way there.
     */
    const lock = durationLockOf(existing);
    const touchesDuration =
      (dto.durationValue !== undefined &&
        dto.durationValue !== existing.durationValue) ||
      (dto.durationUnit !== undefined &&
        dto.durationUnit !== existing.durationUnit);
    if (lock.locked && touchesDuration) {
      throw new UnprocessableEntityException(
        refusal(
          'DURATION_STATED_BY_AN_ARTICLE',
          'This duration is stated by a legal article and cannot be changed here.',
          { article: lock.article ?? '' },
        ),
      );
    }

    if (touchesDuration) {
      assertNotBelowFloor(
        existing.processType,
        dto.durationValue ?? existing.durationValue,
        dto.durationUnit ?? existing.durationUnit,
      );
    }

    if (touchesRegulatoryMetadata && !canChangeRegulatoryMetadata) {
      throw new UnprocessableEntityException(
        refusal(
          'SLA_SOURCE_CHANGE_NEEDS_PERMISSION',
          "Changing an SLA policy's source type or citation requires the sla.policy.regulatory permission. Asserting that a deadline is legally required is a different decision from changing its duration, and is controlled separately.",
        ),
      );
    }

    const nextSourceType = dto.sourceType ?? existing.sourceType;
    assertSourceTraceable(nextSourceType, {
      sourceReference: dto.sourceReference ?? existing.sourceReference,
      sourceDocument: dto.sourceDocument ?? existing.sourceDocument,
    });

    let updated: SlaPolicyWithEscalations;
    try {
      updated = await this.policies.update(id, {
        ...(dto.policyName !== undefined && { policyName: dto.policyName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.durationValue !== undefined && {
          durationValue: dto.durationValue,
        }),
        ...(dto.durationUnit !== undefined && {
          durationUnit: dto.durationUnit,
        }),
        ...(dto.calendarOwner !== undefined && {
          calendarOwner: dto.calendarOwner,
        }),
        ...(dto.calendarType !== undefined && {
          calendarType: dto.calendarType,
        }),
        ...(dto.customWeekendDays !== undefined && {
          customWeekendDays: dto.customWeekendDays,
        }),
        ...(dto.workingHoursStart !== undefined && {
          workingHoursStart: dto.workingHoursStart,
        }),
        ...(dto.workingHoursEnd !== undefined && {
          workingHoursEnd: dto.workingHoursEnd,
        }),
        ...(dto.timezone !== undefined && { timezone: dto.timezone }),
        ...(dto.sourceType !== undefined && { sourceType: dto.sourceType }),
        ...(dto.sourceReference !== undefined && {
          sourceReference: dto.sourceReference,
        }),
        ...(dto.sourceDocument !== undefined && {
          sourceDocument: dto.sourceDocument,
        }),
        ...(dto.sourceSection !== undefined && {
          sourceSection: dto.sourceSection,
        }),
        ...(dto.effectiveTo !== undefined && {
          effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        }),
        ...(dto.escalationEnabled !== undefined && {
          escalationEnabled: dto.escalationEnabled,
        }),
        ...(dto.warningThreshold !== undefined && {
          warningThreshold: dto.warningThreshold,
        }),
        updatedByUserId: actor.id,
      });
    } catch (err) {
      throw translateWriteError(err, existing.policyCode);
    }

    // before AND after: an SLA change must never be reconstructable only as
    // "somebody edited this", which is what a bare after-snapshot leaves.
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'SlaPolicy',
      entityId: id,
      beforeValue: auditSnapshot(existing),
      afterValue: auditSnapshot(updated),
    });

    if (touchesRegulatoryMetadata) {
      this.logger.warn(
        `SLA policy ${updated.policyCode}: REGULATORY METADATA CHANGED by ${actor.id} — sourceType ${existing.sourceType} -> ${updated.sourceType}. This alters what the system claims about the deadline's legal force.`,
      );
    }
    return this.viewOf(updated);
  }

  /** Put a policy in force. Stands down whatever it replaces, in one
   * transaction, so no process is ever left with no active SLA. */
  async activate(id: string, actor: AuthenticatedUser): Promise<SlaPolicyView> {
    const existing = await this.policies.findById(id);
    if (!existing) throw new NotFoundException(`SLA policy ${id} not found.`);
    assertNotClosed(existing);
    if (existing.status === 'ACTIVE') {
      return this.viewOf(existing); // idempotent
    }

    const activated = await this.policies.activate(
      id,
      existing.processType,
      existing.workflowState,
      actor.id,
    );
    if (!activated) {
      throw new ConflictException(
        `SLA policy ${id} was activated concurrently by another request.`,
      );
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'APPROVE',
      entityType: 'SlaPolicy',
      entityId: id,
      beforeValue: { status: existing.status },
      afterValue: {
        status: 'ACTIVE',
        processType: activated.processType,
        workflowState: activated.workflowState,
        durationValue: activated.durationValue,
        durationUnit: activated.durationUnit,
        sourceType: activated.sourceType,
      },
    });
    return this.viewOf(activated);
  }

  async deactivate(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<SlaPolicyView> {
    const existing = await this.policies.findById(id);
    if (!existing) throw new NotFoundException(`SLA policy ${id} not found.`);

    const { count } = await this.policies.deactivate(id, actor.id);
    if (count === 0 && existing.status !== 'ACTIVE') {
      return this.viewOf(existing); // already not in force — idempotent
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'REJECT',
      entityType: 'SlaPolicy',
      entityId: id,
      beforeValue: { status: existing.status },
      afterValue: { status: 'INACTIVE' },
    });
    return this.get(id);
  }

  /**
   * Record a non-working day.
   *
   * WHY THIS IS NOW A SERVICE METHOD RATHER THAN A DIRECT REPOSITORY CALL
   * --------------------------------------------------------------------
   * `POST /sla/holidays` had no web caller (IMPROVEMENTS § 1.44), so its first
   * predictable user error had never been reached. The controller called the
   * repository directly, there is no global Prisma exception filter, and the
   * table carries two partial UNIQUE indexes on the date — so entering the same
   * day twice produced an unhandled P2002 and a **500**. Two people working from
   * the same published holiday list is not an edge case, and "the system is
   * broken" is the wrong thing to tell the second one.
   *
   * AND THE ACT IS NOW AUDITED, WHICH IT WAS NOT
   * -------------------------------------------
   * Editing one policy's duration was audited; adding a holiday was not — even
   * though a single holiday row moves EVERY business-day deadline in the office
   * at once, and a policy edit moves one. That is the same argument that makes
   * pausing a timer an audited act: what changed a compliance deadline has to be
   * answerable afterwards.
   */
  async createHoliday(
    input: {
      observedOn: Date;
      name: string;
      calendarType: SlaPolicy['calendarType'] | null;
    },
    actor: AuthenticatedUser,
  ): Promise<SlaHoliday> {
    // The stored form is the whole UTC day; this is the spelling used in the
    // refusal and the audit row so both name the day a reader typed.
    const day = input.observedOn.toISOString().slice(0, 10);

    let created: SlaHoliday;
    try {
      created = await this.policies.createHoliday({
        ...input,
        createdByUserId: actor.id,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          input.calendarType == null
            ? `${day} is already recorded as a non-working day for every calendar.`
            : `${day} is already recorded as a non-working day for the ${input.calendarType} calendar.`,
        );
      }
      throw err;
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'SlaHoliday',
      entityId: created.id,
      afterValue: {
        observedOn: day,
        name: created.name,
        calendarType: created.calendarType,
      },
    });
    return created;
  }

  /**
   * One year of the non-working-day calendar, and what it still owes.
   *
   * The `missing` half is the point. Jordan's four fixed holidays can be generated; the
   * four Islamic occasions cannot — in Jordan the date is set by official announcement
   * and can differ by a day from any calendar conversion, so a computed Hijri calendar
   * would be wrong most years and nobody would know why. They are ENTERED from the
   * announcement, which means an office needs to be told which ones it has not entered
   * yet. A calendar that merely lists what is present cannot say that.
   *
   * An occasion counts as entered when at least one row names it. Deliberately not "all
   * `days` rows present": Eid runs are entered in one action, and a partial run means
   * somebody is mid-edit rather than that the occasion is absent.
   */
  async holidayCalendarForYear(year: number): Promise<{
    year: number;
    holidays: SlaHoliday[];
    missingOccasions: {
      key: string;
      nameEn: string;
      nameAr: string;
      days: number;
    }[];
  }> {
    const all = await this.policies.findHolidays();
    const inYear = all.filter((h) => h.observedOn.getUTCFullYear() === year);
    /*
     * ⚠️ THE DATE SET IS GONE WITH THE FIXED CHECK. It existed to answer «which of the four fixed
     * dates is missing», and nothing asks that here since those moved to the platform's own table.
     * The moving occasions below match on NAME — which is the whole reason they are a separate
     * question: an occasion whose date is set by announcement has no date to match on until it is
     * entered.
     */
    const names = inYear.map((h) => h.name.toLowerCase());

    /*
     * 🔴 THE FOUR FIXED NATIONAL DATES ARE NOT THIS OFFICE'S ANY MORE — owner decision 200 ruling
     * 3, message 73 row 11. They live in `OfficialHoliday`, one row per date for the whole
     * platform, entered by `packages/db/prisma/seed.ts`.
     *
     * ⛔ So there is no «missing fixed» to report HERE. Re-pointing the check at the provider's
     * table was the obvious alternative and is worse: an office would be shown a gap it cannot
     * close, which is a dead end — and the button beside it used to create the per-office copies
     * the migration removed.
     *
     * ⚠️ The moving occasions below STAY, because ruling 4 leaves those with each office: their
     * dates are set by announcement each year and genuinely differ between offices reading
     * different announcements.
     */

    // Matched on the NAME, because a moving occasion has no date to match on — that is
    // the whole reason it is entered rather than generated.
    const missingOccasions = JORDAN_MOVING_HOLIDAYS.filter(
      (o) =>
        !names.some(
          (n) =>
            n.includes(o.nameEn.toLowerCase()) ||
            n.includes(o.nameAr.toLowerCase()),
        ),
    ).map((o) => ({
      key: o.key,
      nameEn: o.nameEn,
      nameAr: o.nameAr,
      days: o.days,
    }));

    return { year, holidays: inYear, missingOccasions };
  }

  /*
   * ⛔ `createFixedHolidaysForYear` IS GONE — owner decision 200 ruling 3, message 73 row 11.
   *
   * It filled an office's calendar with the four fixed national dates, and those are no longer an
   * office's to enter: migration `20270107100000` moved them to `OfficialHoliday`, one row per
   * date for the whole platform, written by the seed. Keeping the method would have been keeping
   * the one thing that could re-create the duplication the migration removed.
   *
   * ⛔ And it is REMOVED rather than left refusing: a route that answers «this is not yours any
   * more» is a route some screen still calls. Its button went in the same commit, and it had no
   * other caller — measured.
   */

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `SLA policy audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }

  /**
   * 🔴 MODULE 2 §٤.٥ — THE FOUR PLACES, EACH WITH WHATEVER THE OWNER HAS ENTERED. Row 8.
   *
   * ⛔ THIS READS; IT NEVER SUPPLIES. A place with no `LegalValue` row in force comes back with
   * `value: null` and `article: null`, and the screen says so — it does not fall back to a
   * figure from anywhere, because §٤.٥'s whole instruction is «قيمٌ من جدولِ م١، لا أرقامٌ هنا»
   * and a fallback is a number in the code wearing a default.
   *
   * ⚠️ AND IT RESOLVES THROUGH THE SAME `durationLockOf` THE DURATIONS SCREEN USES. Decision 137
   * locks a duration whose source cites an ARTICLE, and reading the lock a second way here would
   * let one screen call a figure the office's and the other call it the regulator's.
   */
  async statutoryDeadlinePlaces() {
    const rows = await this.legalValues.findAllInForce(new Date());
    return STATUTORY_DEADLINE_PLACES.map((place) => {
      const row = rows.find((r) => r.code === place.code) ?? null;
      const lock = row
        ? durationLockOf({
            sourceDocument: row.sourceInstrument,
            sourceSection: row.sourceReference,
            sourceReference: row.sourceArticle,
          })
        : null;
      return {
        code: place.code,
        nameAr: place.nameAr,
        nameEn: place.nameEn,
        unitFromThePaper: place.unitFromThePaper,
        /*
         * 🔴 WALK 2 ROW 55 — the unit as something the entry form can SELECT.
         *
         * «القيمة القانونية بلا وحدة (٧ ماذا؟)، والنوع يبدأ على «مبلغ بالدينار» حتى لو فُتحت من
         * مهلة». ⟶ `/provider-legal-values` opens its panel on this now instead of `MONEY_JOD`.
         * ⛔ It is the TRANSCRIPTION's own statement of the unit, not a guess made from the Arabic
         * string beside it — see `StatutoryDeadlinePlace.kindFromThePaper`.
         */
        kindFromThePaper: place.kindFromThePaper,
        clock: place.clock,
        /** `null` until the owner enters it on the provider's screen. */
        /*
         * ⚠️ THE FIGURE AS A STRING, NOT A NUMBER. `numericValue` is a `Decimal(18,3)`, and
         * sending it as a JSON number would round «15» and «15.000» together and lose the
         * precision the column was given on purpose. The screen prints what was entered.
         */
        value: row?.numericValue?.toString() ?? null,
        kind: row?.kind ?? null,
        article: row?.sourceArticle ?? null,
        instrument: row?.sourceInstrument ?? null,
        /** Read-only once it has its article — decision 137, read the one way. */
        readOnly: lock?.locked ?? false,
      };
    });
  }
}

/**
 * REGULATORY requires a named instrument. Checked here for a readable 422, and
 * again by the DB CHECK `SlaPolicy_regulatory_needs_citation` so no other
 * write path (a seed, a migration, a psql session) can assert legal force
 * without one.
 */
function assertSourceTraceable(
  sourceType: string,
  fields: { sourceReference?: string | null; sourceDocument?: string | null },
): void {
  if (sourceType !== 'REGULATORY') return;
  const missing: string[] = [];
  if (!fields.sourceReference?.trim()) missing.push('sourceReference');
  if (!fields.sourceDocument?.trim()) missing.push('sourceDocument');
  if (missing.length > 0) {
    throw new UnprocessableEntityException(
      refusal(
        'REGULATORY_SLA_NEEDS_ITS_INSTRUMENT',
        `A REGULATORY SLA must name the instrument that requires it — missing ${missing.join(' and ')}. If no authoritative source exists, classify this as INTERNAL_POLICY (or CONTRACTUAL/OPERATIONAL) instead; do not record an internal target as a legal requirement.`,
      ),
    );
  }
}

/** What a duration was is read and never written: the row beside it carries what it is. */
function assertNotClosed(policy: { status: SlaPolicyStatus }): void {
  if (policy.status !== 'SUPERSEDED') return;
  throw new ConflictException(
    refusal(
      'DURATION_LINK_IS_CLOSED',
      'This is what the duration was before it was changed. Change the one in force.',
    ),
  );
}

/** The wait before a deletion may be made longer and not shorter — `duration-floor.config.ts`. */
function assertNotBelowFloor(
  processType: string,
  value: number,
  unit: string,
): void {
  if (!isBelowFloor(processType, value, unit)) return;
  throw new UnprocessableEntityException(
    refusal(
      'DURATION_BELOW_ITS_FLOOR',
      'This wait may be made longer and not shorter, and it is counted in calendar days.',
      { days: String(durationFloorOf(processType)) },
    ),
  );
}

function translateWriteError(err: unknown, policyCode: string): Error {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return new ConflictException(
        `An SLA policy with code "${policyCode}" already exists, or another policy is already ACTIVE for this process and state.`,
      );
    }
  }
  // The DB CHECK fired where the service-level guard did not — surface it as a
  // 422 rather than a 500, because it is a caller-fixable input problem.
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('SlaPolicy_regulatory_needs_citation')) {
    return new UnprocessableEntityException(
      'A REGULATORY SLA must name the instrument that requires it (sourceReference and sourceDocument).',
    );
  }
  if (message.includes('SlaPolicy_duration_non_negative')) {
    return new UnprocessableEntityException(
      'durationValue must be zero or positive.',
    );
  }
  if (message.includes('SlaPolicy_effective_window_ordered')) {
    return new UnprocessableEntityException(
      'effectiveTo must be after effectiveFrom.',
    );
  }
  return err as Error;
}

const SOURCE_LABELS: Readonly<Record<string, string>> = {
  REGULATORY: 'Regulatory',
  INTERNAL_POLICY: 'Internal policy',
  CONTRACTUAL: 'Contractual',
  OPERATIONAL: 'Operational',
  OTHER: 'Other',
};

export function sourceLabelFor(policy: {
  sourceType: string;
  sourceDocument: string | null;
  sourceSection: string | null;
}): string {
  const base = SOURCE_LABELS[policy.sourceType] ?? policy.sourceType;
  if (policy.sourceType !== 'REGULATORY') return base;
  const cite = [policy.sourceDocument, policy.sourceSection]
    .filter((part): part is string => !!part?.trim())
    .join(' ');
  return cite ? `${base} — ${cite}` : base;
}

function auditSnapshot(policy: SlaPolicyWithEscalations) {
  return {
    policyCode: policy.policyCode,
    processType: policy.processType,
    workflowState: policy.workflowState,
    durationValue: policy.durationValue,
    durationUnit: policy.durationUnit,
    calendarType: policy.calendarType,
    sourceType: policy.sourceType,
    sourceReference: policy.sourceReference,
    sourceDocument: policy.sourceDocument,
    sourceSection: policy.sourceSection,
    effectiveFrom: policy.effectiveFrom.toISOString(),
    effectiveTo: policy.effectiveTo?.toISOString() ?? null,
    fromTheBeginning: true,
    chain: [],
    escalationEnabled: policy.escalationEnabled,
    warningThreshold: policy.warningThreshold,
    status: policy.status,
  };
}

export function toView(policy: SlaPolicyWithEscalations): SlaPolicyView {
  return {
    id: policy.id,
    policyCode: policy.policyCode,
    policyName: policy.policyName,
    processType: policy.processType,
    workflowState: policy.workflowState,
    description: policy.description,
    durationValue: policy.durationValue,
    durationUnit: policy.durationUnit,
    calendarType: policy.calendarType,
    customWeekendDays: policy.customWeekendDays,
    workingHoursStart: policy.workingHoursStart,
    workingHoursEnd: policy.workingHoursEnd,
    timezone: policy.timezone,
    sourceType: policy.sourceType,
    sourceReference: policy.sourceReference,
    sourceDocument: policy.sourceDocument,
    sourceSection: policy.sourceSection,
    isRegulatory: policy.sourceType === 'REGULATORY',
    sourceLabel: sourceLabelFor(policy),
    durationLocked: durationLockOf(policy).locked,
    lockedByArticle: durationLockOf(policy).article,
    durationFloorDays: durationFloorOf(policy.processType),
    effectiveFrom: policy.effectiveFrom.toISOString(),
    effectiveTo: policy.effectiveTo?.toISOString() ?? null,
    fromTheBeginning: true,
    chain: [],
    escalationEnabled: policy.escalationEnabled,
    warningThreshold: policy.warningThreshold,
    status: policy.status,
    escalations: policy.escalations.map((e) => ({
      stageOrder: e.stageOrder,
      offsetValue: e.offsetValue,
      offsetUnit: e.offsetUnit,
      escalateTo: e.escalateTo,
    })),
    createdByUserId: policy.createdByUserId,
    updatedByUserId: policy.updatedByUserId,
    createdAt: policy.createdAt.toISOString(),
    updatedAt: policy.updatedAt.toISOString(),
  };
}
