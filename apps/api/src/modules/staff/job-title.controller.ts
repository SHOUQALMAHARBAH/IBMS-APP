import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JobTitleDto } from './dto/staff.dto';
import { JobTitleService } from './job-title.service';

/**
 * MODULE 16 item 1 — `/job-titles`: the office's own words for its posts.
 *
 * Whoever records or corrects an employee CHOOSES a title, so the list is read under those codes
 * too; only `job-title.manage` changes it.
 */
@ApiTags('staff')
@Controller('job-titles')
export class JobTitleController {
  constructor(private readonly titles: JobTitleService) {}

  @RequirePermissions('job-title.manage', 'employee.create', 'employee.update')
  @Get()
  list() {
    return this.titles.list();
  }

  @RequirePermissions('job-title.manage')
  @Post()
  create(@Body() dto: JobTitleDto, @CurrentUser() user: AuthenticatedUser) {
    return this.titles.create(dto, user.id);
  }

  @RequirePermissions('job-title.manage')
  @Patch(':id')
  reword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: JobTitleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.titles.reword(id, dto, user.id);
  }

  @HttpCode(200)
  @RequirePermissions('job-title.manage')
  @Post(':id/retirement')
  retire(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.titles.setRetired(id, true, user.id);
  }

  @HttpCode(200)
  @RequirePermissions('job-title.manage')
  @Post(':id/return')
  bringBack(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.titles.setRetired(id, false, user.id);
  }
}
