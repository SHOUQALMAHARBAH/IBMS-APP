import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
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
  RecordViolationDto,
  RecordViolationReportDto,
} from './dto/regulatory-returns.dto';
import { InsurerViolationService } from './insurer-violation.service';
import { streamed } from './regulatory-shared';

/** MODULE 12 item 12 — `/insurer-violations` (art. 15/ص, art. 19/أ/6). */
@ApiTags('insurer-violations')
@Controller('insurer-violations')
export class InsurerViolationController {
  constructor(private readonly violations: InsurerViolationService) {}

  @RequirePermissions('insurer-violation.read', 'insurer-violation.manage')
  @Get()
  list() {
    return this.violations.list();
  }

  @RequirePermissions('insurer-violation.manage')
  @Get('insurers')
  insurers() {
    return this.violations.insurers();
  }

  @RequirePermissions('insurer-violation.manage')
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  record(
    @Body() dto: RecordViolationDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.violations.record(dto, file, user.id);
  }

  @RequirePermissions('insurer-violation.manage')
  @Post(':id/report')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  recordReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordViolationReportDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.violations.recordReport(id, dto, file, user.id);
  }

  @RequirePermissions('insurer-violation.read', 'insurer-violation.manage')
  @Get(':id/paper')
  async paper(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return streamed(await this.violations.paper(id, user.id), response);
  }
}
