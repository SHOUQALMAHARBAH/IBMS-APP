import { Module } from '@nestjs/common';
import { InternalControlsController } from './internal-controls.controller';
import { InternalControlsService } from './internal-controls.service';
import { CombinedDutyReportService } from './combined-duty-report.service';
import { CombinedDutyActRepository } from '../../repositories/combined-duty-act.repository';
import { AccessRecertificationRepository } from '../../repositories/access-recertification.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { RecordNamesRepository } from '../../repositories/record-names.repository';
import { RoleRepository } from '../../repositories/role.repository';
import { InternalControlsAuditScheduler } from './internal-controls-audit.scheduler';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';

/**
 * Process 56 (backlog Part C #56, Domain F) — Internal Controls (Maker/
 * Checker). A read-only, cross-module scan over the 16 same-table maker/
 * checker pairs backed by a DB `CHECK` constraint (`common/maker-checker.
 * util.ts`'s own covered-pairs table) plus the one cross-table pair no
 * single-table `CHECK` can express (`PolicyChecking.checkedByUserId` vs the
 * parent `Policy.issuedByUserId`) — it does not own or write to any of
 * those tables, so it stays a separate module, the `SlaDashboardModule`
 * shape (aggregates every module's data, is not owned by any one of them).
 *
 *   - AuditModule -> AuditService (a best-effort `READ` row per run, plus a
 *     `CREATE` `InternalControlsViolation` row per finding, if any).
 *   - AuthModule -> UserRepository (the nightly scheduler resolves the
 *     system service account, same as every other scheduler).
 *   - The global `PermissionsGuard` / `@CurrentUser` cover the controller.
 *
 * No migration (a pure read over existing tables). New permission
 * `internal-controls.view` — this is genuinely new capability, not
 * something Part A.5's original seed anticipated the way #55's four
 * permissions were pre-seeded ahead of time. (Originally seeded as
 * `internal-controls.audit`; renamed to `.view` to fix a real
 * `permissions.spec.ts` failure — the "External Auditor is read-only by
 * construction" test checks every EXTERNAL_AUDITOR-granted code ends in
 * `.read`/`.view`, and this route was always a plain GET, never a mutation.)
 */
@Module({
  imports: [AuditModule, AuthModule],
  controllers: [InternalControlsController],
  providers: [
    InternalControlsService,
    CombinedDutyReportService,
    CombinedDutyActRepository,
    OrganizationRepository,
    RecordNamesRepository,
    // Shared REPOSITORY, not a service: the report needs one fact from the recertification tables —
    // which of two acts on the same item is the review — so the self-approval report can flag the act
    // that happened rather than the arrangement.
    AccessRecertificationRepository,
    // OWNER DECISION 242 — a role on the register of declared acts is shown by the name the office
    // gave it. A repository, as above.
    RoleRepository,
    InternalControlsAuditScheduler,
  ],
})
export class InternalControlsModule {}
