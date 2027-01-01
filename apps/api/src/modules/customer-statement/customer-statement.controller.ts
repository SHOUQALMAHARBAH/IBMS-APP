import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { attachmentDisposition } from '../../common/content-disposition.util';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CustomerMessageListService } from './customer-message-list.service';
import { CustomerStatementService } from './customer-statement.service';
import {
  HandOverStatementDto,
  ListCustomerMessagesQuery,
  ListStatementsQuery,
  PrepareStatementDto,
  RecordChannelConsentDto,
  SendStatementDto,
  StatementScheduleDto,
  WithdrawChannelConsentDto,
} from './dto/customer-statement.dto';

/** MODULE 17 — the customer's statement of account, on the office's side. */
@ApiTags('customer-statements')
@Controller('customer-statements')
export class CustomerStatementController {
  constructor(private readonly statements: CustomerStatementService) {}

  @RequirePermissions('customer-statement.prepare')
  @Get()
  list(
    @Query() query: ListStatementsQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.statements.list(query, user);
  }

  @RequirePermissions('customer-statement.prepare')
  @Post()
  prepare(
    @Body() dto: PrepareStatementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.statements.prepare(dto, user);
  }

  @RequirePermissions('customer-statement.schedule.manage')
  @Get('schedule')
  schedule() {
    return this.statements.schedule();
  }

  @RequirePermissions('customer-statement.schedule.manage')
  @Put('schedule')
  saveSchedule(
    @Body() dto: StatementScheduleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.statements.saveSchedule(dto, user);
  }

  @RequirePermissions('customer-statement.prepare')
  @Post('customers/:customerId/email-consent')
  recordConsent(
    @Param('customerId') customerId: string,
    @Body() dto: RecordChannelConsentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.statements.recordConsent(customerId, dto, user);
  }

  @RequirePermissions('customer-statement.prepare')
  @Post('customers/:customerId/email-consent/withdrawal')
  @HttpCode(200)
  withdrawConsent(
    @Param('customerId') customerId: string,
    @Body() dto: WithdrawChannelConsentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.statements.withdrawConsent(customerId, dto, user);
  }

  @RequirePermissions('customer-statement.prepare')
  @Get(':id')
  read(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.statements.read(id, user);
  }

  @RequirePermissions('customer-statement.prepare')
  @Get(':id/file')
  async file(
    @Param('id') id: string,
    @Query('large') large: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { buffer, fileName } = await this.statements.file(
      id,
      large === undefined ? undefined : large === 'true',
      user,
    );
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Length': String(buffer.length),
      'Content-Disposition': attachmentDisposition(fileName),
    });
    return new StreamableFile(buffer);
  }

  @RequirePermissions('customer-statement.prepare')
  @Post(':id/send')
  @HttpCode(200)
  send(
    @Param('id') id: string,
    @Body() dto: SendStatementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.statements.send(id, dto.evenIfArrived ?? false, user);
  }

  @RequirePermissions('customer-statement.prepare')
  @Post(':id/hand-overs')
  handOver(
    @Param('id') id: string,
    @Body() dto: HandOverStatementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.statements.handOver(id, dto, user);
  }
}

/** Item 7 — who was sent what, when, by which channel, and what failed. */
@ApiTags('customer-messages')
@Controller('customer-messages')
export class CustomerMessageListController {
  constructor(private readonly messages: CustomerMessageListService) {}

  @RequirePermissions('customer-message.read')
  @Get()
  list(
    @Query() query: ListCustomerMessagesQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.messages.list(query, user);
  }
}
