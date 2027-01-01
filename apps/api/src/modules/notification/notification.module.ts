import { CommissionModule } from '../commission/commission.module';
import { MoneyAlertModule } from '../finance/money-alert.module';
import { ErasureRepository } from '../../repositories/erasure.repository';
import { RecordDeletionRepository } from '../../repositories/record-deletion.repository';
import { CompanyNoticeRepository } from '../../repositories/company-notice.repository';
import { InsurerGateRepository } from '../../repositories/insurer-gate.repository';
import { AccessGrantRepository } from '../../repositories/access-grant.repository';
import { AccessRecertificationRepository } from '../../repositories/access-recertification.repository';
import { PrivacyProgramModule } from '../privacy-program/privacy-program.module';
import { Module } from '@nestjs/common';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { OfficeStandardRepository } from '../../repositories/office-standard.repository';
import { PrivacyReportRepository } from '../../repositories/privacy-report.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { NotificationRepository } from '../../repositories/notification.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PermissionsModule } from '../rbac/permissions.module';
import { TransferModule } from '../transfer/transfer.module';

/**
 * Imports `PermissionsModule`, never `RbacModule` — that module imports
 * `AuthModule` and the dependency would be circular. `PermissionsModule` was
 * extracted for exactly this, and its own doc explains why a duplicated
 * provider would be worse than a cycle: `PermissionsService` holds a 60-second
 * cache, and a second instance would miss the admin's `invalidateCache()`.
 */
@Module({
  /**
   * ⚠️ `TransferModule` FOR ITS REPOSITORY — owner decisions 185/187's «نقل» item.
   *
   * It exports `OwnerTransferRepository` and this imports the MODULE rather than listing the
   * repository as a provider here, which is the non-transitivity lesson message 65 paid for twice:
   * a Nest import is not transitive in either direction, and a second provider instance is how two
   * counts of one thing start to disagree.
   */
  imports: [
    PermissionsModule,
    TransferModule,
    MoneyAlertModule,
    CommissionModule,
    PrivacyProgramModule,
  ],
  controllers: [NotificationController],
  /** `OrganizationRepository` for decision 131's mark: a code is only «جديدة» for an office if it
   *  arrived AFTER that office's own `createdAt`, so the bell needs the office's row. */
  providers: [
    // Module 19: the gate's two counts. The repository alone, not the gate module — that module
    // imports the request and quotation modules, and a bell needs neither.
    InsurerGateRepository,
    CompanyNoticeRepository,
    AccessGrantRepository,
    AccessRecertificationRepository,
    // Module 11: the three notices of what is about to be deleted.
    ErasureRepository,
    RecordDeletionRepository,
    OfficeStandardRepository,
    PrivacyReportRepository,
    NotificationService,
    NotificationRepository,
    OrganizationRepository,
    /*
     * ⚠️ OWNER DECISION 135's SOURCE, AND THIS ONE IS LISTED RATHER THAN IMPORTED WITH ITS MODULE
     * — the opposite choice from `TransferModule` above, deliberately.
     *
     * `LegalValueRepository` is a provider of `ComplianceRiskModule`, which imports `AuditModule`
     * and `AuthModule` and provides thirty-odd other things. Importing it here to reach one
     * repository would pull a module that (transitively) wants `PermissionsService` into the
     * module `PermissionsModule` was extracted to break a cycle for.
     *
     * ⛔ AND A SECOND INSTANCE COSTS NOTHING HERE, which is the test the `TransferModule` note
     * applies: this repository holds NO STATE — no cache, no in-flight map, nothing but a
     * `PrismaService` it receives. `PermissionsService`'s 60-second cache is what made a second
     * instance wrong there, and there is no analogue of it in this class.
     */
    LegalValueRepository,
  ],
  /**
   * ⚠️ EXPORTED FOR `HomeModule` (owner decision 182), AND THE SERVICE RATHER THAN THE
   * REPOSITORY.
   *
   * The house rule is to share a REPOSITORY and never a service — but the thing the home screen
   * needs from here is precisely the GATING, which lives in the service: *«you are only notified
   * about work you could already open»*. Reaching past it to `NotificationRepository` would hand
   * the home screen counts the bell itself would have withheld.
   */
  exports: [NotificationService],
})
export class NotificationModule {}
