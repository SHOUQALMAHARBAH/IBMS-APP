import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProviderOfficeStateService } from './provider-office-state.service';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * MODULE 0 ITEM (j) — the provider dashboard.
 *
 * TWO routes, ONE code, and NO FILTERS ANYWHERE.
 *
 * No query parameters, deliberately: a filter on either route would be a way to ask targeted
 * questions about a named competitor, and the dashboard's job is the platform-wide picture. A reader
 * who wants one office can look at the row. If filtering is ever wanted, it is a decision about
 * what a provider may ask, not a convenience.
 *
 * ⚠️ IT SAID «ONE route» UNTIL OWNER DECISION 173 ROW 22, and the sentence is corrected rather
 * than quietly outgrown. The second route is `declared-act-total`, which carries no parameters and
 * answers one platform-wide figure — so the property this header actually defends is unchanged, and
 * the count in its first line is now true. ⛔ What it must never become is a route that names an
 * office.
 */
@ApiTags('provider')
@Controller('provider/offices')
export class ProviderOfficeStateController {
  constructor(private readonly offices: ProviderOfficeStateService) {}

  @RequirePermissions('provider.office-state.read')
  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    // The ORGANIZATION as well as the actor: item (j)'s gap closure serves this only to the
    // platform operator, and the service is where that is decided.
    return this.offices.list(user.id, user.organizationId);
  }

  /**
   * 🔴 OWNER DECISION 173 ROW 22 — «رقم مجمّع من كل المكاتب، بلا أسماء ولا تفاصيل.»
   *
   * Three platform-wide counts of decision 126's declared acts. NO parameters, so there is nothing
   * to ask about a named office — and nothing to omit, because the relation behind it has no
   * office column at all (migration `20270102140000`).
   *
   * ⛔ A SEPARATE ROUTE RATHER THAN A FIELD ON `GET /provider/offices` — see
   * `ProviderOfficeStateService.declaredActTotal`, which measured what an envelope there would
   * have cost: 12 api e2e assertions that cannot be run on the authoring machine.
   */
  @RequirePermissions('provider.office-state.read')
  @Get('declared-act-total')
  declaredActTotal(@CurrentUser() user: AuthenticatedUser) {
    return this.offices.declaredActTotal(user.id, user.organizationId);
  }
}
