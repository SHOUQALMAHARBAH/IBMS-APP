import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { BlockedRecordsService } from './blocked-records.service';
import {
  ListBlockedRecordsQueryDto,
  OpenBlockedRecordDto,
  RecordCustomerReturnDto,
} from './dto/record-life.dto';
import { ReachesBlockedRecords } from './reaches-blocked-records.decorator';

/** MODULE 11 item 4. `retention.archive.retrieve` has guarded the opening of blocked records since
 * batch 5; the list and the return are the same person's work. */
@ApiTags('blocked-records')
@ReachesBlockedRecords('it is the way in')
@RequirePermissions('retention.archive.retrieve')
@Controller('blocked-records')
export class BlockedRecordsController {
  constructor(private readonly records: BlockedRecordsService) {}

  @RequirePermissions('retention.archive.retrieve')
  @Get()
  list(
    @Query() query: ListBlockedRecordsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.records.list(query, user);
  }

  /**
   * The list written again now instead of at night (module 18, left from module 11 — OWNER DECISION
   * 242). No `:customerId` route answers to one segment, so «refresh» is never read as a customer.
   */
  @RequirePermissions('retention.archive.retrieve')
  @Post('refresh')
  refresh(@CurrentUser() user: AuthenticatedUser) {
    return this.records.refresh(user);
  }

  @RequirePermissions('retention.archive.retrieve')
  @Post(':customerId/open')
  open(
    @Param('customerId') customerId: string,
    @Body() dto: OpenBlockedRecordDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.records.open(customerId, dto, user);
  }

  @RequirePermissions('retention.archive.retrieve')
  @Post(':customerId/return')
  cameBack(
    @Param('customerId') customerId: string,
    @Body() dto: RecordCustomerReturnDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.records.cameBack(customerId, dto.reason, user);
  }
}
