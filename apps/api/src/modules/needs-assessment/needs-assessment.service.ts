import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  NeedsAssessmentRepository,
  type NeedsAssessmentFilter,
  type NeedsAssessmentWithActs,
  type NeedsAssessmentWithNames,
} from '../../repositories/needs-assessment.repository';
import { RiskProfileRepository } from '../../repositories/risk-profile.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { UserRepository } from '../../repositories/user.repository';
import { CoverageLineNamesRepository } from '../../repositories/coverage-line-names.repository';
import { ApplicationCarryService } from '../office-form/application-carry.service';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import { NeedsAssessmentDecisionDto } from './dto/needs-assessment-decision.dto';
import { canReadAllCustomerFileOwners } from '../../common/rbac-visibility.util';
import {
  deriveRecommendedCoverageLines,
  parseQuestionnaireAnswers,
  kindOfAnswers,
  questionsFor,
  questionsOfItsDay,
  type CustomerKind,
  type NeedsAssessmentQuestion,
} from './needs-assessment.config';
import { questionsOf } from './questionnaire.config';
import {
  NeedsQuestionnaireRepository,
  storedQuestions,
} from '../../repositories/needs-questionnaire.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import type { DocumentLanguage } from '../document-generation/document-html.util';
import { jordanDayOf } from '../../repositories/money-paper';
import { buildNeedsAssessmentHtml } from './needs-assessment-paper';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { CreateNeedsAssessmentDto } from './dto/create-needs-assessment.dto';
import type { UpdateNeedsAssessmentDto } from './dto/update-needs-assessment.dto';
import type { ListNeedsAssessmentsQueryDto } from './dto/list-needs-assessments-query.dto';
import { refusal } from '../../common/domain-refusal-codes';

/**
 * Process 5 — Needs Assessment (backlog Part C #5, Domain A). A structured
 * questionnaire that derives a recommended coverage list, then goes through
 * a review + approval gate before it can feed an Opportunity/RFQ.
 *
 * Status moves ONLY through WorkflowTransitionService (A.6) —
 * ibms-brain/meta/lex/workflow-state-transitions.md. The chain (see
 * workflow-transitions.config.ts):
 *
 *   DRAFT -[submit]-> PENDING_REVIEW
 *     -[review]->  REVIEWED  (stamps reviewedByUserId)
 *     -[approve]-> APPROVED  (stamps approvedByUserId; terminal — linking to
 *                             an Opportunity/RFQ is Process 11+, not built)
 *   PENDING_REVIEW | REVIEWED -[return]-> DRAFT   (clears reviewedByUserId)
 *   PENDING_REVIEW | REVIEWED -[reject]-> REJECTED (terminal)
 *
 * Maker/checker (A.5, ibms-brain/meta/lex/maker-checker-segregation.md): the
 * `needs-assessment.approve` role (Branch/Department Manager) that reviews,
 * approves, or rejects must be a different user than `createdByUserId` (the
 * Sales/Relationship Officer who captured it). `assertDifferentActors()` is
 * the application guard; a DB CHECK on both `reviewedByUserId` and
 * `approvedByUserId` is the backstop.
 *
 * 🔴 CORRECTED 2026-12-06, OWNER DECISION 193 RULING 1. This paragraph used to
 * end: *«The manager who records the review and the one who approves MAY be
 * the same person (no source requires them to differ) — only the capturer is
 * excluded from both.»* That was true when written and the owner's third walk
 * found what it cost: ONE manager could record a review and then approve their
 * own review, leaving a record that reads as two signatures.
 *
 * ⟶ There is a THIRD pair now, `reviewedByUserId / approvedByUserId`, with its
 * own CHECK (`NeedsAssessment_reviewer_approver_maker_checker_distinct`) and
 * its own escape column. ⛔ And it follows the office's duty-segregation MODE
 * rather than refusing outright, exactly as 167/6 does: separated ⟶ a second
 * person; combined ⟶ the same person with a written reason, recorded and shown
 * on the record. The old sentence is kept above because a reader who met it
 * elsewhere needs to know it was answered rather than forgotten.
 *
 * Visibility: the Sales Officer who captured an assessment sees it;
 * Placement/Manager/Executive (`customer-file.all-owners.read`) see the
 * whole book. The manager decision actions are queue-style — any
 * `needs-assessment.approve` holder can act on any assessment, matching the
 * seeded grid's role-level (not instance-level) design, same as the KYC
 * queue.
 */
@Injectable()
export class NeedsAssessmentService {
  private readonly logger = new Logger(NeedsAssessmentService.name);

  constructor(
    private readonly assessments: NeedsAssessmentRepository,
    private readonly riskProfiles: RiskProfileRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
    private readonly dutySegregation: DutySegregationService,
    private readonly carry: ApplicationCarryService,
    private readonly users: UserRepository,
    /** Contents §ج row ٢١ — the recommended cover's Arabic names, which the screen cannot
     *  resolve: `GET /insurance-lines` does not admit `needs-assessment.read`. */
    private readonly coverageLineNames: CoverageLineNamesRepository,
    private readonly questionnaires: NeedsQuestionnaireRepository,
    private readonly pdf: PdfRendererService,
    private readonly organizations: OrganizationRepository,
  ) {}

  private canViewAll(actor: AuthenticatedUser): boolean {
    return canReadAllCustomerFileOwners(actor);
  }

  /** Logged, not thrown — the real write already committed; an audit hiccup
   * must not turn a successful operation into a reported failure (same
   * philosophy as CustomerService/ProspectService and the workflow engine's
   * own sideEffect catch). */
  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `NeedsAssessment ${input.entityId}: audit record (${input.action}) failed after the operation already committed`,
        err as Error,
      );
    }
  }

  /** find-or-404 with the creator/visibility gate applied. */
  private async findVisible(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<NeedsAssessmentWithNames> {
    const assessment = await this.assessments.findById(id);
    if (
      !assessment ||
      (!this.canViewAll(actor) && assessment.createdByUserId !== actor.id)
    ) {
      throw new NotFoundException('NeedsAssessment not found');
    }
    return this.withName(assessment);
  }

  /** Re-read after a transition — WorkflowTransitionService.transition()
   * returns only the narrow `{ id, status }` shape (same pattern as
   * KycService.mustFind()). */
  /**
   * WHO REVIEWED AND WHO APPROVED, BY NAME — decision 48, through
   * `UserRepository.displayNamesForUserIds`, which is the ONE place that answers
   * *who did this*: `Employee.fullName` is the real identity and `User.fullName` is
   * free text and only the fallback.
   *
   * ONE QUERY PER PAGE. `withNames` takes ROWS so the list path resolves every
   * reviewer and approver in a single read; per-row resolution would be two queries
   * per row on a register.
   *
   * A MISSING KEY REPORTS NO NAME, NEVER THE UUID. That is the whole point: the
   * screen rendered `assessment.reviewedByUserId ?? '—'`, so an unnamed reviewer was
   * a uuid under «راجعه» — and `rendered-identifiers.py` could not see it, because
   * its ternary exclusion treated `??` as a ternary.
   */
  private async withNames(
    rows: readonly NeedsAssessmentWithActs[],
  ): Promise<NeedsAssessmentWithNames[]> {
    const names = await this.users.displayNamesForUserIds(
      rows.flatMap((r) => [r.reviewedByUserId, r.approvedByUserId]),
    );
    /*
     * Contents §ج row ٢١ — the recommended cover in Arabic, resolved HERE because this is the one
     * place that builds the wire shape, and ONE QUERY for every row on the page: the same rule
     * the reviewer/approver names above follow. A per-row lookup would be one query per
     * assessment on a register.
     *
     * ⛔ The screen cannot resolve these itself — `GET /insurance-lines` is gated on five
     * permissions and `needs-assessment.read` is not one of them (measured, message 45 §2).
     */
    const coverageNamesAr = await this.coverageLineNames.namesArFor(
      rows.flatMap((r) => r.recommendedCoverageLines),
    );
    return rows.map((r) => {
      /*
       * §W4 — the customer is FLATTENED here and the join is stripped.
       *
       * `NeedsAssessment` reaches a customer only through `RiskProfile`, so the repository
       * joins it; leaving that join on the wire would be the raw-join-as-payload shape that
       * left the RFQ's insurer column blank. ⟶ Two flat fields out, nothing else.
       *
       * ⚠️ `customerId` was ALREADY DECLARED by the web's own type and was only ever sent by
       * the DETAIL route — `get()` resolves it by hand and `list()` did not — so every list
       * item carried `undefined` behind a type promising a string. It is sent on both now.
       */
      const { riskProfile, ...rest } = r;
      return {
        ...rest,
        // What it was asked is read beside it, by the questionnaire's own route.
        questionnaireVersion: undefined,
        customerId: riskProfile?.customerId ?? null,
        customer: riskProfile?.customer ?? null,
        reviewedByName: r.reviewedByUserId
          ? (names.get(r.reviewedByUserId) ?? null)
          : null,
        approvedByName: r.approvedByUserId
          ? (names.get(r.approvedByUserId) ?? null)
          : null,
        /* Narrowed to THIS row's lines, so a caller cannot read a name for a line the row does
         * not recommend. A line with no known Arabic name is absent, never an empty string. */
        recommendedCoverageLineNamesAr: Object.fromEntries(
          r.recommendedCoverageLines
            .filter((line) => coverageNamesAr[line])
            .map((line) => [line, coverageNamesAr[line]]),
        ),
      };
    });
  }

  /** The single-row form. Named rather than inlined so no call site spells the
   *  `[0]` and the one-element array in nine places. */
  private async withName(
    row: NeedsAssessmentWithActs,
  ): Promise<NeedsAssessmentWithNames> {
    return (await this.withNames([row]))[0];
  }

  private async mustFind(id: string): Promise<NeedsAssessmentWithActs> {
    const assessment = await this.assessments.findById(id);
    if (!assessment) {
      throw new NotFoundException(`NeedsAssessment ${id} not found`);
    }
    return assessment;
  }

  /** A Needs Assessment inherits its visibility from its Risk Profile's
   * Customer. NotFoundException for a missing Risk Profile, a missing
   * Customer, or one the caller can't see — no existence oracle. */
  private async assertRiskProfileVisible(
    riskProfileId: string,
    actor: AuthenticatedUser,
  ): Promise<CustomerKind> {
    const riskProfile = await this.riskProfiles.findById(riskProfileId);
    if (!riskProfile) {
      throw new NotFoundException('RiskProfile not found');
    }
    const customer = await this.customers.findById(riskProfile.customerId);
    if (
      !customer ||
      (!this.canViewAll(actor) && customer.ownerUserId !== actor.id)
    ) {
      throw new NotFoundException('RiskProfile not found');
    }
    return customer.customerType === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'CORPORATE';
  }

  /**
   * The questionnaire for one risk profile's customer — walk finding L15.
   *
   * 🔴 THE KIND IS RESOLVED HERE AND NOT SENT BY THE SCREEN. A `?customerType=` the web
   * chooses is a value the web can get wrong, and getting it wrong means an individual is read a
   * commercial survey — which is the defect this row is about. The risk profile names its
   * customer and the customer row names its kind, so the api answers from the record.
   *
   * ⚠️ AN UNRESOLVABLE PROFILE FALLS BACK TO THE CORPORATE SET rather than refusing: this read
   * is the intake form's first call, and a form that cannot open at all because a profile lookup
   * missed is worse than the behaviour every caller had before this row.
   */
  async questionsForRiskProfile(riskProfileId: string | undefined): Promise<{
    questions: readonly NeedsAssessmentQuestion[];
    versionId: string | null;
  }> {
    const kind = riskProfileId ? await this.kindOf(riskProfileId) : null;
    if (kind === null)
      return { questions: questionsFor('CORPORATE'), versionId: null };
    const version = await this.questionnaires.current(kind);
    return {
      questions: questionsOf(kind, storedQuestions(version)),
      versionId: version.id,
    };
  }

  private async kindOf(riskProfileId: string): Promise<CustomerKind | null> {
    const profile = await this.riskProfiles.findById(riskProfileId);
    if (!profile) return null;
    const customer = await this.customers.findById(profile.customerId);
    return customer?.customerType === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'CORPORATE';
  }

  /**
   * Decision 245 part 1 item 4 — what the customer's last application already answered of these
   * questions. Offered on the intake form and saved only with it; nothing about health is among them.
   */
  async fromApplication(
    riskProfileId: string,
    questions: readonly NeedsAssessmentQuestion[],
    actor: AuthenticatedUser,
  ) {
    const profile = await this.riskProfiles.findById(riskProfileId);
    const customer =
      profile && (await this.customers.findById(profile.customerId));
    if (
      !customer ||
      (!this.canViewAll(actor) && customer.ownerUserId !== actor.id)
    )
      return null;
    const held = await this.carry.forNeedsAssessment(customer.id, actor.id);
    if (held === null) return null;
    const asked = new Set(questions.map((q) => q.id));
    const answers = Object.fromEntries(
      Object.entries(held.answers).filter(([id]) => asked.has(id)),
    );
    return Object.keys(answers).length === 0 ? null : { ...held, answers };
  }

  /**
   * The questions ONE assessment is read with: those of the version it was asked, whatever the office wrote
   * since (owner decision 252 item 1). An older one names no version. While it is a draft its questions are its
   * customer's own set of that day, because that is what saving it is checked against; afterwards they are the
   * set it answered.
   */
  async questionsForAssessment(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<readonly NeedsAssessmentQuestion[]> {
    const assessment = await this.findVisible(id, actor);
    return this.askedOf(assessment);
  }

  private async askedOf(
    assessment: Pick<
      NeedsAssessmentWithActs,
      'questionnaireAnswers' | 'riskProfileId' | 'status'
    > & { questionnaireVersionId: string | null },
  ): Promise<readonly NeedsAssessmentQuestion[]> {
    const version = assessment.questionnaireVersionId
      ? await this.questionnaires.findById(assessment.questionnaireVersionId)
      : null;
    if (version)
      return questionsOf(version.customerKind, storedQuestions(version));
    const answered = kindOfAnswers(assessment.questionnaireAnswers);
    return questionsOfItsDay(
      (assessment.status === 'DRAFT' ? null : answered) ??
        (await this.kindOf(assessment.riskProfileId)) ??
        'CORPORATE',
    );
  }

  async create(
    dto: CreateNeedsAssessmentDto,
    actor: AuthenticatedUser,
  ): Promise<NeedsAssessmentWithNames> {
    const kind = await this.assertRiskProfileVisible(dto.riskProfileId, actor);

    const sent = dto.questionnaireVersionId
      ? await this.questionnaires.findById(dto.questionnaireVersionId)
      : null;
    const version =
      sent?.customerKind === kind
        ? sent
        : await this.questionnaires.current(kind);
    const answers = parseQuestionnaireAnswers(
      dto.questionnaireAnswers,
      questionsOf(kind, storedQuestions(version)),
    );
    const recommendedCoverageLines = deriveRecommendedCoverageLines(answers);

    const assessment = await this.assessments.create({
      riskProfileId: dto.riskProfileId,
      questionnaireVersionId: version.id,
      questionnaireAnswers: answers,
      recommendedCoverageLines,
      createdByUserId: actor.id,
    });

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'NeedsAssessment',
      entityId: assessment.id,
      afterValue: {
        riskProfileId: assessment.riskProfileId,
        status: assessment.status,
        recommendedCoverageLines,
      },
    });

    return this.withName(assessment);
  }

  async update(
    id: string,
    dto: UpdateNeedsAssessmentDto,
    actor: AuthenticatedUser,
  ): Promise<NeedsAssessmentWithNames> {
    const assessment = await this.findVisible(id, actor);
    // Only the capturer edits their own draft — a cross-owner viewer
    // (Placement/Manager/Exec) can read it but not rewrite the questionnaire.
    if (assessment.createdByUserId !== actor.id) {
      throw new NotFoundException('NeedsAssessment not found');
    }
    if (assessment.status !== 'DRAFT') {
      throw new UnprocessableEntityException(
        refusal(
          'ASSESSMENT_EDIT_NEEDS_DRAFT',
          `NeedsAssessment ${id}: the questionnaire can only be edited while in DRAFT (this one is ${assessment.status}).`,
        ),
      );
    }

    await this.assertRiskProfileVisible(assessment.riskProfileId, actor);
    const answers = parseQuestionnaireAnswers(
      dto.questionnaireAnswers,
      await this.askedOf(assessment),
    );
    const recommendedCoverageLines = deriveRecommendedCoverageLines(answers);
    const updated = await this.assessments.updateQuestionnaire(id, {
      questionnaireAnswers: answers,
      recommendedCoverageLines,
    });

    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'NeedsAssessment',
      entityId: id,
      afterValue: { recommendedCoverageLines },
    });

    return this.withName(updated);
  }

  /** DRAFT -> PENDING_REVIEW. Owner-only (needs-assessment.create). */
  async submit(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<NeedsAssessmentWithNames> {
    const assessment = await this.findVisible(id, actor);
    if (assessment.createdByUserId !== actor.id) {
      throw new NotFoundException('NeedsAssessment not found');
    }
    await this.workflow.transition({
      entityType: 'NeedsAssessment',
      entityId: id,
      toStatus: 'PENDING_REVIEW',
      actorUserId: actor.id,
    });
    return this.withName(await this.mustFind(id));
  }

  /** PENDING_REVIEW -> REVIEWED, stamping reviewedByUserId. Manager-only
   * (needs-assessment.approve), maker/checker-gated against the capturer. */
  async review(
    id: string,
    dto: CombinedDutyDeclarationDto | undefined,
    actor: AuthenticatedUser,
  ): Promise<NeedsAssessmentWithNames> {
    const assessment = await this.mustFind(id);
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'NeedsAssessment_reviewer_maker_checker_distinct',
      makerId: assessment.createdByUserId,
      checkerId: actor.id,
      entityId: id,
      context: 'NeedsAssessment.review',
      actorUserId: actor.id,
      reason: dto?.combinedDutyReason,
    });
    await this.workflow.transition({
      entityType: 'NeedsAssessment',
      entityId: id,
      toStatus: 'REVIEWED',
      actorUserId: actor.id,
      // Part 4 — null on every ordinary two-person act, so `data` is byte-identical to what it was
      // before this existed. When an office has declared COMBINED mode and one person is doing both
      // halves, this carries the declared act's id in the SAME statement as the status flip, which is
      // the write the CHECK constraint is evaluated against.
      data: {
        reviewedByUserId: actor.id,
        reviewerCombinedDutyActId: combinedDutyActId,
      },
    });
    return this.withName(await this.mustFind(id));
  }

  /** REVIEWED -> APPROVED, stamping approvedByUserId. Manager-only
   * (needs-assessment.approve), maker/checker-gated against the capturer.
   * APPROVED is terminal — linking to an Opportunity/RFQ is Process 11+. */
  async approve(
    id: string,
    dto: CombinedDutyDeclarationDto | undefined,
    actor: AuthenticatedUser,
  ): Promise<NeedsAssessmentWithNames> {
    const assessment = await this.mustFind(id);
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'NeedsAssessment_approver_maker_checker_distinct',
      makerId: assessment.createdByUserId,
      checkerId: actor.id,
      entityId: id,
      context: 'NeedsAssessment.approve',
      actorUserId: actor.id,
      reason: dto?.combinedDutyReason,
    });
    /*
     * 🔴 OWNER DECISION 193 RULING 1 — AND THE SECOND PAIR, WHICH IS THE ONE THIS METHOD'S OWN
     * HEADER USED TO SAY DID NOT EXIST.
     *
     * The capturer/approver pair above has been checked since Domain A #5. The REVIEWER and the
     * APPROVER are both the manager's act and nothing separated them, so one manager could record
     * a review and then approve their own review — two stamps, one person, and a record that
     * reads as two signatures.
     *
     * ⚠️ RESOLVED SEPARATELY rather than folded into the call above, and the reason is the escape
     * column: each pair's declared act is the evidence for THAT pair, so one call resolving two
     * constraints would write one act and let it answer for both. ⛔ And the order matters only
     * in that the capturer pair is read first, which keeps the refusal a reader meets the same
     * one they met before this landed when both are violated.
     *
     * ⚠️ AND THE NULL CASE IS WRITTEN OUT RATHER THAN WIDENING `makerId` TO `string | null`.
     * `reviewedByUserId` is nullable, and `resolve`'s `makerId` is a `string` for every one of
     * its seventeen other callers — loosening the shared type to spare one `if` would let a
     * caller pass a maker it has not read yet and get a silent `null` back, which is the shape
     * of a check that stops checking. An assessment with no recorded reviewer has no second half
     * to be the same person as, and the CHECK's own second disjunct says the same thing.
     */
    const reviewerApproverCombinedDutyActId =
      // ⚠️ NULLISH, NOT `=== null`. This repository has paid for that distinction four times —
      // an omitted field arrives as `undefined`, a cleared column as `null`, and a strict
      // comparison against one of the two passes the guard and reads `.id` off nothing. Here it
      // would have sent `makerId: undefined` into `resolve`, where `checkerId !== makerId` is
      // true and the answer is a silent `null`: the check stops checking and nothing says so.
      assessment.reviewedByUserId == null
        ? null
        : await this.dutySegregation.resolve({
            constraint:
              'NeedsAssessment_reviewer_approver_maker_checker_distinct',
            makerId: assessment.reviewedByUserId,
            checkerId: actor.id,
            entityId: id,
            context: 'NeedsAssessment.approve',
            actorUserId: actor.id,
            reason: dto?.combinedDutyReason,
          });
    await this.workflow.transition({
      entityType: 'NeedsAssessment',
      entityId: id,
      toStatus: 'APPROVED',
      actorUserId: actor.id,
      // Part 4 — null on every ordinary two-person act, so `data` is byte-identical to what it was
      // before this existed. When an office has declared COMBINED mode and one person is doing both
      // halves, this carries the declared act's id in the SAME statement as the status flip, which is
      // the write the CHECK constraint is evaluated against.
      data: {
        approvedByUserId: actor.id,
        approverCombinedDutyActId: combinedDutyActId,
        reviewerApproverCombinedDutyActId,
      },
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'APPROVE',
      entityType: 'NeedsAssessment',
      entityId: id,
      afterValue: { approvedByUserId: actor.id },
    });
    return this.withName(await this.mustFind(id));
  }

  /** PENDING_REVIEW | REVIEWED -> DRAFT — sent back to the capturer for
   * changes. Clears reviewedByUserId (any prior review is stale once the
   * questionnaire can change again). A reason is required. */
  async returnToDraft(
    id: string,
    reason: string | undefined,
    actor: AuthenticatedUser,
  ): Promise<NeedsAssessmentWithNames> {
    await this.mustFind(id);
    if (!reason?.trim()) {
      throw new BadRequestException(
        refusal(
          'ASSESSMENT_RETURN_NEEDS_A_REASON',
          'Returning a Needs Assessment for changes requires a stated reason.',
        ),
      );
    }
    await this.workflow.transition({
      entityType: 'NeedsAssessment',
      entityId: id,
      toStatus: 'DRAFT',
      actorUserId: actor.id,
      data: { reviewedByUserId: null },
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'NeedsAssessment',
      entityId: id,
      afterValue: { returnedToDraft: true, reason },
    });
    return this.withName(await this.mustFind(id));
  }

  /** PENDING_REVIEW | REVIEWED -> REJECTED (terminal). A reason is required.
   * Maker/checker-gated against the capturer. */
  async reject(
    id: string,
    dto: NeedsAssessmentDecisionDto,
    actor: AuthenticatedUser,
  ): Promise<NeedsAssessmentWithNames> {
    const reason = dto.reason;
    const assessment = await this.mustFind(id);
    // A THIRD APPLICATION-ONLY PAIR, found while wiring Part 4 and not in the two the plan recorded.
    //
    // Rejecting writes no `approvedByUserId` — the transition below sets the status and nothing else — so
    // `NeedsAssessment_approver_maker_checker_distinct` cannot fire on this path at all: its first disjunct
    // (`approvedByUserId IS NULL`) is satisfied. The rule "the rejecter is not the capturer" is enforced
    // here and nowhere else.
    //
    // It still goes through the engine, and the returned id is deliberately DISCARDED. In a SEGREGATED
    // office the behaviour and message are unchanged; in a COMBINED one the act is recorded and appears in
    // the self-approval report, and there is no column to carry it because the database is not enforcing
    // this pair. Leaving it strict instead would dead-end a one-person office on rejection — she could
    // neither approve nor reject an assessment she captured, which is the trap Part 4 exists to remove.
    await this.dutySegregation.resolve({
      constraint: 'NeedsAssessment_approver_maker_checker_distinct',
      makerId: assessment.createdByUserId,
      checkerId: actor.id,
      entityId: id,
      context: 'NeedsAssessment.reject',
      actorUserId: actor.id,
      reason: dto.combinedDutyReason,
    });
    if (!reason?.trim()) {
      throw new BadRequestException(
        refusal(
          'ASSESSMENT_REJECTION_NEEDS_A_REASON',
          'Rejecting a Needs Assessment requires a stated reason.',
        ),
      );
    }
    await this.workflow.transition({
      entityType: 'NeedsAssessment',
      entityId: id,
      toStatus: 'REJECTED',
      actorUserId: actor.id,
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'REJECT',
      entityType: 'NeedsAssessment',
      entityId: id,
      afterValue: { reason },
    });
    return this.withName(await this.mustFind(id));
  }

  /** The assessment as the office files it or hands it over, in the words it was asked in. */
  async paper(
    id: string,
    language: DocumentLanguage,
    actor: AuthenticatedUser,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const assessment = await this.findVisible(id, actor);
    const [questions, office, names] = await Promise.all([
      this.askedOf(assessment),
      this.organizations.findById(actor.organizationId),
      this.users.displayNamesForUserIds([assessment.createdByUserId]),
    ]);
    const html = buildNeedsAssessmentHtml(
      {
        officeName: {
          ar: office?.legalNameAr?.trim() || (office?.legalName ?? ''),
          en: office?.legalName ?? '',
        },
        customerName: assessment.customer?.legalName ?? '',
        askedOn: jordanDayOf(assessment.createdAt),
        preparedBy: names.get(assessment.createdByUserId) ?? null,
        questions,
        answers: assessment.questionnaireAnswers as Record<string, unknown>,
        cover: assessment.recommendedCoverageLines.map((line) => ({
          ar: assessment.recommendedCoverageLineNamesAr[line] ?? line,
          en: line,
        })),
      },
      language,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'NeedsAssessment',
      entityId: id,
      afterValue: { language },
    });
    return {
      buffer: await this.pdf.renderHtmlToPdf(html, 'NEEDS_ASSESSMENT'),
      fileName: `needs-assessment-${jordanDayOf(assessment.createdAt).toISOString().slice(0, 10)}.pdf`,
    };
  }

  async list(
    query: ListNeedsAssessmentsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<NeedsAssessmentWithNames[]> {
    const filter: NeedsAssessmentFilter = {
      riskProfileId: query.riskProfileId,
      status: query.status,
      createdByUserId: this.canViewAll(actor) ? undefined : actor.id,
    };
    return this.withNames(await this.assessments.findMany(filter));
  }

  /**
   * `customerId` is resolved off the parent Risk Profile for the web detail page's
   * consent-capture control (Part D §5.1 touchpoint #3) — `NeedsAssessment` itself has no
   * direct customerId, only via `RiskProfile.customerId`.
   *
   * ⚠️ THE SECOND READ IS GONE, and that is the §W4 change. This method used to fetch the risk
   * profile again to graft `customerId` on, which is why the DETAIL had one and the LIST did
   * not — every list item carried `undefined` behind a web type promising a string. The join
   * is in the repository's include now, so both routes answer from one read and cannot
   * disagree.
   */
  async get(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<NeedsAssessmentWithNames> {
    return this.findVisible(id, actor);
  }
}
