import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { InsurerProductReferenceService } from './insurer-product-reference.service';

class SetProductReferenceDto {
  /** Free text, no format rule (owner decision 219). Empty or absent clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  referenceNumber?: string | null;
}

/**
 * 🔴 OWNER DECISION 219 — an insurer's product reference number per line. Read by whoever reads
 * the insurer's file, changed by whoever edits it: the two codes that file already has.
 */
@ApiTags('insurers')
@Controller('insurers/:insurerId/product-references')
export class InsurerProductReferenceController {
  constructor(private readonly references: InsurerProductReferenceService) {}

  @RequirePermissions('insurer.read')
  @Get()
  list(@Param('insurerId') insurerId: string) {
    return this.references.list(insurerId);
  }

  @RequirePermissions('insurer.update')
  @Put(':offeredLineId')
  set(
    @Param('insurerId') insurerId: string,
    @Param('offeredLineId') offeredLineId: string,
    @Body() dto: SetProductReferenceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.references.set(
      insurerId,
      offeredLineId,
      dto.referenceNumber ?? null,
      user.id,
    );
  }
}
