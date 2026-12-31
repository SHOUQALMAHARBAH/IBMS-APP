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
  DecideVoucherCancellationDto,
  RequestVoucherCancellationDto,
  VoucherCancellationsQueryDto,
} from './dto/voucher-cancellation.dto';
import { VoucherCancellationService } from './voucher-cancellation.service';

/** Owner decision 250 — a paper of money is cancelled by two people, and keeps its number. */
@ApiTags('trust-account')
@Controller('trust-account')
export class VoucherCancellationController {
  constructor(private readonly cancellations: VoucherCancellationService) {}

  @RequirePermissions('voucher.cancel.request', 'voucher.cancel.approve')
  @Get('voucher-cancellations')
  list(@Query() query: VoucherCancellationsQueryDto) {
    return this.cancellations.list(query);
  }

  @RequirePermissions('voucher.cancel.request')
  @Post('vouchers/:id/cancellation')
  request(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestVoucherCancellationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cancellations.request(id, dto, user);
  }

  @HttpCode(200)
  @RequirePermissions('voucher.cancel.approve')
  @Post('voucher-cancellations/:id/decision')
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideVoucherCancellationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cancellations.decide(id, dto, user);
  }
}
