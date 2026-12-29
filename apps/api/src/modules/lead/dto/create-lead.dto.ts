import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ConsentChannel } from '@ibms/db';
import {
  emptyStringToUndefined,
  LEAD_SOURCES,
  type LeadSource,
} from '../lead.constants';

export class CreateLeadDto {
  @IsString()
  @Length(1, 200)
  fullName!: string;

  @IsIn(LEAD_SOURCES)
  source!: LeadSource;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 40)
  contactPhone?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsEmail()
  contactEmail?: string;

  /** Marketing consent, captured distinctly from KYC consent (Part 6.3) —
   * no default here on purpose: the intake screen must ask, not assume. */
  @IsBoolean()
  marketingConsentGranted!: boolean;

  /**
   * How the marketing consent was obtained (owner decisions 154 and 189/1), asked only when he agreed:
   * guessing it would put a false statement into the one record that proves it.
   *
   * No version of the text is taken from a caller (decision 189/1). The service points the consent at
   * the office's own version in force.
   */
  @ValidateIf(
    (dto: CreateLeadDto) =>
      dto.marketingConsentGranted === true ||
      dto.marketingConsentChannel !== undefined,
  )
  @IsIn(Object.values(ConsentChannel))
  marketingConsentChannel?: ConsentChannel;
}
