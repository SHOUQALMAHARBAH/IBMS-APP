import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { LeadService } from './lead.service';
import { CreateLeadDto } from './dto/create-lead.dto';
import { DisqualifyLeadDto } from './dto/disqualify-lead.dto';
import { ListLeadsQueryDto } from './dto/list-leads-query.dto';
import { TransitionLeadDto } from './dto/transition-lead.dto';
import { LEAD_SEARCH_CODES } from '../../common/picker-search.config';
import { SearchLeadsDto } from '../../common/picker-search.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/** Process 1 — Lead Management. Frontend:
 * apps/web/app/(app)/leads/page.tsx — owner decision 166's pipeline («المسار»),
 * built in message 66 by decision 184 ruling 1. */
@ApiTags('leads')
@Controller('leads')
export class LeadController {
  constructor(private readonly leads: LeadService) {}

  @RequirePermissions('lead.create')
  @Post()
  create(@Body() dto: CreateLeadDto, @CurrentUser() user: AuthenticatedUser) {
    return this.leads.create(dto, user.id);
  }

  @RequirePermissions('lead.list.read')
  @Get()
  list(
    @Query() query: ListLeadsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.leads.list(query, user);
  }

  /** Decision 232 ruling 2 — a lead is chosen by name on `/consent`. Declared before `:id`. */
  @RequirePermissions(...LEAD_SEARCH_CODES)
  @Get('search')
  search(
    @Query() query: SearchLeadsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.leads.search(query, user);
  }

  /**
   * «سجلّ التنقّلات» — owner decision 166, the side panel's log.
   *
   * ⚠️ DECLARED BEFORE `:id`, because `/leads/history` would otherwise match the parameter route
   * and arrive as a lead whose id is the literal «history». The recorded ordering rule, and the
   * same reason `GET /vendors/search` sits above its own `:id`.
   *
   * ON `lead.list.read` AND NOT ON `workflow-history.read`: this is the record's own stage
   * history, read by the officer who owns it, not the audit trail's workflow lookup — which is
   * COMPLIANCE_OFFICER's and EXTERNAL_AUDITOR's and which no pipeline reader holds. See
   * `LeadStageTransition`'s docblock for the full measurement.
   */
  @RequirePermissions('lead.list.read')
  @Get(':id/history')
  history(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.leads.history(id, user);
  }

  @RequirePermissions('lead.list.read')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.leads.getById(id, user);
  }

  @RequirePermissions('lead.transition')
  @Post(':id/transition')
  transition(
    @Param('id') id: string,
    @Body() dto: TransitionLeadDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.leads.transition(id, dto.toStatus, user.id);
  }

  /**
   * «استبعاد» with its reason — owner decision 166.
   *
   * ⛔ ON `lead.transition`, THE CODE THAT ALREADY MOVES A LEAD, AND NO NEW CODE. Excluding a
   * lead is a stage change like any other; what is new is that this one carries a reason. Minting
   * a code for it would land it with no roles (decision 131) and leave nobody able to exclude a
   * lead at all.
   */
  @RequirePermissions('lead.transition')
  @Post(':id/disqualify')
  disqualify(
    @Param('id') id: string,
    @Body() dto: DisqualifyLeadDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.leads.disqualify(id, dto.reason, user.id);
  }
}
