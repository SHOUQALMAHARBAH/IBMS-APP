import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { ListNineRecordQueryDto } from './dto/office-records.dto';
import { OfficeRecordsService } from './office-records.service';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';

/** MODULE 11 items 1 and 8. Read by whoever reads the retention table: these are its records. */
@ApiTags('office-records')
@ReachesBlockedRecords(
  'the nine records are kept through the whole period; the name is left out',
)
@Controller('office-records')
export class OfficeRecordsController {
  constructor(private readonly records: OfficeRecordsService) {}

  @RequirePermissions(
    'retention-schedule.read',
    'retention-schedule.update',
    'retention-schedule.confirm',
  )
  @Get('nine')
  nine() {
    return this.records.nine();
  }

  @RequirePermissions(
    'retention-schedule.read',
    'retention-schedule.update',
    'retention-schedule.confirm',
  )
  @Get('nine/rows')
  rows(@Query() query: ListNineRecordQueryDto) {
    return this.records.listPart(query);
  }

  @RequirePermissions(
    'retention-schedule.read',
    'retention-schedule.update',
    'retention-schedule.confirm',
  )
  @Get('aml')
  aml(@CurrentUser() user: AuthenticatedUser) {
    return this.records.amlRecords(user);
  }

  @RequirePermissions(
    'retention-schedule.read',
    'retention-schedule.update',
    'retention-schedule.confirm',
  )
  @Get('kept-longer')
  keptLonger() {
    return this.records.keptLonger();
  }

  @RequirePermissions(
    'retention-schedule.read',
    'retention-schedule.update',
    'retention-schedule.confirm',
  )
  @Get('documents-without-an-owner')
  documentsWithoutAnOwner(@CurrentUser() user: AuthenticatedUser) {
    return this.records.documentsWithoutAnOwner(user);
  }
}
