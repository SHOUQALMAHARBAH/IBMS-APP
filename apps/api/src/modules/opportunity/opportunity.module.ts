import { Module } from '@nestjs/common';
import { OpportunityController } from './opportunity.controller';
import { OpportunityService } from './opportunity.service';
import { OpportunityRepository } from '../../repositories/opportunity.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { CustomerModule } from '../customer/customer.module';
import { RiskProfileModule } from '../risk-profile/risk-profile.module';
import { InsuranceProgramModule } from '../insurance-program/insurance-program.module';

/** Process 11 — RFQ / Market Submission (backlog Part C #11, Domain B). The
 * minimal Opportunity parent module.
 *
 * WorkflowTransitionService (needed by RfqModule, not here) comes from the
 * @Global() WorkflowModule. The imported modules export the repositories
 * this one reads:
 *   - InsuranceProgramModule -> InsuranceProgramRepository (the FINALIZED
 *     programme an Opportunity is created from)
 *   - RiskProfileModule      -> RiskProfileRepository (that programme's
 *     parent Risk Profile, to resolve the Customer)
 *   - CustomerModule         -> CustomerRepository (that Customer's owner,
 *     for visibility)
 *
 * Exports OpportunityRepository so RfqModule (same backlog item) can load an
 * Opportunity and drive its NEEDS_CONFIRMED -> RFQ_ISSUED transition. */
@Module({
  imports: [
    AuditModule,
    InsuranceProgramModule,
    RiskProfileModule,
    /* `CustomerModule` exports `CustomerRepository` and, since owner decision 182,
       `RecordFileService` — so the opportunity's file reuses ONE implementation of the journey,
       the tab gating and the next-step rule rather than a second copy. */
    CustomerModule,
    /*
     * ⚠️ FOR `UserRepository`, WHICH IS NOT TRANSITIVE. `CustomerModule` imports `AuthModule`
     * and exports neither it nor the repository, and a Nest import is not inherited — so
     * resolving the responsible employee's NAME (decision 183 ruling 2) needs this line.
     *
     * ⛔ And NOT a second `UserRepository` in `providers`: a duplicated provider is the shape
     * `notification.module.ts`'s header warns about one repository over, where a second
     * `PermissionsService` would miss the admin's `invalidateCache()`.
     */
    AuthModule,
  ],
  controllers: [OpportunityController],
  providers: [OpportunityService, OpportunityRepository],
  exports: [OpportunityRepository],
})
export class OpportunityModule {}
