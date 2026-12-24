import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RfqPackageService } from './rfq-package.service';

/**
 * MODULE 6 ITEMS 1, 2 AND 4 — per company on a request: is there a consent that names it, is its
 * agreement suspended, and whose response time does it carry. Read by the person who sends.
 *
 * ⚠️ The suspension reaches a holder of `rfq.insurer.update` here, who need not hold an
 * agreement code: owner decision 217 says the warning is shown INSIDE the request for quotes,
 * and a warning its reader is not sent is not shown. Two facts only — suspended, and the note.
 */
@ApiTags('rfqs')
@Controller('rfqs')
export class RfqSendReadinessController {
  constructor(private readonly packages: RfqPackageService) {}

  @RequirePermissions('rfq.insurer.update')
  @Get(':id/send-readiness')
  readiness(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.packages.readiness(id, user);
  }
}
