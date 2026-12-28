import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { RfqPackageService } from './rfq-package.service';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';

class ListDataTransfersQuery {
  @IsOptional()
  @IsUUID()
  insurerId?: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;
}

/**
 * MODULE 6 ITEM 3 — «One screen lists them for an inspection»: every time a customer's data left
 * the office for an insurance company, with the consent it relied on. Read-only; a row is
 * written only by a send, in the send's own transaction.
 */
@ApiTags('data-transfers')
@ReachesBlockedRecords('the register an inspection reads')
@Controller('data-transfers')
export class DataTransferController {
  constructor(private readonly packages: RfqPackageService) {}

  @RequirePermissions('data-transfer.read')
  @Get()
  list(@Query() query: ListDataTransfersQuery) {
    return this.packages.dataTransfers(query);
  }
}
