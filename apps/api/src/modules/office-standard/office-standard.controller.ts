import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { generated } from '../regulatory-returns/regulatory-shared';
import {
  AcknowledgeStandardDto,
  IssueStandardsDto,
  StandardFileQueryDto,
} from './dto';
import { OfficeStandardService } from './office-standard.service';
import { STANDARD_KEYS, type StandardKey } from './standards.config';

const STANDARD = new ParseEnumPipe(
  Object.fromEntries(STANDARD_KEYS.map((key) => [key, key])),
);

@ApiTags('office-standards')
@Controller('office-standards')
export class OfficeStandardController {
  constructor(private readonly standards: OfficeStandardService) {}

  @RequirePermissions('office-standard.read', 'office-standard.manage')
  @Get()
  list(@CurrentUser() actor: AuthenticatedUser) {
    return this.standards.list(actor);
  }

  @RequirePermissions('office-standard.manage')
  @Post('versions')
  issue(
    @Body() dto: IssueStandardsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.standards.issue(dto, actor);
  }

  @RequirePermissions('office-standard.read', 'office-standard.manage')
  @Get(':key')
  one(
    @Param('key', STANDARD) key: StandardKey,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.standards.one(key, actor);
  }

  @RequirePermissions('office-standard.read', 'office-standard.manage')
  @Get(':key/file')
  async file(
    @Param('key', STANDARD) key: StandardKey,
    @Query() query: StandardFileQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(
      await this.standards.file(key, query.version, actor),
      response,
    );
  }

  @RequirePermissions('office-standard.read')
  @Post(':key/acknowledgements')
  @HttpCode(200)
  acknowledge(
    @Param('key', STANDARD) key: StandardKey,
    @Body() dto: AcknowledgeStandardDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.standards.acknowledge(key, dto.standardId, actor);
  }

  @RequirePermissions('office-standard.manage')
  @Get(':key/acknowledgements')
  readers(@Param('key', STANDARD) key: StandardKey) {
    return this.standards.readers(key);
  }
}
