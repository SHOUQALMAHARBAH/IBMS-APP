import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { ConsentService } from './consent.service';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';
import { CreateConsentRecordDto } from './dto/create-consent-record.dto';
import {
  ConfirmConsentWithdrawalDto,
  RecordWithdrawalToldDto,
  WithdrawNotForContractDto,
} from './dto/consent-withdrawal.dto';
import { ListConsentRecordsQueryDto } from './dto/list-consent-records-query.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * M03 (backlog Part D §5.1, Process #52) — Consent Management. Capture a
 * consent decision at a defined touchpoint and withdraw it through a
 * two-step request / confirm flow (`consent.service.ts`'s header). Every
 * route is `consent.manage` (`[SALES_RELATIONSHIP_OFFICER,
 * PLACEMENT_TECHNICAL_OFFICER, CLAIMS_OFFICER, DATA_PROTECTION_OFFICER]`) —
 * the global `PermissionsGuard` / `@CurrentUser` cover it.
 */
@ApiTags('pdpl')
@Controller('consent-records')
export class ConsentController {
  constructor(private readonly consent: ConsentService) {}

  // The service lets one purpose through for a blocked file and refuses every other.
  @ReachesBlockedRecords(
    'a former customer agrees to longer keeping after his relationship ended',
  )
  @RequirePermissions('consent.manage')
  @Post()
  create(
    @Body() dto: CreateConsentRecordDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consent.create(dto, user.id);
  }

  @RequirePermissions('consent.manage')
  @Post(':id/request-withdrawal')
  requestWithdrawal(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consent.requestWithdrawal(id, user.id);
  }

  @RequirePermissions('consent.manage')
  @Post(':id/confirm-withdrawal')
  confirmWithdrawal(
    @Param('id') id: string,
    @Body() dto: ConfirmConsentWithdrawalDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consent.confirmWithdrawal(id, dto, user.id);
  }

  @RequirePermissions('consent.manage')
  @Post('not-for-contract/withdrawal')
  withdrawNotForContract(
    @Body() dto: WithdrawNotForContractDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consent.withdrawNotForContract(dto, user.id);
  }

  @RequirePermissions('consent.manage')
  @Post(':id/withdrawal-told')
  recordWithdrawalTold(
    @Param('id') id: string,
    @Body() dto: RecordWithdrawalToldDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.consent.recordWithdrawalTold(id, dto, user.id);
  }

  @RequirePermissions('consent.manage')
  @Get()
  list(@Query() query: ListConsentRecordsQueryDto) {
    return this.consent.list(query);
  }

  @RequirePermissions('consent.manage')
  @Get(':id')
  get(@Param('id') id: string) {
    return this.consent.get(id);
  }

  /**
   * OWNER DECISION 242/4 — the signed consent paper, where one was uploaded. Served here and
   * nowhere else: its category is one the general document register neither lists nor opens.
   */
  @RequirePermissions('consent.manage')
  @Get(':id/signed-paper')
  async signedPaper(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const paper = await this.consent.openSignedPaper(id, user.id);
    response.set({
      'Content-Type': paper.contentType,
      'Content-Length': String(paper.byteSize),
      'Content-Disposition': attachmentDisposition(paper.fileName),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(paper.bytes);
  }
}
