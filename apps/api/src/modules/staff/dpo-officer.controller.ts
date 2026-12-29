import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { streamed } from '../regulatory-returns/regulatory-shared';
import {
  EndOfficerDto,
  OfficerConditionDto,
  OfficerDto,
  UpdateOfficerDto,
} from './dto/staff.dto';
import { DpoOfficerService } from './dpo-officer.service';

/** MODULE 16 items 12 and 13 — `/data-protection-officers`: a record, never an account. */
@ApiTags('staff')
@Controller('data-protection-officers')
export class DpoOfficerController {
  constructor(private readonly officers: DpoOfficerService) {}

  @RequirePermissions('dpo-officer.read')
  @Get()
  view() {
    return this.officers.view();
  }

  @RequirePermissions('dpo-officer.read')
  @Get(':id/papers/:documentId')
  async paper(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return streamed(
      await this.officers.paper(id, documentId, user.id),
      response,
    );
  }

  /** OWNER DECISION 242/5 — the office's people, for choosing an inside officer's account. */
  @RequirePermissions('dpo-officer.manage')
  @Get('accounts')
  accounts() {
    return this.officers.accounts();
  }

  @RequirePermissions('dpo-officer.manage')
  @Post('papers')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  uploadPaper(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.officers.uploadPaper(file, user.id);
  }

  @RequirePermissions('dpo-officer.manage')
  @Post()
  create(@Body() dto: OfficerDto, @CurrentUser() user: AuthenticatedUser) {
    return this.officers.create(dto, user.id);
  }

  @RequirePermissions('dpo-officer.manage')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOfficerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.officers.update(id, dto, user.id);
  }

  @RequirePermissions('dpo-officer.manage')
  @Post(':id/conditions')
  recordCondition(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OfficerConditionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.officers.recordCondition(id, dto, user.id);
  }

  @RequirePermissions('dpo-officer.manage')
  @Post(':id/ending')
  end(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EndOfficerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.officers.end(id, dto, user.id);
  }
}
