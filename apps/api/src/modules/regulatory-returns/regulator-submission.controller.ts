import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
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
import {
  RecordSubmissionDto,
  SaveYearEndDto,
  YearQueryDto,
} from './dto/regulatory-returns.dto';
import { RegulatorSubmissionService } from './regulator-submission.service';
import { streamed } from './regulatory-shared';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';

/**
 * MODULE 12 items 8 and 11 — `/regulator-submissions`: the five yearly items of art. 18/أ, the
 * office's financial year end, and the licensed lines with no business.
 */
@ApiTags('regulator-submissions')
@ReachesBlockedRecords('a line is idle or not by every contract of the year')
@Controller('regulator-submissions')
export class RegulatorSubmissionController {
  constructor(private readonly submissions: RegulatorSubmissionService) {}

  @RequirePermissions(
    'regulator-submission.read',
    'regulator-submission.manage',
  )
  @Get()
  overview(@Query() query: YearQueryDto) {
    return this.submissions.overview(query.year);
  }

  @RequirePermissions(
    'regulator-submission.read',
    'regulator-submission.manage',
  )
  @Get('idle-lines')
  idleLines() {
    return this.submissions.idleLines();
  }

  @RequirePermissions('regulator-submission.manage')
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  record(
    @Body() dto: RecordSubmissionDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.submissions.record(dto, file, user.id);
  }

  @RequirePermissions('regulator-submission.manage')
  @Put('year-end')
  saveYearEnd(
    @Body() dto: SaveYearEndDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.submissions.saveYearEnd(dto, user.id);
  }

  @RequirePermissions(
    'regulator-submission.read',
    'regulator-submission.manage',
  )
  @Get(':id/paper')
  async paper(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return streamed(await this.submissions.paper(id, user.id), response);
  }
}
