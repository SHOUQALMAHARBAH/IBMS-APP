import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { attachmentDisposition } from '../../common/content-disposition.util';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  AsOpenedDto,
  BlankPaperQuery,
  BuildFormDto,
  GradeForQuery,
  ListFormsQuery,
  NewFormDto,
  RenameFormDto,
  SaveReviewDto,
  SetUsesDto,
} from './dto/office-form.dto';
import { OfficeFormManageService } from './office-form-manage.service';

/** What the transport lets in, above what a form may be, so that the refusal is a sentence and not a 413. */
const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

const ONE_FILE = FileInterceptor('file', {
  limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
});

export function sendFile(
  response: Response,
  file: { bytes: Buffer; contentType: string; fileName: string },
): StreamableFile {
  response.set({
    'Content-Type': file.contentType,
    'Content-Length': String(file.bytes.byteLength),
    'Content-Disposition': attachmentDisposition(file.fileName),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  return new StreamableFile(file.bytes);
}

/** OWNER DECISION 249 — the office's forms: the owner's fourteen and its own. */
@ApiTags('office-forms')
@Controller('office-forms')
export class OfficeFormController {
  constructor(private readonly forms: OfficeFormManageService) {}

  @RequirePermissions('office-form.manage')
  @Get()
  list(@Query() query: ListFormsQuery) {
    return this.forms.list(query.purpose);
  }

  @RequirePermissions('office-form.manage')
  @Get('uses')
  uses() {
    return this.forms.uses();
  }

  @RequirePermissions('office-form.manage')
  @Put('uses')
  setUses(@Body() dto: SetUsesDto, @CurrentUser() user: AuthenticatedUser) {
    return this.forms.setUses(dto, user);
  }

  @RequirePermissions('office-form.manage')
  @Get('grade')
  grade(@Query() query: GradeForQuery) {
    return this.forms.gradeFor(query);
  }

  /** A Word file is read into boxes; a PDF or a picture is kept as a paper. */
  @RequirePermissions('office-form.manage')
  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ONE_FILE)
  upload(
    @Body() dto: NewFormDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.upload(dto, file, user);
  }

  @RequirePermissions('office-form.manage')
  @Post('built')
  build(@Body() dto: BuildFormDto, @CurrentUser() user: AuthenticatedUser) {
    return this.forms.build(dto, user);
  }

  @RequirePermissions('office-form.manage')
  @Get('versions/:versionId')
  version(@Param('versionId') versionId: string) {
    return this.forms.readVersion(versionId);
  }

  @RequirePermissions('office-form.manage')
  @Put('versions/:versionId')
  save(
    @Param('versionId') versionId: string,
    @Body() dto: SaveReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.saveReview(versionId, dto, user);
  }

  @RequirePermissions('office-form.manage')
  @Delete('versions/:versionId')
  discard(
    @Param('versionId') versionId: string,
    @Query() { stamp }: AsOpenedDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.discard(versionId, stamp, user);
  }

  @RequirePermissions('office-form.manage')
  @Post('versions/:versionId/activate')
  activate(
    @Param('versionId') versionId: string,
    @Body() { stamp }: AsOpenedDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.activate(versionId, stamp, user);
  }

  @RequirePermissions('office-form.manage')
  @Get('versions/:versionId/page')
  page(@Param('versionId') versionId: string) {
    return this.forms.page(versionId);
  }

  @RequirePermissions('office-form.manage')
  @Get('versions/:versionId/file')
  async file(
    @Param('versionId') versionId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    return sendFile(response, await this.forms.sourceFile(versionId));
  }

  /** The empty paper. Whoever fills the forms prints it too, for a customer who writes by hand. */
  @RequirePermissions('office-form.manage', 'office-application.fill')
  @Get('versions/:versionId/blank')
  async blank(
    @Param('versionId') versionId: string,
    @Query() query: BlankPaperQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    return sendFile(
      response,
      await this.forms.blank(versionId, query.format ?? 'pdf'),
    );
  }

  @RequirePermissions('office-form.manage')
  @Get(':id')
  read(@Param('id') id: string) {
    return this.forms.read(id);
  }

  @RequirePermissions('office-form.manage')
  @Patch(':id')
  rename(
    @Param('id') id: string,
    @Body() dto: RenameFormDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.rename(id, dto.name, user);
  }

  /** With a file: another paper. Without one: the version in use, copied to be changed. */
  @RequirePermissions('office-form.manage')
  @Post(':id/versions')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ONE_FILE)
  newVersion(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.newVersion(id, file, user);
  }
}
