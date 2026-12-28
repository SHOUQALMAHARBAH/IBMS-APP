import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { RecordOpeningBalanceDto } from './dto/record-opening-balance.dto';
import { OpeningBalanceService } from './opening-balance.service';

/** Module 7 item 16 (decision 198). It is read, collected and cancelled where an invoice is. */
@ApiTags('finance')
@Controller('opening-balances')
export class OpeningBalanceController {
  constructor(private readonly openingBalances: OpeningBalanceService) {}

  @RequirePermissions('opening-balance.record')
  @Post()
  record(
    @Body() dto: RecordOpeningBalanceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.openingBalances.record(dto, user);
  }
}
