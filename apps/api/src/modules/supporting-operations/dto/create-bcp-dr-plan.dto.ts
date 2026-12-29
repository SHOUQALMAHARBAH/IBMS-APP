import { IsIn, IsInt, IsOptional, IsUUID, Min } from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined } from '../../../common/dto.util';
import { BCP_DR_SCENARIOS, type BcpDrScenario } from '../bcp-dr-plan.config';

/**
 * Process 72-73 — `POST /bcp-dr-plans` (`bcp-dr.manage`).
 *
 * OWNER DECISION 242 — `planPaperId` is the id `POST /papers` answered with for the plan's
 * document: the file is uploaded first and named here, and the plan files it in its own
 * transaction. It replaced `planDocumentId`, a bare id no screen had a way to produce.
 */
export class CreateBcpDrPlanDto {
  @IsIn(BCP_DR_SCENARIOS, {
    message: `scenario must be one of: ${BCP_DR_SCENARIOS.join(', ')}`,
  })
  scenario!: BcpDrScenario;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  planPaperId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  rtoHours?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  rpoHours?: number;
}
