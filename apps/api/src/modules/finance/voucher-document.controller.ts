import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  StreamableFile,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { DocumentLanguageQueryDto } from '../document-generation/dto/document-language-query.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import type { GeneratedDocument } from './invoice-document.service';
import { VoucherDocumentService } from './voucher-document.service';

/** Module 9 — «A receipt and a payment voucher are printed, as PDF, with their serial number». */
@Controller()
export class VoucherDocumentController {
  constructor(private readonly documents: VoucherDocumentService) {}

  /** Any numbered paper of both books. Which of them the reader's codes open is `mayReadVoucher`'s
   * answer: each of these opens the papers of its own screen and no other. */
  @RequirePermissions(
    'trust-account.read',
    'client-accounting.read',
    'receipt.record',
    'remittance.record',
    'refund.disburse',
    'claim-money.record',
    'cheque.record',
  )
  @Get('vouchers/:id/paper')
  @Header('Content-Type', 'application/pdf')
  async voucher(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: DocumentLanguageQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StreamableFile> {
    return asPdf(await this.documents.voucher(id, query.language, user));
  }

  /** A cheque received and not collected yet: a notice, never a receipt. */
  @RequirePermissions('cheque.record')
  @Get('cheques/:id/paper')
  @Header('Content-Type', 'application/pdf')
  async chequeNotice(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: DocumentLanguageQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StreamableFile> {
    return asPdf(await this.documents.chequeNotice(id, query.language, user));
  }
}

function asPdf({ buffer, fileName }: GeneratedDocument): StreamableFile {
  return new StreamableFile(buffer, {
    disposition: `attachment; filename="${fileName}"`,
  });
}
