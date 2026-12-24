import { Body, Controller, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RfqService } from './rfq.service';
import { RfqPackageService } from './rfq-package.service';
import { TransitionRfqInsurerDto } from './dto/transition-rfq-insurer.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/** Process 11-12 — record an insurer's response status on their RFQ
 * submission (viewed / quoted / declined / no response). Separate base path
 * from `rfqs` because a submission is addressed by its own id. The legal
 * move map is enforced by WorkflowTransitionService (A.6). */
@ApiTags('rfq-insurers')
@Controller('rfq-insurers')
export class RfqInsurerController {
  constructor(
    private readonly rfqs: RfqService,
    private readonly packages: RfqPackageService,
  ) {}

  @RequirePermissions('rfq.insurer.update')
  @Post(':id/transition')
  transition(
    @Param('id') id: string,
    @Body() dto: TransitionRfqInsurerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.rfqs.transitionInsurer(id, dto, user);
  }

  /**
   * 🔴 OWNER DECISION 167/11 — «وضع علامة أُرسل» (decision 179 row ١), one company at a time.
   *
   * ⛔ THE SAME PERMISSION AS THE TRANSITION ABOVE, and no code was minted: `rfq.insurer.update`
   * already means «may record the state of this submission», and marking it sent is exactly that.
   * A new code would land with no roles (decision 131) and leave nobody able to send a request —
   * on a route whose whole purpose is to let the officer do what they were already doing.
   *
   * ⛔ AND IT TAKES NO BODY. There is nothing for a caller to choose: the target status is fixed
   * and the send time is NOW, stamped by the server. A DTO carrying the time would let an officer
   * back-date a send, which is the one figure the follow-up clock and the insurer-performance
   * report both read.
   */
  @RequirePermissions('rfq.insurer.update')
  @Post(':id/mark-sent')
  markSent(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.packages.markSent(id, user);
  }
}
