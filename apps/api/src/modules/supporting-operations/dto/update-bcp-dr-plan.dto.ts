import { IsInt, IsOptional, IsUUID, Min } from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined } from '../../../common/dto.util';

/** Process 72-73 — `PATCH /bcp-dr-plans/:id` (`bcp-dr.manage`). `scenario`
 * is immutable once created — a plan is FOR one scenario; reclassifying it
 * would just be a new plan.
 *
 * OWNER DECISION 242 — `planPaperId` names a newly uploaded document, which takes the place of
 * the one the plan has. Left out, the plan keeps its document. */
export class UpdateBcpDrPlanDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  planPaperId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  /** Null empties a figure; leaving it out changes nothing. */
  rtoHours?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  rpoHours?: number | null;
}
