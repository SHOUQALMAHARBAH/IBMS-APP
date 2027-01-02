import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CustomerMoneyService } from './customer-money.service';

/** ط٢١٦ — what was asked of one customer, paid, left and late, by insurance, with his claims beside it. */
@ApiTags('customer-money')
@Controller('customer-money')
export class CustomerMoneyController {
  constructor(private readonly money: CustomerMoneyService) {}

  /** ⛔ Whoever may read his account already: the book of accounts, or his statement. */
  @RequirePermissions('client-accounting.read', 'customer-statement.prepare')
  @Get(':customerId')
  of(
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.money.of(customerId, user);
  }
}
