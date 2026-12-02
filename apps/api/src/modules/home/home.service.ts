import { Injectable } from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { NotificationService } from '../notification/notification.service';
import { PermissionsService } from '../rbac/services/permissions.service';
import { HomeRepository } from '../../repositories/home.repository';
import {
  HOME_CREATE_ACTIONS,
  HOME_FIGURE_SOURCES,
  HOME_WORK_SOURCES,
  holdsAny,
  ownerIdOf,
  type HomeFigure,
  type HomeWorkRow,
} from './home.config';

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
@Injectable()
export class HomeService {
  constructor(
    private readonly repo: HomeRepository,
    private readonly permissions: PermissionsService,
    private readonly notifications: NotificationService,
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
    const me = ownerIdOf(user);

    const [work, figures, bell] = await Promise.all([
      this.work(granted, me),
      this.figures(granted, me),
      this.notifications.list(user),
    ]);

    return {
      work,
      figures,
      create: HOME_CREATE_ACTIONS.filter((a) =>
        holdsAny(granted, a.permission),
      ).map((a) => a.kind),
      bookWide: bell.items,
    };
  }

  /** «شغلي اليوم» — the four mine-scoped sources, each only for a holder of its own code. */
  private async work(
    granted: ReadonlySet<string>,
    me: string,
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
      const owner =
        source.scope === 'office'
          ? null
          : source.scope === 'all-owners' &&
              source.allOwnersCode !== undefined &&
              granted.has(source.allOwnersCode)
            ? null
            : me;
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
      if (source.kind === 'my_rfq_awaiting_insurer') {
        /* ⚠️ `me` AND NOT `owner`: this source's scope is `'mine'`, so the two are equal — and
         * naming `me` keeps it true if that ever changes, since the age of «the oldest of MY
         * unanswered» is a different question from the age of the oldest in the office. */
        const [sentAt, limit] = await Promise.all([
          this.repo.oldestUnansweredSentAt(me),
          this.repo.thresholdForOldestUnanswered(me),
        ]);
        if (sentAt && limit) {
          row.elapsed = Math.max(
            0,
            Math.floor((Date.now() - sentAt.getTime()) / (24 * 60 * 60 * 1000)),
          );
          row.limit = limit;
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
    return rows.sort((a, b) => {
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
    owner: string | null,
  ): Promise<number> {
    switch (kind) {
      case 'my_rfq_awaiting_insurer':
        return this.repo.countMyUnansweredInsurers(owner);
      case 'my_quotation_awaiting_comparison':
        return this.repo.countMyQuotationsAwaitingComparison(owner);
      case 'my_needs_assessment_draft':
        return this.repo.countMyDraftNeedsAssessments(owner);
      case 'my_customer_missing_consent':
        return this.repo.countMyActiveCustomersMissingConsent(owner);
      // ── owner message 66 §8 ──
      case 'claim_open':
        return this.repo.countOpenClaims(owner);
      case 'complaint_open':
        return this.repo.countOpenComplaints();
      case 'dsr_open':
        return this.repo.countOpenDataSubjectRequests();
      case 'policy_awaiting_check':
        return this.repo.countPoliciesAwaitingCheck(owner);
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
    me: string,
  ): Promise<HomeFigure[]> {
    const allowed = HOME_FIGURE_SOURCES.filter((s) =>
      holdsAny(granted, s.permission),
    );
    return Promise.all(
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
  }

  private figureFor(
    kind: HomeFigure['kind'],
    owner: string | null,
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
