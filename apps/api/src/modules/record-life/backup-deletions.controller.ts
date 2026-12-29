import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  DecideBackupDeletionDto,
  RequestBackupDeletionDto,
} from './dto/office-records.dto';
import { OfficeRecordsService } from './office-records.service';

/** MODULE 11 item 8 — deleting a backup is a request the office manager answers. */
@ApiTags('backup-deletions')
@Controller('backup-deletions')
export class BackupDeletionsController {
  constructor(private readonly records: OfficeRecordsService) {}

  @RequirePermissions('backup-deletion.request', 'backup-deletion.approve')
  @Get()
  list() {
    return this.records.backupRequests();
  }

  @RequirePermissions('backup-deletion.request')
  @Post()
  request(
    @Body() dto: RequestBackupDeletionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.records.requestBackupDeletion(dto, user);
  }

  @RequirePermissions('backup-deletion.approve')
  @Post(':id/decision')
  decide(
    @Param('id') id: string,
    @Body() dto: DecideBackupDeletionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.records.decideBackupDeletion(id, dto, user);
  }
}
