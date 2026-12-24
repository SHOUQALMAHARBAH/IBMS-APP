import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { InsurerAgreementService } from './insurer-agreement.service';

/*
 * ITS OWN FILE, because two route specs (`route-role-reach`, `new-permission-mark.config`) read
 * ONE controller prefix per file and the agreement's own controller is pinned by both.
 */

/**
 * The mark on the insurers LIST. Its own route, under the agreement's own two codes — not a
 * field added to `GET /insurers`, which a reader of the list who may not read agreements also
 * receives. The list asks this only for a reader who holds one of the two.
 */
@ApiTags('insurer')
@Controller('insurer-agreements')
export class InsurerAgreementMarksController {
  constructor(private readonly agreements: InsurerAgreementService) {}

  @RequirePermissions('insurer-agreement.read', 'insurer-agreement.manage')
  @Get('suspended')
  suspended() {
    return this.agreements.suspendedInsurerIds();
  }
}
