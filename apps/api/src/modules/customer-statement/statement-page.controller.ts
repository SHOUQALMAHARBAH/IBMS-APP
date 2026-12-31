import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CustomerPageRateLimit } from '../../common/rate-limit.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { refuseEmployee } from '../mandate/customer-link.gate';
import {
  CustomerIdentityDto,
  CustomerLinkDto,
} from '../mandate/dto/mandate.dto';
import { StatementPageService } from './statement-page.service';

/** Outside the sign-in wall, and POST so that the token is in a body and never in an address or a log. */
@ApiTags('customer-page')
@Public()
@CustomerPageRateLimit()
@Controller('customer-page/statement')
export class StatementPageController {
  constructor(private readonly page: StatementPageService) {}

  @Post('open')
  @HttpCode(200)
  open(@Body() dto: CustomerLinkDto) {
    return this.page.open(dto.token);
  }

  /** The reading uses the link up, so an employee's session may not do it in his place. */
  @Post('view')
  @HttpCode(200)
  view(@Body() dto: CustomerIdentityDto, @Req() request: Request) {
    refuseEmployee(request);
    return this.page.view(dto.token, dto.digits);
  }
}
