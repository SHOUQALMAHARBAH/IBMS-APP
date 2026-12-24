import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNumberString,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { GateRequestState } from '@prisma/client';

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

/** The moves a person at the company makes by hand (`COMPANY_MOVES`). */
export class MoveGateRequestDto {
  @IsIn(['UNDER_REVIEW', 'UNDERWRITING', 'DECLINED'])
  to!: Extract<GateRequestState, 'UNDER_REVIEW' | 'UNDERWRITING' | 'DECLINED'>;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class InformationItemDto {
  @IsIn(['BOX', 'DOCUMENT'])
  kind!: 'BOX' | 'DOCUMENT';

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  label!: string;
}

export class AskInformationDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => InformationItemDto)
  items!: InformationItemDto[];

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class InformationAnswerDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  label!: string;

  @IsString()
  @MaxLength(2000)
  value!: string;
}

export class AnswerInformationDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => InformationAnswerDto)
  answers!: InformationAnswerDto[];

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class GateNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}

export class SumInsuredDto {
  @IsString()
  @MaxLength(60)
  code!: string;

  @IsNumberString()
  amount!: string;
}

/**
 * A price, as the company types it. ⛔ No `total`: it is the premium, the fees and the taxes
 * added by the server, so the three can never disagree with their sum.
 */
export class DraftQuotationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  quotationNumber!: string;

  @IsNumberString()
  premium!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsNumberString()
  fees?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsNumberString()
  taxes?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => SumInsuredDto)
  sumsInsured?: SumInsuredDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(80)
  @IsString({ each: true })
  namedPerils?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(80)
  @IsString({ each: true })
  extensions?: string[];

  @IsOptional()
  @IsObject()
  limits?: Record<string, unknown>;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsNumberString()
  deductible?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(4000)
  exclusions?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(4000)
  conditions?: string;

  @IsISO8601({ strict: true })
  validUntil!: string;

  /** After the customer selected the quotation, a change states why. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(1000)
  amendmentReason?: string;

  /** «The company can extend»: only the validity moves and every figure is the sent version's. */
  @IsOptional()
  @IsBoolean()
  extendOnly?: boolean;
}

/** Extending a sent quotation needs one thing: the new last day. */
export class ExtendQuotationDto {
  @IsISO8601({ strict: true })
  validUntil!: string;
}

export class ReturnDraftDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason!: string;
}

export class RespondToApplicationDto {
  @IsIn(['ACCEPTED', 'REFUSED'])
  kind!: 'ACCEPTED' | 'REFUSED';

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class DeclarePricingModeDto {
  @IsIn(['SEGREGATED', 'COMBINED'])
  mode!: 'SEGREGATED' | 'COMBINED';
}

export class SendApplicationDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  applicationReference?: string;
}
