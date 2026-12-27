import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { NationalListService } from './national-list.service';
import { ImportNationalListDto, RejectNationalImportDto } from './module15.dto';

/**
 * MODULE 15 item 4 — the Jordanian national list, imported by hand: file, issue date, who
 * imported, preview, publish. ⛔ No scraping and no commercial provider.
 *
 * ⚠️ One file per request, limits as literals — `multipart-upload-exposure.inventory.spec.ts`.
 */
@ApiTags('watchlist-national')
@Controller('watchlist-national/imports')
export class NationalListController {
  constructor(private readonly national: NationalListService) {}

  @RequirePermissions('watchlist.national.import', 'sanctions.screen')
  @Get()
  list() {
    return this.national.list();
  }

  @RequirePermissions('watchlist.national.import')
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  import(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: ImportNationalListDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.national.import(file, dto.issuedOn, user);
  }

  @RequirePermissions('watchlist.national.import', 'sanctions.screen')
  @Get(':id')
  preview(@Param('id') id: string) {
    return this.national.preview(id);
  }

  @RequirePermissions('watchlist.national.import')
  @Post(':id/publish')
  publish(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.national.publish(id, user);
  }

  @RequirePermissions('watchlist.national.import')
  @Post(':id/reject')
  reject(
    @Param('id') id: string,
    @Body() dto: RejectNationalImportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.national.reject(id, dto.reason, user);
  }
}
