import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InsurerService } from './insurer.service';
import { InsurerCompanyLinkService } from './insurer-company-link.service';
import {
  LinkInsurerCompanyDto,
  SearchRegisteredCompaniesDto,
  UnlinkInsurerCompanyDto,
} from './dto/link-insurer-company.dto';
import {
  DeactivateInsurerDto,
  ListInsurersQueryDto,
  ReactivateInsurerDto,
  RegisterInsurerDto,
  UpdateInsurerDto,
} from './dto/insurer-crud.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { INSURER_SEARCH_CODES } from '../../common/picker-search.config';
import { SearchInsurersDto } from '../../common/picker-search.dto';

/**
 * Insurer management — this office's OWN insurer records.
 *
 * The counterpart to `InsurerMasterController`, and the opposite shape in every
 * respect that matters: every route here is tenant-scoped, so the same id means
 * different things in different offices and most of them mean nothing at all. The
 * master controller has no Organization filter by design; this one cannot escape
 * having one, because `tenantScopeExtension` applies it beneath every query.
 *
 * ## The permission split
 *
 * `insurer.read` renders the list and one record; the `insurer.create`/`.update`/`.deactivate` codes
 * registers and edits. The office administrator holds BOTH — you cannot manage
 * records you cannot list — which is the same pairing the Role screen is built on
 * (`role.read` alongside the role write codes).
 *
 * `isActive` is not writable through the edit route. Deactivating an insurer is its
 * own act — `POST :id/deactivate`, with a reason, answering with what was outstanding
 * at the moment it happened — rather than a field that rides along with a
 * phone-number correction.
 */
@ApiTags('insurer')
@Controller('insurers')
export class InsurerController {
  constructor(
    private readonly insurers: InsurerService,
    private readonly companyLink: InsurerCompanyLinkService,
  ) {}

  /**
   * MODULE 0-ب ITEM (e), DECISION 63 — link this office's record to a registered insurance company.
   *
   * TWO CODES, NOT ONE, because the owner's condition is that each act needs a permission and the two
   * are not symmetrical in consequence: linking narrows what this office may edit, while unlinking
   * returns a company's published details to being whatever the office last typed.
   */
  @RequirePermissions('insurer.company.link')
  @Post(':id/company-link')
  linkToCompany(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkInsurerCompanyDto,
  ) {
    return this.companyLink.link(user.id, id, dto.insuranceCompanyId);
  }

  /**
   * DECISION 93 — clear the financial strength rating and its as-of date together.
   *
   * `insurer.update` and NOT a new code: this is a correction to the office's own relationship record,
   * which is exactly what that permission is for. A code per action would be a checkbox on the Role
   * screen for something nobody administers separately — and this module has already refused to
   * declare three codes on that ground.
   */
  @RequirePermissions('insurer.update')
  @Delete(':id/financial-strength-rating')
  clearRating(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.insurers.clearFinancialStrengthRating(id, user.id);
  }

  @RequirePermissions('insurer.company.unlink')
  @Delete(':id/company-link')
  unlinkFromCompany(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UnlinkInsurerCompanyDto,
  ) {
    return this.companyLink.unlink(user.id, id, dto.reason);
  }

  /**
   * MODULE 19 PART 1, ITEM 1 — the registered companies an office may link a record to, for the
   * picker on the insurer's file. `insurer.company.link` and no other code: nobody who cannot
   * link has a use for the list. Declared BEFORE any `:id` route so the word is never an id.
   */
  @RequirePermissions('insurer.company.link')
  @Get('registered-companies')
  registeredCompanies(@Query() query: SearchRegisteredCompaniesDto) {
    return this.companyLink.registeredCompanies(query.q);
  }

  /** The office's insurers, ACTIVE and inactive. `?isActive=` narrows it; absent
   *  means both, because an office that cannot see what it deactivated cannot
   *  offer to reactivate it. */
  /**
   * THE INSURER PICKER's source. Gated on ANY OF `INSURER_SEARCH_CODES`.
   *
   * That list is the union of the permissions of the screens that type a `insurerId`, per the owner's
   * rule — and the rule exists because the opposite shipped twice, most sharply when
   * `GET /employees/search` was gated on `employee.national-id.reveal` and an Executive therefore could
   * not find an employee on the employee performance screen. `PermissionsGuard` ORs its codes, so the
   * spread is exactly "any one of these is enough".
   *
   * Declared BEFORE any `:id` route so `search` is never parsed as an id.
   */
  @RequirePermissions(...INSURER_SEARCH_CODES)
  @Get('search')
  searchForPicker(@Query() query: SearchInsurersDto) {
    return this.insurers.searchForPicker(query);
  }

  /*
   * MODULE 5, OWNER DECISION 211 ANSWER 6 — A ROUTE WIDENING, NEVER A GRANT (decision 170
   * ruling 1: «the screen's own permission opens the screen's own read»).
   *
   * The agreement is the FOURTH TAB of the insurer's file, so whoever she decided reads the
   * agreement has to be able to open that file. Her set is manager · placement · finance ·
   * compliance, and MEASURED 2026-12-24 finance does not hold `insurer.read` — so the tab she
   * gave finance would have been a tab on a screen finance is refused. The any-of admits the
   * two agreement codes beside it; `route-role-reach.spec.ts` pins the set BY NAME, and the one
   * role it adds is the finance officer of the two DEMO offices. ⛔ Nobody is granted
   * `insurer.read`, and no WRITE on this controller is widened.
   */
  @RequirePermissions(
    'insurer.read',
    'insurer-agreement.read',
    'insurer-agreement.manage',
  )
  @Get()
  list(@Query() query: ListInsurersQueryDto) {
    return this.insurers.list(query);
  }

  /** One record. Another office's id is a 404, not a 403 — see the service. The
   *  UUID pipe is what keeps a malformed id a 400 rather than a database round
   *  trip. */
  // The same any-of as the list above, for the same reason (owner decision 211 answer 6).
  @RequirePermissions(
    'insurer.read',
    'insurer-agreement.read',
    'insurer-agreement.manage',
  )
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.insurers.get(id);
  }

  /** Registers an insurer by EITHER path — a link to the shared catalogue, or a
   *  company this office names itself. One endpoint, because it is one act. */
  @RequirePermissions('insurer.create')
  @Post()
  register(
    @Body() dto: RegisterInsurerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.insurers.register(dto, user.id);
  }

  @RequirePermissions('insurer.update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInsurerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.insurers.update(id, dto, user.id);
  }

  /**
   * The confirmation figures, before anything is committed: policies in force, policies
   * the insurer still owes an action on, open renewal cases, unanswered submissions and
   * unsettled invoices.
   *
   * A GET that changes nothing, and the same count the deactivation writes to the audit
   * trail — so the screen and the record cannot drift apart.
   */
  @RequirePermissions('insurer.deactivate')
  @Get(':id/status-impact')
  statusImpact(@Param('id', ParseUUIDPipe) id: string) {
    return this.insurers.statusImpact(id);
  }

  /**
   * Stops the office dealing with this insurer. ALLOW AND RECORD: it never refuses on
   * account of an existing obligation, because refusing would not settle one.
   *
   * POST and not PATCH: this is an act with a reason and a recorded consequence, not a
   * field assignment. The response carries the impact counts as at the moment of the
   * change — in-force policies, open renewal cases, unanswered RFQ submissions and
   * unsettled invoices — which are also written to the audit trail.
   */
  @RequirePermissions('insurer.deactivate')
  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeactivateInsurerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.insurers.deactivate(id, dto.reason, user.id);
  }

  /** Puts them back in play. A reason is optional here — refusing to let an office undo
   *  a deactivation for want of a sentence would be worse than an unexplained
   *  reactivation. */
  @RequirePermissions('insurer.deactivate')
  @Post(':id/reactivate')
  @HttpCode(200)
  reactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReactivateInsurerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.insurers.reactivate(id, dto.reason, user.id);
  }
}
