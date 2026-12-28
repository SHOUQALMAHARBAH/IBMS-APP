import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  AccessDeprovisioningChecklist,
  Employee,
  SecurityAwarenessTraining,
} from '@ibms/db';
import { EmployeeRepository } from '../../repositories/employee.repository';
import { duplicatePersonConflict } from '../../common/duplicate-person-conflict';
import { SearchEmployeesDto } from './dto/search-employees.dto';
import { DepartmentRepository } from '../../repositories/department.repository';
import { BranchRepository } from '../../repositories/branch.repository';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { EncryptionService } from '../security/encryption.service';
import { SensitiveFieldRevealService } from '../security/sensitive-field-reveal.service';
import {
  encryptEntityFields,
  decryptEntityFields,
} from '../security/encrypted-fields';
import { SlaTimerService } from '../sla/sla-timer.service';
import { SessionService } from '../auth/services/session.service';
import { parseHistoricalInstant } from '../../common/historical-instant.util';
import {
  composeFullName,
  composeOptionalFullName,
} from '../../common/person-name.util';
import type { AuthenticatedUser } from '../auth/auth.types';
import type {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  RevealEmployeeFieldDto,
} from './dto/create-employee.dto';
import type { CreateTrainingDto } from './dto/create-training.dto';
import type { UpdateDeprovisioningChecklistDto } from './dto/update-deprovisioning-checklist.dto';
import {
  isDeprovisioningChecklistFullyDone,
  toEmployeeListRow,
  toMaskedEmployee,
  type EmployeeDetail,
  type EmployeeListRow,
  type MaskedEmployee,
} from './employee.config';
import { EmployeeCbjApprovalService } from './employee-cbj-approval.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../../common/org-context/system-account';
import { refusal } from '../../common/domain-refusal-codes';
import { whileAnotherAdministratorRemains } from '../../common/last-administrator';
import { UserRepository } from '../../repositories/user.repository';
import { chosenJobTitle } from '../../common/chosen-job-title';
import { StaffRepository } from '../../repositories/staff.repository';
import { EmployeeLeavingRepository } from '../../repositories/employee-leaving.repository';
import { movable } from '../staff/leaving-recipients.config';

const TERMINATION_SLA_WORKFLOW = 'termination_access_revocation';

/** Process 66 — Human Resources (backlog Part C #66, Domain H). See
 * `employee.config.ts` for the two backlog checkboxes this covers and
 * `ibms-brain/meta/context/employee-onboarding.md` for why `terminate()` is
 * the first real caller of the ALREADY-registered `termination_access_
 * revocation` SLA entry. */

/**
 * What a narrow employee search returns — IMPROVEMENTS § 1.83, the owner's condition 2.
 *
 * FIVE fields, each earning its place: `id` (the reveal needs it), the name in both languages (the same
 * fact twice on an Arabic-first platform, not two facts), `position` (what tells two people of the same
 * name apart), and whether they still work here (the other real disambiguator, derived from
 * `terminationDate` so the date itself stays out).
 *
 * `employee-search-narrowness.inventory.spec.ts` pins this key set exactly, so a sixth field is a change
 * somebody reviews rather than a widening that arrives quietly.
 */
export interface EmployeeSearchResultView {
  id: string;
  fullName: string;
  fullNameEn: string | null;
  position: string | null;
  isCurrentEmployee: boolean;
}

/**
 * A hard cap, and the result says when it bit (`truncated` in the audit row).
 *
 * Not a page size — there is no second page, deliberately. Pagination would make "walk the whole staff
 * list two at a time" reachable, which is the thing the mandatory search term exists to prevent.
 */
export const EMPLOYEE_SEARCH_MAX_RESULTS = 25;

@Injectable()
export class EmployeeService {
  private readonly logger = new Logger(EmployeeService.name);

  constructor(
    private readonly employees: EmployeeRepository,
    private readonly departments: DepartmentRepository,
    private readonly branches: BranchRepository,
    private readonly audit: AuditService,
    private readonly encryption: EncryptionService,
    private readonly reveal: SensitiveFieldRevealService,
    private readonly slaTimers: SlaTimerService,
    private readonly sessions: SessionService,
    // Module 0 item (g). A SERVICE injected across no module boundary — both live in this
    // module — so the house rule that services are not shared between modules is intact.
    private readonly cbjApprovals: EmployeeCbjApprovalService,
    private readonly users: UserRepository,
    private readonly staff: StaffRepository,
    private readonly leaving: EmployeeLeavingRepository,
  ) {}

  /**
   * Takes the ACTOR rather than a bare user id, as of 2026-10-02 — the duplicate-person pre-check needs
   * the office, and `organizationId` is not derivable from a user id without a second query.
   */
  async create(
    dto: CreateEmployeeDto,
    actor: AuthenticatedUser,
  ): Promise<MaskedEmployee> {
    const actorUserId = actor.id;
    const hireDate = parseHistoricalInstant(dto.hireDate, 'hireDate');
    const confidentialityAgreementSignedAt =
      dto.confidentialityAgreementSignedAt
        ? parseHistoricalInstant(
            dto.confidentialityAgreementSignedAt,
            'confidentialityAgreementSignedAt',
          )
        : undefined;
    const backgroundCheckCompletedAt = dto.backgroundCheckCompletedAt
      ? parseHistoricalInstant(
          dto.backgroundCheckCompletedAt,
          'backgroundCheckCompletedAt',
        )
      : undefined;

    // Spec §4.1.2 — the org-chart department, validated tenant-scoped so an
    // Office A record can never be filed under an Office B department.
    if (dto.departmentId) {
      const department = await this.departments.findById(dto.departmentId);
      if (!department) {
        throw new UnprocessableEntityException(
          refusal(
            'UNKNOWN_DEPARTMENT',
            "Unknown department. Pick one of this office's own departments.",
          ),
        );
      }
    }

    // §4.2.2's location axis, validated exactly like the department above: the tenant-scoped read
    // means an Office A record can never be filed under an Office B branch, and an id from another
    // office reads as "unknown" rather than as a hint that the row exists somewhere.
    if (dto.branchId) {
      const branch = await this.branches.findById(dto.branchId);
      if (!branch) {
        throw new UnprocessableEntityException(
          refusal(
            'UNKNOWN_BRANCH',
            "Unknown branch. Pick one of this office's own branches.",
          ),
        );
      }
    }

    if (dto.userId) {
      const user = await this.employees.findUserById(dto.userId);
      if (!user) throw new NotFoundException('User not found');
      if (user.email === SYSTEM_ACCOUNT_EMAIL) {
        throw new UnprocessableEntityException(
          refusal(
            'SYSTEM_ACCOUNT_IS_NOT_A_PERSON',
            "The office's system account runs automatic jobs. It is not a person.",
          ),
        );
      }
      if (user.employeeId) {
        throw new ConflictException(
          'This user account is already linked to another employee record',
        );
      }
      // Refuse a department disagreement BEFORE creating anything. `linkUser`
      // enforces the same rule atomically and is the real guard, but it runs
      // after the Employee row exists — catching it here means a rejected
      // request leaves nothing behind instead of an orphaned employee.
      if (
        dto.departmentId &&
        user.departmentId &&
        dto.departmentId !== user.departmentId
      ) {
        throw new ConflictException(
          'This employee record and the account being linked name different departments. ' +
            'Clear one of them, or link the account to an employee in its own department.',
        );
      }
    }

    const title = await chosenJobTitle(this.staff, dto.jobTitleId);
    const id = randomUUID();
    const encrypted = await encryptEntityFields(
      this.encryption,
      'Employee',
      { nationalIdEnc: dto.nationalId },
      { userId: actorUserId, entityType: 'Employee', entityId: id },
    );

    // Part F item #4 — an Employee is always a real individual, so the 4
    // national-ID-convention parts always apply.
    const fullName = composeFullName({
      givenName: dto.givenName,
      fatherName: dto.fatherName,
      grandfatherName: dto.grandfatherName,
      familyName: dto.familyName,
    });

    // The English set is optional as a WHOLE, so this composes to undefined rather than to an empty
    // string when none of it was given — `Employee.fullNameEn` stays NULL, which is what every row
    // predating migration 20261024100000 holds and what the screens fall back from.
    const fullNameEn = composeOptionalFullName({
      givenName: dto.givenNameEn,
      fatherName: dto.fatherNameEn,
      grandfatherName: dto.grandfatherNameEn,
      familyName: dto.familyNameEn,
    });

    // THE PRECISE 409 FOR A DUPLICATE PERSON. Pre-check for the message, index for the truth — see
    // `EmployeeRepository.findActiveByCanonicalPersonName` and `common/duplicate-person-conflict.ts`.
    const alreadyHere = await this.employees.findActiveByCanonicalPersonName(
      actor.organizationId,
      fullName,
    );
    if (alreadyHere) {
      throw new ConflictException(
        `${alreadyHere.fullName} already works here. Open that employee record rather than creating a second one — and if this is a different person who happens to share the name, record a distinguishing name part.`,
      );
    }

    // THE PERSON INDEX MUST NOT SURFACE AS A 500. `Employee_one_active_person_per_office`
    // (migration 20261107100000) refuses a second ACTIVE person whose ordered canonical name matches
    // one already here — which is the whole point — and without this mapping an office entering a
    // colleague twice was told the system had broken. See `common/duplicate-person-conflict.ts`.
    let employee: Awaited<ReturnType<EmployeeRepository['create']>>;
    try {
      employee = await this.employees.create({
        id,
        fullName,
        givenName: dto.givenName,
        fatherName: dto.fatherName,
        grandfatherName: dto.grandfatherName,
        familyName: dto.familyName,
        givenNameEn: dto.givenNameEn,
        fatherNameEn: dto.fatherNameEn,
        grandfatherNameEn: dto.grandfatherNameEn,
        familyNameEn: dto.familyNameEn,
        fullNameEn,
        nationalIdEnc: encrypted.nationalIdEnc,
        position: title?.nameAr ?? dto.position,
        jobTitleId: title?.id,
        departmentId: dto.departmentId,
        branchId: dto.branchId,
        hireDate,
        licensedRole: dto.licensedRole,
        confidentialityAgreementSignedAt,
        backgroundCheckCompletedAt,
      });
    } catch (err) {
      const conflict = duplicatePersonConflict(err);
      if (conflict) throw conflict;
      throw err;
    }

    if (dto.userId) {
      const link = await this.employees.linkUser(employee.id, dto.userId);
      // The pre-checks above already rejected every one of these, so reaching
      // here means the state changed underneath us between then and now. Fail
      // loudly rather than returning an employee whose account never linked.
      if (link.outcome !== 'LINKED') {
        throw new ConflictException(
          link.outcome === 'DEPARTMENT_CONFLICT'
            ? 'The account being linked names a different department than this employee record.'
            : `Could not link that user account (${link.outcome}).`,
        );
      }
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'Employee',
      entityId: employee.id,
      afterValue: {
        fullName: employee.fullName,
        position: employee.position,
        licensedRole: employee.licensedRole,
        linkedUserId: dto.userId ?? null,
      },
    });

    return this.toMasked(employee, actorUserId);
  }

  list(): Promise<EmployeeListRow[]> {
    return this.employees
      .findMany()
      .then((rows) => rows.map(toEmployeeListRow));
  }

  async get(id: string, actorUserId: string): Promise<EmployeeDetail> {
    const employee = await this.employees.findByIdWithRelations(id);
    if (!employee) throw new NotFoundException('Employee not found');
    const masked = await this.toMasked(employee, actorUserId);
    // Whether this person already has a login. The screen needs it to decide between offering one and
    // naming the one that exists; `findUserByEmployeeId` is tenant-scoped like every other read here.
    const account = await this.employees.findUserByEmployeeId(id);
    return {
      ...masked,
      trainings: employee.trainings,
      deprovisioningChecklist: employee.deprovisioningChecklist,
      account: account ? { id: account.id, email: account.email } : null,
      cbjApproval: await this.cbjApprovals.get(id),
    };
  }

  /**
   * Correct an existing employee record.
   *
   * New in Phase 3 — the module had no update path at all, so the unified
   * User/Employee screen had nothing to submit a correction to.
   *
   * The two Part 8.2 dates go through `parseHistoricalInstant` for the same
   * reason `create` does: they are always in the past, and accepting a future
   * "background check completed" date would let a record assert a control that has
   * not happened yet.
   */
  async update(
    id: string,
    dto: UpdateEmployeeDto,
    actorUserId: string,
  ): Promise<Employee> {
    const existing = await this.employees.findById(id);
    if (!existing) throw new NotFoundException('Employee not found');

    const confidentialityAgreementSignedAt =
      dto.confidentialityAgreementSignedAt
        ? parseHistoricalInstant(
            dto.confidentialityAgreementSignedAt,
            'confidentialityAgreementSignedAt',
          )
        : undefined;
    const backgroundCheckCompletedAt = dto.backgroundCheckCompletedAt
      ? parseHistoricalInstant(
          dto.backgroundCheckCompletedAt,
          'backgroundCheckCompletedAt',
        )
      : undefined;

    const title = await chosenJobTitle(this.staff, dto.jobTitleId);
    const emptied = dto.jobTitleId === null;
    const updated = await this.employees.update(id, {
      position: emptied ? null : (title?.nameAr ?? dto.position),
      jobTitleId: emptied ? null : title?.id,
      licensedRole: dto.licensedRole,
      confidentialityAgreementSignedAt,
      backgroundCheckCompletedAt,
      departmentId: dto.departmentId,
    });

    await this.audit.record({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Employee',
      entityId: id,
      // The national ID is never in either value — it is not updatable here, and
      // an audit row is not the place to put a Highly Confidential field even
      // when it has not changed.
      beforeValue: {
        position: existing.position,
        licensedRole: existing.licensedRole,
        departmentId: existing.departmentId,
      },
      afterValue: {
        position: updated.position,
        licensedRole: updated.licensedRole,
        departmentId: updated.departmentId,
      },
    });
    return updated;
  }

  /**
   * The NARROW employee search — IMPROVEMENTS § 1.83, and the only route by which the sole holder of
   * `employee.national-id.reveal` can discover the id it needs.
   *
   * ## The search itself is audited, not only the reveal
   *
   * The owner's condition 3, and the reasoning is hers: **in a compliance context, who asked about a
   * person is information in its own right.** A log that records only successful reveals cannot answer
   * "was this officer probing for somebody", which is precisely the question an access review of a
   * decryption capability exists to ask.
   *
   * THE SEARCH TERM IS RECORDED, and that is a deliberate exception to "what enters the audit trail is
   * described, not quoted". The rule exists so data the log should not hold cannot enter an uneditable
   * table; here the term IS the audited fact. Recording only the matched ids would leave the ZERO-RESULT
   * search — the most interesting case to a reviewer — unable to say who was being looked for. The term is
   * also not a new disclosure: it is a name the searcher typed and therefore already knew.
   *
   * Both are stored: the term, and the ids that matched. `entityId` is the ACTOR, because this act is about
   * a person searching rather than about one employee record — there is no single employee it happened to.
   *
   * Audited BEFORE the rows are returned and NOT best-effort-swallowed the way the writes in this service
   * are: if the record of the search cannot be written, the search does not happen. A silent search by a
   * decryption-capable role is the one thing this control exists to prevent.
   */
  async search(
    dto: SearchEmployeesDto,
    actor: AuthenticatedUser,
  ): Promise<EmployeeSearchResultView[]> {
    const rows = await this.employees.searchByName(
      dto.q,
      EMPLOYEE_SEARCH_MAX_RESULTS,
    );

    // Deliberately NOT `safeAudit`. Every other audit call in this service is best-effort because losing
    // the record of a training row is worse than failing the write; here the record of who searched for
    // whom is the control, so a failure to write it must surface as a failed request.
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'EmployeeSearch',
      entityId: actor.id,
      afterValue: {
        term: dto.q,
        matchedEmployeeIds: rows.map((r) => r.id),
        matchCount: rows.length,
        truncated: rows.length === EMPLOYEE_SEARCH_MAX_RESULTS,
      },
      isSensitiveDataAccess: true,
    });

    // `terminationDate` is reduced here and never leaves the service. A former employee of the same name
    // and position is a real disambiguation case; the date is record detail this role has no claim on.
    return rows.map((r) => ({
      id: r.id,
      fullName: r.fullName,
      fullNameEn: r.fullNameEn,
      position: r.position,
      isCurrentEmployee: r.terminationDate === null,
    }));
  }

  async revealField(
    id: string,
    dto: RevealEmployeeFieldDto,
    actor: AuthenticatedUser,
  ): Promise<{ field: string; value: string }> {
    const employee = await this.employees.findById(id);
    if (!employee) throw new NotFoundException('Employee not found');
    const value = await this.reveal.reveal({
      userId: actor.id,
      entityType: 'Employee',
      entityId: id,
      field: dto.field,
      encryptedValue: employee.nationalIdEnc,
      reason: dto.reason,
    });
    return { field: dto.field, value };
  }

  async recordTraining(
    employeeId: string,
    dto: CreateTrainingDto,
    actorUserId: string,
  ): Promise<SecurityAwarenessTraining> {
    const employee = await this.employees.findById(employeeId);
    if (!employee) throw new NotFoundException('Employee not found');

    let dueAt: Date | undefined;
    if (dto.dueAt) {
      dueAt = new Date(dto.dueAt);
      if (Number.isNaN(dueAt.getTime())) {
        throw new BadRequestException(
          refusal('DUE_AT_IS_NOT_A_DATE', 'dueAt is not a valid date'),
        );
      }
    }
    const completedAt = dto.completedAt
      ? parseHistoricalInstant(dto.completedAt, 'completedAt')
      : undefined;

    const training = await this.employees.createTraining({
      employeeId,
      trainingName: dto.trainingName,
      dueAt,
      completedAt,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'SecurityAwarenessTraining',
      entityId: training.id,
      afterValue: {
        employeeId,
        trainingName: training.trainingName,
        dueAt: training.dueAt?.toISOString() ?? null,
        completedAt: training.completedAt?.toISOString() ?? null,
      },
    });

    return training;
  }

  async completeTraining(
    employeeId: string,
    trainingId: string,
    actorUserId: string,
  ): Promise<SecurityAwarenessTraining> {
    const completedAt = new Date();
    const training = await this.employees.completeTraining(
      trainingId,
      employeeId,
      completedAt,
    );
    if (!training) {
      const existing = await this.employees.findTrainingById(trainingId);
      if (!existing || existing.employeeId !== employeeId) {
        throw new NotFoundException('Training record not found');
      }
      throw new ConflictException('This training is already marked complete');
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'SecurityAwarenessTraining',
      entityId: training.id,
      afterValue: { completedAt: completedAt.toISOString() },
    });

    return training;
  }

  /** The "employment-status change" that triggers de-provisioning
   * (`AccessDeprovisioningChecklist`'s own schema doc comment). Gated by
   * `deprovisioning.execute` (System Security Administrator ONLY), not the
   * broader record-management permissions — terminating IS the trigger, so it sits
   * behind the same narrow permission as executing the checklist itself. */
  async terminate(
    employeeId: string,
    actorUserId: string,
  ): Promise<AccessDeprovisioningChecklist> {
    const existing = await this.employees.findById(employeeId);
    if (!existing) throw new NotFoundException('Employee not found');
    if (existing.terminationDate) {
      throw new ConflictException('Employee is already terminated');
    }

    const terminationDate = new Date();
    const result = await this.employees.terminate(employeeId, terminationDate);
    if (!result) {
      // Lost a genuine concurrent race — race-safe-invariants.md.
      throw new ConflictException('Employee is already terminated');
    }
    const { employee, checklist } = result;

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Employee',
      entityId: employee.id,
      afterValue: { terminationDate: terminationDate.toISOString() },
    });
    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'AccessDeprovisioningChecklist',
      entityId: checklist.id,
      afterValue: {
        employeeId,
        triggeredAt: terminationDate.toISOString(),
      },
    });

    // pdpl-sla-timers.md: "Termination access revocation (M05) | Same
    // business day | Critical alert to IT management if still open after
    // 24h" — already a registered SLA_REGISTRY entry with zero prior
    // caller. This is its first.
    await this.slaTimers.startTimer({
      entityType: 'AccessDeprovisioningChecklist',
      entityId: checklist.id,
      workflowName: TERMINATION_SLA_WORKFLOW,
      dueAt: terminationDate,
      // The termination date is the DEADLINE and may be back- or forward-dated by the person
      // recording it; the governing policy is the one in force when the record was made.
      baseDate: new Date(),
      actorUserId,
    });

    return checklist;
  }

  /** Ticks one or more checklist sub-items. `systemAccessRevoked: true` has
   * a REAL effect, not just a timestamp — if the employee has a linked
   * User account, it is deactivated and every live session killed
   * immediately (PRIV-STD-02 / PRIV-SOP-01/02/03), not deferred to the
   * checklist's eventual `completedAt`. */
  async updateChecklist(
    employeeId: string,
    dto: UpdateDeprovisioningChecklistDto,
    actorUserId: string,
  ): Promise<AccessDeprovisioningChecklist> {
    const checklist =
      await this.employees.findChecklistByEmployeeId(employeeId);
    if (!checklist) {
      throw new NotFoundException(
        'No de-provisioning checklist exists for this employee — has termination been recorded?',
      );
    }
    if (checklist.completedAt) {
      throw new ConflictException('This checklist is already complete');
    }

    const now = new Date();
    const update: {
      systemAccessRevokedAt?: Date;
      physicalAccessRevokedAt?: Date;
      deviceReturnedAt?: Date;
      knowledgeTransferDoneAt?: Date;
    } = {};
    if (dto.systemAccessRevoked && !checklist.systemAccessRevokedAt) {
      update.systemAccessRevokedAt = now;
    }
    if (dto.physicalAccessRevoked && !checklist.physicalAccessRevokedAt) {
      update.physicalAccessRevokedAt = now;
    }
    if (dto.deviceReturned && !checklist.deviceReturnedAt) {
      update.deviceReturnedAt = now;
    }
    if (dto.knowledgeTransferDone && !checklist.knowledgeTransferDoneAt) {
      update.knowledgeTransferDoneAt = now;
    }

    if (Object.keys(update).length === 0) {
      return checklist;
    }

    // MODULE 16 item 15 — the account closes FIRST, so a refusal leaves the checklist unticked:
    // his open work is handed over before it, and the office keeps an administrator after it.
    if (update.systemAccessRevokedAt) {
      const user = await this.employees.findUserByEmployeeId(employeeId);
      if (user) {
        const [work, coded] = await Promise.all([
          this.leaving.openWork(user.id),
          this.leaving.codedWork(user.id),
        ]);
        // What nobody in the office may take is not a reason to keep his account open: it stays in
        // his name, and the leaving tab says so (owner decision 239).
        if (
          Object.values(work).some((items) => items.length > 0) ||
          coded.some((c) => movable(c) > 0)
        ) {
          throw new ConflictException(
            refusal(
              'LEAVING_WORK_STILL_OPEN',
              'Work is still open in this employee’s name. Hand it over first.',
            ),
          );
        }
        await whileAnotherAdministratorRemains(this.users, user.id, () =>
          this.employees.deactivateUser(user.id),
        );
        await this.sessions.revokeAllForUser(user.id, 'admin_revoked');
      }
    }

    const updated = await this.employees.updateChecklist(checklist.id, update);

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'AccessDeprovisioningChecklist',
      entityId: checklist.id,
      afterValue: Object.fromEntries(
        Object.entries(update).map(([k, v]) => [k, v.toISOString()]),
      ),
    });

    return updated;
  }

  async completeChecklist(
    employeeId: string,
    actorUserId: string,
  ): Promise<AccessDeprovisioningChecklist> {
    const checklist =
      await this.employees.findChecklistByEmployeeId(employeeId);
    if (!checklist) {
      throw new NotFoundException(
        'No de-provisioning checklist exists for this employee',
      );
    }
    if (!isDeprovisioningChecklistFullyDone(checklist)) {
      throw new BadRequestException(
        refusal(
          'OFFBOARDING_CHECKLIST_INCOMPLETE',
          'Every checklist item (system access, physical access, device return, knowledge transfer) must be recorded before the checklist can be completed',
        ),
      );
    }

    const completedAt = new Date();
    const updated = await this.employees.completeChecklist(
      checklist.id,
      completedAt,
    );
    if (!updated) {
      throw new ConflictException('This checklist is already complete');
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'AccessDeprovisioningChecklist',
      entityId: checklist.id,
      afterValue: { completedAt: completedAt.toISOString() },
    });

    await this.slaTimers.resolve({
      entityType: 'AccessDeprovisioningChecklist',
      entityId: checklist.id,
      workflowName: TERMINATION_SLA_WORKFLOW,
      actorUserId,
    });

    return updated;
  }

  /** Decrypts and masks the one `-- ENCRYPT` field for API responses — the
   * `CustomerService.toMasked` shape. `EncryptionService.decrypt()` itself
   * logs an `isSensitiveDataAccess` audit row per call (Part 10.3). */
  private async toMasked(
    employee: Employee,
    actorUserId: string,
  ): Promise<MaskedEmployee> {
    const decrypted = await decryptEntityFields(
      this.encryption,
      'Employee',
      { nationalIdEnc: employee.nationalIdEnc },
      { userId: actorUserId, entityType: 'Employee', entityId: employee.id },
    );
    return toMaskedEmployee(
      employee,
      this.reveal.mask(decrypted.nationalIdEnc),
    );
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Employee audit (${input.action} ${input.entityType}:${input.entityId}) failed: ${(err as Error).message}`,
      );
    }
  }
}
