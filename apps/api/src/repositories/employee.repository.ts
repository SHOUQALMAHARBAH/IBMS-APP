import { Injectable } from '@nestjs/common';
import type {
  AccessDeprovisioningChecklist,
  Employee,
  SecurityAwarenessTraining,
  TrainingCourse,
  User,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';

export interface CreateEmployeeInput {
  id: string;
  fullName: string;
  /** Jordanian national-ID-convention name parts (Part F item #4) — an
   * Employee is always a real individual, so these always apply. */
  givenName: string;
  fatherName?: string;
  grandfatherName?: string;
  familyName: string;
  /** The same four in English, and `fullNameEn` composed from them. Every one is optional and every
   *  one is NULL on all 133 rows that predate migration 20261024100000: transliterating a real
   *  person's name is a judgement, and nothing here guesses one. */
  givenNameEn?: string;
  fatherNameEn?: string;
  grandfatherNameEn?: string;
  familyNameEn?: string;
  fullNameEn?: string;
  nationalIdEnc: string;
  position?: string;
  jobTitleId?: string;
  /** Spec §4.1.2 — the org-chart department. Optional: an employee can be
   * recorded before HR has placed them, and a linked account's own
   * `departmentId` is adopted by `linkUser` when this is left unset. */
  departmentId?: string;
  /** §4.2.2's location axis. First written by the unified person form; see `CreateEmployeeDto`. */
  branchId?: string;
  hireDate: Date;
  licensedRole?: string;
  confidentialityAgreementSignedAt?: Date;
  backgroundCheckCompletedAt?: Date;
}

/** A course as the person's page has always read it, with its kind and hours beside it. */
export type EmployeeTraining = SecurityAwarenessTraining & {
  kind: string;
  hours: string | null;
};

function asTraining(course: TrainingCourse): EmployeeTraining {
  return {
    id: course.id,
    organizationId: course.organizationId,
    employeeId: course.employeeId,
    trainingName: course.title,
    completedAt: course.completedAt,
    dueAt: course.dueAt,
    kind: course.kind,
    hours: course.hours === null ? null : course.hours.toString(),
  };
}

export type EmployeeWithRelations = Employee & {
  trainings: EmployeeTraining[];
  deprovisioningChecklist: AccessDeprovisioningChecklist | null;
};

export interface CreateTrainingInput {
  employeeId: string;
  trainingName: string;
  dueAt?: Date;
  completedAt?: Date;
}

/**
 * The outcome of `EmployeeRepository.linkUser`. A discriminated union rather
 * than a thrown error: the department rule is a repository-level invariant,
 * but which HTTP status each outcome deserves is the service's call.
 */
export type LinkUserResult =
  | {
      outcome: 'LINKED';
      user: User;
      /** True when the employee had no department and took the account's. */
      departmentAdoptedFromAccount: boolean;
    }
  | { outcome: 'USER_NOT_FOUND' }
  | { outcome: 'EMPLOYEE_NOT_FOUND' }
  | { outcome: 'ALREADY_LINKED' }
  | {
      outcome: 'DEPARTMENT_CONFLICT';
      employeeDepartmentId: string;
      userDepartmentId: string;
    };

export interface DeprovisioningChecklistUpdate {
  systemAccessRevokedAt?: Date;
  physicalAccessRevokedAt?: Date;
  deviceReturnedAt?: Date;
  knowledgeTransferDoneAt?: Date;
}

/**
 * Process 66 (backlog Part C #66, Domain H — opens Domain H) — Human
 * Resources. Owns `Employee` + its two child models (`SecurityAwarenessTraining`,
 * `AccessDeprovisioningChecklist`), all pre-existing in the core schema with
 * zero prior application code ever writing to them (the same "first real
 * consumer of a dormant model" shape as #58-65's own Domain G finds). Also
 * touches `User.employeeId` — the FK #61 (Employee Performance) needed but
 * nothing before this process ever set.
 */
/**
 * Exactly what a narrow employee search may return — IMPROVEMENTS § 1.83, the owner's condition 2
 * ("the minimum that distinguishes one person from another — enough to pick the right one, not the
 * record"). `terminationDate` never leaves the service: it is reduced to `isCurrentEmployee`.
 *
 * One definition, because the guard spec asserts the SHAPE against this type's own key set — so adding a
 * column here is a reviewed change that fails a test rather than a widening nobody sees.
 */
export interface EmployeeSearchRow {
  id: string;
  fullName: string;
  fullNameEn: string | null;
  position: string | null;
  terminationDate: Date | null;
}

@Injectable()
export class EmployeeRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * `tx` is how this write joins someone else's transaction.
   *
   * `UserAdminService.provision` creates a person and their account together, and the two rows must
   * exist together or not at all — a failed second write would otherwise leave a person who half
   * exists, with no way for whoever pressed Save to tell which half. Defaults to the ordinary client,
   * so the person-only route is unchanged.
   */
  create(
    input: CreateEmployeeInput,
    tx?: TenantTransactionClient,
  ): Promise<Employee> {
    return (tx ?? this.prisma.client).employee.create({ data: input });
  }

  /**
   * Does somebody of this name already work here? — the PRE-CHECK for the precise 409.
   *
   * `Employee_one_active_person_per_office` already refuses the row, and that partial index is the real
   * invariant. What a pre-check adds is the message: a P2002 arriving through the tenant-extended client
   * carries `target: null`, so from inside a service there is no way to tell which constraint fired.
   * Measured, not assumed — see `common/duplicate-person-conflict.ts`. Before this, registering a second
   * person of the same name returned a 500.
   *
   * ACTIVE service only, matching the index's own `WHERE terminationDate IS NULL`. A rehire is a
   * legitimate second row and must not be refused — proven by `employee-rehire.e2e-spec.ts`, which
   * terminates somebody, rehires them, and then asserts a THIRD active row is still refused.
   *
   * Takes the `tx` so the person-and-account pair can check inside its own transaction rather than
   * before it, where a concurrent write could land in between.
   */
  /**
   * THE ONE PLACE A REPORT LEARNS A COLLEAGUE'S NAME FROM THEIR HR RECORD, and decision 48's shape
   * applied to a third entity: ids in, a Map out, batched.
   *
   * `Employee.fullName` is the one decision 48 named as the REAL identity — composed server-side
   * from the four Jordanian name parts, which is why it is preferred over `User.fullName`'s free
   * text wherever both exist. Here there is no choice to make: an employee performance record
   * points at an `Employee`, not a `User`, so this is the HR record directly.
   *
   * A MISSING key means no such employee row, which reports NO NAME. Never the id.
   */
  async namesForEmployeeIds(
    ids: readonly (string | null | undefined)[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.employee.findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true },
    });
    return new Map(rows.map((r) => [r.id, r.fullName]));
  }

  async findActiveByCanonicalPersonName(
    organizationId: string,
    fullName: string,
    tx?: TenantTransactionClient,
  ): Promise<{ id: string; fullName: string } | null> {
    const client = tx ?? this.prisma.client;
    const rows = await client.$queryRaw<{ id: string; fullName: string }[]>`
      SELECT id, "fullName" FROM "Employee"
      WHERE "organizationId" = ${organizationId}
        AND "terminationDate" IS NULL
        AND canonical_person_key("fullName") = canonical_person_key(${fullName})
      LIMIT 1`;
    return rows[0] ?? null;
  }

  /** Correct an existing record. Deliberately narrow — see `UpdateEmployeeDto`
   *  for what it refuses and why. */
  update(
    id: string,
    data: {
      position?: string | null;
      jobTitleId?: string | null;
      licensedRole?: string;
      confidentialityAgreementSignedAt?: Date;
      backgroundCheckCompletedAt?: Date;
      departmentId?: string;
    },
  ): Promise<Employee> {
    return this.prisma.client.employee.update({ where: { id }, data });
  }

  findById(id: string): Promise<Employee | null> {
    return this.prisma.client.employee.findUnique({ where: { id } });
  }

  /*
   * MODULE 12 item 6 — ONE TRAINING REGISTER. The person's page reads his courses from
   * `TrainingCourse` now: the old security-awareness rows were moved into it by migration (none
   * lost, counted there) and the old table is no longer read or written. The page is handed the
   * shape it always had, plus the course's kind and hours.
   */
  async findByIdWithRelations(
    id: string,
  ): Promise<EmployeeWithRelations | null> {
    const row = await this.prisma.client.employee.findUnique({
      where: { id },
      include: {
        trainingCourses: { orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }] },
        deprovisioningChecklist: true,
      },
    });
    if (row === null) return null;
    const { trainingCourses, ...employee } = row;
    return { ...employee, trainings: trainingCourses.map(asTraining) };
  }

  /**
   * The NARROW search behind `GET /employees/search` — IMPROVEMENTS § 1.83.
   *
   * `select`, never `include` and never a bare `findMany`: the caller holds `employee.national-id.reveal`
   * and NOT `employee.read`, so this query is the whole of what that role may see about a person. The five
   * columns below are what it takes to pick the right Ahmad out of three, and nothing else — no hire date,
   * no licensing, no background-check state, and obviously not `nationalIdEnc`, which is the thing being
   * revealed afterwards under its own audited act.
   *
   * `terminationDate` is selected and then REDUCED TO A BOOLEAN by the service. A former employee of the
   * same name and position is a real disambiguation case; the date itself is record detail this role has no
   * claim on.
   *
   * The `term` is never optional here. An empty or whitespace-only `q` is refused by
   * `SearchEmployeesDto` before this is reached, and `employee-search-narrowness.inventory.spec.ts`
   * asserts both halves — that an empty search yields nothing, and that a column outside the set below
   * cannot appear in a result.
   */
  searchByName(term: string, take: number): Promise<EmployeeSearchRow[]> {
    return this.prisma.client.employee.findMany({
      where: {
        OR: [
          { fullName: { contains: term, mode: 'insensitive' } },
          { fullNameEn: { contains: term, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        fullName: true,
        fullNameEn: true,
        position: true,
        terminationDate: true,
      },
      // A TOTAL order. `orderBy: fullName` alone leaves two people of the same name in whatever order the
      // query plan plays them back, and the consumer picks one by eye — the same defect the recertification
      // reviewer pool had when `pickReviewer` took `[0]` of an unordered read.
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  findMany(): Promise<Employee[]> {
    return this.prisma.client.employee.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Links an existing `User` account to this employee — the FK #61 relies on —
   * AND reconciles the two `departmentId` columns in the same transaction.
   *
   * Two columns can hold one person's department: `Employee.departmentId`
   * (spec §4.1.2, the org chart) and `User.departmentId` (§4.2.2, what the
   * admin picked when provisioning, which happens before an `Employee` row
   * usually exists). Linking is the one moment they meet, and until now it
   * copied neither and compared neither — so the day anything started writing
   * `Employee.departmentId`, the two could disagree permanently with nothing
   * to notice. The rule, read side in `common/department.util.ts`:
   *
   *   - employee has none, account has one  -> the employee ADOPTS it;
   *   - both set and equal                  -> nothing to do;
   *   - both set and DIFFERENT              -> refuse the link (the caller
   *     turns this into a 409). Silently picking a winner here is exactly the
   *     silent divergence this exists to prevent, and a human has to say which
   *     is right;
   *   - neither set                         -> nothing to do.
   *
   * One interactive transaction, the `terminate()` shape above (itself the
   * `retention-case.repository.ts` precedent) — a deliberate local exception
   * to this codebase's no-`$transaction` convention, needed because reading
   * both rows and writing one has to be atomic.
   *
   * The adopt step is a status-conditional write, not a check-then-act
   * (`race-safe-invariants.md`): it re-asserts `departmentId: null` in its own
   * `where`, so a concurrent writer that filled the column in between our read
   * and our write cannot be silently overwritten — a 0-row result sends us
   * back to re-read and re-decide rather than trusting what we read first.
   */
  linkUser(employeeId: string, userId: string): Promise<LinkUserResult> {
    return this.prisma.client.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { employeeId: true, departmentId: true },
      });
      if (!user) return { outcome: 'USER_NOT_FOUND' as const };
      if (user.employeeId) return { outcome: 'ALREADY_LINKED' as const };

      const employee = await tx.employee.findUnique({
        where: { id: employeeId },
        select: { departmentId: true },
      });
      if (!employee) return { outcome: 'EMPLOYEE_NOT_FOUND' as const };

      let departmentAdoptedFromAccount = false;
      if (user.departmentId !== null) {
        if (
          employee.departmentId !== null &&
          employee.departmentId !== user.departmentId
        ) {
          return {
            outcome: 'DEPARTMENT_CONFLICT' as const,
            employeeDepartmentId: employee.departmentId,
            userDepartmentId: user.departmentId,
          };
        }
        if (employee.departmentId === null) {
          const adopted = await tx.employee.updateMany({
            where: { id: employeeId, departmentId: null },
            data: { departmentId: user.departmentId },
          });
          if (adopted.count === 0) {
            // Someone set it between our read and our write. Re-read and
            // apply the same rule to what is actually there now.
            const current = await tx.employee.findUniqueOrThrow({
              where: { id: employeeId },
              select: { departmentId: true },
            });
            if (current.departmentId !== user.departmentId) {
              return {
                outcome: 'DEPARTMENT_CONFLICT' as const,
                employeeDepartmentId: current.departmentId as string,
                userDepartmentId: user.departmentId,
              };
            }
          } else {
            departmentAdoptedFromAccount = true;
          }
        }
      }

      const linked = await tx.user.update({
        where: { id: userId },
        data: { employeeId },
      });
      return {
        outcome: 'LINKED' as const,
        user: linked,
        departmentAdoptedFromAccount,
      };
    });
  }

  findUserById(userId: string): Promise<User | null> {
    return this.prisma.client.user.findUnique({ where: { id: userId } });
  }

  /** The reverse lookup — `User.employeeId` is the FK, so finding "the
   * account linked to this employee" is a `findUnique` on `User`, not a
   * relation load off `Employee` (which has no `userId` column of its
   * own). Used to actually disable login when `systemAccessRevoked` is
   * ticked on the de-provisioning checklist. */
  findUserByEmployeeId(employeeId: string): Promise<User | null> {
    return this.prisma.client.user.findUnique({ where: { employeeId } });
  }

  deactivateUser(userId: string): Promise<User> {
    return this.prisma.client.user.update({
      where: { id: userId },
      data: { isActive: false },
    });
  }

  async createTraining(input: CreateTrainingInput): Promise<EmployeeTraining> {
    return asTraining(
      await this.prisma.client.trainingCourse.create({
        data: {
          employeeId: input.employeeId,
          kind: 'SECURITY_AWARENESS',
          title: input.trainingName,
          dueAt: input.dueAt,
          completedAt: input.completedAt,
        },
      }),
    );
  }

  async findTrainingById(id: string): Promise<EmployeeTraining | null> {
    const row = await this.prisma.client.trainingCourse.findUnique({
      where: { id },
    });
    return row === null ? null : asTraining(row);
  }

  /** Race-safe: only a training that belongs to `employeeId` and is not
   * already completed can be completed (race-safe-invariants.md — the
   * guard re-asserts BOTH the ownership and the not-yet-done condition, not
   * just the id). Returns `null` when the guard matched 0 rows. */
  async completeTraining(
    trainingId: string,
    employeeId: string,
    completedAt: Date,
  ): Promise<EmployeeTraining | null> {
    const result = await this.prisma.client.trainingCourse.updateMany({
      where: { id: trainingId, employeeId, completedAt: null },
      data: { completedAt },
    });
    if (result.count === 0) return null;
    return this.findTrainingById(trainingId);
  }

  /**
   * The termination stamp + checklist creation, in ONE interactive
   * transaction (the `retention-case.repository.ts#escalateAndCreateRetentionCase`
   * shape — a deliberate local exception to this codebase's no-`$transaction`
   * convention). The guard re-asserts `terminationDate: null` so a second
   * concurrent termination attempt cannot open a second checklist for the
   * same employee (`AccessDeprovisioningChecklist.employeeId` is `@unique`
   * anyway, but the stamp guard means the SECOND caller gets a clean `null`
   * result instead of a raw unique-constraint error). Returns `null` when
   * this employee was already terminated.
   */
  terminate(
    employeeId: string,
    terminationDate: Date,
  ): Promise<{
    employee: Employee;
    checklist: AccessDeprovisioningChecklist;
  } | null> {
    return this.prisma.client.$transaction(async (tx) => {
      const stamped = await tx.employee.updateMany({
        where: { id: employeeId, terminationDate: null },
        data: { terminationDate },
      });
      if (stamped.count === 0) return null;

      const employee = await tx.employee.findUniqueOrThrow({
        where: { id: employeeId },
      });
      const checklist = await tx.accessDeprovisioningChecklist.create({
        data: { employeeId, triggeredAt: terminationDate },
      });
      return { employee, checklist };
    });
  }

  findChecklistById(id: string): Promise<AccessDeprovisioningChecklist | null> {
    return this.prisma.client.accessDeprovisioningChecklist.findUnique({
      where: { id },
    });
  }

  findChecklistByEmployeeId(
    employeeId: string,
  ): Promise<AccessDeprovisioningChecklist | null> {
    return this.prisma.client.accessDeprovisioningChecklist.findUnique({
      where: { employeeId },
    });
  }

  updateChecklist(
    id: string,
    update: DeprovisioningChecklistUpdate,
  ): Promise<AccessDeprovisioningChecklist> {
    return this.prisma.client.accessDeprovisioningChecklist.update({
      where: { id },
      data: update,
    });
  }

  /** Race-safe: only an open (`completedAt: null`) checklist can be
   * completed — guards against double-completion re-resolving the SLA
   * timer twice. Returns `null` when already completed. */
  async completeChecklist(
    id: string,
    completedAt: Date,
  ): Promise<AccessDeprovisioningChecklist | null> {
    const result =
      await this.prisma.client.accessDeprovisioningChecklist.updateMany({
        where: { id, completedAt: null },
        data: { completedAt },
      });
    if (result.count === 0) return null;
    return this.findChecklistById(id);
  }
}
