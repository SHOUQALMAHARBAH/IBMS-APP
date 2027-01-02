import { workScope, type WorkScope } from '../../common/work-cover';
import { Injectable } from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { NotificationService } from '../notification/notification.service';
import { PermissionsService } from '../rbac/services/permissions.service';
import { HomeRepository } from '../../repositories/home.repository';
import { findSlaRegistryEntry } from '../sla/sla-registry.config';
import {
  HOME_CREATE_ACTIONS,
  HOME_FIGURE_SOURCES,
  HOME_WORK_SOURCES,
  holdsAny,
  type HomeFigure,
  type HomeWorkKind,
  type HomeWorkRow,
} from './home.config';
import {
  HOME_WORK_RECORD_LIMIT,
  type HomeWorkRecord,
} from './home-work-records.config';

/**
 * What the home screen shows THIS person — owner decisions 182 and 183.
 *
 * Three layers, in 182 ruling 1's own order: «شغلي اليوم», then the figures they may read, then
 * «ابدأ جديد». And its hard rule: *«ما لا يملكه لا يظهر أبداً، لا رمادي ولا مقفول»* — so a layer
 * a reader holds nothing in comes back EMPTY rather than as a list of refusals.
 *
 * ## ⛔ THE BOOK-WIDE WORK IS THE BELL'S, NOT A SECOND COPY
 *
 * §4's examples include a licence warning for compliance and the new-permission mark for an
 * office administrator. Both already exist in `NotificationService`, gated on the same rule
 * (*«you are only notified about work you could already open»*), tenant-scoped, and tested.
 * ⟶ This asks that service rather than reimplementing six queries, which would be two homes for
 *   one fact and would drift the first time somebody changed a threshold.
 *
 * ⚠️ AND IT IS A SERVICE CALL RATHER THAN A REPOSITORY ONE, deliberately: the gating lives in
 * the service, so reaching past it to the repository would hand this reader rows the bell would
 * have withheld — which is the «share the repository, never the service» rule pointed the other
 * way, and the exception is that here the SERVICE is the thing with the rule in it.
 */
/**
 * One SLA entry's target, in whole hours, for the home screen's limit bar.
 *
 * ⚠️ READ FROM `SLA_REGISTRY` rather than typed at the call site, so a bar on the home screen
 * cannot drift away from the obligation it claims to measure.
 *
 * 🔴 AND A `0` DURATION FALLS TO THE FIRST ESCALATION, WHICH IS NOT A FUDGE.
 * `termination_access_revocation` is `{ value: 0, unit: 'hours' }` -- «same business day as
 * trigger» -- and zero cannot be a denominator: a bar against it is a division by zero dressed as
 * a progress indicator. Its registry entry escalates to IT management at 24 hours, so that is the
 * first moment the office is measurably late, and it is the honest thing to draw against.
 *
 * ⛔ Returns `null` where neither exists, and `WorkQueue` then draws NO BAR -- the stated rule
 * that a bar with an invented denominator reads as «80% of the way to something» when there is no
 * something.
 */
function slaLimitHours(workflowName: string): number | null {
  const entry = findSlaRegistryEntry(workflowName);
  if (!entry) return null;
  const toHours = (value: number, unit: string): number | null => {
    if (unit === 'hours') return value;
    if (unit === 'days' || unit === 'businessDays') return value * 24;
    return null;
  };
  const target = toHours(entry.duration.value, entry.duration.unit);
  if (target !== null && target > 0) return target;
  const first = entry.escalationStages.find(
    (stage) => (toHours(stage.offset.value, stage.offset.unit) ?? 0) > 0,
  );
  return first ? toHours(first.offset.value, first.offset.unit) : null;
}

/**
 * 🔴 WHICH BELL LINE IS THE SAME FACT AS WHICH WORK ROW — WALK FINDING C1.
 *
 * ⛔ A DECLARED PAIRING AND NOT A HEURISTIC. «The counts are equal» is a coincidence waiting to
 * happen; «these two sources read the same table for the same reason» is a fact about the code,
 * and it belongs written down where somebody adding a third source will meet it.
 *
 * ⚠️ AND IT IS ONE ENTRY TODAY, DELIBERATELY. The other bell kinds are genuinely about rows a
 * reader does NOT own — `claim_new` is the office's intake and `my_*` work rows are the reader's
 * own book — so collapsing them would hide the half of decision 182 that makes the two layers
 * worth having.
 */
const DUPLICATED_BY_WORK_KIND: Readonly<Record<string, string | undefined>> = {
  policy_awaiting_check: 'policy_awaiting_check',
};

import { TrainingService } from '../regulatory-returns/training.service';
import { RegulatorSubmissionService } from '../regulatory-returns/regulator-submission.service';
import { RenewalService } from '../renewal/renewal.service';
import { OfficeStaffService } from '../staff/office-staff.service';
import { InsurerViolationService } from '../regulatory-returns/insurer-violation.service';

/** The lines of the day that are about money coming in or going on. */
const MONEY_WORK: ReadonlySet<string> = new Set([
  'collection_overdue',
  'invoice_awaiting_collection',
  'premium_collected_not_remitted',
  'reconciliation_exception_open',
]);

@Injectable()
export class HomeService {
  constructor(
    private readonly repo: HomeRepository,
    private readonly permissions: PermissionsService,
    private readonly notifications: NotificationService,
    /* MODULE 12 — the three services whose own screens draw the four alerts below. */
    private readonly training: TrainingService,
    private readonly submissions: RegulatorSubmissionService,
    private readonly violations: InsurerViolationService,
    private readonly staff: OfficeStaffService,
    /* MODULE 18 — the renewal work list, read from the service its own screen reads. */
    private readonly renewal: RenewalService,
  ) {}

  async forUser(user: AuthenticatedUser): Promise<{
    work: HomeWorkRow[];
    figures: HomeFigure[];
    create: string[];
    /** The bell's own book-wide items, so the home screen does not re-derive them. */
    bookWide: Awaited<ReturnType<NotificationService['list']>>['items'];
  }> {
    // Role IDS — resolving by name would union every same-named role's grants across offices.
    // `docs/office-scoped-rbac.md` constraint 1, and `PermissionRepository.findCodesForRoles`.
    const granted = await this.permissions.getCodesForRoles(user.roleIds);
    const me = workScope(user, 'customers');

    const [work, figures, bell] = await Promise.all([
      this.work(granted, user),
      this.figures(granted, me),
      this.notifications.list(user),
    ]);

    return {
      work,
      figures,
      create: HOME_CREATE_ACTIONS.filter((a) =>
        holdsAny(granted, a.permission),
      ).map((a) => a.kind),
      /*
       * 🔴 A BELL ITEM THAT SAYS WHAT A WORK ROW ALREADY SAID IS DROPPED — WALK FINDING C1.
       *
       * The policy-checking officer's home screen carried TWO near-identical items: «وثائق
       * بانتظار التدقيق 1» (the work row) and «وثائق صادرة بانتظار التدقيق 1» (the bell's
       * book-wide line). Same policies, same count, both opening `/policies`. The coordinator
       * read them as «بندان شبه متطابقان».
       *
       * ⟶ The two LAYERS are not redundant in general — «mine» and «the whole book» are different
       *   questions, and decision 182 separates them on purpose. They collapse for a reader whose
       *   OWN work IS the whole book: a policy checker checks every issued policy in the office,
       *   so the mine-scoped count and the office-wide count are the same rows counted twice.
       *
       * ⛔ DECIDED BY THE PAIRING, NOT BY COMPARING THE COUNTS. Two equal numbers can be a
       * coincidence — an office with one policy awaiting check and one claim open would have the
       * counts collapse an unrelated pair. `DUPLICATED_BY_WORK_KIND` says which bell kind is the
       * same FACT as which work kind, and the bell line goes only when that work row is actually
       * on this reader's screen.
       */
      bookWide: bell.items.filter((item) => {
        const pairedWorkKind = DUPLICATED_BY_WORK_KIND[item.kind];
        if (pairedWorkKind === undefined) return true;
        return !work.some((row) => row.kind === pairedWorkKind);
      }),
    };
  }

  /** «شغلي اليوم» — the four mine-scoped sources, each only for a holder of its own code. */
  private async work(
    granted: ReadonlySet<string>,
    user: AuthenticatedUser,
  ): Promise<HomeWorkRow[]> {
    const allowed = HOME_WORK_SOURCES.filter((s) =>
      holdsAny(granted, s.permission),
    );
    const rows: HomeWorkRow[] = [];

    for (const source of allowed) {
      /*
       * 🔴 THE OWNER FILTER IS THE **SOURCE'S OWN** DECISION, NOT ONE RULE FOR ALL — owner
       * message 66 §8, measured. `home.config.ts`'s `scope` says which, and the comment there
       * carries the measurement: two of §8's five sources have ZERO holders who own a customer,
       * so a blanket mine-scope would ship two figures permanently reading zero for exactly the
       * people who hold their code.
       *
       * ⚠️ `'all-owners'` ASKS THE SAME QUESTION THE SCREEN ASKS — `canReadAllClaimOwners` /
       * `canReadAllPolicyOwners`, through this one `granted.has`, so the count and the list it
       * links to cannot disagree about whose records they are about.
       */
      /*
       * 🔴 WALK 2 ROW 25 — A ROW APPEARS ONLY FOR A READER WHO CAN ACT ON IT.
       *
       * «١٨٢ عميلاً نشطاً بلا موافقة ← سجِّل الموافقة» was shown to a compliance officer who holds
       * neither `consent.manage` nor a consent tab. ⛔ A narrowing, never a grant: see
       * `actPermission` on the source for the measurement.
       */
      if (
        source.actPermission !== undefined &&
        !granted.has(source.actPermission)
      ) {
        continue;
      }

      const owner =
        source.scope === 'office'
          ? null
          : source.scope === 'all-owners' &&
              source.allOwnersCode !== undefined &&
              granted.has(source.allOwnersCode)
            ? null
            : this.mineFor(source.kind, user);
      const count = await this.countFor(source.kind, owner);
      // ⛔ AN EMPTY SOURCE IS OMITTED, never reported as «0 things to do». The same rule the
      // bell's own `NotificationItem.count` states: a zero is not work.
      if (count === 0) continue;

      const row: HomeWorkRow = {
        kind: source.kind,
        count,
        href: source.href,
        severity: source.severity,
      };

      /*
       * The limit bar, for the one source that has a real threshold. ⛔ BOTH FIGURES OR NEITHER:
       * `WorkQueue` draws no bar without a limit, because a bar with an invented denominator
       * reads as «80% of the way to something» when there is no something.
       */
      if (source.kind === 'rfq_awaiting_insurer') {
        /*
         * 🔴 `owner` AND NOT `me` — AND THE OLD COMMENT HERE PREDICTED THIS EXACTLY. It read: *«`me`
         * AND NOT `owner`: this source's scope is `'mine'`, so the two are equal — and naming `me`
         * keeps it true if that ever changes, since the age of «the oldest of MY unanswered» is a
         * different question from the age of the oldest in the office.»*
         *
         * ⟶ Walk finding P1 is that change: the source is `'all-owners'` now. So `me` would draw a
         *   bar measuring the oldest of THIS READER'S unanswered requests beneath a count of the
         *   whole OFFICE'S — a numerator and a denominator from two different populations, which is
         *   worse than no bar at all. The bar follows the count.
         */
        const [sentAt, limit] = await Promise.all([
          this.repo.oldestUnansweredSentAt(owner),
          this.repo.thresholdForOldestUnanswered(owner),
        ]);
        if (sentAt && limit) {
          row.elapsed = Math.max(
            0,
            Math.floor((Date.now() - sentAt.getTime()) / (24 * 60 * 60 * 1000)),
          );
          row.limit = limit;
        }
      }

      /*
       * ⚠️ TWO MORE BARS, AND BOTH DENOMINATORS ARE READ OUT OF `SLA_REGISTRY` rather than typed
       * here — owner decision 199 ruling 2, item 5 asks for «how long it has waited», and a
       * threshold written at this site is a second copy of a number the registry owns.
       *
       * 🔴 MY FIRST VERSION TYPED BOTH AND GOT ONE WRONG: it claimed two business days for
       * de-provisioning, which is `vendor_termination_access_revocation` — a DIFFERENT entry
       * about a DIFFERENT entity. The employee one is `{ value: 0, unit: 'hours' }`, «same
       * business day as trigger». Reading the registry is what makes that unrepeatable.
       *
       * ⚠️ AND BOTH AGES ARE IN HOURS. Both obligations are hour-grained (4 hours to contain;
       * same-day to revoke), so a day-grained age renders every row inside its own target as 0
       * against a limit of 0 — a bar that reads zero for the whole of the day it is due.
       *
       * ⛔ STILL BOTH FIGURES OR NEITHER, and the age is read only when the count is non-zero:
       * asking for «the oldest open one» when none is open is a query whose answer is null and a
       * row whose bar would be drawn against nothing.
       */
      if (count > 0 && source.kind === 'employee_awaiting_deprovisioning') {
        const elapsed = await this.repo.oldestOpenDeprovisioningAgeHours(
          new Date(),
        );
        const limit = slaLimitHours('termination_access_revocation');
        if (elapsed !== null && limit !== null) {
          row.elapsed = Math.max(0, elapsed);
          row.limit = limit;
          // 🔴 WALK 2 ROW 26 — `slaLimitHours` is in the name. Both figures are HOURS and the web
          // labelled them «يوم عمل» until this field existed.
          row.elapsedUnit = 'hours';
        }
      }

      if (count > 0 && source.kind === 'incident_awaiting_containment') {
        const elapsed = await this.repo.oldestUncontainedIncidentAgeHours(
          new Date(),
        );
        const limit = slaLimitHours('incident_containment');
        if (elapsed !== null && limit !== null) {
          row.elapsed = Math.max(0, elapsed);
          row.limit = limit;
          // 🔴 WALK 2 ROW 26 — this is the row she read: 424 hours under «يوم عمل», limit 4 hours.
          row.elapsedUnit = 'hours';
        }
      }

      rows.push(row);
    }

    /*
     * ORDERED NEAREST-TO-ITS-LIMIT FIRST, which is the design system's `WorkQueue` requirement.
     *
     * ⚠️ AND THE TIE-BREAK IS THE KIND, so two sources at the same fraction keep a STABLE order.
     * Without it the home screen reorders itself between requests — the under-specified-selection
     * defect this repository has already paid for in a paginated query.
     */
    // Whoever records receipts opens the day on the money: a complaint with a limit stood above it.
    const handlesMoney = granted.has('receipt.record');
    const moneyFirst = (row: HomeWorkRow) =>
      handlesMoney && MONEY_WORK.has(row.kind) ? 1 : 0;
    return rows.sort((a, b) => {
      const money = moneyFirst(b) - moneyFirst(a);
      if (money !== 0) return money;
      const fa = a.limit ? a.elapsed! / a.limit : -1;
      const fb = b.limit ? b.elapsed! / b.limit : -1;
      return fb - fa || a.kind.localeCompare(b.kind);
    });
  }

  /**
   * One source's count.
   *
   * ⚠️ `owner` IS `null` FOR AN OFFICE-WIDE READ, which every repository method below already
   * takes — the decision-182 shape: *«the SAME query with the ownership filter left on or off, so
   * the two audiences cannot disagree about what is being counted»*. ⛔ Not two code paths.
   *
   * ⚠️ AND THE THREE OFFICE-ONLY SOURCES TAKE NO ARGUMENT AT ALL rather than a `null` they would
   * ignore. A method accepting an id it silently drops is one a later reader will pass `me` to,
   * expecting a narrower answer and getting the whole office.
   */
  private countFor(
    kind: HomeWorkRow['kind'],
    owner: WorkScope | null,
  ): Promise<number> {
    switch (kind) {
      /* ── 🔴 WALK FINDINGS P1 AND F1 — the four sources that did not exist. ── */
      case 'opportunity_awaiting_rfq':
        return this.repo.countOpportunitiesAwaitingRfq(owner);
      case 'invoice_awaiting_collection':
        /* The clock is read once here, for `collection_overdue`'s own stated reason — and it is
           the SAME instant for both, which is what makes the two rows a partition. */
        return this.repo.countInvoicesAwaitingCollection(new Date());
      case 'reconciliation_exception_open':
        return this.repo.countOpenReconciliationExceptions();
      case 'premium_collected_not_remitted':
        return this.repo.countInstalmentsNotRemitted();
      case 'rfq_awaiting_insurer':
        return this.repo.countMyUnansweredInsurers(owner);
      case 'quotation_awaiting_comparison':
        return this.repo.countMyQuotationsAwaitingComparison(owner);
      case 'needs_assessment_draft':
        return this.repo.countMyDraftNeedsAssessments(owner);
      case 'customer_missing_consent':
        return this.repo.countMyActiveCustomersMissingConsent(owner);
      // ── owner message 66 §8 ──
      case 'claim_open':
        return this.repo.countOpenClaims(owner);
      // ── module 10 ──
      case 'claim_decided_customer_not_told':
        return this.repo.countClaimsDecidedCustomerNotTold(owner);
      case 'claim_mine_open':
        // `scope: 'mine'` — `owner` is the reader's own user id here, never null.
        return owner === null
          ? Promise.resolve(0)
          : this.repo.countOpenClaimsResponsibleFor(owner);
      case 'claim_company_late':
        return this.repo.countClaimsCompanyLate(owner);
      case 'complaint_open':
        return this.repo.countOpenComplaints();
      case 'dsr_open':
        return this.repo.countOpenDataSubjectRequests();
      case 'policy_awaiting_check':
        return this.repo.countPoliciesAwaitingCheck(owner);
      /* ── owner decision 199 ruling 2, item 5 — the office administrator's own three. ⛔ All
       * three take no argument: they are office-wide, and a method accepting an id it silently
       * drops is one a later reader will pass `me` to, expecting a narrower answer. ── */
      case 'user_without_role':
        return this.repo.countUsersWithoutRole();
      case 'employee_awaiting_deprovisioning':
        return this.repo.countOpenDeprovisioningChecklists();
      case 'incident_awaiting_containment':
        return this.repo.countIncidentsAwaitingContainment();
      /* MODULE 12 — each is the figure its own screen draws, from the same service. */
      case 'training_hours_alert':
        return this.training.alertingCount();
      case 'regulator_submission_overdue':
        return this.submissions.overdueCount();
      case 'licensed_line_idle':
        return this.submissions.idleLineAlertCount();
      case 'insurer_violation_unreported':
        return this.violations.unreportedCount();
      case 'staff_vacancy_clock':
        return this.staff.pressingVacancies().then((rows) => rows.length);
      case 'staff_expiry_alert':
        return this.staff.expiring().then((rows) => rows.length);
      case 'renewal_open':
        return this.renewal.openCount();
      case 'rfq_exemption_without_evidence':
        return this.repo.countExemptionsWithoutEvidence(owner);
      case 'office_values_undecided':
        return this.repo
          .undecidedOfficeValues(new Date())
          .then((codes) => codes.length);
      case 'office_durations_unreviewed':
        return this.repo.untouchedDurations().then((rows) => rows.length);
      case 'aml_assessment_due':
        // One fact about the office: 1 while the alert stands, 0 (and so no row) otherwise.
        return this.repo
          .amlAssessmentAlert(new Date())
          .then((last) => (last ? 1 : 0));
      case 'collection_overdue':
        /*
         * ⚠️ THE CLOCK IS READ ONCE, HERE, rather than inside the query — so «overdue as at» is
         * one instant for the whole payload. A `now()` in SQL would make two figures on one
         * screen answerable as at two different moments.
         */
        return this.repo.countOverdueCollections(new Date());
    }
  }

  /**
   * The figures this reader may read.
   *
   * Owner decision 182 ruling 3: an office-wide figure is behind the EXISTING dashboard
   * permission and ⛔ no new code. A reader without it gets the same figure with the ownership
   * filter LEFT ON — one query, two audiences, and the difference is a `where` clause rather
   * than two code paths that can disagree about what they are counting.
   */
  private async figures(
    granted: ReadonlySet<string>,
    me: WorkScope,
  ): Promise<HomeFigure[]> {
    const allowed = HOME_FIGURE_SOURCES.filter((s) =>
      holdsAny(granted, s.permission),
    );
    const figures = await Promise.all(
      allowed.map(async (source) => {
        const officeWide = holdsAny(granted, source.officeWide);
        // `null` means «no ownership filter» — the whole office. See the repository.
        const owner = officeWide ? null : me;
        const value = await this.figureFor(source.kind, owner);
        return {
          kind: source.kind,
          value,
          scope: officeWide ? ('office' as const) : ('mine' as const),
          href: source.href,
        };
      }),
    );

    /*
     * 🔴 A «MINE» FIGURE OF ZERO IS NOT SHOWN — owner decision 199 ruling 2, item 5: «the
     * «الأرقام» tile «0 عملائي» is wrong for this role: show office figures the role may read, or
     * no tile».
     *
     * The office administrator holds `customer.read` and NOT the dashboard code, so
     * `active_customers` resolved mine-scope and they own no customers — a tile reading «0 of my
     * customers» on the home screen of somebody whose job has nothing to do with owning
     * customers. ⛔ Decision 182 ruling 3 forbids the obvious alternative, which is giving them
     * the office-wide figure: an office-wide number is behind the EXISTING dashboard permission
     * and no new code. ⟶ So the honest third option is the one the ruling itself names: no tile.
     *
     * ⚠️ AND IT IS SCOPED TO `mine` DELIBERATELY. An OFFICE figure of zero is real information —
     * «this office has no active customers» is a fact about the office — where a personal zero on
     * a surface that renders for everybody is mostly noise. ⚠️ It also hides a genuine zero from a
     * sales officer whose own book is empty; that is the cost, and «no tile» reads better there
     * than «0» for the same reason it does here.
     */
    return figures.filter((f) => !(f.scope === 'mine' && f.value === 0));
  }

  /**
   * 🔴 THE RECORDS BEHIND ONE WORK ROW'S COUNT — WALK 2 ROWS 25 AND 35.
   *
   *   > «بنود الرئيسية تفتح القائمة كلها لا المعدود: «١ فرصة تنتظر» تفتح ٢٠ فرصة»
   *
   * ⛔ IT RESOLVES THE ROW'S OWN PERMISSION, SCOPE AND ACT CODE AGAIN rather than trusting the
   * kind in the URL. A reader who does not hold the row's code never SEES the row — and asking
   * for its records directly must answer the same way, or the gate would be on the screen and
   * not on the data. ⚠️ `UnauthorizedException` would be wrong here: a reader may legitimately
   * hold some rows and not others, and an empty answer is what «you have no such row» means.
   *
   * ⚠️ AND THE OWNERSHIP SCOPE IS THE SAME EXPRESSION THE FEED USES, so the list cannot be wider
   * than the number it is opened from — which is the whole of this row.
   */
  async workRecords(
    user: AuthenticatedUser,
    kind: HomeWorkKind,
  ): Promise<HomeWorkRecord[]> {
    const granted = await this.permissions.getCodesForRoles(user.roleIds);
    const source = HOME_WORK_SOURCES.find((s) => s.kind === kind);
    if (!source) return [];
    if (!holdsAny(granted, source.permission)) return [];
    if (
      source.actPermission !== undefined &&
      !granted.has(source.actPermission)
    ) {
      return [];
    }
    const owner =
      source.scope === 'office'
        ? null
        : source.scope === 'all-owners' &&
            source.allOwnersCode !== undefined &&
            granted.has(source.allOwnersCode)
          ? null
          : this.mineFor(source.kind, user);
    const fromModule12 = await this.module12Records(kind);
    if (fromModule12 !== null) {
      return fromModule12.slice(0, HOME_WORK_RECORD_LIMIT);
    }
    return this.repo.workRecordsFor(
      kind,
      owner,
      new Date(),
      HOME_WORK_RECORD_LIMIT,
    );
  }

  /**
   * MODULE 12 — the records behind the four alerts, from the SAME service call their count
   * reads (so the list's length is the count, by construction) and the same one their own
   * screen draws. Null for every other kind.
   *
   * ⛔ A title is a NAME — a person, a line, an insurer, a year — never a stored code.
   */
  /** «Mine» is his own work and what he has in hand for a colleague who is away (ط١٧٨). */
  private mineFor(kind: HomeWorkKind, user: AuthenticatedUser): WorkScope {
    return workScope(user, kind === 'claim_mine_open' ? 'claims' : 'customers');
  }

  private async module12Records(
    kind: HomeWorkKind,
  ): Promise<HomeWorkRecord[] | null> {
    switch (kind) {
      case 'staff_vacancy_clock':
        return (await this.staff.pressingVacancies()).map((v) => ({
          id: v.id,
          title: v.formerName ?? v.vacantSince,
          href: '/office-staff?tab=vacancies',
        }));
      case 'staff_expiry_alert':
        return (await this.staff.expiring()).map((row) => ({
          id: row.id,
          title: row.fullName,
          href: `/employees/${row.employeeId}?tab=fitness`,
        }));
      case 'renewal_open':
        // The first page of the work list itself: nearest end first, blocked files left out.
        return (
          await this.renewal.work({
            view: 'open',
            page: 0,
            pageSize: HOME_WORK_RECORD_LIMIT,
          })
        ).items.map((row) => ({
          id: row.id,
          title: row.customerLegalName,
          subtitle: row.policyNumber ?? undefined,
          renewal: {
            endsOn: row.expiryDate,
            workingDaysToEnd: row.workingDaysToEnd,
            nextStep: row.nextStep,
          },
          href: `/renewal-cases/${row.id}`,
        }));
      case 'training_hours_alert':
        return (await this.training.register(undefined)).people
          .filter((person) => person.standing?.alert === true)
          .map((person) => ({
            id: person.employeeId,
            title: person.fullName,
            href: '/training',
          }));
      case 'regulator_submission_overdue': {
        const overview = await this.submissions.overview(undefined);
        return overview.items
          .filter((line) => line.status === 'OVERDUE')
          .map((line) => ({
            id: `${line.kind}-${overview.year}`,
            title: String(overview.year),
            href: '/regulator-returns?tab=submissions',
          }));
      }
      case 'licensed_line_idle':
        return (await this.submissions.idleLines()).lines
          .filter((line) => line.alert)
          .map((line) => ({
            id: line.scopeLineId,
            title: line.nameAr ?? line.nameEn ?? '',
            href: '/regulator-returns?tab=idle-lines',
          }));
      case 'insurer_violation_unreported':
        return (await this.violations.list()).violations
          .filter((violation) => violation.reportedOn === null)
          .map((violation) => ({
            id: violation.id,
            title: violation.insurerNameAr ?? violation.insurerName,
            subtitle: violation.event,
            href: '/regulator-returns?tab=violations',
          }));
      default:
        return null;
    }
  }

  private figureFor(
    kind: HomeFigure['kind'],
    owner: WorkScope | null,
  ): Promise<number> {
    switch (kind) {
      case 'open_opportunities':
        return this.repo.countOpenOpportunities(owner);
      case 'rfqs_awaiting_reply':
        return this.repo.countRfqsAwaitingReply(owner);
      case 'active_customers':
        return this.repo.countActiveCustomers(owner);
    }
  }
}
