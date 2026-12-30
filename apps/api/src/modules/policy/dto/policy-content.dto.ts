import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  emptyStringToUndefined,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import {
  BENEFICIARY_SHARE_PATTERN,
  LOSS_REPORTING_UNITS,
  type LossReportingUnit,
} from '../policy-content.config';

export const POLICY_PARTY_ROLES = [
  'INSURED',
  'LIFE_INSURED',
  'BENEFICIARY',
] as const;

/** Art. 7 of the Insurance Contracts Law, each in its own box. Every one may be empty; what is empty is
 * listed before issuing and declared with a reason. */
export class PolicyContractContentDto {
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(500)
  insurerAddress?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(2000)
  subjectMatter?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(2000)
  natureOfRisks?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601()
  concludedOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'inceptionTime must be a time of day, HH:MM',
  })
  inceptionTime?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  lossReportingPeriod?: number;

  @IsOptional()
  @IsIn(LOSS_REPORTING_UNITS)
  lossReportingUnit?: LossReportingUnit;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601()
  insurerSignedOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601()
  insuredSignedOn?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(2000)
  otherData?: string;
}

export class PolicyPersonDto {
  @Transform(trimIfString)
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  fullName!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(500)
  address?: string;

  /** Decision 241/4 — a beneficiary's share in per cent (`"33.34"`). Optional; all of them or none. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(BENEFICIARY_SHARE_PATTERN)
  sharePercent?: string;
}

export class PolicyPartyDto extends PolicyPersonDto {
  @IsIn(POLICY_PARTY_ROLES)
  role!: (typeof POLICY_PARTY_ROLES)[number];
}
