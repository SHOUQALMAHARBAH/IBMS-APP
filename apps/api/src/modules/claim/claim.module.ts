import { MandateWarningModule } from '../mandate/mandate-warning.module';
import { Module } from '@nestjs/common';
import { RetentionArchiveRepository } from '../../repositories/retention-archive.repository';
import { ClaimController } from './claim.controller';
import { ClaimService } from './claim.service';
import { ClaimFollowUpScheduler } from './claim-followup.scheduler';
import { ClaimRepository } from '../../repositories/claim.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { SecurityModule } from '../security/security.module';
import { PolicyModule } from '../policy/policy.module';
import { CustomerModule } from '../customer/customer.module';
import { LossRatioModule } from '../loss-ratio/loss-ratio.module';

/** Process 23-29 — Claim Notification + Registration + Documentation +
 * Assessment + Follow-up + Settlement + Closure (backlog Part C #23-29, Domain C).
 *
 * `Claim` IS a `WorkflowTransitionService` entity — the engine comes from the
 * @Global() WorkflowModule (so it is not imported here). #23 creates the
 * claim at the schema `@default(NOTIFIED)` (no transition); #24 drives the
 * first real engine transition on it, `NOTIFIED -> REGISTERED`.
 *   - AuditModule    -> AuditService
 *   - AuthModule     -> guards/decorators (RequirePermissions, CurrentUser) +
 *     UserRepository (the #27 follow-up scheduler resolves the system service
 *     account, same as the cross-sell / up-sell / RFQ schedulers)
 *   - SecurityModule -> EncryptionService (ThirdPartyClaimant.contactDetailsEnc,
 *     `-- ENCRYPT`)
 *   - PolicyModule   -> PolicyRepository (the parent Policy — visibility and
 *     every PolicySchedule window, for "coverage in force at the loss date")
 *   - CustomerModule -> CustomerRepository (owner, for visibility)
 *   - LossRatioModule -> LossRatioService (Process 29 — closing a claim
 *     best-effort triggers a Loss Ratio recompute for the policy)
 *
 * `ClaimFollowUpScheduler` (@Cron) drives the nightly Process 27 insurer
 * non-response sweep; ScheduleModule.forRoot() is registered in app.module.ts. */
import { ClaimFollowController } from './claim-follow.controller';
import { ClaimSettingsController } from './claim-settings.controller';
import { ClaimFollowService } from './claim-follow.service';
import { ClaimFollowRepository } from '../../repositories/claim-follow.repository';
import { DocumentRepository } from '../../repositories/document.repository';

import { ServiceRequestRepository } from '../../repositories/service-request.repository';

@Module({
  imports: [
    MandateWarningModule,
    AuditModule,
    AuthModule,
    SecurityModule,
    PolicyModule,
    CustomerModule,
    LossRatioModule,
  ],
  // MODULE 10 — the two follow controllers FIRST: a path under `claims/:id/…` never collides,
  // and listing them ahead keeps that true whatever is added to the older controller.
  controllers: [
    ClaimFollowController,
    ClaimSettingsController,
    ClaimController,
  ],
  providers: [
    ServiceRequestRepository,
    ClaimService,
    ClaimRepository,
    // MODULE 10 — following a claim: the company's decision, the stamp of telling the customer,
    // the papers, the responsible employee.
    ClaimFollowService,
    ClaimFollowRepository,
    DocumentRepository,
    ClaimFollowUpScheduler,
    // Batch 5 group 7c — `ClaimService` refuses to second-approve a settlement in the blocked
    // retention phase, so it needs the one place that answers whether a record is blocked.
    RetentionArchiveRepository,
  ],
})
export class ClaimModule {}
