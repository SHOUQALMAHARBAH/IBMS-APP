import { IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/**
 * Process 53 — `POST /risk-register/:id/mitigation` (`risk-register.manage`
 * / Compliance or Manager). Legal only while the item is still `open` — see
 * `risk-register.repository.ts`'s `recordMitigation`.
 */
export class UpdateRiskRegisterMitigationDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 2000)
  @NoLongDigitRun()
  mitigationAction!: string;
}
