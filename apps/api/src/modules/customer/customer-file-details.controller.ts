import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CustomerFileDetailsService } from './customer-file-details.service';
import {
  CreateInsuredPersonDto,
  CustomerFileDetailsDto,
  UpdateUboDto,
} from './dto/customer-file-details.dto';

/**
 * MODULE 3 PART 1 (owner decision 213/1) — completing a customer's file after it is saved.
 *
 * ⚠️ REGISTERED BEFORE `CustomerController` in the module: `GET /customers/form-lists` would
 * otherwise be read as `GET /customers/:id`.
 *
 * ⛔ No new permission code. Each route sits on the code that already governs that part of the file:
 * `customer.update` for the customer, `ubo.record` for an owner.
 */
@ApiTags('customers')
@Controller('customers')
export class CustomerFileDetailsController {
  constructor(private readonly details: CustomerFileDetailsService) {}

  /** The countries and the legal forms, by Arabic name — reference data every customer form and the
   * list's own filters choose from. */
  @RequirePermissions(
    'customer.read',
    'customer.create',
    'customer.update',
    'ubo.record',
    'customer.bulk-import',
    // The same countries, for the transfers of data abroad and the register that reads them.
    'cross-border-transfer.approve',
    'dpo-workspace.view',
  )
  @Get('form-lists')
  formLists() {
    return this.details.formLists();
  }

  @RequirePermissions('customer.update')
  @Patch(':id/file-details')
  update(
    @Param('id') id: string,
    @Body() dto: CustomerFileDetailsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.details.update(id, dto, user);
  }

  @RequirePermissions('ubo.record')
  @Patch(':id/ubos/:uboId')
  updateUbo(
    @Param('id') id: string,
    @Param('uboId') uboId: string,
    @Body() dto: UpdateUboDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.details.updateUbo(id, uboId, dto, user);
  }

  @RequirePermissions('customer.360-view.read')
  @Get(':id/insured-persons')
  listInsuredPersons(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.details.listInsuredPersons(id, user);
  }

  @RequirePermissions('customer.update')
  @Post(':id/insured-persons')
  addInsuredPerson(
    @Param('id') id: string,
    @Body() dto: CreateInsuredPersonDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.details.addInsuredPerson(id, dto, user);
  }
}
