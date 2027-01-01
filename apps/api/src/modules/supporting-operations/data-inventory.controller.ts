import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { DataInventoryService } from './data-inventory.service';
import { CreateDataSetDto, UpdateDataSetDto } from './dto/data-inventory.dto';

/** The data-protection officer keeps it (PRIV-SOP-02 step 9), with whoever keeps the office's assets. */
@ApiTags('supporting-operations')
@Controller('data-inventory')
export class DataInventoryController {
  constructor(private readonly inventory: DataInventoryService) {}

  @RequirePermissions('ropa.manage', 'information-asset.manage')
  @Get()
  list() {
    return this.inventory.list();
  }

  @RequirePermissions('ropa.manage', 'information-asset.manage')
  @Post()
  create(
    @Body() dto: CreateDataSetDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.inventory.create(dto, user.id);
  }

  @RequirePermissions('ropa.manage', 'information-asset.manage')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDataSetDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.inventory.update(id, dto, user.id);
  }

  @RequirePermissions('ropa.manage', 'information-asset.manage')
  @Post(':id/review')
  review(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.inventory.review(id, user.id);
  }
}
