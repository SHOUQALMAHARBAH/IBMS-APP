import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireStepUp } from '../auth/decorators/require-step-up.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { generated } from '../regulatory-returns/regulatory-shared';
import {
  OfficeExportSettingsDto,
  RequestOfficeExportDto,
} from './dto/office-export.dto';
import { OfficeExportService } from './office-export.service';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';

/** Module 11 item 13 — the office's own data, when it leaves. One code for all of it. */
@ApiTags('office-export')
@ReachesBlockedRecords('the copy is of everything the office has')
@Controller('office-data-exports')
export class OfficeExportController {
  constructor(private readonly exports: OfficeExportService) {}

  @RequirePermissions('office-data.export')
  @Get()
  list() {
    return this.exports.list();
  }

  @RequirePermissions('office-data.export')
  @Post()
  request(
    @Body() dto: RequestOfficeExportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.exports.request(dto.reason, user);
  }

  @RequirePermissions('office-data.export')
  @Patch('settings')
  settings(
    @Body() dto: OfficeExportSettingsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.exports.saveSettings(dto, user);
  }

  @RequireStepUp()
  @RequirePermissions('office-data.export')
  @Get(':id/parts/:partId')
  async part(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('partId', ParseUUIDPipe) partId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(await this.exports.part(id, partId, user), response);
  }
}
