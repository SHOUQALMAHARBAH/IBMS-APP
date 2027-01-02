import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CarriedPaymentService } from './carried-payment.service';
import {
  DecideCarriedPaymentDto,
  PayCarriedPremiumDto,
  RequestCarriedPaymentDto,
} from './dto/carried-payment.dto';

/** Owner decision 252/8 — the office pays the insurer a premium it carried: asked for, approved, then recorded. */
@ApiTags('unpaid-premiums')
@Controller('unpaid-premiums')
export class CarriedPaymentController {
  constructor(private readonly payments: CarriedPaymentService) {}

  @RequirePermissions('carried-premium.pay.request')
  @Post(':instalmentId/insurer-payments')
  ask(
    @Param('instalmentId', ParseUUIDPipe) instalmentId: string,
    @Body() dto: RequestCarriedPaymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.payments.ask(instalmentId, dto, user);
  }

  @HttpCode(200)
  @RequirePermissions('carried-premium.pay.approve')
  @Post('insurer-payments/:id/decision')
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideCarriedPaymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.payments.decide(id, dto, user);
  }

  /** The money left the office's own account. */
  @RequirePermissions('carried-premium.pay.request')
  @Post('insurer-payments/:id/payment')
  pay(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PayCarriedPremiumDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.payments.pay(id, dto, user);
  }
}
