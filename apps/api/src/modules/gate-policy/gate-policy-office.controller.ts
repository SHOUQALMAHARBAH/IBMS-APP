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
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { GateDocumentService } from '../insurer-gate/gate-document.service';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  GateReasonDto,
  ReceivePolicyDto,
  TransfersQueryDto,
} from './dto/gate-policy.dto';
import { GateChangeService } from './gate-change.service';
import { GateTransferService } from './gate-transfer.service';
import { fileAnswer } from './gate-file-answer';
import { GatePolicyOfficeService } from './gate-policy-office.service';

/**
 * MODULE 19, PART 2 — the OFFICE's routes. ⛔ No new office code, as in part 1: receiving a policy is issuing
 * one, a change is an endorsement, and the customer's agreement is his decision.
 */
@ApiTags('insurer-gate')
@Controller('rfq-gate')
export class GatePolicyOfficeController {
  constructor(
    private readonly office: GatePolicyOfficeService,
    private readonly changes: GateChangeService,
    private readonly documents: GateDocumentService,
    private readonly transfers: GateTransferService,
  ) {}

  /** MODULE 17 — what each insurer of the portal said about the transfers made to it. */
  @RequirePermissions('remittance.record')
  @Get('transfers')
  listTransfers(
    @Query() query: TransfersQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.transfers.ofOffice(query, user);
  }

  @RequirePermissions('rfq.read', 'rfq.insurer.update', 'policy.issue')
  @Get('rfq-insurers/:id/issuance')
  issuance(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.office.view(id, user);
  }

  @RequirePermissions('client-decision.capture')
  @Post('quotations/:id/customer-agreed')
  customerAgreed(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.office.customerAgreed(id, user);
  }

  @RequirePermissions('policy.issue')
  @Post('policies/:id/receive')
  receive(
    @Param('id') id: string,
    @Body() dto: ReceivePolicyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.office.receive(id, dto, user);
  }

  /** The one who checks a policy finds the mistake; the one who received it may see it first. */
  @RequirePermissions('policy.issue', 'policy.check')
  @Post('policies/:id/return')
  giveBack(
    @Param('id') id: string,
    @Body() dto: GateReasonDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.office.giveBack(id, dto.reason, user);
  }

  /** What the company stated, on the policy's own page. */
  @RequirePermissions('policy.read', 'policy.issue', 'policy.check')
  @Get('office-policies/:id')
  ofPolicy(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.office.ofPolicy(id, user);
  }

  @RequirePermissions('endorsement.create')
  @Post('endorsements/:id/send')
  sendChange(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.changes.send(id, user);
  }

  /** ⛔ A medical paper is refused here unless the reader holds its own code — in the service. */
  @RequirePermissions('rfq.read', 'rfq.insurer.update', 'policy.issue')
  @Get('documents/:id/file')
  async file(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return fileAnswer(await this.documents.open(id, 'OFFICE', user), response);
  }
}
