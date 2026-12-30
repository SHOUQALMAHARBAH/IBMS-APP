import { Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { CombinedDutyActRepository } from '../../repositories/combined-duty-act.repository';
import { AccessRecertificationRepository } from '../../repositories/access-recertification.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { UserRepository } from '../../repositories/user.repository';
import { RoleRepository } from '../../repositories/role.repository';
import { pairByConstraint } from '../../common/maker-checker-pairs.config';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * The constraint whose acts sit at the TOP of this report, flagged.
 *
 * The owner's condition, in her words: *a person's review of their OWN access appears at the top of the
 * self-approval report, flagged as the highest-attention row*. Every other self-approval concerns a
 * transaction — a customer, a claim, a refund. This one concerns the PERMISSIONS THEMSELVES: it is the control
 * over whoever distributes control.
 *
 * Named by the constraint rather than by a label, so a rename cannot quietly stop matching.
 */
const ACCESS_SELF_REVIEW_CONSTRAINT =
  'AccessRecertificationItem_maker_checker_distinct';

/** How many acts one page of the report carries. */
const REPORT_LIMIT = 200;

export interface CombinedDutyReportRow {
  id: string;
  /** The actor by NAME, not only by id: this report is read by a person asking who did what. */
  actorUserId: string;
  actorName: string | null;
  at: Date;
  entity: string;
  entityId: string;
  /** The pair, named by the CHECK constraint it excuses, so the act and the database rule cannot drift. */
  pair: string;
  reason: string;
  /**
   * OWNER DECISION 242 — WHICH of an entity's pairs this act is about, as the registry calls it, so
   * the screen can word the two halves. `pair` above is a database constraint's name, which no
   * reader is shown; this is the key the web's words are filed under (`NeedsAssessment` has three
   * pairs and each has its own words). NULL for a declared act that is not a maker/checker pair —
   * a second row signed on one paper — which the web words by `pair` itself.
   */
  pairLabel: string | null;
  /** THE HAT — the roles that actually granted the checker permission, not every role the actor held. */
  roles: string[];
  /**
   * OWNER DECISION 242 — the same roles, as the office named them. `roles` holds what the act
   * stored: the role's machine name, which for a role the office defined is not a word anybody
   * reads. `name` is that stored name (the eleven original roles are worded from it); `nameAr` and
   * `nameEn` are the role's own names today, NULL only where the role's row cannot be read.
   */
  roleNames: { name: string; nameAr: string | null; nameEn: string | null }[];
  hatAmbiguous: boolean;
  /**
   * True for a person reviewing their OWN access. These sort first, ahead of every transaction act, whatever
   * their dates.
   */
  accessSelfReview: boolean;
  /** The act on the ARRANGEMENT — she was set to review her own access — as opposed to the review itself.
   *  Present so a reader sees both halves of one story; not flagged and not sorted to the top, because the
   *  arrangement is silent about whether the review happened. */
  accessSelfReviewArrangement: boolean;
}

export interface CombinedDutyReport {
  /** The office's posture, beside the acts it permitted — one without the other answers half the question. */
  office: {
    mode: string;
    declaredAt: Date | null;
    declaredByUserId: string | null;
    declaredByName: string | null;
  };
  rows: CombinedDutyReportRow[];
  /** Split out so a reader does not have to count: "are there any of the highest-attention kind". */
  accessSelfReviewCount: number;
  totalCount: number;
  /** True when there are more acts than this page carries, so "none" is never confused with "none shown". */
  truncated: boolean;
}

/**
 * THE SELF-APPROVAL REPORT — the shipping gate for COMBINED mode.
 *
 * ## Why it exists, which is not "for completeness"
 *
 * The owner accepted applying the mode uniformly, INCLUDING to a person reviewing their own access, on one
 * stated mitigation: that every such act would surface here, flagged at the top. That mitigation was offered
 * against a report which, measured, had no reader at all — `segregationSignal()` wrote a log line and an audit
 * row, and no endpoint or screen listed self-approvals in any form.
 *
 * So a control was weakened on the strength of a report nobody could open. This is that report, and until it
 * existed the mode was not shippable — `duty-segregation-mode.service.ts` refused COMBINED for exactly that
 * reason.
 *
 * ## What it is NOT
 *
 * Not the silent-self-approval scan. `InternalControlsService.runSelfApprovalAudit` walks every maker/checker
 * pair looking for rows where the two ids MATCH and nothing explains it — which should find none, because the
 * CHECK constraints refuse them. This report is the opposite: the acts that were DECLARED, with their reasons.
 * Both live on the same screen because a reviewer asking "who has been on both sides of a control" needs both
 * answers, and neither is the other.
 */
@Injectable()
export class CombinedDutyReportService {
  private readonly logger = new Logger(CombinedDutyReportService.name);

  constructor(
    private readonly acts: CombinedDutyActRepository,
    private readonly organizations: OrganizationRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
    // A REPOSITORY across modules, which is this codebase's rule — never a service. The report needs one
    // fact from the recertification tables (which act is the review) and nothing else.
    private readonly recertification: AccessRecertificationRepository,
    private readonly roles: RoleRepository,
  ) {}

  async run(actor: AuthenticatedUser): Promise<CombinedDutyReport> {
    const office = await this.organizations.findById(actor.organizationId);
    // One more than the page, so "there are more" is a fact rather than a guess at the boundary.
    const acts = await this.acts.findManyForOffice(REPORT_LIMIT + 1);
    const truncated = acts.length > REPORT_LIMIT;
    const page = truncated ? acts.slice(0, REPORT_LIMIT) : acts;

    // Names resolved in ONE query over the distinct actors, and NOT stored on the act: a name is a lookup,
    // whereas the roles ARE stored because a revoked role is unrecoverable. The same split the audit trail's
    // actor column already makes.
    /*
     * OWNER DECISION 48 — through the ONE resolver, which applies the HR record where the account
     * is linked. This built its own Map from raw `User.fullName`, and on THIS report that was the
     * worst place for it: the self-approval report answers "who approved their own work", and the
     * demo data has all sixteen linked accounts holding an English ROLE LABEL in that column. So
     * the one register a regulator reads to find an unsegregated act could name a job title.
     *
     * AND IT WAS THE EIGHTH SITE, NOT ONE OF THE SEVEN. The brief's figure came from a pattern that
     * requires the name and `fullName` on one line; here the Map is built two lines above the
     * projection, so it was invisible to that match. Re-measured properly, there are ELEVEN.
     */
    const names = await this.users.displayNamesForUserIds(
      page.map((a) => a.actorUserId),
    );

    // WHICH access acts are the REVIEW, and which only the arrangement.
    //
    // Reviewing your own access produces TWO acts for one arrangement (the owner's Option 2): one when the
    // cycle assigns her to herself, one when she actually signs it off. Both carry the same constraint
    // name, so the constraint cannot tell them apart — but the ITEM points at each through a different
    // column, so the database can.
    //
    // Only the REVIEW is flagged. Flagging both would put two lines at the top of the report for one thing
    // that happened, and the arrangement is the weaker fact: "was set to review" is silent about whether
    // the review took place, which is precisely why Option 1 was rejected.
    //
    // One query, scoped to the access acts on this page, so an office with none pays nothing.
    const accessActIds = page
      .filter((a) => a.constraintName === ACCESS_SELF_REVIEW_CONSTRAINT)
      .map((a) => a.id);
    // The ARRANGEMENT acts, so everything else with the access constraint flags. Asked in this direction
    // because an act we cannot classify must stay flagged — see the repository method for why the other
    // direction was wrong and what caught it.
    const arrangementActIds =
      accessActIds.length > 0
        ? new Set(
            await this.recertification.findArrangementActIds(accessActIds),
          )
        : new Set<string>();

    // OWNER DECISION 242 — the granting roles by the names the office gave them. ONE query over the
    // page's distinct role ids; a retired or deleted role still answers with its name.
    const roleNamesById = new Map(
      (
        await this.roles.findDisplayNamesByIds(
          page.flatMap((a) => a.grantingRoleIds),
        )
      ).map((role) => [role.id, role]),
    );

    const rows: CombinedDutyReportRow[] = page.map((act) => ({
      id: act.id,
      actorUserId: act.actorUserId,
      actorName: names.get(act.actorUserId) ?? null,
      at: act.actedAt,
      entity: act.entity,
      entityId: act.entityId,
      pair: act.constraintName,
      reason: act.reason,
      pairLabel: pairByConstraint(act.constraintName)?.pairLabel ?? null,
      roles: act.grantingRoleNames,
      // The ids and the names were written together, in one order, by `DutySegregationService`.
      roleNames: act.grantingRoleNames.map((name, index) => {
        const role = roleNamesById.get(act.grantingRoleIds[index] ?? '');
        return {
          name,
          nameAr: role?.nameAr ?? null,
          nameEn: role?.nameEn ?? null,
        };
      }),
      hatAmbiguous: act.multipleGrantingRoles,
      // The flag drives BOTH the ordering and the ⚑ on screen, so it names the act that happened.
      accessSelfReview:
        act.constraintName === ACCESS_SELF_REVIEW_CONSTRAINT &&
        !arrangementActIds.has(act.id),
      // The arrangement still appears in the report — it is a real declared act — and says what it is, so
      // a reader sees the pair rather than wondering why a review has no beginning.
      accessSelfReviewArrangement: arrangementActIds.has(act.id),
    }));

    // THE FIRST ORDERING RULE. Access self-reviews first, whatever their dates; within each group, newest
    // first. Sorting here rather than in SQL because the rule is a product decision about attention, not a
    // property of the data — and because the flag is derived from the constraint name, which the database
    // cannot order by meaningfully.
    rows.sort((a, b) => {
      if (a.accessSelfReview !== b.accessSelfReview) {
        return a.accessSelfReview ? -1 : 1;
      }
      return b.at.getTime() - a.at.getTime();
    });

    // Owner decision 48 — the HR record's name where the account is linked, same resolver.
    const declaredByName = await this.users.displayNameForUserId(
      office?.dutySegregationModeDeclaredByUserId,
    );

    // Somebody looked. Counts only, never a user id — the same "prove someone looked" precedent
    // `runSelfApprovalAudit` and the SLA dashboard set, and best-effort because a failed audit row must not
    // deny a compliance officer the report.
    try {
      await this.audit.record({
        userId: actor.id,
        action: 'READ',
        entityType: 'CombinedDutyAct',
        entityId: actor.organizationId,
        afterValue: {
          rows: rows.length,
          accessSelfReviews: rows.filter((r) => r.accessSelfReview).length,
          truncated,
        },
      });
    } catch (err) {
      this.logger.error(
        'Self-approval report audit row failed after the report was produced',
        err as Error,
      );
    }

    return {
      office: {
        mode: office?.dutySegregationMode ?? 'SEGREGATED',
        declaredAt: office?.dutySegregationModeDeclaredAt ?? null,
        declaredByUserId: office?.dutySegregationModeDeclaredByUserId ?? null,
        declaredByName,
      },
      rows,
      accessSelfReviewCount: rows.filter((r) => r.accessSelfReview).length,
      totalCount: acts.length > REPORT_LIMIT ? REPORT_LIMIT : acts.length,
      truncated,
    };
  }
}
