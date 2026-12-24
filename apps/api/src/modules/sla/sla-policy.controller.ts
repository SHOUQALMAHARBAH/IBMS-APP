import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SlaPolicyService } from './sla-policy.service';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  CreateSlaPolicyDto,
  ListSlaPoliciesDto,
  UpdateSlaPolicyDto,
  UpdateSlaPolicySourceDto,
} from './dto/sla-policy.dto';

/**
 * Configurable SLA policies (task Part A).
 *
 * `sla.policy.read` to see them, `sla.policy.create` / `.update` / `.deactivate` to configure them,
 * and `sla.policy.regulatory` on top for the fields that assert an SLA is
 * legally required. The split is deliberate: "shorten this deadline" and
 * "declare this deadline the law" are different decisions.
 */
@ApiTags('sla')
@Controller('sla/policies')
export class SlaPolicyController {
  constructor(private readonly policies: SlaPolicyService) {}

  /**
   * 🔴 MODULE 2 §٤.٥ — THE FOUR PLACES AND WHATEVER THE OWNER HAS ENTERED. Message 74 row 8.
   *
   * ⛔ `sla.policy.read` — the durations screen's own code, which the section renders inside.
   * No code is minted and no role is granted anything.
   *
   * ⚠️ AND IT IS A READ WITH NO WRITE BESIDE IT, deliberately: the figures are entered on the
   * PROVIDER's legal-values screen (decision 138 keeps that screen out of an office's reach),
   * and a write here would be a second door into a register that has one.
   *
   * ## 🔴 AND `provider.legal-value.declare` WAS ADDED 2026-12-22 — WALK FINDING O5
   *
   * The owner's instruction puts the four places on `/provider-legal-values` as rows reading
   * «بانتظار الإدخال» that she opens to enter the figure. ⟶ That screen is the PROVIDER's and is
   * gated on `provider.legal-value.declare`; the route above was reachable only with
   * `sla.policy.read`, **which the `PLATFORM_OPERATOR` role does not hold** — measured on the walk
   * database 2026-12-22, fifteen codes and not that one. So the places 403'd and the rows she was
   * told to open could never appear.
   *
   * ⛔ A ROUTE WIDENING (decision 170 ruling 1), NOT A GRANT. Nothing is granted to any role in any
   * office; the guard became an any-of. ⚠️ And ruling 3 bounds a widened route to what it
   * DISPLAYS: this one answers with a code, an Arabic name, the act that starts the clock and
   * whatever unit the instrument states — the places themselves, with no figure in them. A reader
   * who may DECLARE the figure for a place is being shown the name of the place she declares it
   * for, which is strictly less than the authority she already holds.
   */
  @RequirePermissions('sla.policy.read', 'provider.legal-value.declare')
  @Get('statutory-places')
  statutoryPlaces() {
    return this.policies.statutoryDeadlinePlaces();
  }

  @RequirePermissions('sla.policy.read')
  @Get()
  list(@Query() query: ListSlaPoliciesDto) {
    return this.policies.list({
      processType: query.processType,
      status: query.status,
    });
  }

  @RequirePermissions('sla.policy.read')
  @Get(':id')
  get(@Param('id') id: string) {
    return this.policies.get(id);
  }

  @RequirePermissions('sla.policy.create')
  @Post()
  create(
    @Body() dto: CreateSlaPolicyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.create(dto, user);
  }

  /**
   * Edit a policy's duration, calendar and escalation settings.
   *
   * Deliberately CANNOT touch the source/citation fields — those live on
   * `PATCH :id/source` behind their own permission. Making the permission
   * boundary a ROUTE boundary is how the rest of this codebase expresses
   * "these two things need different authority", and it keeps the check in the
   * guard rather than duplicated in a service argument.
   */
  @RequirePermissions('sla.policy.update')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSlaPolicyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.update(id, dto, user, false);
  }

  /**
   * Change what the system CLAIMS about this SLA's legal force.
   *
   * Separate from the edit above because "shorten this deadline" and "declare
   * this deadline legally required" are different decisions with different
   * consequences. `REGULATORY` still requires a named instrument — refused by
   * the service AND by a DB CHECK.
   */
  @RequirePermissions('sla.policy.regulatory')
  @Patch(':id/source')
  updateSource(
    @Param('id') id: string,
    @Body() dto: UpdateSlaPolicySourceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.update(id, dto, user, true);
  }

  @RequirePermissions('sla.policy.deactivate')
  @Post(':id/activate')
  activate(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.policies.activate(id, user);
  }

  @RequirePermissions('sla.policy.deactivate')
  @Post(':id/deactivate')
  deactivate(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.policies.deactivate(id, user);
  }
}
