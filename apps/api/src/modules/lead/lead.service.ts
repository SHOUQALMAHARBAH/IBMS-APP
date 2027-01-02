import { workScope } from '../../common/work-cover';
import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Lead, LeadDisqualificationReason, LeadStatus } from '@ibms/db';
import { LeadRepository } from '../../repositories/lead.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { UserRepository } from '../../repositories/user.repository';
import { ConsentTextRepository } from '../../repositories/consent-text.repository';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import {
  canReadAllCustomerOwners,
  canReadAllLeadOwners,
  holdsLead,
} from '../../common/rbac-visibility.util';
import { PICKER_MAX_RESULTS } from '../../common/picker-search.config';
import type { SearchLeadsDto } from '../../common/picker-search.dto';
import { pageWindow, type Paginated } from '../../common/pagination';
import { refusal } from '../../common/domain-refusal-codes';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { CreateLeadDto } from './dto/create-lead.dto';
import type { ListLeadsQueryDto } from './dto/list-leads-query.dto';
import {
  LEAD_OPEN_STATUSES,
  LEAD_PIPELINE_PAGE_SIZE,
  LEAD_STAGE_ALL_OPEN,
} from './lead.constants';

/** One row of the pipeline table. */
export interface LeadPipelineRow {
  id: string;
  fullName: string;
  source: string;
  status: LeadStatus;
  ownerUserId: string;
  /** «الموظف المسؤول» BY NAME — decision 183 ruling 1. NULL when the user is gone. */
  ownerName: string | null;
  /** Whole days in the CURRENT stage. */
  daysInStage: number;
  /** Past this office's own threshold — the SERVER's verdict, not the screen's. */
  stale: boolean;
  /** NULL unless the lead is DISQUALIFIED, and NULL for one excluded before the column existed. */
  disqualificationReason: LeadDisqualificationReason | null;
}

export interface LeadPipelinePage extends Paginated<LeadPipelineRow> {
  /** How many leads each stage holds, under the same filters minus the stage itself. */
  stageCounts: Record<string, number>;
  /** The office's «راكد» threshold, so the screen can say what the mark means. */
  staleAfterDays: number;
  /** Whether this reader may filter by owner at all — decision 183 ruling 9's rule. */
  canFilterByOwner: boolean;
}

/** What the picker displays: never a phone, an address or the consent flag. */
export interface LeadPickerResult {
  id: string;
  fullName: string;
  status: LeadStatus;
}

export interface LeadStageHistoryEntry {
  fromStatus: LeadStatus | null;
  toStatus: LeadStatus;
  at: Date;
  movedByUserId: string;
  movedByName: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Process 1 — Lead Management (backlog Part C, Domain A #1). Every Lead is
 * owned by the Sales/Relationship Officer who created it (the only role
 * `lead.create` is granted to); status only ever moves through
 * WorkflowTransitionService, never a direct field write
 * (ibms-brain/meta/lex/workflow-state-transitions.md). */
@Injectable()
export class LeadService {
  constructor(
    private readonly leads: LeadRepository,
    private readonly users: UserRepository,
    private readonly organizations: OrganizationRepository,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
    private readonly consentTexts: ConsentTextRepository,
  ) {}

  /**
   * The lead picker. An officer finds their own leads; a reader who may read every customer
   * records consent for the office, so they find every lead by name — otherwise the search would
   * answer them nothing, since they own none.
   */
  async search(
    dto: SearchLeadsDto,
    actor: AuthenticatedUser,
  ): Promise<LeadPickerResult[]> {
    const officeWide =
      canReadAllLeadOwners(actor) || canReadAllCustomerOwners(actor);
    const rows = await this.leads.searchForPicker(
      dto.q,
      PICKER_MAX_RESULTS.lead,
      officeWide ? undefined : workScope(actor, 'leads'),
    );
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'LeadSearch',
      // The actor: this row is about a person SEARCHING, as every other picker search records it.
      entityId: actor.id,
      afterValue: {
        term: dto.q,
        matchedLeadIds: rows.map((r) => r.id),
        matchCount: rows.length,
        truncated: rows.length === PICKER_MAX_RESULTS.lead,
      },
    });
    return rows.map((r) => ({
      id: r.id,
      fullName: r.fullName,
      status: r.status,
    }));
  }

  /**
   * A lead is always taken. His marketing consent is recorded only against the office's own published
   * text (owner decision 189): with none, an «agreed» is refused by name, and an unticked box records
   * nothing, because nobody was shown anything to decline.
   */
  async create(dto: CreateLeadDto, actorUserId: string): Promise<Lead> {
    const text = await this.consentTexts.findInForce();
    if (text === null && dto.marketingConsentGranted) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_TEXT_NOT_PUBLISHED',
          'This office has not published a consent text, so a marketing consent has nothing to point at.',
        ),
      );
    }
    const lead = await this.leads.create({
      fullName: dto.fullName,
      source: dto.source,
      ownerUserId: actorUserId,
      contactPhone: dto.contactPhone,
      contactEmail: dto.contactEmail,
      marketingConsentGranted: dto.marketingConsentGranted,
      consentText:
        text === null
          ? null
          : { id: text.id, versionNumber: text.versionNumber },
      consentChannel: dto.marketingConsentGranted
        ? (dto.marketingConsentChannel ?? null)
        : null,
    });

    await this.audit.record({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'Lead',
      entityId: lead.id,
      afterValue: {
        fullName: lead.fullName,
        source: lead.source,
        status: lead.status,
        marketingConsentGranted: lead.marketingConsentGranted,
      },
    });

    return lead;
  }

  /**
   * The pipeline — owner decision 166, built in message 66 by decision 184 ruling 1.
   *
   * A Sales/Relationship Officer sees only their own pipeline regardless of
   * what `ownerUserId` they pass — hiding another officer's leads is
   * enforced here, not left to the frontend not offering the filter
   * (verification-contract.md: "Hiding an action in the frontend is not
   * authorization"). Manager/Executive get the org-wide view the grid
   * grants them.
   *
   * ⚠️ AND `canFilterByOwner` TRAVELS WITH THE PAGE, which is not tidiness. Without
   * `lead.all-owners.read` the filter below is FORCED to the caller's own id, so an owner
   * select rendered for that reader would return their own leads whoever they picked — a wrong
   * answer rather than a refusal, which is decision 170's empty-beneath-its-own-gate defect in
   * its quietest form and exactly what decision 183 ruling 9 ruled on for the customers list.
   */
  async list(
    query: ListLeadsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<LeadPipelinePage> {
    const canViewAllOwners = canReadAllLeadOwners(actor);
    /*
     * ⚠️ THE SERVER'S OWN FIGURE IS THE DEFAULT — decision 166 ruling 3's «٢٥ في الصفحة». The
     * first version passed only the caller's values, so the figure reached the query ONLY because
     * `lead-api.ts` sends it on every request: a client that forgot got 50. See
     * `PIPELINE_PAGE_SIZE`.
     */
    const window = pageWindow(
      query.page,
      query.pageSize ?? LEAD_PIPELINE_PAGE_SIZE,
    );

    /*
     * THE STRIP'S STAGE, AND «كل المفتوحين» IS A SET RATHER THAN A STATUS.
     *
     * ⛔ The open set is DERIVED from `WORKFLOW_TRANSITIONS.Lead` (a status with no outgoing edge
     * is terminal), never hand-written — message 57 §31's `OPEN_INVOICE_STATUSES` defect, where
     * literals standing in for «all but these» silently treat a new status as closed and drop its
     * rows off the screen.
     */
    const stage = query.stage ?? LEAD_STAGE_ALL_OPEN;
    const filter = {
      source: query.source,
      ownerUserId: canViewAllOwners
        ? query.ownerUserId
        : workScope(actor, 'leads'),
      search: query.search,
      ...(stage === LEAD_STAGE_ALL_OPEN
        ? { statusIn: LEAD_OPEN_STATUSES }
        : { status: stage }),
    };

    const [rows, total, stageCounts, org] = await Promise.all([
      this.leads.findMany(filter, window),
      this.leads.countMany(filter),
      this.leads.countByStage(filter),
      this.organizations.findById(actor.organizationId),
    ]);

    const staleAfterDays = org?.leadStaleAfterDays ?? 10;

    /*
     * TWO READS FOR THE WHOLE PAGE, NEVER ONE PER ROW.
     *
     * «الموظف المسؤول» is a BARE COLUMN (`Lead.ownerUserId`), not a relation — decision 183
     * ruling 8's recorded shape — so the name is a second read through
     * `displayNamesForUserIds`: ONE query per page. The same for the stage starts.
     */
    const leadIds = rows.map((r) => r.id);
    const [names, transitions] = await Promise.all([
      this.users.displayNamesForUserIds([
        ...new Set(rows.map((r) => r.ownerUserId)),
      ]),
      this.leads.latestTransitionByLead(leadIds),
    ]);
    const stageStart = new Map(transitions.map((t) => [t.leadId, t.at]));

    const now = Date.now();
    const items = rows.map<LeadPipelineRow>((lead) => {
      /*
       * ⚠️ THE FALLBACK IS `updatedAt`, WHICH MESSAGE 66 §3 INSTRUCTS AND WHICH IS HONEST.
       *
       * 81 of 81 leads on the owner's own database carry no history (measured; the migration
       * reports it and back-fills nothing). `updatedAt` is the last time anything about the row
       * changed, so for a lead nobody has touched it is the right answer, and for one edited for
       * another reason it makes the row look FRESHER than it is — the mark under-reports
       * staleness rather than over-reporting it, which is the safe direction for a nudge.
       */
      const since = stageStart.get(lead.id) ?? lead.updatedAt;
      const daysInStage = Math.max(
        0,
        Math.floor((now - since.getTime()) / DAY_MS),
      );
      return {
        id: lead.id,
        fullName: lead.fullName,
        source: lead.source,
        status: lead.status,
        ownerUserId: lead.ownerUserId,
        ownerName: names.get(lead.ownerUserId) ?? null,
        daysInStage,
        /*
         * ⛔ A TERMINAL LEAD IS NEVER «راكد». A converted or excluded lead is not sitting in a
         * stage waiting for somebody — it has finished — so marking it would put the word on
         * every closed row in the office and make it mean nothing. `>=` rather than `>`: her
         * «١٠ أيام» is the threshold AT which the mark appears, which is what the approved
         * mockup's own legend says («10 أيام أو أكثر»).
         */
        stale:
          LEAD_OPEN_STATUSES.includes(lead.status) &&
          daysInStage >= staleAfterDays,
        disqualificationReason: lead.disqualificationReason,
      };
    });

    return {
      items,
      total,
      page: window.page,
      pageSize: window.pageSize,
      stageCounts,
      staleAfterDays,
      canFilterByOwner: canViewAllOwners,
    };
  }

  async getById(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<Lead & { ownerName: string | null }> {
    const lead = await this.leads.findById(id);
    /*
     * 🔴 CORRECTED. This read carried `const canViewAllOwners = true; // For now, allow viewing;
     * will be enhanced in Phase 2` — a hard-coded `true` beside a condition that therefore could
     * never fire, so ANY holder of `lead.list.read` could open ANY officer's lead by id while the
     * LIST hid it from them. The ownership rule the list enforces was enforced nowhere on the
     * detail, which is the shape of defect the directive calls out by name: hiding a row in a
     * list is not authorization.
     *
     * ⟶ It asks the same question the list asks, through the same helper. Folded into the same
     *   NotFoundException as «does not exist», never a 403, so the response cannot be used as an
     *   existence oracle for another officer's lead id.
     */
    if (!lead || (!canReadAllLeadOwners(actor) && !holdsLead(lead, actor))) {
      throw new NotFoundException('Lead not found');
    }
    /*
     * «الموظف المسؤول» BY NAME — owner decision 183 ruling 1, and ⛔ never the id, which is 182
     * ruling 6's own rule. Added for «نقل العميل» (decisions 185/187): the panel that CHANGES the
     * responsible employee has to be able to say who it is now, and a reader cannot be asked to
     * replace a value the screen does not show them.
     *
     * ⚠️ ONE query, on a DETAIL read — the list resolves its page's names in a single
     * `displayNamesForUserIds`, never per row, which is the rule `record-file.service.ts` records.
     */
    return {
      ...lead,
      ownerName: await this.users.displayNameForUserId(lead.ownerUserId),
    };
  }

  /**
   * «سجلّ التنقّلات» — owner decision 166, the side panel's log.
   *
   * ⛔ IT IS THE LEAD'S OWN HISTORY, NOT THE AUDIT TRAIL. Reading the audit trail's workflow
   * history is `workflow-history.read`, held by COMPLIANCE_OFFICER and EXTERNAL_AUDITOR alone —
   * so serving this from there would mean refusing the officer this panel is for, or opening a
   * second path around that permission. See `LeadStageTransition`'s own docblock.
   *
   * The same ownership question as the detail read, by reusing it.
   */
  async history(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<LeadStageHistoryEntry[]> {
    await this.getById(id, actor);
    const entries = await this.leads.historyFor(id);
    const names = await this.users.displayNamesForUserIds([
      ...new Set(entries.map((e) => e.movedByUserId)),
    ]);
    return entries.map((e) => ({
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      at: e.at,
      movedByUserId: e.movedByUserId,
      movedByName: names.get(e.movedByUserId) ?? null,
    }));
  }

  async transition(
    id: string,
    toStatus: LeadStatus,
    actor: Pick<AuthenticatedUser, 'id' | 'covers'>,
  ): Promise<{ id: string; status: string }> {
    const actorUserId = actor.id;
    const lead = await this.leads.findById(id);
    // Only SALES holds `lead.transition`, and each officer owns their own
    // pipeline — never lets one officer move another's lead through its
    // stages, even though nothing in WorkflowTransitionService itself would
    // stop it. Folded into the same NotFoundException as "doesn't exist"
    // (never ForbiddenException) so the response can't be used as an
    // existence oracle for another officer's lead id — same pattern as
    // auth.service.ts's verifyTotpEnrollment().
    if (!lead || !holdsLead(lead, actor)) {
      throw new NotFoundException('Lead not found');
    }

    // CONVERTED_TO_PROSPECT is the one LeadStatus move that must also create
    // the linked Prospect row (backlog Part C #2) — going through this
    // generic transition endpoint would flip the Lead to a terminal status
    // with no Prospect ever created, since WorkflowTransitionService only
    // knows about `status` columns, not about spawning a sibling entity.
    // POST /prospects (ProspectService.convert) is the only legal path to
    // this particular move; it calls WorkflowTransitionService directly.
    if (toStatus === 'CONVERTED_TO_PROSPECT') {
      throw new UnprocessableEntityException(
        refusal(
          'LEAD_QUALIFICATION_HAS_ITS_OWN_FORM',
          'Convert a Lead to a Prospect via POST /prospects (captures the qualification profile), not this generic transition endpoint.',
        ),
      );
    }

    /*
     * 🔴 AND DISQUALIFYING GOES THROUGH `disqualify`, BECAUSE IT NEEDS A REASON.
     *
     * Owner decision 166: «سبب الاستبعاد» comes from a closed list and is REQUIRED. This generic
     * route takes no body beyond the target status, so letting DISQUALIFIED through here is the
     * one way to produce an excluded lead with no reason — the state the schema reserves for
     * leads excluded before the column existed, which this must not add to.
     */
    if (toStatus === 'DISQUALIFIED') {
      throw new UnprocessableEntityException(
        refusal(
          'LEAD_DISQUALIFICATION_NEEDS_A_REASON',
          'Exclude a lead via POST /leads/:id/disqualify, which takes the reason from the closed list; this generic transition endpoint carries none.',
        ),
      );
    }

    return this.move(id, lead.status, toStatus, actorUserId);
  }

  /**
   * «استبعاد» with its reason — owner decision 166.
   *
   * ⚠️ THE STATUS MOVES FIRST AND THE REASON IS WRITTEN SECOND, and the ORDER is load-bearing:
   * the reason belongs on a DISQUALIFIED lead, so writing it first would leave a lead carrying an
   * exclusion reason while still sitting in an open stage if the transition were then refused —
   * a row the list would show as open and the panel would describe as excluded. The write
   * re-asserts the status in its own `where` (the race-safe-invariants rule), so it cannot land
   * on a lead something else has moved on in between.
   */
  async disqualify(
    id: string,
    reason: LeadDisqualificationReason,
    actor: Pick<AuthenticatedUser, 'id' | 'covers'>,
  ): Promise<{ id: string; status: string }> {
    const actorUserId = actor.id;
    const lead = await this.leads.findById(id);
    if (!lead || !holdsLead(lead, actor)) {
      throw new NotFoundException('Lead not found');
    }

    const moved = await this.move(id, lead.status, 'DISQUALIFIED', actorUserId);

    const written = await this.leads.setDisqualificationReason(id, reason);
    if (written !== 1) {
      throw new UnprocessableEntityException(
        refusal(
          'LEAD_EXCLUSION_REASON_NOT_RECORDED',
          'The lead moved on before its exclusion reason could be recorded. Open it again and read its current stage.',
        ),
      );
    }

    await this.audit.record({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Lead',
      entityId: id,
      beforeValue: { disqualificationReason: null },
      afterValue: { disqualificationReason: reason },
    });

    return moved;
  }

  /**
   * Every stage change, through the one legal path, with its history row.
   *
   * ⚠️ THE HISTORY ROW IS A `sideEffect`, which runs AFTER the status change and its audit row
   * have committed and whose failure is logged rather than thrown. That is what the hook is for
   * (`workflow-state-transitions.md` rationale #2) and it is the right trade here: a history row
   * missing for a transition that happened is a gap in a log, where a status change rolled back
   * because a log write failed is a LOST ACT. ⟶ And the degradation is graceful rather than
   * silent corruption: a lead with no history row for its latest move falls back to `updatedAt`,
   * which the transition itself has just moved, and the audit trail still holds the authoritative
   * record of the change.
   */
  private move(
    id: string,
    fromStatus: LeadStatus,
    toStatus: LeadStatus,
    actorUserId: string,
  ): Promise<{ id: string; status: string }> {
    return this.workflow.transition({
      entityType: 'Lead',
      entityId: id,
      toStatus,
      actorUserId,
      // Records the date of actual first contact distinct from createdAt
      // (Lead.firstContactAt defaults to creation time otherwise and would
      // never move) — only meaningful on the one transition that represents
      // first contact; every other move leaves it alone.
      data:
        toStatus === 'CONTACTED' ? { firstContactAt: new Date() } : undefined,
      sideEffect: async () => {
        await this.leads.recordTransition({
          leadId: id,
          fromStatus,
          toStatus,
          movedByUserId: actorUserId,
        });
      },
    });
  }
}
