import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { AccessRequestService } from './access-request.service';
import {
  AccessRequestsQueryDto,
  AskForAccessDto,
  GiveTemporaryPermissionDto,
  GrantAccessDto,
  PageQueryDto,
  RefuseAccessDto,
} from './dto/access-request.dto';
import { TemporaryPermissionService } from './temporary-permission.service';

@ApiTags('temporary-permissions')
@Controller('temporary-permissions')
export class TemporaryPermissionController {
  constructor(private readonly temporary: TemporaryPermissionService) {}

  @RequirePermissions('access.temporary.grant', 'user.manage')
  @Get()
  list(@Query() query: PageQueryDto) {
    return this.temporary.list(query.page);
  }

  @RequirePermissions('access.temporary.grant')
  @Get('choices')
  choices(@CurrentUser() actor: AuthenticatedUser) {
    return this.temporary.choices(actor.id);
  }

  @RequirePermissions('access.temporary.grant')
  @Get('choices/:userId')
  codesFor(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.temporary.codesFor(userId);
  }

  @RequirePermissions('access.temporary.grant')
  @Post()
  give(
    @Body() dto: GiveTemporaryPermissionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.temporary.give(dto, actor);
  }

  @RequirePermissions('access.temporary.grant')
  @Post(':id/end')
  @HttpCode(200)
  end(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.temporary.end(id, actor);
  }
}

@ApiTags('access-requests')
@Controller('access-requests')
export class AccessRequestController {
  constructor(private readonly requests: AccessRequestService) {}

  @RequirePermissions('access.request', 'user.manage')
  @Get()
  list(
    @Query() query: AccessRequestsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.requests.list(query, actor);
  }

  @RequirePermissions('access.request')
  @Get('choices')
  choices(@CurrentUser() actor: AuthenticatedUser) {
    return this.requests.choices(actor);
  }

  @RequirePermissions('access.request')
  @Post()
  ask(@Body() dto: AskForAccessDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.requests.ask(dto, actor);
  }

  @RequirePermissions('user.manage', 'access.request')
  @Get('staff-changes')
  staffChanges(@CurrentUser() actor: AuthenticatedUser) {
    return this.requests.staffChanges(actor);
  }

  @RequirePermissions('user.manage')
  @Post('staff-changes/:employeeId/looked-at')
  @HttpCode(200)
  lookedAt(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.requests.lookedAt(employeeId, actor);
  }

  @RequirePermissions('user.manage')
  @Post(':id/grant')
  @HttpCode(200)
  grant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GrantAccessDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.requests.grant(id, dto.decisionReason, actor);
  }

  @RequirePermissions('user.manage')
  @Post(':id/refuse')
  @HttpCode(200)
  refuse(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefuseAccessDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.requests.refuse(id, dto.decisionReason, actor);
  }
}
