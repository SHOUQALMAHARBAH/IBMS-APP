import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuditTrailService } from './audit-trail.service';
import { ListAuditTrailQueryDto } from './dto/list-audit-trail-query.dto';
import { WorkflowHistoryQueryDto } from './dto/workflow-history-query.dto';
import { RecordChoicesQueryDto } from './dto/record-choices-query.dto';
import { WorkflowRecordChoicesService } from './workflow-record-choices.service';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * Process 57 (backlog Part C #57's second checkbox) — the External
 * Auditor's read-only lens: "logs, documents and workflow history" (Part
 * 5.1). Three routes, three pre-seeded permissions each getting their
 * first real consumer here:
 *
 *   - `GET /audit-trail` (`audit-log.read` — `[COMPLIANCE_OFFICER,
 *     SYSTEM_SECURITY_ADMINISTRATOR, EXTERNAL_AUDITOR]`) — the general
 *     browse, filterable by entityType/entityId/userId/action/date range.
 *   - `GET /audit-trail/documents/:id/history` (`document-history.read` —
 *     `[COMPLIANCE_OFFICER, EXTERNAL_AUDITOR]`) — a `Document`'s version
 *     chain plus its own audit trail.
 *   - `GET /audit-trail/workflow-history?entityType=&entityId=`
 *     (`workflow-history.read` — `[COMPLIANCE_OFFICER, EXTERNAL_AUDITOR]`)
 *     — the `TRANSITION` audit rows for one record, chronologically.
 *
 * No `AuthModule` import needed — the global `PermissionsGuard` /
 * `@CurrentUser` cover it (the `SlaDashboardController` pattern). The
 * static path `/documents/:id/history` is declared it as its own path
 * segment (not nested under a bare `:id`) precisely so it never collides
 * with `/audit-trail/workflow-history`'s own route.
 */
@ApiTags('audit-trail')
@Controller('audit-trail')
@ReachesBlockedRecords('the trail of a file outlives its relationship')
export class AuditTrailController {
  constructor(
    private readonly auditTrail: AuditTrailService,
    private readonly choices: WorkflowRecordChoicesService,
  ) {}

  @RequirePermissions('audit-log.read')
  @Get()
  browse(
    @Query() query: ListAuditTrailQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.auditTrail.browseAuditLog(query, user);
  }

  /**
   * One entry, with what stood in each field it touched. The same code as the log: what a reader may
   * not see at its own place is marked, not sent (`audit-disclosure.config.ts`).
   */
  @RequirePermissions('audit-log.read')
  @Get('entries/:id')
  entry(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.auditTrail.entry(id, user);
  }

  /**
   * The actor picker's source. Same permission as the log itself — see `listActors` for why it is not
   * `GET /admin/users`.
   */
  @RequirePermissions('audit-log.read')
  @Get('actors')
  listActors(@Query('search') search?: string) {
    return this.auditTrail.listActors(search?.trim() || undefined);
  }

  /**
   * The browse filter's own vocabulary — owner decision 199 ruling 2 item 12, finished.
   *
   * Message 72 left this filter as a text box with a `<datalist>` of the eighteen worded workflow
   * types. A datalist puts the OPTION's value in the box, so an Arabic reader who picked «وثيقة
   * التأمين» was looking at `Policy` — which is the English the coordinator photographed on 14
   * December. ⟶ A chooser needs a list, and the list has to be the one the DATA has: measured, 77
   * distinct types against eighteen worded ones.
   *
   * ⛔ `audit-log.read` AND NOT A NEW CODE — decision 170 ruling 1: the screen's own permission
   * opens the screen's own read, and this answers a question about the log this reader may already
   * browse. ⛔ And no grant: `route-role-reach.spec.ts` pins who reaches it.
   */
  @RequirePermissions('audit-log.read')
  @Get('entity-types')
  listEntityTypes() {
    return this.auditTrail.listEntityTypes();
  }

  @RequirePermissions('workflow-history.read')
  @Get('workflow-history')
  workflowHistory(
    @Query() query: WorkflowHistoryQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.auditTrail.workflowHistory(query, user);
  }

  /**
   * The SECOND step of the two-step record chooser — owner decision 199 ruling 2, item 12.
   *
   * «Finish it for all 18 types with the two-step chooser (parent by name, then child from the
   * parent's list described by type · date · state).» The reader picks a CUSTOMER by name through
   * the picker this screen already has, and this answers «which records of that type does that
   * customer have».
   *
   * ⛔ `workflow-history.read` AND NOT EACH ENTITY'S OWN READ CODE, which is decision 170 ruling
   * 1: the screen's own permission opens the screen's own read. Gating per entity would give a
   * holder of this code some types and not others — an audit trail with holes in it.
   *
   * ⚠️ AND THE ANSWER CARRIES NO NAME, NO AMOUNT AND NO PARTY. Three fields: the id, the date and
   * the stored state. A reader entitled to a record's workflow history already knows the record
   * exists; anything further would make a chooser into a report gated on the wrong code.
   */
  @RequirePermissions('workflow-history.read')
  @Get('record-choices')
  recordChoices(@Query() query: RecordChoicesQueryDto) {
    return this.choices.forCustomer(query.entityType, query.customerId);
  }

  @RequirePermissions('document-history.read')
  @Get('documents/:id/history')
  documentHistory(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.auditTrail.documentHistory(id, user);
  }
}
