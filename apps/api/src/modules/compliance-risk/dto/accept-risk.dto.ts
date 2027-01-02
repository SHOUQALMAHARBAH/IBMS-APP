import { Transform } from 'class-transformer';
import { IsDateString, IsOptional, IsString, Length } from 'class-validator';
import { trimIfString } from '../../../common/dto.util';

/** `POST /risk-register/:id/accept` — for how long, why, and what is done about it meanwhile. */
export class AcceptRiskDto {
  @IsDateString()
  acceptedUntil!: string;

  @Transform(trimIfString)
  @IsString()
  @Length(10, 1000)
  reason!: string;

  /** The plan; left out when one is recorded already. */
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @Length(1, 2000)
  mitigationAction?: string;
}
