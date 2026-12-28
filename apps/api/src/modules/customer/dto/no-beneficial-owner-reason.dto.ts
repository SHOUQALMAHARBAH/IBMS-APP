import { IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';

/** MODULE 12 leftovers (decision 234/2) — why a company has no recorded beneficial owner. */
export class NoBeneficialOwnerReasonDto {
  @Transform(trimIfString)
  @IsString()
  @Length(10, 2000)
  reason!: string;
}
