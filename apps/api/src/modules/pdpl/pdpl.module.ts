import { RecordLifeModule } from '../record-life/record-life.module';
import { RecordLifeScheduler } from './record-life.scheduler';
import { Module } from '@nestjs/common';
import { ConsentController } from './consent.controller';
import { ConsentService } from './consent.service';
import { UserRepository } from '../../repositories/user.repository';
import { ConsentRecordRepository } from '../../repositories/consent-record.repository';
import { DsrController } from './dsr.controller';
import { DsrService } from './dsr.service';
import { DsrHandlingService } from './dsr-handling.service';
import { CustomerCopyRepository } from '../../repositories/customer-copy.repository';
import { DsrRepository } from '../../repositories/dsr.repository';
import { RetentionScheduleController } from './retention-schedule.controller';
import { RetentionNoticeController } from './retention-notice.controller';
import { RetentionNoticeService } from './retention-notice.service';
import { RetentionNoticeRepository } from '../../repositories/retention-notice.repository';
import { RetentionArchiveController } from './retention-archive.controller';
import { RetentionArchiveService } from './retention-archive.service';
import { RetentionArchiveRepository } from '../../repositories/retention-archive.repository';
import { RetentionScheduleService } from './retention-schedule.service';
import { RetentionScheduleRepository } from '../../repositories/retention-schedule.repository';
import { LegalHoldController } from './legal-hold.controller';
import { LegalHoldService } from './legal-hold.service';
import { CustomerRepository } from '../../repositories/customer.repository';
import { LegalHoldRepository } from '../../repositories/legal-hold.repository';
import { DisposalBatchController } from './disposal-batch.controller';
import { DisposalBatchService } from './disposal-batch.service';
import { DestructionCertificateService } from './destruction-certificate.service';
import { DisposalBatchRepository } from '../../repositories/disposal-batch.repository';
import { CrossBorderTransferController } from './cross-border-transfer.controller';
import { CrossBorderTransferService } from './cross-border-transfer.service';
import { CrossBorderTransferRepository } from '../../repositories/cross-border-transfer.repository';
import { DataSharingApprovalController } from './data-sharing-approval.controller';
import { DataSharingApprovalService } from './data-sharing-approval.service';
import { DataSharingApprovalRepository } from '../../repositories/data-sharing-approval.repository';
import { DpiaScreeningController } from './dpia-screening.controller';
import { DpiaScreeningService } from './dpia-screening.service';
import { DpiaScreeningRepository } from '../../repositories/dpia-screening.repository';
import { DpiaAssessmentController } from './dpia-assessment.controller';
import { DpiaAssessmentService } from './dpia-assessment.service';
import { DpiaAssessmentRepository } from '../../repositories/dpia-assessment.repository';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { PrivacyNoticeController } from './privacy-notice.controller';
import { PrivacyNoticeService } from './privacy-notice.service';
import { PrivacyNoticeRepository } from '../../repositories/privacy-notice.repository';
import { PrivacyNoticeDeliveryController } from './privacy-notice-delivery.controller';
import { PrivacyNoticeDeliveryService } from './privacy-notice-delivery.service';
import { PrivacyNoticeDeliveryRepository } from '../../repositories/privacy-notice-delivery.repository';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { EmailModule } from '../email/email.module';
import { RopaEntryController } from './ropa-entry.controller';
import { RopaEntryService } from './ropa-entry.service';
import { RopaEntryRepository } from '../../repositories/ropa-entry.repository';
import { DpoWorkspaceController } from './dpo-workspace.controller';
import { DpoWorkspaceService } from './dpo-workspace.service';
import { VendorRepository } from '../../repositories/vendor.repository';
import { VendorModule } from '../supporting-operations/vendor.module';
import { IncidentRepository } from '../../repositories/incident.repository';
import { AuditModule } from '../audit/audit.module';
import { SlaModule } from '../sla/sla.module';
import { SecurityModule } from '../security/security.module';
import { ConsentTextController } from './consent-text.controller';
import { ConsentTextService } from './consent-text.service';
import { ConsentTextRepository } from '../../repositories/consent-text.repository';

/**
 * PDPL / PCMS foundations (backlog Part D, `IMPROVEMENTS.md` §5.1; the
 * backlog bundles all of Part D under Process #52 "Data Protection
 * Compliance"). Opened with M03 — Consent Management; M04 — Data Subject
 * Request Management; M06 — Retention & Secure Disposal (three
 * sub-systems: schedule/legal-hold/disposal-batch). See
 * `ibms-brain/meta/context/consent-management.md`,
 * `data-subject-requests.md`, `data-retention-and-disposal.md` for those.
 *
 * This build completes Part D's remaining six items:
 *
 *   - Cross-Border Transfer (`CrossBorderTransferController`/`Service`,
 *     Part 6.2 — this backlog item names no single M01-M12 module; M05 is
 *     already "Data Collection & Access Governance," a different system —
 *     see `cross-border-transfer.config.ts`'s header comment):
 *     `cross-border-transfer.approve` (DPO-only) gates the whole surface;
 *     creating a record IS approving it.
 *   - M08 — Third Parties & Data Sharing (`DataSharingApprovalController`/
 *     `Service`): the maker/checker pair this codebase's covered-pairs
 *     table already named; wires backlog #71's previously-uncalled
 *     `computeDataShareReadiness()` live for the first time — hence the
 *     cross-module `VendorRepository`/`DataProcessingAgreementRepository`
 *     imports (both `supporting-operations`, injected directly — the
 *     zero-cross-module-service-dependency pattern).
 *   - M10 — DPIA Screening (`DpiaScreeningController`/`Service`):
 *     `dpia.review` (DPO-only) gates the whole surface, including
 *     submission — `outcome` isn't routed through `WorkflowTransitionService`
 *     since it isn't a column literally named `status`
 *     (`dpia-screening.config.ts`'s header comment).
 *   - Notices (`PrivacyNoticeController`/`Service`): creation IS
 *     publishing, append-only versioning (a real `@@unique` constraint,
 *     migration `20260915120000`).
 *   - Records of Processing Activities (`RopaEntryController`/`Service`):
 *     plain mutable CRUD + an `EXPORT`-audited register dump.
 *   - The DPO Workspace screen (`DpoWorkspaceController`/`Service`):
 *     aggregates the six registers above — a NEW `dpo-workspace.view`
 *     permission (a genuine gap, no code pre-seeded one), plus one more
 *     cross-module repository import, `IncidentRepository`
 *     (`compliance-risk`), for the incident/breach register.
 *
 *   - AuditModule -> AuditService (CREATE / UPDATE / READ / APPROVE /
 *     REJECT / EXPORT audit rows)
 *   - SlaModule   -> SlaTimerService — `data_sharing_decision` (3 business
 *     days / 1 for the regulatory-channel fast track) and `dpia_review` (5
 *     business days) are this build's first real callers.
 *
 * `WorkflowTransitionService` needs no import here: none of the six new
 * entities have a column literally named `status` (`DpiaScreening.outcome`
 * is status-SHAPED but not status-NAMED — see `dpia-screening.config.ts`).
 *
 * `LegalHoldRepository`/`VendorRepository`/`DataProcessingAgreementRepository`/
 * `IncidentRepository` are all injected directly into services that need
 * them (`DisposalBatchService`, `DataSharingApprovalService`,
 * `DpoWorkspaceService`) — none of them leave this providers array, so
 * none of this is a cross-module coupling violation.
 */
@Module({
  imports: [
    AuditModule,
    DocumentGenerationModule,
    EmailModule,
    RecordLifeModule,
    SecurityModule,
    SlaModule,
    VendorModule,
  ],
  controllers: [
    ConsentController,
    /*
     * 🔴 OWNER DECISION 189 — the office's own consent text. A SEPARATE controller from
     * `ConsentController` because the two carry different codes for different audiences: taking a
     * consent is `consent.manage` (four roles, measured) and authoring the text everybody is shown
     * is `consent-text.publish` (no roles, her ruling 4).
     */
    ConsentTextController,
    DsrController,
    RetentionScheduleController,
    // Batch 5 group 7b — the notice reads; it has no write path to a disposal.
    RetentionNoticeController,
    RetentionArchiveController,
    LegalHoldController,
    DisposalBatchController,
    CrossBorderTransferController,
    DataSharingApprovalController,
    DpiaScreeningController,
    // Module 11 item 9: the full assessment, on the directorate's own form.
    DpiaAssessmentController,
    PrivacyNoticeController,
    PrivacyNoticeDeliveryController,
    RopaEntryController,
    DpoWorkspaceController,
  ],
  providers: [
    // Owner decision 48 — the two registers in this module name their actor through
    // `UserRepository.displayNamesForUserIds`, the one place that applies the HR record where the
    // account is linked. The other three modules that resolve an actor's name already injected it.
    UserRepository,
    ConsentService,
    ConsentRecordRepository,
    // 🔴 Owner decision 189. `ConsentService` reads the text at capture; `ConsentTextService`
    // publishes it. Both need the repository, and it is the only place either goes.
    ConsentTextService,
    ConsentTextRepository,
    DsrService,
    DsrHandlingService,
    CustomerCopyRepository,
    DsrRepository,
    RetentionScheduleService,
    RetentionScheduleRepository,
    RetentionNoticeService,
    RetentionArchiveService,
    RetentionNoticeRepository,
    RetentionArchiveRepository,
    LegalHoldService,
    LegalHoldRepository,
    // The DSR closure gate reads one fact from it: whether a correction was recorded against a CORRECTION
    // request. A shared repository, never a service — see the module's own header.
    CustomerRepository,
    DisposalBatchService,
    DestructionCertificateService,
    RecordLifeScheduler,
    DisposalBatchRepository,
    CrossBorderTransferService,
    CrossBorderTransferRepository,
    DataSharingApprovalService,
    DataSharingApprovalRepository,
    DpiaScreeningService,
    DpiaScreeningRepository,
    DpiaAssessmentService,
    DpiaAssessmentRepository,
    PrivacyNoticeService,
    PrivacyNoticeDeliveryService,
    PrivacyNoticeDeliveryRepository,
    OrganizationEmailIntegrationRepository,
    OrganizationRepository,
    PrivacyNoticeRepository,
    RopaEntryService,
    RopaEntryRepository,
    DpoWorkspaceService,
    VendorRepository,
    IncidentRepository,
  ],
  exports: [RetentionNoticeService, RopaEntryService],
})
export class PdplModule {}
