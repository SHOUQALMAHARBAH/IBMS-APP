import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { BrokerageStatementService } from './brokerage-statement.service';
import {
  SaveConcentrationThresholdDto,
  StatementFileQueryDto,
  StatementRecordsQueryDto,
  WriteConcentrationReasonDto,
  YearQueryDto,
} from './dto/regulatory-returns.dto';
import { generated } from './regulatory-shared';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';

/**
 * MODULE 12 items 9 and 10 — `/brokerage-statement`: the yearly statement (art. 18/أ/2), the
 * records each figure counted, its Excel and PDF, and the insurers' shares (art. 15/م).
 */
@ApiTags('brokerage-statement')
@ReachesBlockedRecords(
  'the yearly statement equals the reports it is read beside',
)
@Controller('brokerage-statement')
export class BrokerageStatementController {
  constructor(private readonly statements: BrokerageStatementService) {}

  @RequirePermissions('brokerage-statement.read', 'brokerage-statement.manage')
  @Get()
  statement(@Query() query: YearQueryDto) {
    return this.statements.statement(query.year);
  }

  @RequirePermissions('brokerage-statement.read', 'brokerage-statement.manage')
  @Get('records')
  records(@Query() query: StatementRecordsQueryDto) {
    return this.statements.records(query.year, {
      insurerId: query.insurerId,
      line: query.line,
      type: query.type,
    });
  }

  @RequirePermissions('brokerage-statement.read', 'brokerage-statement.manage')
  @Get('file')
  async file(
    @Query() query: StatementFileQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return generated(
      await this.statements.file(query.year, query.format, user),
      response,
    );
  }

  @RequirePermissions('brokerage-statement.read', 'brokerage-statement.manage')
  @Get('concentration')
  concentration(@Query() query: YearQueryDto) {
    return this.statements.concentration(query.year);
  }

  @RequirePermissions('brokerage-statement.manage')
  @Post('concentration-reasons')
  writeReason(
    @Body() dto: WriteConcentrationReasonDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.statements.writeReason(dto, user.id);
  }

  @RequirePermissions('brokerage-statement.manage')
  @Put('concentration-threshold')
  saveThreshold(
    @Body() dto: SaveConcentrationThresholdDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.statements.saveThreshold(dto, user.id);
  }
}
