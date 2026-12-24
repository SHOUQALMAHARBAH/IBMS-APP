import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { QuotationValidityService } from './quotation-validity.service';

class ByRfqQuery {
  @IsUUID()
  rfqId!: string;
}

/**
 * 🔴 OWNER DECISION 175 — the three lists a quotation on THIS request's line picks from: what a
 * sum insured is a sum of, the named perils, and the extensions. Words and codes travel with the
 * answer, so the screen needs no second lookup and no other gate is widened.
 */
@ApiTags('coverage-terms')
@Controller('coverage-terms')
export class CoverageTermsController {
  constructor(private readonly validity: QuotationValidityService) {}

  @RequirePermissions(
    'quotation.capture',
    'quotation.negotiate',
    'quotation.read',
  )
  @Get()
  forRfq(@Query() query: ByRfqQuery, @CurrentUser() user: AuthenticatedUser) {
    return this.validity.coverageTerms(query.rfqId, user);
  }
}
