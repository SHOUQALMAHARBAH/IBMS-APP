import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { SuspicionReportService } from './suspicion-report.service';
import {
  CreateSuspicionReportDto,
  DecideSuspicionReportDto,
  RecordUnitNoticeDto,
  SuspicionListQuery,
} from './dto/aml-program.dto';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';

/**
 * MODULE 15 items 13 and 14 — suspicion reports.
 *
 * ## THE POST HAS NO `@RequirePermissions`, AND THAT IS THE LAW'S OWN SHAPE
 *
 * AML Instructions 2/2016 art. 16/أ puts the duty on «أي موظف فيها»: ANY employee who learns of
 * a suspicion must tell the notification officer. A permission code would be a checkbox an
 * office could leave unticked, and the employee it was unticked for would be unable to do what
 * the article requires of him. Authentication still applies — the global guard covers every
 * route — and the route acts on the caller alone: it files HIS report and answers
 * `{ received: true }`, with no id, so there is nothing of anybody else's it can be asked about
 * and nothing of his own he can read back (art. 16/ج). The precedent is
 * `conflict-of-interest.controller.ts:declare`.
 *
 * ## EVERYTHING ELSE IS `suspicion.manage` AND NOTHING ELSE
 *
 * No read code exists beside it on purpose: reading the register IS the officer's work.
 */
@ApiTags('suspicion-reports')
@ReachesBlockedRecords('the officer’s case does not depend on the relationship')
@Controller('suspicion-reports')
export class SuspicionReportController {
  constructor(private readonly reports: SuspicionReportService) {}

  @Post()
  report(
    @Body() dto: CreateSuspicionReportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reports.report(dto, user);
  }

  @RequirePermissions('suspicion.manage')
  @Get()
  list(@Query() query: SuspicionListQuery) {
    return this.reports.list(query);
  }

  @RequirePermissions('suspicion.manage')
  @Get(':id')
  open(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.reports.open(id, user);
  }

  @RequirePermissions('suspicion.manage')
  @Post(':id/decision')
  decide(
    @Param('id') id: string,
    @Body() dto: DecideSuspicionReportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reports.decide(id, dto, user);
  }

  @RequirePermissions('suspicion.manage')
  @Post(':id/unit-notice')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  recordUnitNotice(
    @Param('id') id: string,
    @Body() dto: RecordUnitNoticeDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reports.recordUnitNotice(id, dto, file, user);
  }

  @RequirePermissions('suspicion.manage')
  @Get(':id/unit-form')
  async unitForm(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.reports.unitForm(id, user);
    response.set({
      'Content-Type': stored.contentType,
      'Content-Length': String(stored.byteSize),
      'Content-Disposition': attachmentDisposition(stored.fileName),
      'X-Content-Sha256': stored.sha256,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(stored.bytes);
  }
}
