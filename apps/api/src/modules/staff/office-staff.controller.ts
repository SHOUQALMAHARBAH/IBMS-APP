import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { streamed } from '../regulatory-returns/regulatory-shared';
import { clientIpForRecord } from '../../common/client-ip';
import {
  DeclareStaffActDto,
  FillVacancyDto,
  OpenVacancyDto,
  StaffActQueryDto,
  SubstituteDto,
  VacancyExtensionDto,
  VacancyStepDto,
  WithdrawVacancyDto,
} from './dto/staff.dto';
import { OfficeStaffService } from './office-staff.service';
import { StaffVacancyGateService } from './staff-vacancy-gate.service';

/** MODULE 16 items 8–11 — `/office-staff`: the vacant posts, their clocks, the minimum staff. */
@ApiTags('staff')
@Controller('office-staff')
export class OfficeStaffController {
  constructor(private readonly staff: OfficeStaffService) {}

  @RequirePermissions('office-vacancy.read')
  @Get()
  view() {
    return this.staff.view();
  }
}

@ApiTags('staff')
@Controller('office-vacancies')
export class OfficeVacancyController {
  constructor(
    private readonly staff: OfficeStaffService,
    private readonly gate: StaffVacancyGateService,
  ) {}

  /** The window of art. 22/د for one act on one record, read when the act was stopped for it. */
  @RequirePermissions('declared-act.staff-vacancy.declare')
  @Get('declarations/window')
  window(@Query() query: StaffActQueryDto) {
    return this.gate.window(query);
  }

  @RequirePermissions('declared-act.staff-vacancy.declare')
  @Post('declarations')
  declare(
    @Body() dto: DeclareStaffActDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.gate.declare(dto, user, clientIpForRecord(request));
  }

  @RequirePermissions('office-vacancy.read')
  @Get(':id/papers/:documentId')
  async paper(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return streamed(await this.staff.paper(id, documentId, user.id), response);
  }

  @RequirePermissions('office-vacancy.manage')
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
    return this.staff.uploadPaper(file, user.id);
  }

  @RequirePermissions('office-vacancy.manage')
  @Post()
  open(@Body() dto: OpenVacancyDto, @CurrentUser() user: AuthenticatedUser) {
    return this.staff.open(dto, user.id);
  }

  @RequirePermissions('office-vacancy.manage')
  @Post(':id/substitute')
  setSubstitute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubstituteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.staff.setSubstitute(id, dto, user.id);
  }

  @RequirePermissions('office-vacancy.manage')
  @Post(':id/central-bank-notice')
  recordNotice(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VacancyStepDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.staff.recordNotice(id, dto, user.id);
  }

  @RequirePermissions('office-vacancy.manage')
  @Post(':id/extension')
  recordExtension(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VacancyExtensionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.staff.recordExtension(id, dto, user.id);
  }

  @RequirePermissions('office-vacancy.manage')
  @Post(':id/filling')
  fill(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FillVacancyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.staff.recordFilling(id, dto, user.id);
  }

  @RequirePermissions('office-vacancy.manage')
  @Post(':id/withdrawal')
  withdraw(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WithdrawVacancyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.staff.withdraw(id, dto, user.id);
  }
}
