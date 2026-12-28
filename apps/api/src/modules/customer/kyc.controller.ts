import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import type { CombinedDutyAct } from '@ibms/db';
import type { Paginated } from '../../common/pagination';
import { combinedDutyActView } from '../../common/duty-segregation.view';
import { ApiTags } from '@nestjs/swagger';
import { KycService } from './kyc.service';
import { ScreeningHoldService } from './screening-hold.service';
import { KycDecisionDto } from './dto/kyc-decision.dto';
import { ListKycRecordsQueryDto } from './dto/list-kyc-records-query.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ScreeningCoverageService } from './screening-coverage.service';

/** Process 3-4 — the KYC lifecycle (see kyc.service.ts for the full status
 * chain). Frontend: apps/web/app/(app)/customers/kyc-queue (Compliance
 * queue) and the KYC wizard's submit step. */

/**
 * The wire shape of a KYC record: the row, with its combined-duty act PROJECTED.
 *
 * ## Why here, and why it takes a PROMISE
 *
 * KYC is the only one of the sixteen maker/checker pairs with no view layer — nine service methods
 * return the Prisma model directly, so the act relation reached the wire RAW, carrying `actedAt` /
 * `grantingRoleNames` / `multipleGrantingRoles` where every other pair sends the view's `at` / `roles`
 * / `hatAmbiguous`.
 *
 * **That would have shipped silently.** The web type claimed the view shape and the Playwright tests
 * passed, because the MOCK sent the view shape — a mocked endpoint cannot disagree with you about its
 * own response. What caught it was the projection MEASUREMENT, which still reported 5 pairs after the
 * sixth was built, because no `combinedDutyActView` call site existed.
 *
 * It takes a promise so every handler stays a one-line delegation: wrapping the awaited value instead
 * would make nine handlers `async` for no behavioural reason, and my first attempt at that marked the
 * constructor `async`. The controller is the HTTP boundary, which is where a wire shape belongs, and
 * `combinedDutyActView` remains the ONE definition of this shape for all sixteen pairs.
 */
async function onWire<T extends { combinedDutyAct: CombinedDutyAct | null }>(
  pending: Promise<T>,
) {
  const row = await pending;
  return { ...row, combinedDutyAct: combinedDutyActView(row.combinedDutyAct) };
}

/**
 * The same projection for a PAGE of files.
 *
 * The list lost its projection when it became paged, and sent the act raw. `CombinedDutyOnRecord`
 * reads `roles`, the raw row has none, and the whole queue page crashed as soon as one file approved
 * by one person was listed. The fixture spec stayed green because its payload was typed by hand.
 */
async function onWirePage<
  T extends { combinedDutyAct: CombinedDutyAct | null },
>(pending: Promise<Paginated<T>>) {
  const page = await pending;
  return {
    ...page,
    items: page.items.map((row) => ({
      ...row,
      combinedDutyAct: combinedDutyActView(row.combinedDutyAct),
    })),
  };
}

@ApiTags('kyc-records')
@Controller()
export class KycController {
  constructor(
    private readonly kyc: KycService,
    private readonly holds: ScreeningHoldService,
    private readonly coverage: ScreeningCoverageService,
  ) {}

  @RequirePermissions('kyc.capture')
  @Post('customers/:customerId/kyc')
  start(
    @Param('customerId') customerId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWire(this.kyc.start(customerId, user.id));
  }

  @RequirePermissions('kyc.capture')
  @Post('kyc-records/:id/submit')
  submit(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return onWire(this.kyc.submit(id, user.id));
  }

  @RequirePermissions('screening.run')
  @Post('kyc-records/:id/run-screening')
  runScreening(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWire(this.kyc.runScreening(id, user.id));
  }

  @RequirePermissions('screening.run')
  @Post('kyc-records/:id/rerun-screening')
  rerunScreening(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    // NOT wrapped: this route returns a `ScreeningRunResult`, not a KYC record — the strict helper
    // named it rather than letting a mismatched shape through. Nothing to project here.
    return this.kyc.rerunScreening(id, user.id);
  }

  @RequirePermissions('kyc.edd.trigger')
  @Post('kyc-records/:id/trigger-edd')
  triggerEdd(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return onWire(this.kyc.triggerEdd(id, user.id));
  }

  /**
   * The screening hold in force on this file (Part B §17) — what is holding
   * it, whether a written acceptance can release it, and every release
   * already recorded.
   *
   * The same permission pair as this file's own read routes (`kyc.capture`,
   * `kyc.approve` — any-of): the approver needs to see the hold before
   * deciding, and the officer who captured the file needs to see why their
   * submission is stuck. No new permission — the view carries no subject PII
   * by construction, so it adds no reach beyond reading the record itself.
   */
  @RequirePermissions('kyc.capture', 'kyc.approve')
  @Get('kyc-records/:id/screening-hold')
  async screeningHold(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    // Visibility FIRST, through the file's own canonical read. Holding
    // `kyc.capture` does not entitle an officer to another officer's file: the
    // hold view names how many matches are pending, whether the file is
    // blocked, and who released a hold and when. `KycService.get()` already
    // owns that rule (404, never 403 — a response must not be usable as an
    // existence oracle for someone else's customer), so it is reused rather
    // than restated here.
    await this.kyc.get(id, user);
    return this.holds.view(id);
  }

  @RequirePermissions('kyc.approve')
  @Post('kyc-records/:id/approve')
  approve(
    @Param('id') id: string,
    @Body() dto: KycDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWire(
      this.kyc.decide(
        id,
        'APPROVED',
        dto.reason,
        user.id,
        dto.screeningHoldReason,
        dto.combinedDutyReason,
      ),
    );
  }

  @RequirePermissions('kyc.approve')
  @Post('kyc-records/:id/reject')
  reject(
    @Param('id') id: string,
    @Body() dto: KycDecisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return onWire(this.kyc.decide(id, 'REJECTED', dto.reason, user.id));
  }

  /**
   * MODULE 12 leftovers (decision 234/25) — a rejected file says who rejected it BY NAME. The
   * list and the single read both carry it, so the customer's own page can show a rejection
   * with its reason, its date and its author without a second request.
   */
  @RequirePermissions('kyc.capture', 'kyc.approve')
  @Get('kyc-records')
  async list(
    @Query() query: ListKycRecordsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const page = await onWirePage(this.kyc.list(query, user));
    const names = await this.kyc.rejecterNames(page.items);
    return {
      ...page,
      items: page.items.map((row) => ({
        ...row,
        rejectedByName: names.get(row.rejectedByUserId ?? '') ?? null,
      })),
    };
  }

  @RequirePermissions('kyc.capture', 'kyc.approve')
  @Get('kyc-records/:id')
  async get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const row = await onWire(this.kyc.get(id, user));
    const names = await this.kyc.rejecterNames([row]);
    return {
      ...row,
      rejectedByName: names.get(row.rejectedByUserId ?? '') ?? null,
    };
  }

  /**
   * MODULE 15 items 1 and 5 — the screening rows of one file. `kyc.get` runs first so the file's
   * own visibility rule answers before a single row is read.
   */
  @RequirePermissions('kyc.capture', 'kyc.approve')
  @Get('kyc-records/:id/screening-results')
  async screeningResults(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.kyc.get(id, user);
    return this.coverage.resultsForFile(id);
  }
}
