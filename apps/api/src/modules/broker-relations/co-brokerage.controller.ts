import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
import { BrokerRelationsService } from './broker-relations.service';
import {
  CoBrokerageListQuery,
  CompleteCoBrokerageDto,
  RecordCoBrokerageDto,
  UploadCoBrokeragePaperDto,
} from './dto/broker-relations.dto';

const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

@ApiTags('co-brokerage-agreements')
@Controller('co-brokerage-agreements')
export class CoBrokerageController {
  constructor(private readonly relations: BrokerRelationsService) {}

  @RequirePermissions('co-brokerage.read', 'co-brokerage.manage')
  @Get()
  list(
    @Query() query: CoBrokerageListQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.listCoBrokerage(query, user);
  }

  /**
   * One paper of a case, on its own. An agreement may arrive with three papers and an upload
   * route takes ONE file (the premise `multipart-upload-exposure.inventory.spec.ts` holds), so
   * each is sent here first and the agreement is then recorded naming them.
   */
  @RequirePermissions('co-brokerage.manage')
  @Post('papers')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  uploadPaper(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadCoBrokeragePaperDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.uploadCoBrokeragePaper(file, dto.customerId, user);
  }

  @RequirePermissions('co-brokerage.manage')
  @Post()
  record(
    @Body() dto: RecordCoBrokerageDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.recordCoBrokerage(dto, user);
  }

  @RequirePermissions('co-brokerage.manage')
  @Patch(':id')
  complete(
    @Param('id') id: string,
    @Body() dto: CompleteCoBrokerageDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.completeCoBrokerage(id, dto, user);
  }

  /** Before `papers/:documentId`, so that the word is never read as an id. */
  @RequirePermissions('co-brokerage.read', 'co-brokerage.manage')
  @Get('papers/unattached')
  loosePapers(@CurrentUser() user: AuthenticatedUser) {
    return this.relations.loosePapers(user);
  }

  @RequirePermissions('co-brokerage.read', 'co-brokerage.manage')
  @Get('papers/:documentId')
  async paper(
    @Param('documentId') documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.relations.coBrokeragePaper(documentId, user);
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
