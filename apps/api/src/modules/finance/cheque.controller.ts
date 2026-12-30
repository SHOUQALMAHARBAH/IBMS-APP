import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { clientIpForRecord } from '../../common/client-ip';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { streamed } from '../regulatory-returns/regulatory-shared';
import { ChequeService } from './cheque.service';
import {
  ChequeInstalmentsQueryDto,
  ChequesQueryDto,
  ChequeStepDto,
  RecordChequeDto,
} from './dto/cheque.dto';

/** MODULE 8 part 2 — the cheques an office received and wrote. */
@ApiTags('cheques')
@Controller('cheques')
export class ChequeController {
  constructor(private readonly cheques: ChequeService) {}

  @RequirePermissions('cheque.record')
  @Get()
  list(@Query() query: ChequesQueryDto) {
    return this.cheques.list(query);
  }

  /** The instalments of one customer a cheque may pay, each with what no other cheque covers yet. */
  @RequirePermissions('cheque.record')
  @Get('instalments')
  instalments(@Query() query: ChequeInstalmentsQueryDto) {
    return this.cheques.instalmentsOf(query.customerId);
  }

  @RequirePermissions('cheque.record')
  @Post()
  record(
    @Body() dto: RecordChequeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.cheques.record(dto, user, clientIpForRecord(request));
  }

  @RequirePermissions('cheque.record')
  @Post(':id/steps')
  step(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChequeStepDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cheques.step(id, dto, user);
  }

  @RequirePermissions('cheque.record')
  @Get(':id/picture')
  async picture(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return streamed(await this.cheques.picture(id, user), response);
  }
}
