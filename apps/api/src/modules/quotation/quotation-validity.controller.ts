import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { QuotationValidityService } from './quotation-validity.service';
import { ConfirmQuotationValidityDto } from './dto/confirm-quotation-validity.dto';

class ByOpportunityQuery {
  @IsUUID()
  opportunityId!: string;
}

/**
 * MODULE 6 ITEM 9 — whether each quotation of an opportunity still stands, and the company's
 * confirmation when one has ended. Read by whoever reads quotations or records the customer's
 * decision; written by whoever records the quotation or the decision. No new code.
 */
@ApiTags('quotation-validity')
@Controller('quotation-validity')
export class QuotationValidityController {
  constructor(private readonly validity: QuotationValidityService) {}

  @RequirePermissions('quotation.read', 'client-decision.capture')
  @Get()
  list(
    @Query() query: ByOpportunityQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.validity.forOpportunity(query.opportunityId, user);
  }

  @RequirePermissions('quotation.capture', 'client-decision.capture')
  @Post('confirmations')
  confirm(
    @Body() dto: ConfirmQuotationValidityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.validity.confirm(dto, user);
  }
}
