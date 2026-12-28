import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  PrivacyNoticeCustomersQuery,
  RecordToldDto,
  SendPrivacyNoticeDto,
} from './dto/privacy-notice-delivery.dto';
import { PrivacyNoticeDeliveryService } from './privacy-notice-delivery.service';

/** MODULE 4 item 15 — one code reads the list and sends, because the list exists to be sent from. */
@ApiTags('pdpl')
@Controller('privacy-notice-deliveries')
export class PrivacyNoticeDeliveryController {
  constructor(private readonly deliveries: PrivacyNoticeDeliveryService) {}

  @RequirePermissions('privacy-notice.notify')
  @Get()
  overview() {
    return this.deliveries.overview();
  }

  @RequirePermissions('privacy-notice.notify')
  @Get(':noticeId/customers')
  customers(
    @Param('noticeId') noticeId: string,
    @Query() query: PrivacyNoticeCustomersQuery,
  ) {
    return this.deliveries.customers(
      noticeId,
      query.view === 'TOLD',
      query.page,
    );
  }

  @RequirePermissions('privacy-notice.notify')
  @Post(':noticeId/send')
  @HttpCode(200)
  send(
    @Param('noticeId') noticeId: string,
    @Body() dto: SendPrivacyNoticeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.deliveries.send(noticeId, dto.after ?? null, user);
  }

  @RequirePermissions('privacy-notice.notify')
  @Post(':noticeId/customers/:customerId/told')
  told(
    @Param('noticeId') noticeId: string,
    @Param('customerId') customerId: string,
    @Body() dto: RecordToldDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.deliveries.recordTold(noticeId, customerId, dto, user);
  }
}
