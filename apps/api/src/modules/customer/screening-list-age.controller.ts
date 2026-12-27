import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ScreeningListAgeService } from './screening-list-age.service';
import { UpdateListAgeDto } from './module15.dto';

/** MODULE 15 item 5 (owner decision 224/3) — how old a list may be, set by each office. */
@ApiTags('screening-list-age')
@Controller('screening-list-age')
export class ScreeningListAgeController {
  constructor(private readonly listAge: ScreeningListAgeService) {}

  @RequirePermissions(
    'sanctions.screen',
    'screening.list-age.manage',
    'watchlist.national.import',
  )
  @Get()
  view() {
    return this.listAge.view();
  }

  @RequirePermissions('screening.list-age.manage')
  @Patch()
  update(
    @Body() dto: UpdateListAgeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.listAge.update(dto, user);
  }
}
