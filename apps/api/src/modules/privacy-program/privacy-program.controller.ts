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
import {
  CheckSampleItemDto,
  DrawSampleDto,
  RecordRoundDto,
  RoundHistoryQueryDto,
  SamplesQueryDto,
} from './dto/privacy-program.dto';
import { PrivacyRoundService } from './privacy-round.service';
import { PrivacySampleService } from './privacy-sample.service';

/** What the office does again and again for its privacy programme (PRIV-SOP-01, 02, 06, 07; PRIV-STD-01, 02, 03). */
@ApiTags('privacy-rounds')
@Controller('privacy-rounds')
export class PrivacyProgramController {
  constructor(
    private readonly rounds: PrivacyRoundService,
    private readonly samples: PrivacySampleService,
  ) {}

  @RequirePermissions('privacy-round.record')
  @Get()
  list() {
    return this.rounds.list();
  }

  @RequirePermissions('privacy-round.record')
  @Get('history')
  history(@Query() query: RoundHistoryQueryDto) {
    return this.rounds.history(query.kind, query.page);
  }

  @RequirePermissions('privacy-round.record')
  @Post()
  record(@Body() dto: RecordRoundDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.rounds.record(dto, actor);
  }

  @RequirePermissions('privacy-round.record')
  @Get('samples')
  listSamples(@Query() query: SamplesQueryDto) {
    return this.samples.list(query.kind, query.page);
  }

  @RequirePermissions('privacy-round.record')
  @Post('samples')
  draw(@Body() dto: DrawSampleDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.samples.drawNow(dto.kind, actor);
  }

  @RequirePermissions('privacy-round.record')
  @Post('samples/items/:id/check')
  @HttpCode(200)
  check(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckSampleItemDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.samples.check(id, dto, actor);
  }
}
