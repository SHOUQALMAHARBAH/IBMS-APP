import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined } from '../../common/dto.util';
import {
  CollectionService,
  type InsurerTransferView,
  type InstalmentToRemitView,
} from './collection.service';
import { InsurerTransferDto } from './dto/insurer-transfer.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

class InstalmentsToRemitQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  insurerId?: string;
}

/**
 * Module 8 part 3 item 8 — one transfer to an insurer may cover several instalments, and says which.
 * Finance's own: `remittance.record`, the code the one-instalment route on the invoice asks for.
 */
@ApiTags('finance')
@Controller('insurer-transfers')
export class InsurerTransferController {
  constructor(private readonly collection: CollectionService) {}

  /** What a transfer may carry: collected, matched, and still owing the insurer something. */
  @RequirePermissions('remittance.record')
  @Get('instalments-to-remit')
  instalmentsToRemit(
    @Query() query: InstalmentsToRemitQueryDto,
  ): Promise<InstalmentToRemitView[]> {
    return this.collection.instalmentsToRemit(query.insurerId);
  }

  @RequirePermissions('remittance.record')
  @Post()
  transfer(
    @Body() dto: InsurerTransferDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<InsurerTransferView> {
    return this.collection.transferToInsurer(dto, user);
  }
}
