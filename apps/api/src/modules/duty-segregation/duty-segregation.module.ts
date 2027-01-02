import { Global, Module } from '@nestjs/common';
import { CombinedDutyActRepository } from '../../repositories/combined-duty-act.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PermissionRepository } from '../../repositories/permission.repository';
import { UserRepository } from '../../repositories/user.repository';
import { DutySegregationService } from './duty-segregation.service';
import { DutySegregationModeService } from './duty-segregation-mode.service';
import { DpoDesignationService } from './dpo-designation.service';
import { ApprovalChainController } from './approval-chain.controller';
import { ApprovalChainService } from './approval-chain.service';
import { ApprovalChainRepository } from '../../repositories/approval-chain.repository';
import { RecordNamesRepository } from '../../repositories/record-names.repository';
import { DutySegregationController } from './duty-segregation.controller';
import { AuditModule } from '../audit/audit.module';

/**
 * `@Global()`, for the same reason `WorkflowModule` is: nineteen call sites in fourteen modules record a
 * checker decision, and adding an import to all fourteen is a list somebody will forget to extend when the
 * twentieth arrives. The alternative — each module injecting three repositories and calling a free function —
 * puts the mode read, the reason check and the act write in fourteen places, which is exactly what this
 * exists to prevent.
 */
@Global()
@Module({
  imports: [AuditModule],
  controllers: [DutySegregationController, ApprovalChainController],
  providers: [
    DutySegregationModeService,
    DpoDesignationService,
    DutySegregationService,
    ApprovalChainService,
    ApprovalChainRepository,
    RecordNamesRepository,
    OrganizationRepository,
    PermissionRepository,
    CombinedDutyActRepository,
    UserRepository,
  ],
  exports: [DutySegregationService, ApprovalChainService],
})
export class DutySegregationModule {}
