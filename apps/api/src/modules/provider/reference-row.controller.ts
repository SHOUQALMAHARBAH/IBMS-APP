import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { ReferenceRowService } from './reference-row.service';

/** The provider's reference lists, every row with its state. His existing code for what he enters for
 * every office at once opens them, so no code is minted. */
@ApiTags('provider')
@Controller('reference-rows')
export class ReferenceRowController {
  constructor(private readonly rows: ReferenceRowService) {}

  @RequirePermissions('provider.legal-value.declare')
  @Get(':list')
  list(@Param('list') list: string) {
    return this.rows.list(list);
  }

  /** How many records carry the row, for the sentence read before it is stopped. */
  @RequirePermissions('provider.legal-value.declare')
  @Get(':list/:id/use')
  use(@Param('list') list: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.rows.use(list, id);
  }

  @RequirePermissions('provider.legal-value.declare')
  @HttpCode(200)
  @Post(':list/:id/stop')
  stop(
    @Param('list') list: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.rows.setStopped(list, id, true, user);
  }

  @RequirePermissions('provider.legal-value.declare')
  @HttpCode(200)
  @Post(':list/:id/restart')
  restart(
    @Param('list') list: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.rows.setStopped(list, id, false, user);
  }
}
