import { Module } from '@nestjs/common';
import { BcpDrPlanController } from './bcp-dr-plan.controller';
import { BcpDrPlanService } from './bcp-dr-plan.service';
import { BcpDrPlanRepository } from '../../repositories/bcp-dr-plan.repository';
import { AuditModule } from '../audit/audit.module';

/**
 * Process 72-73 (backlog Part C #72-73, Domain H) — Business Continuity &
 * Disaster Recovery. `BcpDrPlan` pre-exists in the core schema with zero
 * prior application code — this module is its first real consumer.
 *
 * OWNER DECISION 242 — the plan's document is an uploaded paper: filed by the plan's own
 * repository and opened through `PaperService`, which the global `PaperModule` provides.
 *
 * No new permission, no migration — `bcp-dr.manage` was already
 * pre-seeded.
 */
@Module({
  imports: [AuditModule],
  controllers: [BcpDrPlanController],
  providers: [BcpDrPlanService, BcpDrPlanRepository],
})
export class BcpDrPlanModule {}
