import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { OfficeSettingsService } from './office-settings.service';
import { SetLeadStaleAfterDaysDto } from './dto/set-lead-stale-after-days.dto';
import { SetQuotationValidityDaysDto } from './dto/set-quotation-validity-days.dto';
import {
  SetCoverNoteAlertHoursDto,
  SetShowCommissionOnCustomerPaperDto,
} from './dto/decision-221-settings.dto';

/**
 * THE OFFICE'S OWN OPERATING VALUES — the numbers an office decides for itself and then works to.
 *
 * ## 🔴 WHY THIS MODULE EXISTS RATHER THAN DECISION 138's SCREEN
 *
 * Message 66 §2.3 says to put the «راكد» threshold on decision 138's office-values screen «if
 * that screen can hold it». **It cannot: that screen is not built.** Measured rather than
 * assumed —
 *
 *   * `LegalValue`, `POST /legal-values` and the codes `legal-value.declare` / `legal-value.read`
 *     all exist on the server (138 ruling أ says so, and that is why it chose module 1).
 *   * NO screen under `apps/web/app/(app)/` reads them, and there is no `/settings/legal-values`
 *     destination.
 *   * Both codes hold **0 grants** across all 12 seeded roles, measured off
 *     `apps/web/e2e/fixtures/role-permissions.ts`, which is generated from the seeded database.
 *
 * ⟶ So a setting placed there would be one nobody in any office could reach, and §3's own test
 *   («stale appears … after the office changes the value») could not run without a grant message
 *   66 forbids. Building that screen is decision 138's work and pre-empting it here would make
 *   two homes for one concept.
 *
 * ## ⚠️ AND THE CODE IS `duty-segregation.mode.declare`, REUSED AND REPORTED
 *
 * Exactly one permission code is minted in message 66 and it is the transfer code (decisions
 * 185/187). So this reuses an existing one, and the choice was measured:
 *
 *   * `duty-segregation.mode.declare` is held by **OFFICE_ADMINISTRATOR alone** and IS in the
 *     seed, so the office administrator can set it and a test can exercise it.
 *   * ⛔ `lead.all-owners.read` was refused: a READ code gating a WRITE is the defect message 64
 *     §4.4 is entirely about, pointed the worse way round.
 *   * ⛔ Putting the control on the leads screen itself was refused by measurement:
 *     OFFICE_ADMINISTRATOR does **not** hold `lead.list.read` (BRANCH_DEPARTMENT_MANAGER,
 *     EXECUTIVE_MANAGEMENT and SALES_RELATIONSHIP_OFFICER do), so the control would sit on a
 *     screen its only holder cannot open — decision 170's empty-beneath-its-own-gate defect.
 *
 * ⟶ The precedent for the reuse is on the very screen that renders the control:
 *   `DutySegregationController.recordDpoDesignation` reuses this same code for a second
 *   unrelated office-wide setting, and its own comment says the reuse «widens what the code does
 *   and is reported rather than slipped in». This is the same reuse, reported the same way.
 *
 * ## ⛔ THE READ IS NOT HERE FOR THE PIPELINE
 *
 * `GET /leads` already returns `staleAfterDays` with the rows, so the screen that MARKS stale
 * rows never calls this. This read exists for the settings screen that CHANGES it. A pipeline
 * fetching the threshold separately would let the mark and the server's own verdict disagree.
 */
@ApiTags('office-settings')
@Controller('office-settings')
export class OfficeSettingsController {
  constructor(private readonly settings: OfficeSettingsService) {}

  @RequirePermissions('duty-segregation.mode.declare')
  @Get()
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.settings.get(user);
  }

  @RequirePermissions('duty-segregation.mode.declare')
  @Patch('lead-stale-after-days')
  setLeadStaleAfterDays(
    @Body() dto: SetLeadStaleAfterDaysDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settings.setLeadStaleAfterDays(dto.days, user);
  }

  /** 🔴 OWNER DECISION 218 RULING 5 — the office's OWN quotation validity, in days. */
  @RequirePermissions('duty-segregation.mode.declare')
  @Patch('quotation-validity-days')
  setQuotationValidityDays(
    @Body() dto: SetQuotationValidityDaysDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settings.setQuotationValidityDays(dto.days ?? null, user);
  }

  /**
   * 🔴 OWNER DECISION 221 RULING 1 — «المفتاح يبقى، ويبدأ مغلقاً، والمكتب الذي يريدها يفتحها».
   * Until this route existed no office could set the switch at all, which is why its old default
   * of «on» was nobody's choice. The same permission as the rest of this pane.
   */
  @RequirePermissions('duty-segregation.mode.declare')
  @Patch('show-commission-on-customer-paper')
  setShowCommissionOnCustomerPaper(
    @Body() dto: SetShowCommissionOnCustomerPaperDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settings.setShowCommissionOnCustomerPaper(dto.show, user);
  }

  /** Owner decision 221 ruling 2 — «كل مكتب يحدّد وقته، والأصل ٤٨ ساعة». */
  @RequirePermissions('duty-segregation.mode.declare')
  @Patch('cover-note-alert-hours')
  setCoverNoteAlertHours(
    @Body() dto: SetCoverNoteAlertHoursDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settings.setCoverNoteAlertHours(dto.hours, user);
  }
}
