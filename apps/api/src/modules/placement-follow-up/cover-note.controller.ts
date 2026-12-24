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
import { PlacementFollowUpService } from './placement-follow-up.service';
import {
  ByOpportunityOptionalQuery,
  RecordCoverNoteDto,
} from './dto/placement-follow-up.dto';

/*
 * The transport ceiling, above the store's own 2 MiB on purpose: multer cutting a 3 MB upload
 * off would answer a generic 413, and the service's `COVER_NOTE_FILE_TOO_LARGE` — which says the
 * limit in Arabic — would never be reached. The same figure the two module 5 upload routes use.
 */
const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

/**
 * MODULE 6 ITEM 14 — the cover note: issued by the company, uploaded by the office stamped, with
 * its start and end by hour and minute, linked to the accepted quotation before a policy exists.
 */
@ApiTags('cover-notes')
@Controller('cover-notes')
export class CoverNoteController {
  constructor(private readonly followUp: PlacementFollowUpService) {}

  @RequirePermissions('cover-note.read', 'cover-note.manage')
  @Get()
  list(
    @Query() query: ByOpportunityOptionalQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.followUp.listCoverNotes(query, user);
  }

  @RequirePermissions('cover-note.manage')
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  record(
    @Body() dto: RecordCoverNoteDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.followUp.recordCoverNote(dto, file, user);
  }

  @RequirePermissions('cover-note.read', 'cover-note.manage')
  @Get(':id/file')
  async file(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.followUp.coverNoteFile(id, user);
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
