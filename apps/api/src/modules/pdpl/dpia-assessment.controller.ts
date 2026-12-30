import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { DpiaAssessmentService } from './dpia-assessment.service';
import {
  CreateDpiaAssessmentDto,
  DpiaOfficerPaperDto,
  DpiaOpenedAtDto,
  ListDpiaAssessmentsQuery,
  SignDpiaAssessmentDto,
  UpdateDpiaAssessmentDto,
} from './dto/dpia-assessment.dto';

/** Whoever fills the form or signs it has to be able to read it. */
export const DPIA_READ_CODES = [
  'dpia-assessment.read',
  'dpia-assessment.manage',
  'dpia-assessment.sign',
] as const;

/** MODULE 11 item 9 — the full impact assessment, on the directorate's own form. */
@ApiTags('pdpl')
@Controller('dpia-assessments')
export class DpiaAssessmentController {
  constructor(private readonly assessments: DpiaAssessmentService) {}

  @RequirePermissions(...DPIA_READ_CODES)
  @Get()
  list(@Query() query: ListDpiaAssessmentsQuery) {
    return this.assessments.list(query);
  }

  /** The form's own words. Before `:id`, so that the word is never read as an id. */
  @RequirePermissions(...DPIA_READ_CODES)
  @Get('official-form')
  officialForm() {
    return this.assessments.officialForm();
  }

  @RequirePermissions(...DPIA_READ_CODES)
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.assessments.get(id, user);
  }

  @RequirePermissions('dpia-assessment.manage')
  @Post()
  create(
    @Body() dto: CreateDpiaAssessmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessments.create(dto, user);
  }

  @RequirePermissions('dpia-assessment.manage')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDpiaAssessmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessments.update(id, dto, user);
  }

  @RequirePermissions('dpia-assessment.manage')
  @Post(':id/complete')
  complete(
    @Param('id') id: string,
    @Body() dto: DpiaOpenedAtDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessments.complete(id, dto.openedAt, user);
  }

  @RequirePermissions('dpia-assessment.sign')
  @Post(':id/signatures')
  sign(
    @Param('id') id: string,
    @Body() dto: SignDpiaAssessmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessments.sign(id, dto, user);
  }

  /** OWNER DECISION 242/6 — «تقييم جديد من هذا»: a new assessment from a closed one, unsigned. */
  @RequirePermissions('dpia-assessment.manage')
  @Post(':id/copy')
  copy(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.assessments.copy(id, user);
  }

  /** OWNER DECISION 242/5 — the paper an officer from outside the office signed his row on. */
  @RequirePermissions('dpia-assessment.sign')
  @Post(':id/officer-paper')
  signOfficerRowOnPaper(
    @Param('id') id: string,
    @Body() dto: DpiaOfficerPaperDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessments.signOfficerRowOnPaper(id, dto, user);
  }

  /** That paper, for whoever may read the assessment. Served here and nowhere else. */
  @RequirePermissions(...DPIA_READ_CODES)
  @Get(':id/officer-paper')
  async officerPaper(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const paper = await this.assessments.openOfficerPaper(id, user);
    response.set({
      'Content-Type': paper.contentType,
      'Content-Length': String(paper.byteSize),
      'Content-Disposition': attachmentDisposition(paper.fileName),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(paper.bytes);
  }

  @RequirePermissions(...DPIA_READ_CODES)
  @Get(':id/sheet')
  @Header('Content-Type', 'application/pdf')
  async sheet(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StreamableFile> {
    const { bytes, fileName } = await this.assessments.sheet(id, user);
    return new StreamableFile(bytes, {
      disposition: `attachment; filename="${fileName}"`,
    });
  }
}
