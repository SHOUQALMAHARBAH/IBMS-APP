import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PepDeclarationService } from './pep-declaration.service';
import { ByCustomerQuery, RecordPepDeclarationDto } from './module15.dto';

/**
 * MODULE 15 item 8 (owner decision 224/2) — what the customer answered about prominent public
 * positions. The system performs no check and this route claims none.
 */
@ApiTags('pep-declarations')
@Controller('pep-declarations')
export class PepDeclarationController {
  constructor(private readonly declarations: PepDeclarationService) {}

  @RequirePermissions('customer.360-view.read', 'customer.pep.declare')
  @Get()
  forCustomer(
    @Query() query: ByCustomerQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.declarations.forCustomer(query.customerId, user);
  }

  @RequirePermissions('customer.pep.declare')
  @Post()
  record(
    @Body() dto: RecordPepDeclarationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.declarations.record(dto, user);
  }
}
