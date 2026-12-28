import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { HandOverDto } from './dto/staff.dto';
import { EmployeeLeavingService } from './employee-leaving.service';

/** MODULE 16 item 15 — `/employees/:id/leaving`: what is open in his name, and its hand-over. */
@ApiTags('staff')
@Controller('employees')
export class EmployeeLeavingController {
  constructor(private readonly leaving: EmployeeLeavingService) {}

  @RequirePermissions('employee.hand-over')
  @Get(':id/leaving')
  view(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.leaving.view(id, user.id);
  }

  @RequirePermissions('employee.hand-over')
  @Post(':id/leaving/hand-over')
  handOver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HandOverDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.leaving.handOver(id, dto, user.id);
  }
}
