import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsMoneyString } from '../../common/is-money-string.validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { OfficeSettingsService } from './office-settings.service';

class SetCapitalSplitDto {
  @IsMoneyString({
    message: 'generalAmount must be a JOD amount with at most 3 decimal places',
  })
  generalAmount!: string;

  @IsMoneyString({
    message: 'lifeAmount must be a JOD amount with at most 3 decimal places',
  })
  lifeAmount!: string;
}

/**
 * MODULE 6 PART 0 ITEM (f) — the office's paid-up capital per type (general, life), as field 45
 * of the v5 field report wants it shown. Held by the code that already manages the licence
 * record the capital belongs to.
 */
@ApiTags('office-capital-split')
@Controller('office-capital-split')
export class OfficeCapitalSplitController {
  constructor(private readonly settings: OfficeSettingsService) {}

  @RequirePermissions('license.manage')
  @Get()
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.settings.capitalSplit(user);
  }

  @RequirePermissions('license.manage')
  @Put()
  set(@Body() dto: SetCapitalSplitDto, @CurrentUser() user: AuthenticatedUser) {
    return this.settings.setCapitalSplit(
      dto.generalAmount,
      dto.lifeAmount,
      user,
    );
  }
}
