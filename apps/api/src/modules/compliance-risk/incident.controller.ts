import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import { ApiTags } from '@nestjs/swagger';
import { IncidentService } from './incident.service';
import { CreateIncidentDto } from './dto/create-incident.dto';
import { ClassifyIncidentDto } from './dto/classify-incident.dto';
import { ContainIncidentDto } from './dto/contain-incident.dto';
import { AssessIncidentImpactDto } from './dto/assess-incident-impact.dto';
import { NotifyRegulatorsDto } from './dto/notify-regulators.dto';
import {
  AnswerSeriousHarmDto,
  RecordIncidentDiscoveryDto,
  RecordIncidentNoticeDto,
} from './dto/breach-notice.dto';
import {
  RecordIncidentEradicationDto,
  RecordIncidentToldInsideDto,
} from './dto/incident-step.dto';
import { CloseIncidentDto } from './dto/close-incident.dto';
import { ListIncidentsQueryDto } from './dto/list-incidents-query.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * Process 55/Part 6.2/Part 7.4 (backlog Part C #55) — the unified security +
 * personal-data breach workflow. `incident.report` (broad) gates
 * create/read; `incident.contain` (Admin/Compliance) gates the operational
 * response steps; `incident.classify` (DPO + Executive Management) gates
 * both classification sub-actions, role-checked further inside the service;
 * `incident.notify-regulator` (DPO/Compliance) gates the external filings.
 */
@ApiTags('compliance-risk')
@Controller('incidents')
export class IncidentController {
  constructor(private readonly incidents: IncidentService) {}

  @RequirePermissions('incident.report')
  @Post()
  create(
    @Body() dto: CreateIncidentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.create(dto, user.id);
  }

  @RequirePermissions('incident.report')
  @Get()
  list(
    @Query() query: ListIncidentsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.list(query, user.id);
  }

  /**
   * 🔴 WALK FINDING A14 · Q7 — one number, counted in the database over EVERY matching row.
   *
   * ⚠️ DECLARED BEFORE `:id`, so «containment-overdue-count» is never parsed as an incident id
   * — the same ordering `/needs-assessments/questionnaire` needs and says so.
   *
   * ⛔ `incident.report`, the code the list already requires. No new code and no grant.
   */
  /*
   * 🔴 WALK 2 ROW 26 — IT ANSWERS BOTH CONTAINMENT FIGURES NOW, and the route keeps its name.
   *
   * ⛔ NOT A SECOND ROUTE. «Awaiting containment» and «containment overdue» are two readings of one
   * table at one instant, and two routes would be two instants and two permission decisions for
   * what a reader sees as one pair of tiles.
   *
   * ⚠️ `count` IS KEPT BESIDE THE PAIR, so nothing that already reads this route breaks while the
   * screens move over. It is the overdue figure, which is what it has always been.
   */
  @RequirePermissions('incident.report')
  @Get('containment-overdue-count')
  async containmentOverdueCount(@Query() query: ListIncidentsQueryDto) {
    const counts = await this.incidents.containmentCounts(query);
    return { count: counts.overdue, ...counts };
  }

  @RequirePermissions('incident.report')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.incidents.get(id, user.id);
  }

  /* OWNER DECISION 56 — both acts take a MANDATORY body now. They took none, which is
   * why the owner could press either and have the status change with nothing recorded.
   *
   * THE PERMISSION IS UNCHANGED AND THE SEGREGATION GAP IS REPORTED RATHER THAN CLOSED:
   * `PRIV-SOP-09` assigns step 3 (containment) to «دائرة تقنية المعلومات» and step 4 (the
   * impact assessment) to «مسؤول حماية البيانات» — two different functions. This system
   * has no IT role, so one holder of `incident.contain` performs both. Minting a role is
   * outside this batch and the gap is recorded in `docs/owner-walk-register.md`. */
  @RequirePermissions('incident.contain')
  @Post(':id/contain')
  contain(
    @Param('id') id: string,
    @Body() dto: ContainIncidentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.contain(id, dto, user.id);
  }

  @RequirePermissions('incident.contain')
  @Post(':id/assess-impact')
  assessImpact(
    @Param('id') id: string,
    @Body() dto: AssessIncidentImpactDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.assessImpact(id, dto, user.id);
  }

  @RequirePermissions('incident.contain')
  @Post(':id/eradication')
  recordEradication(
    @Param('id') id: string,
    @Body() dto: RecordIncidentEradicationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.recordEradication(id, dto, user.id);
  }

  @RequirePermissions('incident.contain', 'incident.notify-regulator')
  @Post(':id/told-inside')
  recordToldInside(
    @Param('id') id: string,
    @Body() dto: RecordIncidentToldInsideDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.recordToldInside(id, dto, user.id);
  }

  @RequirePermissions('incident.classify')
  @Post(':id/classify')
  classify(
    @Param('id') id: string,
    @Body() dto: ClassifyIncidentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.classify(id, dto, user);
  }

  @RequirePermissions('incident.classification.co-sign')
  @Post(':id/co-sign')
  coSign(
    @Param('id') id: string,
    @Body() dto: CombinedDutyDeclarationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.coSign(id, user, dto.combinedDutyReason);
  }

  @RequirePermissions('incident.senior-management.notify')
  @Post(':id/notify-senior-management')
  notifySeniorManagement(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.notifySeniorManagement(id, user.id);
  }

  /* MODULE 11 item 10 — what the two notice clocks count from, whether they run, and what was
   * given. The code that files the notices is the code that records them. */
  @RequirePermissions('incident.notify-regulator')
  @Post(':id/discovery')
  recordDiscovery(
    @Param('id') id: string,
    @Body() dto: RecordIncidentDiscoveryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.recordDiscovery(id, dto, user.id);
  }

  @RequirePermissions('incident.notify-regulator')
  @Post(':id/serious-harm')
  answerSeriousHarm(
    @Param('id') id: string,
    @Body() dto: AnswerSeriousHarmDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.answerSeriousHarm(id, dto, user.id);
  }

  @RequirePermissions('incident.notify-regulator')
  @Post(':id/notices')
  recordNotice(
    @Param('id') id: string,
    @Body() dto: RecordIncidentNoticeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.recordNotice(id, dto, user.id);
  }

  @RequirePermissions('incident.notify-regulator')
  @Post(':id/notify-regulators')
  notifyRegulators(
    @Param('id') id: string,
    @Body() dto: NotifyRegulatorsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.notifyRegulators(id, dto, user.id);
  }

  @RequirePermissions('incident.notify-regulator')
  @Post(':id/notify-affected-subjects')
  notifyAffectedSubjects(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.notifyAffectedSubjects(id, user.id);
  }

  @RequirePermissions('incident.contain')
  @Post(':id/recover')
  recover(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.incidents.recover(id, user.id);
  }

  @RequirePermissions('incident.contain')
  @Post(':id/close')
  close(
    @Param('id') id: string,
    @Body() dto: CloseIncidentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.close(id, dto, user.id);
  }
}
