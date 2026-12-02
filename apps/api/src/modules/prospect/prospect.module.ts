import { Module } from '@nestjs/common';
import { ProspectController } from './prospect.controller';
import { ProspectService } from './prospect.service';
import { ProspectRepository } from '../../repositories/prospect.repository';
import { AuditModule } from '../audit/audit.module';
import { LeadModule } from '../lead/lead.module';
import { UserRepository } from '../../repositories/user.repository';

// WorkflowTransitionService comes from the @Global() WorkflowModule
// (imported once in AppModule) — no explicit import needed here.
@Module({
  imports: [AuditModule, LeadModule],
  controllers: [ProspectController],
  /*
   * ⚠️ `UserRepository` IS LISTED, and that is the non-transitivity lesson rather than a choice:
   * `OrgContextModule` is `@Global()` and PROVIDES it without EXPORTING it — and a global module
   * shares exactly its exports. `LeadModule` records the same finding at its own providers, where
   * a plant proved `OrganizationRepository` (which IS exported) needs no listing and this one does.
   *
   * It is here for «الموظف المسؤول» by name on the detail read (decisions 183/1 and 185/187).
   */
  providers: [ProspectService, ProspectRepository, UserRepository],
  // CustomerModule (backlog Part C #3-4) validates a Customer's optional
  // prospectId link the same way this module validates a Prospect's leadId
  // — reuses this repository rather than duplicating a near-identical one.
  exports: [ProspectRepository],
})
export class ProspectModule {}
