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
import { BrokerRelationsService } from './broker-relations.service';
import {
  RecordWindDownArrangementDto,
  WindDownListQuery,
} from './dto/broker-relations.dto';

const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

/**
 * MODULE 13 item 6 — the contracts served after the office's licence was suspended or cancelled
 * (art. 22/ي). It warns and records; ⛔ it blocks nothing, and it is not a licence gate.
 */
@ApiTags('license-wind-down')
@Controller('license-wind-down')
export class LicenseWindDownController {
  constructor(private readonly relations: BrokerRelationsService) {}

  @RequirePermissions('license.wind-down.read', 'license.wind-down.manage')
  @Get()
  list(
    @Query() query: WindDownListQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.windDown(query, user);
  }

  @RequirePermissions('license.wind-down.manage')
  @Post(':policyId/arrangements')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  recordArrangement(
    @Param('policyId') policyId: string,
    @Body() dto: RecordWindDownArrangementDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.recordWindDownArrangement(policyId, dto, file, user);
  }

  @RequirePermissions('license.wind-down.read', 'license.wind-down.manage')
  @Get('papers/:documentId')
  async paper(
    @Param('documentId') documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.relations.windDownPaper(documentId, user);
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
