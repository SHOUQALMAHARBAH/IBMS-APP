import { workScope } from '../../common/work-cover';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  InsuranceProgram,
  NeedsAssessment,
  NeedsAssessmentStatus,
} from '@ibms/db';
import {
  InsuranceProgramRepository,
  type InsuranceProgramForList,
  type InsuranceProgramLineInput,
  type InsuranceProgramWithLines,
} from '../../repositories/insurance-program.repository';
import { pageWindow, wholeSet, type Paginated } from '../../common/pagination';
import { NeedsAssessmentRepository } from '../../repositories/needs-assessment.repository';
import { RiskProfileRepository } from '../../repositories/risk-profile.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import {
  canReadAllCustomerFileOwners,
  isHeldBy,
} from '../../common/rbac-visibility.util';
import { quantizeMoney } from '../../common/money.util';
import {
  deriveSumInsured,
  type SumInsuredSummary,
} from '../risk-profile/risk-profile.config';
import {
  assembleProgramLines,
  type AssembledProgramLine,
} from './insurance-program.config';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { ListInsuranceProgramsQueryDto } from './dto/list-insurance-programs-query.dto';
import type { AssembleInsuranceProgramDto } from './dto/assemble-insurance-program.dto';
import { assertWithinRoleScope } from '../../common/role-scope';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { refusal } from '../../common/domain-refusal-codes';

/** The derivation inputs echoed back on `GET /insurance-programs/:id` so the
 * Placement Officer can see *why* each line's Sum Insured basis is what it
 * is — and what a re-assembly would produce from the current survey. */
export interface InsuranceProgramContext {
  needsAssessmentId: string | null;
  needsAssessmentStatus: NeedsAssessmentStatus | null;
  /** The source coverage list the lines were assembled from. */
  recommendedCoverageLines: string[];
  riskProfileId: string;
  customerId: string | null;
  /** 🔴 OWNER DECISION 163 RULING 1 — «برنامج التأمين — {اسم البرنامج} — {اسم العميل}». The
   *  name travels with the record, so the screen writes its own title without a second read and
   *  cannot be refused a name for a record it is already showing. Null only where `customerId`
   *  is (no risk profile on the row). ⚠️ `legalName`, not a bilingual pair — see the opportunity
   *  repository's note: customer and office names are an unruled empty cell. */
  customerLegalName: string | null;
  siteLabel: string | null;
  /** The Risk Profile's currently-derived Sum Insured — a re-assembly would
   * seed the Property / BI lines from these figures. */
  sumInsured: SumInsuredSummary;
  /** False when the asset survey has no rows — Property / BI lines then
   * carry a `null` basis (see insurance-program.config.ts). */
  surveyComplete: boolean;
}

/**
 * ⚠️ `lines` IS NARROWED RATHER THAN INHERITED, and that is the point of overriding it.
 *
 * The repository now joins each line to the managed catalogue and to the office's own line, so
 * `InsuranceProgramWithLines` carries two relation objects per line. Spreading the row would put
 * those on the wire — the raw-join-as-payload shape that left the RFQ's insurer column blank for
 * months, because a web type then describes something the API does not promise.
 *
 * ⟶ So each line is mapped to ONE resolved field, `insuranceLineAr`, and the joins stay here.
 */
export type InsuranceProgramViewLine = Omit<
  InsuranceProgramWithLines['lines'][number],
  'insuranceLine_managed' | 'officeInsuranceLine'
> & { insuranceLineAr: string | null };

export interface InsuranceProgramView extends Omit<
  InsuranceProgramWithLines,
  'lines'
> {
  lines: InsuranceProgramViewLine[];
  context: InsuranceProgramContext;
}

/**
 * Process 7 — Product Recommendation / Program Design (backlog Part C #7,
 * Domain A). Assembles a multi-line `InsuranceProgram` from the
 * risk-assessment results: an APPROVED `NeedsAssessment` (Process 5) supplies
 * the coverage-line set, and its parent `RiskProfile`'s asset survey
 * (Process 6, `deriveSumInsured`) supplies the per-line Sum Insured basis.
 * The mapping is pure and deterministic — see insurance-program.config.ts.
 *
 * Status moves ONLY through WorkflowTransitionService (A.6,
 * ibms-brain/meta/lex/workflow-state-transitions.md). The chain (see
 * workflow-transitions.config.ts):
 *
 *   DRAFT -[finalize]-> FINALIZED   (locked to feed an Opportunity/RFQ —
 *                                    Process 11+, not built)
 *   FINALIZED -[reopen]-> DRAFT     (a finalized program with an error is
 *                                    not a dead end)
 *   {DRAFT | FINALIZED} -> SUPERSEDED  (modeled for a re-assembled
 *     replacement — e.g. a mid-cycle risk change per policy-lifecycle.md —
 *     but no endpoint triggers it in this backlog item yet)
 *
 * There is no maker/checker gate on a program: assembly is a single-actor
 * Placement/Technical Officer task (`program.assemble`, PLACEMENT only), and
 * the coverage set it is built from was already maker/checker-approved at the
 * Needs Assessment stage (A.5).
 *
 * Visibility: a program inherits its Risk Profile's Customer's visibility —
 * the Sales/Relationship Officer who owns that Customer sees it;
 * Placement/Manager/Executive (`customer-file.all-owners.read`) work the
 * whole book. Same pattern as RiskProfileService / NeedsAssessmentService.
 */
@Injectable()
export class InsuranceProgramService {
  private readonly logger = new Logger(InsuranceProgramService.name);

  constructor(
    private readonly programs: InsuranceProgramRepository,
    private readonly assessments: NeedsAssessmentRepository,
    private readonly riskProfiles: RiskProfileRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
    private readonly lines: InsuranceLineRepository,
  ) {}

  private canReachAnyCustomer(actor: AuthenticatedUser): boolean {
    return canReadAllCustomerFileOwners(actor);
  }

  /** Logged, not thrown — the real write already committed; an audit hiccup
   * must not turn a successful operation into a reported failure (same
   * philosophy as RiskProfileService / NeedsAssessmentService and the
   * workflow engine's own sideEffect catch). */
  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `InsuranceProgram ${input.entityId}: audit record (${input.action}) failed after the operation already committed`,
        err as Error,
      );
    }
  }

  /** Resolves the Customer behind a Risk Profile and enforces the caller's
   * visibility on it. NotFoundException either way (missing customer, or one
   * the caller can't see) so the response can't be used as an existence
   * oracle — same pattern as RiskProfileService.assertCustomerVisible(). */
  private async assertCustomerVisible(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const customer = await this.customers.findById(customerId);
    if (
      !customer ||
      (!this.canReachAnyCustomer(actor) && !isHeldBy(customer, actor))
    ) {
      throw new NotFoundException('Customer not found');
    }
  }

  private async assertRiskProfileVisible(
    riskProfileId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const riskProfile = await this.riskProfiles.findById(riskProfileId);
    if (!riskProfile) {
      throw new NotFoundException('RiskProfile not found');
    }
    try {
      await this.assertCustomerVisible(riskProfile.customerId, actor);
    } catch {
      throw new NotFoundException('RiskProfile not found');
    }
  }

  /** find-or-404 a program with the Risk Profile / Customer visibility gate
   * applied; the failure modes collapse into one NotFoundException. */
  private async findVisibleProgram(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<InsuranceProgramWithLines> {
    const program = await this.programs.findById(id);
    if (!program) {
      throw new NotFoundException('InsuranceProgram not found');
    }
    try {
      await this.assertRiskProfileVisible(program.riskProfileId, actor);
    } catch {
      throw new NotFoundException('InsuranceProgram not found');
    }
    return program;
  }

  private async loadSummary(riskProfileId: string): Promise<SumInsuredSummary> {
    const assets =
      await this.riskProfiles.findAssetsByRiskProfileId(riskProfileId);
    return deriveSumInsured(
      assets.map((a) => ({
        assetType: a.assetType,
        declaredValue: a.declaredValue,
        annualGrossProfit: a.annualGrossProfit,
        indemnityPeriodMonths: a.indemnityPeriodMonths,
        fleetVehicleCount: a.fleetVehicleCount,
      })),
    );
  }

  /**
   * Turns assembled lines into rows, resolving each coverage mapping's catalogue CODE into the
   * line id the FK needs.
   *
   * Async now, and that is the whole change: the code is what `insurance-program.config.ts` can
   * state, and the id differs between databases because each seeds its own rows — so a lookup is
   * unavoidable. ONE `listStandard()` call for the whole programme (32 rows), not one per line.
   *
   * A line whose code resolves to nothing lands with a NULL FK and its string, and says so in the
   * log rather than silently. That is reachable two ways: an unmapped coverage string (see
   * `AssembledProgramLine.lineCode`), or a code in the config that the catalogue does not have —
   * which `insurance-program.config.spec.ts` now makes a failing test, so it should never reach
   * here.
   */
  private async toLineInputs(
    lines: readonly AssembledProgramLine[],
  ): Promise<InsuranceProgramLineInput[]> {
    const catalogue = await this.lines.listStandard();
    const idByCode = new Map(catalogue.map((l) => [l.code, l.id]));

    return lines.map((line) => {
      const insuranceLineId =
        line.lineCode === null ? null : (idByCode.get(line.lineCode) ?? null);
      if (line.lineCode !== null && insuranceLineId === null) {
        this.logger.warn(
          `Coverage line "${line.insuranceLine}" maps to catalogue code ${line.lineCode}, which is not in the seeded catalogue — the programme line is being written with no managed-line reference. Fix COVERAGE_LINE_MAPPINGS or seed the line.`,
        );
      }
      return {
        insuranceLine: line.insuranceLine,
        insuranceLineId,
        // Already a fils-precision string off deriveSumInsured — quantize again
        // at the persistence boundary per money-decimal-jod.md rather than
        // trusting the upstream format.
        sumInsuredBasis:
          line.sumInsuredBasis == null
            ? null
            : quantizeMoney(line.sumInsuredBasis),
      };
    });
  }

  private async buildContext(
    program: InsuranceProgramWithLines,
  ): Promise<InsuranceProgramContext> {
    const [assessment, summary, riskProfile] = await Promise.all([
      program.needsAssessmentId
        ? this.assessments.findById(program.needsAssessmentId)
        : Promise.resolve<NeedsAssessment | null>(null),
      this.loadSummary(program.riskProfileId),
      this.riskProfiles.findById(program.riskProfileId),
    ]);
    // Decision 163 ruling 1 — the title's customer name. Sequential rather than inside the
    // `Promise.all` above because it depends on that read's answer; `this.customers` is already
    // injected and this runs once per record, not once per row of a list.
    const customer = riskProfile
      ? await this.customers.findById(riskProfile.customerId)
      : null;
    return {
      needsAssessmentId: program.needsAssessmentId,
      needsAssessmentStatus: assessment?.status ?? null,
      recommendedCoverageLines: assessment?.recommendedCoverageLines ?? [],
      riskProfileId: program.riskProfileId,
      customerId: riskProfile?.customerId ?? null,
      customerLegalName: customer?.legalName ?? null,
      siteLabel: riskProfile?.siteLabel ?? null,
      sumInsured: summary,
      surveyComplete: summary.assetCount > 0,
    };
  }

  private async toView(
    program: InsuranceProgramWithLines,
  ): Promise<InsuranceProgramView> {
    const context = await this.buildContext(program);
    return {
      ...program,
      lines: program.lines.map((line) => {
        const { insuranceLine_managed, officeInsuranceLine, ...rest } = line;
        // See `rfqForWire` — eslint has no `varsIgnorePattern` here, so the two joins are
        // named and discarded rather than prefixed.
        void insuranceLine_managed;
        void officeInsuranceLine;
        return { ...rest, insuranceLineAr: insuranceLineNameAr(line) };
      }),
      context,
    };
  }

  /** Re-reads a program after a lines rewrite / transition. */
  private async mustFind(id: string): Promise<InsuranceProgramWithLines> {
    const program = await this.programs.findById(id);
    if (!program) {
      throw new NotFoundException(`InsuranceProgram ${id} not found`);
    }
    return program;
  }

  private assertApproved(assessment: NeedsAssessment): void {
    const status: NeedsAssessmentStatus = assessment.status;
    if (status !== 'APPROVED') {
      throw new UnprocessableEntityException(
        refusal(
          'PROGRAM_NEEDS_AN_APPROVED_ASSESSMENT',
          `NeedsAssessment ${assessment.id} is ${status}; a program can only be assembled from an APPROVED needs assessment.`,
        ),
      );
    }
    if (assessment.recommendedCoverageLines.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'ASSESSMENT_RECOMMENDS_NO_LINES',
          `NeedsAssessment ${assessment.id} recommends no coverage lines — there is nothing to assemble.`,
        ),
      );
    }
  }

  /** Inserts the program row, translating the partial-UNIQUE-index violation
   * (a concurrent assemble() for the same Risk Profile lost the race — see
   * migration 20260827180000) into the same 409 the pre-check raises. */
  private async insertProgramRow(
    riskProfileId: string,
    needsAssessmentId: string,
    assembledByUserId: string,
  ): Promise<InsuranceProgram> {
    try {
      return await this.programs.create({
        riskProfileId,
        needsAssessmentId,
        assembledByUserId,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `RiskProfile ${riskProfileId} already has a live program — re-assemble or reopen it instead of creating another.`,
        );
      }
      throw err;
    }
  }

  /**
   * MODULE 0 ITEM (h) — the role scope, on every line this programme would carry.
   *
   * A programme line is the first point at which business is attached to an insurance line, so it
   * is the first place a scoped role can be outside its scope.
   *
   * Here and NOT inside `toLineInputs`, which is where the first version put it: that method takes
   * the lines alone, has no actor, and maps them SYNCHRONOUSLY — three reasons the check could not
   * live there, and `tsc` named all three. Resolving the ids is a different job from deciding who
   * may write them, and keeping them apart is what let this become one loop with one message.
   *
   * Every line is checked, not the first: a programme refused on its third line must say so, and
   * stopping at the first in-scope line would pass a mixed programme a scoped officer may not write.
   */
  private async assertLinesWithinScope(
    inputs: readonly InsuranceProgramLineInput[],
    actor: AuthenticatedUser,
  ): Promise<void> {
    for (const input of inputs) {
      const lineId = input.insuranceLineId ?? null;
      // A line whose code resolved to nothing carries a NULL FK and its string (see
      // `toLineInputs`). There is no catalogue row to be outside the scope of, so it is not
      // refused — the warning that line already logs is the right response to an unmapped line.
      if (lineId === null) continue;
      const category = await this.lines.findCategory(lineId, null);
      if (!category) continue;
      assertWithinRoleScope(
        actor,
        { category, lineId },
        'design a programme line',
      );
    }
  }

  async assemble(
    dto: AssembleInsuranceProgramDto,
    actor: AuthenticatedUser,
  ): Promise<InsuranceProgramView> {
    const assessment = await this.assessments.findById(dto.needsAssessmentId);
    if (!assessment) {
      throw new NotFoundException('NeedsAssessment not found');
    }
    // Normalise the "exists but not visible" branch to the same message as
    // "does not exist" — the response must not be an existence oracle for
    // another officer's needs assessment (same rule RiskProfileService's
    // own helpers apply).
    try {
      await this.assertRiskProfileVisible(assessment.riskProfileId, actor);
    } catch {
      throw new NotFoundException('NeedsAssessment not found');
    }
    this.assertApproved(assessment);

    // "One live program per Risk Profile" is enforced by a partial UNIQUE
    // index (migration 20260827180000) — insertProgramRow() maps its
    // violation to 409. This pre-check is the fast path: a descriptive 409
    // (naming the existing program) whenever there is no actual race. A
    // re-assembly reuses the DRAFT program (see reassemble()); a genuinely
    // fresh one needs the current program SUPERSEDED first (no endpoint yet).
    const existing = await this.programs.findManyByRiskProfileId(
      assessment.riskProfileId,
    );
    const live = existing.find((p) => p.status !== 'SUPERSEDED');
    if (live) {
      throw new ConflictException(
        `RiskProfile ${assessment.riskProfileId} already has a ${live.status} program (${live.id}) — re-assemble or reopen it instead of creating another.`,
      );
    }

    const summary = await this.loadSummary(assessment.riskProfileId);
    const lines = assembleProgramLines(
      assessment.recommendedCoverageLines,
      summary,
    );

    const program = await this.insertProgramRow(
      assessment.riskProfileId,
      assessment.id,
      actor.id,
    );

    // Audit the creation BEFORE the lines write: a crash in between still
    // leaves a CREATE trail (Part 10.3), and the resulting zero-line DRAFT
    // program is recoverable via reassemble().
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'InsuranceProgram',
      entityId: program.id,
      afterValue: {
        riskProfileId: program.riskProfileId,
        needsAssessmentId: assessment.id,
        status: program.status,
        lineCount: lines.length,
        insuranceLines: lines.map((l) => l.insuranceLine),
      },
    });

    const lineInputs = await this.toLineInputs(lines);
    await this.assertLinesWithinScope(lineInputs, actor);
    await this.programs.createLines(program.id, lineInputs);

    return this.toView(await this.mustFind(program.id));
  }

  /** Re-derives a DRAFT program's lines from the (still-APPROVED) source
   * Needs Assessment and the current asset survey — replaces them wholesale,
   * the same "PATCH replaces in place" shape Process 6 uses for an Asset. */
  async reassemble(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<InsuranceProgramView> {
    const program = await this.findVisibleProgram(id, actor);
    if (program.status !== 'DRAFT') {
      throw new UnprocessableEntityException(
        refusal(
          'PROGRAM_REASSEMBLE_NEEDS_DRAFT',
          `InsuranceProgram ${id}: only a DRAFT program can be re-assembled (this one is ${program.status}). Reopen it first.`,
        ),
      );
    }
    if (!program.needsAssessmentId) {
      throw new UnprocessableEntityException(
        refusal(
          'PROGRAM_HAS_NO_SOURCE_ASSESSMENT',
          `InsuranceProgram ${id}: no source needs assessment recorded — cannot re-assemble.`,
        ),
      );
    }
    const assessment = await this.assessments.findById(
      program.needsAssessmentId,
    );
    if (!assessment) {
      throw new NotFoundException('NeedsAssessment not found');
    }
    this.assertApproved(assessment);

    const summary = await this.loadSummary(program.riskProfileId);
    const lines = assembleProgramLines(
      assessment.recommendedCoverageLines,
      summary,
    );

    // The guard against a concurrent finalize() is the transaction's own
    // status-conditional UPDATE inside reassembleLines(), not a re-read
    // here — a re-read followed by a separate unconditional delete+create
    // leaves the exact window ibms-brain/meta/lex/race-safe-invariants.md
    // warns about open: a finalize() landing between the read and the
    // rewrite would have a FINALIZED program's lines silently replaced. A
    // `null` result means this call lost that race.
    // Item (h): the same check on the RE-ASSEMBLE path. A scope enforced on create and not on
    // replace is a scope one request can walk around.
    const lineInputs = await this.toLineInputs(lines);
    await this.assertLinesWithinScope(lineInputs, actor);

    const result = await this.programs.reassembleLines(
      program.id,
      actor.id,
      lineInputs,
    );
    if (!result) {
      throw new ConflictException(
        `InsuranceProgram ${id}: status changed concurrently — no longer DRAFT, re-assembly aborted.`,
      );
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'InsuranceProgram',
      entityId: program.id,
      afterValue: {
        reassembled: true,
        lineCount: lines.length,
        insuranceLines: lines.map((l) => l.insuranceLine),
      },
    });

    return this.toView(await this.mustFind(program.id));
  }

  /** DRAFT -> FINALIZED. Refuses a program with no lines — a finalized
   * program is meant to feed an Opportunity/RFQ (Process 11+). */
  async finalize(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<InsuranceProgramView> {
    const program = await this.findVisibleProgram(id, actor);
    if (program.lines.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'PROGRAM_HAS_NO_LINES',
          `InsuranceProgram ${id}: has no lines — re-assemble it before finalizing.`,
        ),
      );
    }
    await this.workflow.transition({
      entityType: 'InsuranceProgram',
      entityId: id,
      toStatus: 'FINALIZED',
      actorUserId: actor.id,
    });
    return this.toView(await this.mustFind(id));
  }

  /** FINALIZED -> DRAFT — reopen for revision. */
  async reopen(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<InsuranceProgramView> {
    await this.findVisibleProgram(id, actor);
    await this.workflow.transition({
      entityType: 'InsuranceProgram',
      entityId: id,
      toStatus: 'DRAFT',
      actorUserId: actor.id,
    });
    return this.toView(await this.mustFind(id));
  }

  /**
   * 🔴 OWNER DECISION 150 RULING 1 — THE LIST OPENS FROM THE SIDEBAR NOW. See
   * `OpportunityService.list` for the full account; this is the same change on the same rule.
   *
   * ⛔ No permission code was minted: `canReachAnyCustomer` here is
   * `customer-file.all-owners.read`, which `assertCustomerVisible` has always consulted for this
   * record. The scoped branch enforces it per row; the book-wide branch expresses the same thing
   * as a query filter, because a list narrowed after the read would let the page size decide what
   * the caller cannot see.
   */
  async list(
    query: ListInsuranceProgramsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Paginated<InsuranceProgramForList>> {
    if (query.customerId) {
      await this.assertCustomerVisible(query.customerId, actor);
      return wholeSet(
        await this.programs.findManyByCustomerId(query.customerId),
      );
    }

    const filter = {
      ownerUserId: this.canReachAnyCustomer(actor)
        ? null
        : workScope(actor, 'customers'),
      search: query.search,
    };
    const window = pageWindow(query.page, query.pageSize);
    const [rows, total] = await Promise.all([
      this.programs.findManyForActor(filter, window),
      this.programs.countForActor(filter),
    ]);
    return { items: rows, total, page: window.page, pageSize: window.pageSize };
  }

  async get(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<InsuranceProgramView> {
    return this.toView(await this.findVisibleProgram(id, actor));
  }
}
