import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { FormOperation } from '@ibms/db';
import { attachmentDisposition } from '../../common/content-disposition.util';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ReadsARecord } from '../record-life/reads-a-record.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  OpenPaperDto,
  PrintApplicationDto,
  SignedCopyDto,
} from '../office-form/dto/filled-form.dto';
import { OperationPaperDto } from './dto/operation-form.dto';
import { EVERY_PAPER_CODE } from './operation-facts.service';
import { OperationPaperService } from './operation-paper.service';

const OPERATION = new ParseEnumPipe(FormOperation);

/**
 * The printed paper of a record: which of these codes counts is the record's own, and the service asks it.
 */
@ApiTags('operation-papers')
@Controller('operation-papers')
@RequirePermissions(...EVERY_PAPER_CODE)
export class OperationPaperController {
  constructor(private readonly papers: OperationPaperService) {}

  @Get(':operation/:recordId')
  view(
    @Param('operation', OPERATION) operation: FormOperation,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.papers.view(operation, recordId, user);
  }

  @Put(':operation/:recordId')
  save(
    @Param('operation', OPERATION) operation: FormOperation,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body() dto: OperationPaperDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.papers.save(
      operation,
      recordId,
      dto.answers,
      dto.openedAt,
      user,
    );
  }

  @Post(':operation/:recordId/print')
  @ReadsARecord()
  @HttpCode(200)
  async print(
    @Param('operation', OPERATION) operation: FormOperation,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body() dto: PrintApplicationDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return served(
      await this.papers.print(operation, recordId, dto, user),
      response,
    );
  }

  @Post(':operation/:recordId/signed')
  @HttpCode(200)
  sign(
    @Param('operation', OPERATION) operation: FormOperation,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body() dto: SignedCopyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.papers.sign(operation, recordId, dto.paperId, user);
  }

  /** ⛔ A reason travels in the body and never in an address: an address is written to the log. */
  @Post(':operation/:recordId/signed/open')
  @ReadsARecord()
  @HttpCode(200)
  async openSigned(
    @Param('operation', OPERATION) operation: FormOperation,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body() dto: OpenPaperDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return served(
      await this.papers.openSigned(operation, recordId, dto.reason, user),
      response,
    );
  }
}

function served(
  file: { bytes: Buffer; contentType: string; fileName: string },
  response: Response,
): StreamableFile {
  response.set({
    'Content-Type': file.contentType,
    'Content-Disposition': attachmentDisposition(file.fileName),
  });
  return new StreamableFile(file.bytes);
}
