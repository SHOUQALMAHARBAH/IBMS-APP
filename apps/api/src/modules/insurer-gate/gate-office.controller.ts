import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { GateOfficeService } from './gate-office.service';
import { AnswerInformationDto, SendApplicationDto } from './dto/gate.dto';

/**
 * MODULE 19, PART 1 — the OFFICE's routes to the gate.
 *
 * ⛔ NO NEW OFFICE CODE. Sending through the portal is module 6's send and is held by the send's
 * own code; reading what came back is held by the codes that read a request; the application is
 * held by the application's code. A new code here would be one more thing an office has to grant
 * before a thing it already does keeps working.
 */
@ApiTags('insurer-gate')
@Controller('rfq-gate')
export class GateOfficeController {
  constructor(private readonly gate: GateOfficeService) {}

  /** Item 8 — which route each company of a request has, before sending. */
  @RequirePermissions('rfq.read', 'rfq.insurer.update')
  @Get('rfqs/:rfqId/routes')
  routes(
    @Param('rfqId') rfqId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.routes(rfqId, user);
  }

  /** Item 10 — what came back for the employee who sent the request. */
  @RequirePermissions('rfq.read', 'rfq.insurer.update')
  @Get('attention')
  attention(@CurrentUser() user: AuthenticatedUser) {
    return this.gate.attention(user);
  }

  @RequirePermissions('rfq.read', 'rfq.insurer.update')
  @Get('rfq-insurers/:id')
  view(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.gate.view(id, user);
  }

  @RequirePermissions('rfq.insurer.update')
  @Post('rfq-insurers/:id/send')
  send(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.gate.sendThroughPortal(id, user);
  }

  @RequirePermissions('rfq.insurer.update')
  @Post('information-requests/:id/answer')
  answer(
    @Param('id') id: string,
    @Body() dto: AnswerInformationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.answerInformation(
      id,
      {
        answers: dto.answers,
        papers: dto.papers ?? [],
        note: dto.note ?? null,
      },
      user,
    );
  }

  @RequirePermissions('insurance-application.manage')
  @Post('rfq-insurers/:id/application')
  sendApplication(
    @Param('id') id: string,
    @Body() dto: SendApplicationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.sendApplication(
      id,
      {
        applicationReference: dto.applicationReference ?? null,
        requestedStart: dto.requestedStart,
        requestedEnd: dto.requestedEnd,
      },
      user,
    );
  }
}
