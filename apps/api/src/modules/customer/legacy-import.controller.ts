import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UnprocessableEntityException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { refusal } from '../../common/domain-refusal-codes';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  AnswerBroughtInPoliciesDto,
  CorrectImportRowDto,
  ListImportBatchesQueryDto,
  ListImportRowsQueryDto,
} from './dto/legacy-import.dto';
import { ImportPoliciesService } from './import/import-policies.service';
import { ImportReportService } from './import/import-report.service';
import { LegacyImportService } from './legacy-import.service';

/** What the transport accepts before the reader answers with the real limit in Arabic. */
const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;
const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * MODULE 3, ITEMS 7–12.
 *
 * Two people use these routes and they are rarely the same person: whoever brings the file in
 * (`customer.bulk-import`) and whoever corrects a refused row (`customer-import.correct`, with a
 * customer code beside it — the service asks for the second one). Both read the report.
 */
@ApiTags('legacy-import')
@Controller('imports')
export class LegacyImportController {
  constructor(
    private readonly legacyImport: LegacyImportService,
    private readonly report: ImportReportService,
    private readonly policies: ImportPoliciesService,
  ) {}

  @RequirePermissions('customer.bulk-import')
  @Get('customers/template')
  async template(
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return workbook(
      response,
      'قالب استيراد العملاء.xlsx',
      await this.legacyImport.template(),
    );
  }

  @RequirePermissions('customer.bulk-import')
  @Post('customers')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  importCustomers(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ id: string }> {
    if (!file) {
      throw new UnprocessableEntityException(
        refusal(
          'IMPORT_FILE_NOT_ATTACHED',
          'Attach the filled template as a multipart field named "file".',
        ),
      );
    }
    return this.legacyImport.import(file, user);
  }

  @RequirePermissions('customer.bulk-import', 'customer-import.correct')
  @Get('customers/batches')
  listBatches(@Query() query: ListImportBatchesQueryDto) {
    return this.report.listBatches(query);
  }

  // Whoever answers for its policies opens it too: the name of the file and its figures, never a refused row.
  @RequirePermissions(
    'customer.bulk-import',
    'customer-import.correct',
    'policy.check',
  )
  @Get('customers/batches/:id')
  getBatch(@Param('id') id: string) {
    return this.report.getBatch(id);
  }

  @RequirePermissions('customer.bulk-import', 'customer-import.correct')
  @Get('customers/batches/:id/rows')
  listRows(
    @Param('id') id: string,
    @Query() query: ListImportRowsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.report.listRows(id, query, user);
  }

  @RequirePermissions('customer.bulk-import', 'customer-import.correct')
  @Get('customers/batches/:id/refused')
  async refusedFile(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { fileName, bytes } = await this.report.refusedFile(id, user);
    return workbook(response, fileName, bytes);
  }

  @RequirePermissions(
    'customer.bulk-import',
    'customer-import.correct',
    'policy.check',
  )
  @Get('customers/batches/:id/policies')
  listPolicies(
    @Param('id') id: string,
    @Query() query: ListImportBatchesQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.list(id, query, user);
  }

  @RequirePermissions('customer.bulk-import', 'customer-import.correct')
  @Post('customers/batches/:id/policies/request')
  @HttpCode(200)
  askForPolicies(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.ask(id, user);
  }

  @RequirePermissions('customer.bulk-import', 'customer-import.correct')
  @Post('customers/policies/:rowId/leave-out')
  @HttpCode(200)
  leavePolicyOut(
    @Param('rowId') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.leaveOut(id, user);
  }

  /** «يراجع الوثائق بعد إصدارها»: the same person looks at the ones brought in, before they are created. */
  @RequirePermissions('policy.check')
  @Post('customers/policy-requests/:requestId/answer')
  @HttpCode(200)
  answerForPolicies(
    @Param('requestId') id: string,
    @Body() dto: AnswerBroughtInPoliciesDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.answer(id, dto, user);
  }

  @RequirePermissions('customer-import.correct')
  @Get('customers/rows/:rowId')
  openRow(@Param('rowId') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.report.openRow(id, user);
  }

  @RequirePermissions('customer-import.correct')
  @Post('customers/rows/:rowId/correct')
  @HttpCode(200)
  correctRow(
    @Param('rowId') id: string,
    @Body() dto: CorrectImportRowDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.report.correct(id, dto, user);
  }

  @RequirePermissions('customer-import.correct')
  @Post('customers/rows/:rowId/drop')
  @HttpCode(204)
  dropRow(@Param('rowId') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.report.drop(id, user);
  }
}

function workbook(
  response: Response,
  fileName: string,
  bytes: Buffer,
): StreamableFile {
  response.set({
    'Content-Type': XLSX,
    'Content-Length': String(bytes.byteLength),
    'Content-Disposition': attachmentDisposition(fileName),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  return new StreamableFile(bytes);
}
