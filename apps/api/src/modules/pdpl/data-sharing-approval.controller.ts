import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DataSharingApprovalService } from './data-sharing-approval.service';
import {
  ApproveDataSharingDto,
  CreateDataSharingApprovalDto,
  DataSharingNoteDto,
} from './dto/create-data-sharing-approval.dto';
import { ListDataSharingApprovalsQueryDto } from './dto/list-data-sharing-approvals-query.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/** M08 — Third Parties & Data Sharing. `data-sharing.request` (maker) gates
 * create; `data-sharing.approve` (DPO, checker) gates approve/decline.
 * Reads accept either permission — a requester checking on their own
 * pending request needs to see it too. */
@ApiTags('pdpl')
@Controller('data-sharing-approvals')
export class DataSharingApprovalController {
  constructor(private readonly dataSharing: DataSharingApprovalService) {}

  @RequirePermissions('data-sharing.request')
  @Post()
  create(
    @Body() dto: CreateDataSharingApprovalDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dataSharing.create(dto, user.id);
  }

  @RequirePermissions('data-sharing.request', 'data-sharing.approve')
  @Get()
  list(
    @Query() query: ListDataSharingApprovalsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dataSharing.list(query, user.id);
  }

  /** The boxes of the office's own PRIV-FRM-09, for whoever writes a request. */
  @RequirePermissions('data-sharing.request')
  @Get('form')
  form() {
    return this.dataSharing.form();
  }

  /** PRIV-SOP-06, section 10 — its two figures, for the quarter of today. */
  @RequirePermissions('data-sharing.request', 'data-sharing.approve')
  @Get('channels')
  channels() {
    return this.dataSharing.channels();
  }

  @RequirePermissions('data-sharing.request', 'data-sharing.approve')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dataSharing.get(id, user.id);
  }

  /** What the officer asked for, answered by whoever made the request. */
  @RequirePermissions('data-sharing.request')
  @Patch(':id')
  answer(
    @Param('id') id: string,
    @Body() dto: CreateDataSharingApprovalDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dataSharing.answer(id, dto, user.id);
  }

  @RequirePermissions('data-sharing.approve')
  @Post(':id/ask')
  ask(
    @Param('id') id: string,
    @Body() dto: DataSharingNoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dataSharing.ask(id, dto.note, user.id);
  }

  @RequirePermissions('data-sharing.approve')
  @Post(':id/approve')
  approve(
    @Param('id') id: string,
    @Body() dto: ApproveDataSharingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dataSharing.approve(id, dto, user.id);
  }

  @RequirePermissions('data-sharing.approve')
  @Post(':id/decline')
  decline(
    @Param('id') id: string,
    @Body() dto: DataSharingNoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dataSharing.decline(id, dto.note, user.id);
  }
}
