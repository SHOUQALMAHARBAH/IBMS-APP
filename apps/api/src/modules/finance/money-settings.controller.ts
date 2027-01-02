import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  CreateBarredKindDto,
  SwitchMeansDto,
  UpdateBarredKindDto,
} from './dto/money-settings.dto';
import {
  MONEY_DECLARATIONS,
  MoneyDeclarationService,
  type MoneyDeclarationName,
} from './money-declaration.service';
import { MoneySettingsService } from './money-settings.service';

const WINDOW_NAMES = Object.fromEntries(
  Object.keys(MONEY_DECLARATIONS).map((name) => [name, name]),
);

/** MODULE 8 items 3 and 10 — how the office is paid, and whose premium it does not receive. */
@ApiTags('money-settings')
@Controller('money-settings')
export class MoneySettingsController {
  constructor(
    private readonly settings: MoneySettingsService,
    private readonly declarations: MoneyDeclarationService,
  ) {}

  /** Every form that records money asks this. */
  @RequirePermissions(
    'money-settings.manage',
    'receipt.record',
    'remittance.record',
    'refund.disburse',
    'cheque.record',
    'claim-money.record',
    'trust-account.manage',
    'carried-premium.pay.request',
  )
  @Get('payment-means')
  means() {
    return this.settings.means();
  }

  @RequirePermissions('money-settings.manage')
  @Put('payment-means/:code')
  switchMeans(
    @Param('code') means: string,
    @Body() dto: SwitchMeansDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settings.switchMeans(means, dto.on, user);
  }

  @RequirePermissions('money-settings.manage')
  @Get('barred-kinds')
  barredKinds() {
    return this.settings.barredKinds();
  }

  @RequirePermissions('money-settings.manage')
  @Post('barred-kinds')
  createBarredKind(
    @Body() dto: CreateBarredKindDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settings.createBarredKind(dto, user);
  }

  @RequirePermissions('money-settings.manage')
  @Patch('barred-kinds/:id')
  updateBarredKind(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBarredKindDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settings.updateBarredKind(id, dto, user);
  }

  /** The words of a declared window (decision 126): the article, the acknowledgement, the hint. */
  @RequirePermissions(
    'receipt.record',
    'cheque.record',
    'declared-act.barred-premium.declare',
    'declared-act.unpaid-premium.declare',
    'customer-fee.record',
  )
  @Get('declarations/:kind')
  declaration(
    @Param('kind', new ParseEnumPipe(WINDOW_NAMES)) name: MoneyDeclarationName,
  ) {
    return this.declarations.window(name);
  }
}
