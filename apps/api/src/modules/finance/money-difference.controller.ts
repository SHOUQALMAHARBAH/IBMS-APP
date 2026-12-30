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
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  CloseDifferenceDto,
  DifferencesQueryDto,
} from './dto/trust-account.dto';
import { TrustAccountService } from './trust-account.service';

/** MODULE 8 item 13 — every difference in money: shown, and closed by a person with a reason. */
@ApiTags('money-differences')
@Controller('money-differences')
export class MoneyDifferenceController {
  constructor(private readonly trust: TrustAccountService) {}

  @RequirePermissions('reconciliation-exception.investigate')
  @Get()
  list(@Query() query: DifferencesQueryDto) {
    return this.trust.differences(query);
  }

  @RequirePermissions('reconciliation-exception.resolve')
  @HttpCode(200)
  @Post(':id/closing')
  close(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseDifferenceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.trust.closeDifference(id, dto, user);
  }
}
