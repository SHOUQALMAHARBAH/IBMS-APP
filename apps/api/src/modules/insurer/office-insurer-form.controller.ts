import { refusal } from '../../common/domain-refusal-codes';
import {
  BadRequestException,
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
  ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { OfficeInsurerFormService } from './office-insurer-form.service';
import { MapOfficeInsurerFormDto } from './dto/map-office-insurer-form.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { validationExceptionFactory } from '../../common/validation-failures';
import { attachmentDisposition } from '../../common/content-disposition.util';

/**
 * What the TRANSPORT accepts, deliberately above what a form may be (2 MiB).
 *
 * Multer refuses an over-limit upload with a bare 413 before any code of ours runs, and a bare
 * 413 has no Arabic reason. So the transport lets a file up to 8 MiB arrive and the reader
 * refuses anything over 2 MiB with `WORD_FORM_FILE_TOO_LARGE` — a sentence the uploader can
 * read. Past 8 MiB the request is cut off, which the screen prevents by checking the size first.
 */
const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

/**
 * The multipart `payload` field is JSON text, so the global pipe never sees its inside. The SAME
 * rules are applied by hand — whitelist, no unknown property, the per-field failure codes — so a
 * form saved with its file is checked exactly as one saved without.
 */
const payloadPipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  exceptionFactory: validationExceptionFactory,
});

async function parsePayload(raw: unknown): Promise<MapOfficeInsurerFormDto> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(typeof raw === 'string' ? raw : '');
  } catch {
    throw new BadRequestException(
      refusal(
        'FORM_MAPPING_PAYLOAD_UNREADABLE',
        'The multipart field "payload" must be the form mapping as JSON.',
      ),
    );
  }
  return (await payloadPipe.transform(parsed, {
    type: 'body',
    metatype: MapOfficeInsurerFormDto,
  })) as MapOfficeInsurerFormDto;
}

class ListOfficeFormsQueryDto {
  /** A line id from EITHER catalogue. Omit it for every line this office has mapped. */
  @IsOptional()
  @IsUUID()
  lineId?: string;
}

class ResolveFormQueryDto {
  /** Required here: "which form do I submit against" is a question about one line. */
  @IsUUID()
  lineId!: string;
}

/**
 * Q9 — this office's OWN insurer form mappings.
 *
 * Nested under `/insurers/:insurerId` rather than sitting beside `/insurer-masters`, and the path
 * is the statement: these forms belong to an office's RELATIONSHIP with a company, not to the
 * company. The same nesting is why no route here takes an office id — the tenant-scoped client
 * supplies it, and a route that accepted one would be a route that could be asked for another
 * office's forms.
 *
 * ## The permissions are deliberately not the global ones
 *
 * `insurer.form.map` gates the SHARED mapping, and the grid's own reason for withholding it from
 * the office administrator is that "the mapping becomes the form every other office submits
 * against". That reason does not apply to a row one office can read, so this endpoint has its own
 * code — `insurer.office-form.map` — which the office administrator may legitimately hold.
 * Folding them together would force a choice between denying an administrator their own office's
 * forms and granting them a platform-wide write.
 *
 * Reads are `insurer.read`: these are this office's own records about its own insurer, which is
 * exactly what that code already covers, and a second read code would gate nothing extra.
 */
@ApiTags('insurer')
@Controller('insurers/:insurerId/form-templates')
export class OfficeInsurerFormController {
  constructor(private readonly forms: OfficeInsurerFormService) {}

  @RequirePermissions('insurer.read')
  @Get()
  list(
    @Param('insurerId') insurerId: string,
    @Query() query: ListOfficeFormsQueryDto,
  ) {
    return this.forms.list(insurerId, query.lineId);
  }

  /**
   * The mapping to submit against for one line — this office's own if it has one, otherwise the
   * shared mapping off the insurer's catalogue entry, otherwise null. The response names its
   * `source`, because the two are not interchangeable to anything that offers an edit control.
   *
   * A LITERAL segment, so it is declared before any `:templateId` route would be if one is ever
   * added: Nest matches in declaration order, and a literal behind a parameter route is
   * unreachable. The global registry's controller carries the same note for the same reason.
   */
  @RequirePermissions('insurer.read')
  @Get('resolved')
  resolve(
    @Param('insurerId') insurerId: string,
    @Query() query: ResolveFormQueryDto,
  ) {
    return this.forms.resolve(insurerId, query.lineId);
  }

  @RequirePermissions('insurer.office-form.map')
  @Post()
  map(
    @Param('insurerId') insurerId: string,
    @Body() dto: MapOfficeInsurerFormDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.map(insurerId, dto, user.id);
  }

  /**
   * OWNER DECISION 215 — read an insurer's Word form and PROPOSE its fields. Saves nothing.
   * Same permission as saving a form: only somebody who may map one is shown a proposal.
   */
  @RequirePermissions('insurer.office-form.map')
  @Post('word/propose')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  proposeFromWord(
    @Param('insurerId') insurerId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.forms.proposeFromWord(insurerId, file);
  }

  /** The reviewed fields, with the file they were read from: an ordinary form version. */
  @RequirePermissions('insurer.office-form.map')
  @Post('word')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  async mapFromWord(
    @Param('insurerId') insurerId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('payload') payload: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.mapFromWord(
      insurerId,
      await parsePayload(payload),
      file,
      user.id,
    );
  }

  /** The original file of one version — «downloaded by whoever may read the form». */
  @RequirePermissions('insurer.read')
  @Get(':templateId/source')
  async source(
    @Param('insurerId') insurerId: string,
    @Param('templateId') templateId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.forms.sourceFile(insurerId, templateId);
    response.set({
      'Content-Type': stored.contentType,
      'Content-Length': String(stored.byteSize),
      'Content-Disposition': attachmentDisposition(stored.fileName),
      'X-Content-Sha256': stored.sha256,
      // A stored file is served as a download and never rendered in the office's origin.
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(stored.bytes);
  }
}
