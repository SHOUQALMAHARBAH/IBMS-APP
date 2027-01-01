import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { streamed } from '../regulatory-returns/regulatory-shared';
import {
  CloseTrustAccountDto,
  LedgerQueryDto,
  MatchLineDto,
  OpenTrustAccountDto,
  CurrencyExchangeDto,
  OtherMovementDto,
  PartyLedgerQueryDto,
  UploadStatementDto,
  VouchersQueryDto,
} from './dto/trust-account.dto';
import { TrustAccountService } from './trust-account.service';

/** MODULE 8 part 1 — the money that is not the office's (art. 15/ي، ك). */
@ApiTags('trust-account')
@Controller('trust-account')
export class TrustAccountController {
  constructor(private readonly trust: TrustAccountService) {}

  @RequirePermissions('trust-account.read')
  @Get()
  overview() {
    return this.trust.overview();
  }

  @RequirePermissions('trust-account.manage')
  @Post('accounts')
  open(
    @Body() dto: OpenTrustAccountDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.trust.openAccount(dto, user);
  }

  @RequirePermissions('trust-account.manage')
  @Post('accounts/:id/closing')
  close(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseTrustAccountDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.trust.closeAccount(id, dto, user);
  }

  /** The account of every customer, or of every insurer, inside the one bank account. */
  @RequirePermissions('trust-account.read')
  @Get('ledger')
  ledger(@Query() query: LedgerQueryDto) {
    return this.trust.ledger(query);
  }

  @RequirePermissions('trust-account.read')
  @Get('ledger/party')
  party(@Query() query: PartyLedgerQueryDto) {
    return this.trust.party(query);
  }

  /** Art. 17/أ/٧ — the numbered receipts and payments. */
  @RequirePermissions('trust-account.read', 'voucher.cancel.request')
  @Get('vouchers')
  vouchers(@Query() query: VouchersQueryDto) {
    return this.trust.vouchers(query);
  }

  /** Art. 15/ك — a movement of another purpose, with its reason. */
  @RequirePermissions('trust-account.manage')
  @Post('currency-exchanges')
  exchange(
    @Body() dto: CurrencyExchangeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.trust.exchange(dto, user);
  }

  @RequirePermissions('trust-account.manage')
  @Post('other-movements')
  recordOther(
    @Body() dto: OtherMovementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.trust.recordOther(dto, user);
  }

  /** Reads the bank's file and shows its lines. Nothing is stored. */
  @HttpCode(200)
  @RequirePermissions('trust-account.manage')
  @Post('statements/preview')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 2_097_152, files: 1 } }),
  )
  preview(@UploadedFile() file: Express.Multer.File | undefined) {
    return this.trust.readStatement(file);
  }

  @RequirePermissions('trust-account.manage')
  @Post('accounts/:id/statements')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 2_097_152, files: 1 } }),
  )
  upload(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadStatementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.trust.uploadStatement(id, file, dto, user);
  }

  @RequirePermissions('trust-account.read')
  @Get('statements')
  statements() {
    return this.trust.statements();
  }

  @RequirePermissions('trust-account.read')
  @Get('statements/:id')
  statement(@Param('id', ParseUUIDPipe) id: string) {
    return this.trust.statement(id);
  }

  @RequirePermissions('trust-account.read')
  @Get('statements/:id/file')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return streamed(await this.trust.statementFile(id, user), response);
  }

  /** Compares every line still open with every paper still open, gross to gross. */
  @HttpCode(200)
  @RequirePermissions('trust-account.manage')
  @Post('statements/:id/matching')
  match(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.trust.match(id, user);
  }

  @HttpCode(200)
  @RequirePermissions('trust-account.manage')
  @Post('statement-lines/:id/match')
  matchLine(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MatchLineDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.trust.matchLine(id, dto, user);
  }
}
