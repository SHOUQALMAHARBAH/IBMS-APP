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
import {
  CreateWorkHandOverDto,
  WhoseWorkQueryDto,
} from './dto/work-hand-over.dto';
import { WorkHandOverService } from './work-hand-over.service';

/**
 * ط١٧٨ — every employee hands HIS OWN work over, so these routes ask for no code; the service keeps each of them to his
 * own, and asks `employee.hand-over` for the work of somebody else.
 */
@ApiTags('work-hand-overs')
@Controller('work-hand-overs')
export class WorkHandOverController {
  constructor(private readonly handOvers: WorkHandOverService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.handOvers.list(user);
  }

  @Get('options')
  options(
    @Query() query: WhoseWorkQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.handOvers.options(query.userId, user);
  }

  @Get(':id')
  records(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.handOvers.records(id, user);
  }

  @Post()
  create(
    @Body() dto: CreateWorkHandOverDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.handOvers.create(dto, user);
  }

  @Post(':id/end')
  @HttpCode(200)
  end(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.handOvers.end(id, user);
  }
}
