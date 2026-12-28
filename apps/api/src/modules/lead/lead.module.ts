import { Module } from '@nestjs/common';
import { LeadController } from './lead.controller';
import { LeadService } from './lead.service';
import { LeadRepository } from '../../repositories/lead.repository';
import { UserRepository } from '../../repositories/user.repository';
import { ConsentTextRepository } from '../../repositories/consent-text.repository';
import { AuditModule } from '../audit/audit.module';

/*
 * WorkflowTransitionService comes from the @Global() WorkflowModule
 * (imported once in AppModule) — no explicit import needed here.
 *
 * ⚠️ `UserRepository` IS A LOCAL PROVIDER AND `OrganizationRepository` IS NOT, AND THE
 * ASYMMETRY WAS MEASURED RATHER THAN REASONED.
 *
 * `LeadService` grew both as constructor arguments in message 66 — `UserRepository` to resolve
 * «الموظف المسؤول» by name (decision 183 ruling 1) and `OrganizationRepository` to read the
 * office's «راكد» threshold (decision 167/15). The first version of this file listed BOTH, with a
 * comment saying neither was resolvable without it.
 *
 * 🔴 THAT COMMENT WAS HALF FALSE, AND THE PLANT MEANT TO CONFIRM IT REFUTED IT INSTEAD. Removing
 * `OrganizationRepository` from this list left `module-graph-resolves.spec.ts` GREEN:
 * `OrgContextModule` is `@Global()` and **exports** it, so it is available everywhere. Removing
 * `UserRepository` failed that spec in 712ms, BY NAME — «the argument UserRepository at index [1]
 * is available in the LeadModule module» — because `OrgContextModule` PROVIDES that one without
 * EXPORTING it, and a global module shares only what it exports.
 *
 * ⟶ So the rule is narrower than «a Nest import is not transitive»: it is **a global module
 *   shares exactly its exports**, and these two repositories sit on opposite sides of that line
 *   inside one file. ⛔ Listing the already-global one anyway would build a second instance for
 *   no reason and would leave a comment in the tree asserting something a plant disproves.
 *
 * `module-graph-resolves.spec.ts` resolves `LeadService` BY TOKEN, so this stays proven rather
 * than argued — which is the point, because `tsc` reported nothing in either direction.
 */
@Module({
  imports: [AuditModule],
  controllers: [LeadController],
  providers: [
    LeadService,
    LeadRepository,
    UserRepository,
    ConsentTextRepository,
  ],
  // ProspectModule (backlog Part C #2) reads a Lead's status/owner before
  // converting it — reuses this repository rather than duplicating a
  // near-identical one scoped to a single findById call.
  exports: [LeadRepository],
})
export class LeadModule {}
