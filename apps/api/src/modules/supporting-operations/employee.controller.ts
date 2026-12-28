import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { EmployeeService } from './employee.service';
import {
  CreateEmployeeDto,
  RevealEmployeeFieldDto,
  UpdateEmployeeDto,
} from './dto/create-employee.dto';
import { CreateTrainingDto } from './dto/create-training.dto';
import { SearchEmployeesDto } from './dto/search-employees.dto';
import { UpdateDeprovisioningChecklistDto } from './dto/update-deprovisioning-checklist.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { EmployeeCbjApprovalService } from './employee-cbj-approval.service';
import { SetCbjApprovalDto } from './dto/set-cbj-approval.dto';
import {
  AddCbjApprovalBranchDto,
  CbjApprovalBranchDaysDto,
  DeclareCbjApprovalBranchDto,
} from './dto/add-cbj-approval-branch.dto';
import type { Request } from 'express';
import { clientIpForRecord } from '../../common/client-ip';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { EMPLOYEE_SEARCH_CODES } from '../../common/picker-search.config';

/**
 * Process 66 (backlog Part C #66, Domain H — opens Domain H). `employee.
 * manage` (System Security Administrator / Branch-Department Manager)
 * gates the employee record + training surface; `deprovisioning.execute`
 * (System Security Administrator ONLY, narrower) gates termination and the
 * checklist it opens — terminating an employee IS the "employment-status
 * change" the checklist's own schema doc comment names as its trigger, so
 * it sits behind the same permission as executing the checklist itself,
 * not the broader record-management permissions.
 */
@ApiTags('supporting-operations')
@Controller('employees')
export class EmployeeController {
  constructor(
    private readonly employees: EmployeeService,
    private readonly cbjApprovals: EmployeeCbjApprovalService,
  ) {}

  @RequirePermissions('employee.create')
  @Post()
  create(
    @Body() dto: CreateEmployeeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.employees.create(dto, user);
  }

  /**
   * The narrow search — IMPROVEMENTS § 1.83.
   *
   * GATED ON `employee.national-id.reveal`, NEVER on `employee.read`. That is the whole point: the reveal's
   * only holder is COMPLIANCE_OFFICER, which deliberately holds no `employee.read`, so gating this on the
   * read would leave the capability exactly as unusable as it was.
   *
   * Declared BEFORE the `:id` routes so `search` is never parsed as an employee id — the same ordering the
   * claim module's `follow-up-sweep` needs and says so.
   *
   * `q` is mandatory with a two-character floor and is trimmed before the check: see
   * `SearchEmployeesDto`. There is no unfiltered mode on this route.
   */
  /**
   * WIDENED 2026-10-02 from `employee.national-id.reveal` alone, which is the narrowest code in this
   * family and the one the route was first built for.
   *
   * MEASURED, not argued: that code is held by COMPLIANCE_OFFICER alone, while both screens that type
   * an `employeeId` are gated on codes held by BRANCH_DEPARTMENT_MANAGER and EXECUTIVE_MANAGEMENT. So
   * an Executive could not find an employee on the employee performance screen — one of the two screens
   * that exist for them. See `common/picker-search.config.ts`.
   *
   * It discloses nothing new. The result carries five fields and no national ID, and
   * `employee-search-narrowness.inventory.spec.ts` fails if a sixth arrives. The reveal itself stays on
   * `employee.national-id.reveal`, at its own route.
   */
  @RequirePermissions(...EMPLOYEE_SEARCH_CODES)
  @Get('search')
  search(
    @Query() query: SearchEmployeesDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.employees.search(query, user);
  }

  @RequirePermissions('employee.read')
  @Get()
  list() {
    return this.employees.list();
  }

  @RequirePermissions('employee.read')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.employees.get(id, user.id);
  }

  /**
   * Its OWN permission, not the record-management one.
   *
   * Part 10.2 classifies a national ID Highly Confidential. The field is
   * encrypted at rest, every reveal needs a >=10-character justification, and
   * every reveal writes an audited READ flagged `isSensitiveDataAccess` — all of
   * which already worked. The gate was the part that did not distinguish
   * "correct this person's hire date" from "read their national identity
   * number", so the administrator and the Manager both had it by default and
   * neither does now.
   *
   * The route gate IS the field gate here, because `RevealEmployeeFieldDto`
   * accepts only `nationalId`. The customer counterpart is enforced per field
   * instead, because that endpoint also reveals a phone number.
   */
  @RequirePermissions('employee.national-id.reveal')
  @Post(':id/reveal-field')
  revealField(
    @Param('id') id: string,
    @Body() dto: RevealEmployeeFieldDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.employees.revealField(id, dto, user);
  }

  /** New in Phase 3: there was no way to correct an employee record at all, so
   *  the unified User/Employee screen had nothing to submit to. `employee.update`
   *  and this route arrive together. */
  @RequirePermissions('employee.update')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.employees.update(id, dto, user.id);
  }

  /**
   * Module 0 item (g) — this person's CBJ approval.
   *
   * On `employee.update` rather than a new permission code: recording a CBJ approval is a
   * correction to the person's record, which is what that code already governs, and the holders are
   * already the right ones. A new code would have meant five regenerations for a capability nobody
   * asked to separate.
   *
   * The READ is on `employee.read`, beside the detail page it renders in.
   */
  @RequirePermissions('employee.read')
  @Get(':id/cbj-approval')
  getCbjApproval(@Param('id') id: string) {
    return this.cbjApprovals.get(id);
  }

  @RequirePermissions('employee.update')
  @Patch(':id/cbj-approval')
  setCbjApproval(
    @Param('id') id: string,
    @Body() dto: SetCbjApprovalDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cbjApprovals.set(id, dto, user.id);
  }

  @RequirePermissions('employee.update')
  @Post(':id/cbj-approval/branches')
  addCbjApprovalBranch(
    @Param('id') id: string,
    @Body() dto: AddCbjApprovalBranchDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cbjApprovals.addBranch(id, dto, user.id);
  }

  /** MODULE 16 item 6 — a line of the OTHER type, with art. 3/أ/1's reason and acknowledgement. */
  @RequirePermissions('declared-act.two-types.declare')
  @Post(':id/cbj-approval/branches/declared')
  addDeclaredCbjApprovalBranch(
    @Param('id') id: string,
    @Body() dto: DeclareCbjApprovalBranchDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.cbjApprovals.addBranch(id, dto, user.id, {
      reason: dto.reason,
      acknowledged: dto.acknowledged,
      networkAddress: clientIpForRecord(request),
    });
  }

  @RequirePermissions('employee.update')
  @Patch(':id/cbj-approval/branches/:branchId')
  updateCbjApprovalBranch(
    @Param('id') id: string,
    @Param('branchId') branchId: string,
    @Body() dto: CbjApprovalBranchDaysDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cbjApprovals.updateBranch(id, branchId, dto, user.id);
  }

  @RequirePermissions('employee.update')
  @Delete(':id/cbj-approval/branches/:branchId')
  removeCbjApprovalBranch(
    @Param('id') id: string,
    @Param('branchId') branchId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cbjApprovals.removeBranch(id, branchId, user.id);
  }

  @RequirePermissions('training.record')
  @Post(':id/trainings')
  recordTraining(
    @Param('id') id: string,
    @Body() dto: CreateTrainingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.employees.recordTraining(id, dto, user.id);
  }

  @RequirePermissions('training.record')
  @Patch(':id/trainings/:trainingId/complete')
  completeTraining(
    @Param('id') id: string,
    @Param('trainingId') trainingId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.employees.completeTraining(id, trainingId, user.id);
  }

  @RequirePermissions('deprovisioning.execute')
  @Post(':id/terminate')
  terminate(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.employees.terminate(id, user.id);
  }

  @RequirePermissions('deprovisioning.execute')
  @Patch(':id/deprovisioning-checklist')
  updateChecklist(
    @Param('id') id: string,
    @Body() dto: UpdateDeprovisioningChecklistDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.employees.updateChecklist(id, dto, user.id);
  }

  @RequirePermissions('deprovisioning.execute')
  @Post(':id/deprovisioning-checklist/complete')
  completeChecklist(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.employees.completeChecklist(id, user.id);
  }
}
