import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { BcpDrPlanService } from './bcp-dr-plan.service';
import { CreateBcpDrPlanDto } from './dto/create-bcp-dr-plan.dto';
import { UpdateBcpDrPlanDto } from './dto/update-bcp-dr-plan.dto';
import { ListBcpDrPlansQueryDto } from './dto/list-bcp-dr-plans-query.dto';
import { RecordBcpDrPlanTestDto } from './dto/record-bcp-dr-plan-test.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * Process 72-73 (backlog Part C #72-73, Domain H) — Business Continuity &
 * Disaster Recovery. `bcp-dr.manage` (already pre-seeded) gates the whole
 * surface. `coverage` is declared before `:id` so it is matched first.
 */
@ApiTags('supporting-operations')
@Controller('bcp-dr-plans')
export class BcpDrPlanController {
  constructor(private readonly plans: BcpDrPlanService) {}

  @RequirePermissions('bcp-dr.manage')
  @Post()
  create(
    @Body() dto: CreateBcpDrPlanDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.plans.create(dto, user.id);
  }

  @RequirePermissions('bcp-dr.manage')
  @Get('coverage')
  coverage() {
    return this.plans.coverage();
  }

  @RequirePermissions('bcp-dr.manage')
  @Get()
  list(@Query() query: ListBcpDrPlansQueryDto) {
    return this.plans.list(query);
  }

  @RequirePermissions('bcp-dr.manage')
  @Get(':id')
  get(@Param('id') id: string) {
    return this.plans.get(id);
  }

  /**
   * OWNER DECISION 242 — the plan's document, opened from the plan. The same code as every other
   * route here: this surface has one, and whoever reads a plan reads its document.
   */
  @RequirePermissions('bcp-dr.manage')
  @Get(':id/document')
  async document(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const paper = await this.plans.openDocument(id, user.id);
    response.set({
      'Content-Type': paper.contentType,
      'Content-Length': String(paper.byteSize),
      'Content-Disposition': attachmentDisposition(paper.fileName),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(paper.bytes);
  }

  @RequirePermissions('bcp-dr.manage')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateBcpDrPlanDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.plans.update(id, dto, user.id);
  }

  @RequirePermissions('bcp-dr.manage')
  @Post(':id/record-test')
  recordTest(
    @Param('id') id: string,
    @Body() dto: RecordBcpDrPlanTestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.plans.recordTest(id, dto, user.id);
  }
}
