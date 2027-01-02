import { WorkingCalendarService } from '../../calendar/working-calendar.service';
import { addBusinessDaysOn } from '../../calendar/working-calendar.config';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AccessRecertificationService } from '../services/access-recertification.service';
import { RequirePermissions } from '../decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../auth/auth.types';
import { StartRecertificationCycleDto } from '../dto/start-recertification-cycle.dto';
import { CloseRecertificationCycleDto } from '../dto/close-recertification-cycle.dto';
import { RecertificationDecisionDto } from '../dto/recertification-decision.dto';

const CYCLE_SLA_BUSINESS_DAYS = 15; // Part A.8 — "quarterly access review (15 business days)"

const itemListSchema = {
  type: 'array' as const,
  items: {
    type: 'object' as const,
    properties: {
      id: { type: 'string' as const },
      cycleId: { type: 'string' as const },
      cycleLabel: { type: 'string' as const },
      subjectUserId: { type: 'string' as const },
      subjectFullName: { type: 'string' as const },
      subjectEmail: { type: 'string' as const },
      subjectRoles: {
        type: 'array' as const,
        items: { type: 'string' as const },
      },
      reviewerUserId: { type: 'string' as const },
      reviewerFullName: { type: 'string' as const },
      decision: { type: 'string' as const, nullable: true },
      reviewedAt: { type: 'string' as const, nullable: true },
      createdAt: { type: 'string' as const },
    },
    required: ['id', 'cycleId', 'subjectUserId', 'reviewerUserId'],
  },
};

// `rawItemListSchema` is GONE, not left unused: the administrator record returned raw rows —
// uuids for the subject and the reviewer and no cycle label — and now returns the same enriched
// view the reviewer's queue does, so there is one shape and one schema. A second schema kept
// "for the raw case" is a second thing to update when the view gains a field.

const cycleListSchema = {
  type: 'array' as const,
  items: {
    type: 'object' as const,
    properties: {
      id: { type: 'string' as const },
      cycleLabel: { type: 'string' as const },
      startedAt: { type: 'string' as const },
      dueAt: { type: 'string' as const },
      closedAt: { type: 'string' as const, nullable: true },
    },
    required: ['id', 'cycleLabel', 'startedAt', 'dueAt'],
  },
};

/** Part 10.1 / Process #40 — the recertification cycle admin surface.
 * Frontend: apps/web/app/(app)/access-recertification/page.tsx calls
 * listMyItems/decide; startCycle is exposed there too for reviewers who
 * also hold access-recertification.cycle.start. */
@ApiTags('access-recertification')
@Controller('access-recertification')
export class AccessRecertificationController {
  constructor(
    private readonly recertification: AccessRecertificationService,
    private readonly calendars: WorkingCalendarService,
  ) {}

  @RequirePermissions('access-recertification.cycle.start')
  @Post('cycles')
  async startCycle(
    @Body() dto: StartRecertificationCycleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    /*
     * 🔴 THE OFFICE'S OWN WEEK — owner decision 200. A recertification cycle's window is the
     * office's own reviewers working their own days; before this it was a hard-coded
     * Friday+Saturday with no public holidays, for every office on the platform.
     *
     * ⚠️ ONLY WHEN THE CALLER SUPPLIES NO DATE. An explicit `dto.dueAt` is a person's decision and
     * is not re-derived — which is why the calendar is read inside the branch rather than above it.
     */
    const now = new Date();
    const dueAt = dto.dueAt
      ? new Date(dto.dueAt)
      : addBusinessDaysOn(
          now,
          CYCLE_SLA_BUSINESS_DAYS,
          await this.calendars.forOffice(now),
        );
    return this.recertification.startCycle(
      dto.cycleLabel,
      dueAt,
      user.id,
      dto.combinedDutyReason,
    );
  }

  @RequirePermissions('access-recertification.review')
  @Get('items')
  @ApiOkResponse({
    description:
      'Pending/decided recertification items assigned to the current reviewer.',
    schema: itemListSchema,
  })
  listMyItems(
    @CurrentUser() user: AuthenticatedUser,
    @Query('cycleId') cycleId?: string,
  ) {
    return this.recertification.listItemsForReviewer(user.id, cycleId);
  }

  @RequirePermissions('access-recertification.review')
  @Post('items/:id/decision')
  decide(
    @Param('id') id: string,
    @Body() dto: RecertificationDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recertification.decide(
      id,
      user.id,
      dto.decision,
      dto.combinedDutyReason,
    );
  }

  /**
   * The cycles this office has run, newest first.
   *
   * Gated on EITHER code, which is one of the few places `PermissionsGuard`'s OR is what you
   * want: a reviewer needs the label of the cycle their queue belongs to, and whoever starts
   * cycles needs a cycle to ask `admin-items` about. Before this route existed the only source
   * of a cycle id was the `POST /cycles` response, so the administrator review record was
   * readable for a cycle you had just started and for no earlier one.
   */
  @RequirePermissions(
    'access-recertification.cycle.start',
    'access-recertification.review',
    'privacy-round.record',
  )
  @Get('cycles')
  @ApiOkResponse({
    description: "This office's recertification cycles, newest first.",
    schema: cycleListSchema,
  })
  listCycles() {
    return this.recertification.listCycles();
  }

  /** Closed by the data-protection or the compliance side, who record the office's other rounds. */
  @RequirePermissions('privacy-round.record')
  @Post('cycles/:id/close')
  @HttpCode(200)
  closeCycle(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseRecertificationCycleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recertification.closeCycle(id, dto.summary, user.id);
  }

  @RequirePermissions('access-recertification.cycle.start')
  @Get('cycles/:id/admin-items')
  @ApiOkResponse({
    description:
      'The dedicated review record for subjects who can administer users in this cycle — Part 5.1 explicitly excludes that role from recertification exemption. Enriched with the subject AND reviewer names: "was this administrator reviewed" is only half the question, and a uuid cannot answer the other half.',
    schema: itemListSchema,
  })
  getAdminItems(@Param('id') cycleId: string) {
    return this.recertification.getAdminAccessItems(cycleId);
  }
}
