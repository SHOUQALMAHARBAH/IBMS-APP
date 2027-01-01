import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { generated } from '../regulatory-returns/regulatory-shared';
import { IssuePrivacyReportDto } from './dto';
import { PrivacyReportService } from './privacy-report.service';

@ApiTags('privacy-report')
@Controller('privacy-report')
export class PrivacyReportController {
  constructor(private readonly reports: PrivacyReportService) {}

  @RequirePermissions('privacy-report.issue')
  @Get()
  overview(@CurrentUser() actor: AuthenticatedUser) {
    return this.reports.overview(actor);
  }

  @RequirePermissions('privacy-report.issue')
  @Post()
  issue(
    @Body() dto: IssuePrivacyReportDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reports.issue(dto, actor);
  }

  @RequirePermissions('privacy-report.issue')
  @Get(':id')
  one(@Param('id', ParseUUIDPipe) id: string) {
    return this.reports.one(id);
  }

  @RequirePermissions('privacy-report.issue')
  @Get(':id/file')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(await this.reports.file(id, actor), response);
  }
}
