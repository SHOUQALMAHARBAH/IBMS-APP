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
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';
import { HandOverDto } from './dto/staff.dto';
import { EmployeeLeavingService } from './employee-leaving.service';

/** MODULE 16 item 15 — `/employees/:id/leaving`: what is open in his name, and its hand-over. */
@ApiTags('staff')
@Controller('employees')
export class EmployeeLeavingController {
  constructor(private readonly leaving: EmployeeLeavingService) {}

  // The hand-over moves a blocked file too, and closing the account waits for it: the tab counts it.
  @ReachesBlockedRecords(
    'a blocked file in a leaver’s name is counted and handed over, without its name',
  )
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
