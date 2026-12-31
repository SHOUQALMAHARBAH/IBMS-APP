import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CustomerPageRateLimit } from '../../common/rate-limit.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { refuseEmployee } from './customer-link.gate';
import { CustomerPageService } from './customer-page.service';
import {
  CustomerAnswerDto,
  CustomerIdentityDto,
  CustomerLinkDto,
} from './dto/mandate.dto';

/**
 * PART 2 — outside the sign-in wall. POST throughout, so the token is in a body and not in an address a
 * proxy or a log would keep.
 */
@ApiTags('customer-page')
@Public()
@CustomerPageRateLimit()
@Controller('customer-page')
export class CustomerPageController {
  constructor(private readonly page: CustomerPageService) {}

  @Post('open')
  @HttpCode(200)
  open(@Body() dto: CustomerLinkDto) {
    return this.page.open(dto.token);
  }

  @Post('view')
  @HttpCode(200)
  view(@Body() dto: CustomerIdentityDto) {
    return this.page.view(dto.token, dto.digits);
  }

  @Post('answer')
  @HttpCode(200)
  answer(@Body() dto: CustomerAnswerDto, @Req() request: Request) {
    refuseEmployee(request);
    return this.page.answer(dto.token, dto.digits, dto.answer);
  }

  @Post('withdrawal')
  @HttpCode(200)
  withdraw(@Body() dto: CustomerIdentityDto, @Req() request: Request) {
    refuseEmployee(request);
    return this.page.withdraw(dto.token, dto.digits);
  }
}
