import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ScreeningService } from './screening.service';
import { ScreeningMatchService } from './screening-match.service';
import { ScreeningOperationsService } from './screening-operations.service';
import { ScreeningCaseService } from './screening-case.service';
import {
  AddScreeningCaseNoteDto,
  AssignScreeningCaseDto,
  EscalateScreeningCaseDto,
} from './dto/screening-case.dto';
import { ScreeningOverviewQueryDto } from './dto/screening-overview-query.dto';
import {
  ListScreeningMatchesDto,
  ProposeClearanceDto,
  ReviewScreeningMatchDto,
} from './dto/review-screening-match.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/** Process 49 — the on-demand trigger for the recurring sanctions/PEP
 * re-screen batch (it is otherwise every 4 hours,
 * `ScreeningBatchScheduler`). Book-wide, not scoped to one customer/KYC
 * record — a separate small controller from `KycController` for that
 * reason. `sanctions-pep.screen` (`[COMPLIANCE_OFFICER]`) — the seeded
 * permission's own description, "Run recurring sanctions/PEP screening
 * batches." */
@ApiTags('kyc-records')
@Controller('screening')
export class ScreeningController {
  constructor(
    private readonly screening: ScreeningService,
    private readonly matches: ScreeningMatchService,
    private readonly operations: ScreeningOperationsService,
    private readonly cases: ScreeningCaseService,
  ) {}

  /**
   * Part B §18/§28/§33 — the operations view.
   *
   * A provider health check answers "can I reach it right now?". This answers
   * the question that actually matters: how many of our customers were
   * screened for real? A deployment can pass every health check while a third
   * of its attempts come back SCREENING_FAILED, each one correctly refusing to
   * say NO_MATCH and each one silently held, with nobody watching the total.
   *
   * Counts, outcomes, versions and timestamps only — no subject PII, so this
   * needs no `isSensitiveDataAccess` read.
   */
  @RequirePermissions('sanctions-pep.screen')
  @Get('overview')
  overview(@Query() query: ScreeningOverviewQueryDto) {
    return this.operations.overview(query.windowDays ?? 30);
  }

  @RequirePermissions('sanctions-pep.screen')
  @Post('recurring-batch')
  runRecurringBatch(@CurrentUser() user: AuthenticatedUser) {
    return this.screening.runRecurringBatch(user.id);
  }

  /** The review queue. Defaults to `pending` — the work to be done — rather
   * than every match ever recorded. */
  @RequirePermissions('sanctions-pep.screen')
  @Get('matches')
  listMatches(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListScreeningMatchesDto,
  ) {
    return this.matches.list(
      { status: query.status ?? 'pending', kycRecordId: query.kycRecordId },
      user,
    );
  }

  /** A count for a dashboard badge, without pulling Highly Confidential rows
   * (and so without an `isSensitiveDataAccess` read). */
  @RequirePermissions('sanctions-pep.screen')
  @Get('matches/pending-count')
  pendingCount() {
    return this.matches.pendingCount();
  }

  /** Clear a false positive, or confirm a true match. Both need a written
   * reason; neither is reversible here — a recorded decision stands. */
  @RequirePermissions('sanctions-pep.screen')
  @Post('matches/:id/review')
  reviewMatch(
    @Param('id') id: string,
    @Body() dto: ReviewScreeningMatchDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.matches.decide(id, dto.decision, dto.reviewReason, user);
  }

  /**
   * OWNER DECISION 167/6 — propose that this match is a false positive, so a SECOND holder of this
   * permission can record it.
   *
   * ⛔ The SAME permission as `review`, deliberately, and this is the measured answer rather than a
   * shortcut: every route on this controller is gated on `sanctions-pep.screen` and there is no
   * second code in the catalogue to split it with. Minting one would land it with NO ROLES
   * (decision 131), which would leave nobody in any office able to clear a match. So the second
   * person is a second HOLDER of this code, and an office with one compliance officer sees exactly
   * that on `/settings/roles`'s dual-control table.
   */
  @RequirePermissions('sanctions-pep.screen')
  @Post('matches/:id/propose-clearance')
  proposeClearance(
    @Param('id') id: string,
    @Body() dto: ProposeClearanceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.matches.proposeClearance(id, dto.reason, user);
  }

  /**
   * OWNER DECISION 167/6 — withdraw your OWN false-positive proposal.
   *
   * Exists because the proposer may not be the checker: in a two-person office the wrong person
   * proposing a clearance would otherwise strand the match for good. Only the proposer may
   * withdraw, enforced in the repository's `where` as well as in the service.
   */
  @RequirePermissions('sanctions-pep.screen')
  @Post('matches/:id/withdraw-clearance-proposal')
  withdrawClearanceProposal(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.matches.withdrawClearanceProposal(id, user);
  }

  /**
   * Part B §16 — the case workflow around a match.
   *
   * All gated on `sanctions-pep.screen`, the same permission that lets a user
   * see the queue at all. Deliberately not a second permission: every action
   * here is part of one person's work on one case, and splitting them would
   * produce a reviewer who can start a case but not finish it.
   */
  /**
   * The assignee/escalation picker's source.
   *
   * Declared ABOVE `matches/:id/*` and on its own path segment deliberately: a
   * literal that could be read as an `:id` is how a picker route starts
   * answering as a case lookup.
   */
  @RequirePermissions('sanctions-pep.screen')
  @Get('reviewers')
  listReviewers() {
    return this.cases.listReviewers();
  }

  @RequirePermissions('sanctions-pep.screen')
  @Get('matches/:id/case')
  getCase(@Param('id') id: string) {
    return this.cases.get(id);
  }

  @RequirePermissions('sanctions-pep.screen')
  @Post('matches/:id/assign')
  assignCase(
    @Param('id') id: string,
    @Body() dto: AssignScreeningCaseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cases.assign(id, dto.assigneeUserId, user);
  }

  @RequirePermissions('sanctions-pep.screen')
  @Post('matches/:id/start-review')
  startReview(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.cases.startReview(id, user);
  }

  @RequirePermissions('sanctions-pep.screen')
  @Post('matches/:id/escalate')
  escalateCase(
    @Param('id') id: string,
    @Body() dto: EscalateScreeningCaseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cases.escalate(id, dto.toUserId, dto.reason, user);
  }

  @RequirePermissions('sanctions-pep.screen')
  @Post('matches/:id/notes')
  addCaseNote(
    @Param('id') id: string,
    @Body() dto: AddScreeningCaseNoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cases.addNote(id, dto.note, user);
  }
}
