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
import { RecordCorrespondenceDto } from './dto/regulatory-returns.dto';
import { RegulatorCorrespondenceService } from './regulator-correspondence.service';
import { streamed } from './regulatory-shared';

/** MODULE 12 item 13 — `/regulator-correspondence`: one code files, another reads. */
@ApiTags('regulator-correspondence')
@Controller('regulator-correspondence')
export class RegulatorCorrespondenceController {
  constructor(private readonly letters: RegulatorCorrespondenceService) {}

  @RequirePermissions('regulator-correspondence.record')
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  record(
    @Body() dto: RecordCorrespondenceDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.letters.record(dto, file, user.id);
  }

  @RequirePermissions('regulator-correspondence.read')
  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.letters.list(user.id);
  }

  @RequirePermissions('regulator-correspondence.read')
  @Get(':id/paper')
  async paper(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return streamed(await this.letters.paper(id, user.id), response);
  }
}
