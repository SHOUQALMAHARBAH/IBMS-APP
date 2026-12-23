import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { CombinedDutyAct } from '@ibms/db';
import { combinedDutyActView } from '../../common/duty-segregation.view';
import { refusal } from '../../common/domain-refusal-codes';
import { NeedsAssessmentService } from './needs-assessment.service';
import { CreateNeedsAssessmentDto } from './dto/create-needs-assessment.dto';
import { UpdateNeedsAssessmentDto } from './dto/update-needs-assessment.dto';
import { ListNeedsAssessmentsQueryDto } from './dto/list-needs-assessments-query.dto';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import { NeedsAssessmentDecisionDto } from './dto/needs-assessment-decision.dto';
import {
  COVERAGE_LINES,
} from './needs-assessment.config';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { RecordFileService } from '../customer/record-file.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/** Process 5 — Needs Assessment. See needs-assessment.service.ts for the
 * status chain and the maker/checker rule. Frontend:
 * apps/web/app/(app)/needs-assessments/ (intake questionnaire + list +
 * detail/review screen). */

/**
 * The wire shape of an assessment: the row, with BOTH combined-duty acts PROJECTED.
 *
 * This module has no view layer — the service returns the Prisma model — so without this the acts would
 * reach the wire RAW, carrying `actedAt` / `grantingRoleNames` / `multipleGrantingRoles` where every
 * projecting pair sends `at` / `roles` / `hatAmbiguous`. That is § 1.80 exactly, and it is invisible to a
 * typecheck and to a mocked Playwright test; the proof against the real producer lives in
 * `duty-segregation-combined.e2e-spec.ts`.
 *
 * THREE acts, projected SEPARATELY and never merged. `NeedsAssessment` is the only table carrying
 * three pairs, and a single field would say "somebody doubled up here" without saying WHICH two
 * halves one person did — which is the distinction the three database columns exist to keep.
 *
 * 🔴 THE THIRD ARRIVED WITH OWNER DECISION 193 RULING 1 (the reviewer and the approver). This
 * comment said TWO and «the only one of the sixteen carrying two pairs» until 2026-12-06.
 *
 * Promise-taking, so each handler stays a one-line delegation.
 */
async function onWire<
  T extends {
    reviewerCombinedDutyAct: CombinedDutyAct | null;
    approverCombinedDutyAct: CombinedDutyAct | null;
    reviewerApproverCombinedDutyAct: CombinedDutyAct | null;
  },
>(pending: Promise<T>) {
  return project(await pending);
}

async function onWireMany<
  T extends {
    reviewerCombinedDutyAct: CombinedDutyAct | null;
    approverCombinedDutyAct: CombinedDutyAct | null;
    reviewerApproverCombinedDutyAct: CombinedDutyAct | null;
  },
>(pending: Promise<T[]>) {
  return (await pending).map(project);
}

function project<
  T extends {
    reviewerCombinedDutyAct: CombinedDutyAct | null;
    approverCombinedDutyAct: CombinedDutyAct | null;
    reviewerApproverCombinedDutyAct: CombinedDutyAct | null;
  },
>(row: T) {
  return {
    ...row,
    reviewerCombinedDutyAct: combinedDutyActView(row.reviewerCombinedDutyAct),
    approverCombinedDutyAct: combinedDutyActView(row.approverCombinedDutyAct),
    reviewerApproverCombinedDutyAct: combinedDutyActView(
      row.reviewerApproverCombinedDutyAct,
    ),
  };
}

@ApiTags('needs-assessments')
@Controller('needs-assessments')
export class NeedsAssessmentController {
  constructor(
    private readonly assessments: NeedsAssessmentService,
    /* Owner message 66 §6 — the record-file read behind the counted tabs and the journey. */
    private readonly recordFiles: RecordFileService,
  ) {}

  @RequirePermissions('needs-assessment.create')
  @Post()
  create(
    @Body() dto: CreateNeedsAssessmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWire(this.assessments.create(dto, user));
  }

  /** The static question set + canonical coverage lines the intake form
   * renders. Declared before `:id` so "questionnaire" is never parsed as an
   * id. */
  @RequirePermissions('needs-assessment.read')
  @Get('questionnaire')
  async questionnaire(@Query('riskProfileId') riskProfileId?: string) {
    /*
     * 🔴 WALK FINDING L15 — AN INDIVIDUAL GETS AN INDIVIDUAL'S QUESTIONNAIRE.
     *
     * All thirteen questions are about a BUSINESS (measured; see the config's own header), and
     * this route handed every one of them to an officer sitting with a salaried person. Whatever
     * they answered then became the input the recommendation is built from.
     *
     * ⚠️ THE PARAMETER IS OPTIONAL AND THE OLD BEHAVIOUR IS THE DEFAULT. Every caller that
     * predates this row asks without it and gets the corporate set, exactly as before — ⛔ a
     * required parameter here would 400 the intake form the day this shipped.
     *
     * ⛔ AND IT IS THE RISK PROFILE, NOT A `customerType` THE SCREEN CHOOSES. A kind sent by the
     * web is a value the web can get wrong, and getting it wrong is this row's own defect; the
     * profile names its customer and the customer row names its kind, so the api answers from
     * the record.
     */
    const questions =
      await this.assessments.questionsForRiskProfile(riskProfileId);
    if (questions.length === 0) {
      /*
       * ⚠️ IT REFUSES, AND REFUSING IS THE LOUD DIRECTION. The alternative is an empty form,
       * which reads as «nothing to ask» and lets an assessment be saved with no answers at all
       * — message 74 row 9's own reasoning for `SLA_POLICY_NOT_IN_FORCE`: a refusal is a thing
       * somebody fixes, and a silently empty survey is one nobody questions.
       */
      throw new UnprocessableEntityException(
        refusal(
          'NEEDS_ASSESSMENT_NO_QUESTIONS_FOR_CUSTOMER_KIND',
          'No needs-assessment questions are defined for this kind of customer.',
        ),
      );
    }
    return { questions, coverageLines: COVERAGE_LINES };
  }

  @RequirePermissions('needs-assessment.read')
  @Get()
  list(
    @Query() query: ListNeedsAssessmentsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWireMany(this.assessments.list(query, user));
  }

  /**
   * `GET /needs-assessments/:id/file` — owner message 66 §6, decision 182 ruling 8.
   *
   * The counted tabs, the journey bar, the ONE next step and the responsible employee's NAME.
   *
   * ⚠️ DECLARED BEFORE `@Get(':id')`, or `file` is parsed as an assessment id — the ordering rule
   * `customer.controller.ts` and `GET /vendors/search` both carry.
   *
   * ⛔ GATED ON THE SCREEN'S OWN CODE AND NO NEW ONE. `needs-assessment.read` is what the detail
   * read below asks for, so this opens exactly when the screen it decorates does — and each TAB
   * inside is gated again on the permission guarding the screen ITS records live on, which is
   * owner message 65 §5's standing rule and 182 ruling 6.
   */
  @RequirePermissions('needs-assessment.read')
  @Get(':id/file')
  file(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.recordFiles.forNeedsAssessment(user, id);
  }

  @RequirePermissions('needs-assessment.read')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return onWire(this.assessments.get(id, user));
  }

  @RequirePermissions('needs-assessment.update')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateNeedsAssessmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWire(this.assessments.update(id, dto, user));
  }

  @RequirePermissions('needs-assessment.create')
  @Post(':id/submit')
  submit(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return onWire(this.assessments.submit(id, user));
  }

  @RequirePermissions('needs-assessment.approve')
  @Post(':id/review')
  review(
    @Param('id') id: string,
    @Body() dto: CombinedDutyDeclarationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWire(this.assessments.review(id, dto, user));
  }

  @RequirePermissions('needs-assessment.approve')
  @Post(':id/approve')
  approve(
    @Param('id') id: string,
    @Body() dto: CombinedDutyDeclarationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWire(this.assessments.approve(id, dto, user));
  }

  @RequirePermissions('needs-assessment.approve')
  @Post(':id/return')
  returnToDraft(
    @Param('id') id: string,
    @Body() dto: NeedsAssessmentDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWire(this.assessments.returnToDraft(id, dto.reason, user));
  }

  @RequirePermissions('needs-assessment.approve')
  @Post(':id/reject')
  reject(
    @Param('id') id: string,
    @Body() dto: NeedsAssessmentDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWire(this.assessments.reject(id, dto, user));
  }
}
