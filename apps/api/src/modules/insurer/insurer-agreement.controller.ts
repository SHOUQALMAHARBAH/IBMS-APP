import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InsurerAgreementService } from './insurer-agreement.service';
import { RecordInsurerAgreementDto } from './dto/record-insurer-agreement.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * MODULE 5 PART 1 — THE OFFICE'S AGREEMENT WITH AN INSURER (owner decision 211).
 *
 * SINGULAR — `/agreement`, not `/agreements` — and the path is the decision: «سجل واحد لكل
 * شركة». There is one agreement per company; what multiplies is its VERSIONS, which the read
 * returns as `history`. So there is no `:agreementId` route: nothing addresses an old version to
 * change it, because nothing may.
 *
 * ## THE TWO CODES ARE NEW, AND HELD BY NO ROLE IN ANY REAL OFFICE (her answer 6)
 *
 * `insurer-agreement.read` and `insurer-agreement.manage`. The read admits the manage code too:
 * a person who may change the terms may see them, and refusing the screen's own reader its own
 * record is decision 170's defect.
 *
 * ## ⛔ THE COMMISSION RATE IS NOT SERVED HERE, TO ANYBODY (her answer 7)
 *
 * See `insurer-agreement.config.ts`. The rates stay on `GET /commission/agreements`, behind the
 * codes that route has always asked for.
 */
@ApiTags('insurer')
@Controller('insurers/:insurerId/agreement')
export class InsurerAgreementController {
  constructor(private readonly agreements: InsurerAgreementService) {}

  @RequirePermissions('insurer-agreement.read', 'insurer-agreement.manage')
  @Get()
  read(@Param('insurerId') insurerId: string) {
    return this.agreements.read(insurerId);
  }

  @RequirePermissions('insurer-agreement.manage')
  @Post()
  record(
    @Param('insurerId') insurerId: string,
    @Body() dto: RecordInsurerAgreementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.agreements.record(insurerId, dto, user.id);
  }
}
