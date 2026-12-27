import {
  Body,
  Controller,
  Get,
  Param,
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
import { attachmentDisposition } from '../../common/content-disposition.util';
import { AmlProgramService } from './aml-program.service';
import {
  DesignateOfficerDto,
  RecordAssessmentDto,
  RecordAssessmentSubmissionDto,
  UpdateOfficerDto,
} from './dto/aml-program.dto';

interface ServedPaper {
  contentType: string;
  byteSize: number;
  sha256: string;
  fileName: string;
  bytes: Uint8Array;
}

function streamed(stored: ServedPaper, response: Response): StreamableFile {
  response.set({
    'Content-Type': stored.contentType,
    'Content-Length': String(stored.byteSize),
    'Content-Disposition': attachmentDisposition(stored.fileName),
    'X-Content-Sha256': stored.sha256,
    'X-Content-Type-Options': 'nosniff',
  });
  return new StreamableFile(stored.bytes);
}

/**
 * MODULE 15 items 12 and 15 — the notification officer and his deputy (AML Instructions 2/2016
 * art. 15 as amended) and the yearly risk assessment (art. 13/د). It records and declares what
 * is missing; ⛔ it blocks nothing.
 */
@ApiTags('aml-program')
@Controller('aml-program')
export class AmlProgramController {
  constructor(private readonly program: AmlProgramService) {}

  /** Item 9 — the instructions' own figures, read-only; there is no write beside this. */
  @RequirePermissions('aml.program.read', 'aml.program.manage')
  @Get('instruction-figures')
  instructionFigures() {
    return this.program.instructionFigures();
  }

  @RequirePermissions('aml.program.read', 'aml.program.manage')
  @Get('officers')
  officers(@CurrentUser() user: AuthenticatedUser) {
    return this.program.officers(user);
  }

  @RequirePermissions('aml.program.manage')
  @Get('assignable-users')
  assignableUsers() {
    return this.program.assignableUsers();
  }

  @RequirePermissions('aml.program.manage')
  @Post('officers')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  designate(
    @Body() dto: DesignateOfficerDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.program.designate(dto, file, user);
  }

  @RequirePermissions('aml.program.manage')
  @Patch('officers/:id')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  updateOfficer(
    @Param('id') id: string,
    @Body() dto: UpdateOfficerDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.program.updateOfficer(id, dto, file, user);
  }

  @RequirePermissions('aml.program.read', 'aml.program.manage')
  @Get('officers/:id/paper')
  async officerPaper(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return streamed(await this.program.officerPaper(id, user), response);
  }

  @RequirePermissions('aml.program.read', 'aml.program.manage')
  @Get('assessments')
  assessments(@CurrentUser() user: AuthenticatedUser) {
    return this.program.assessments(user);
  }

  @RequirePermissions('aml.program.manage')
  @Post('assessments')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  recordAssessment(
    @Body() dto: RecordAssessmentDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.program.recordAssessment(dto, file, user);
  }

  @RequirePermissions('aml.program.manage')
  @Patch('assessments/:id')
  recordSubmission(
    @Param('id') id: string,
    @Body() dto: RecordAssessmentSubmissionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.program.recordSubmission(id, dto, user);
  }

  @RequirePermissions('aml.program.read', 'aml.program.manage')
  @Get('assessments/:id/paper')
  async assessmentPaper(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return streamed(await this.program.assessmentPaper(id, user), response);
  }
}
