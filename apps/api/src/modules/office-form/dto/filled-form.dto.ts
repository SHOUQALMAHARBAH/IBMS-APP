import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { ApplicationKind, FilledFormState } from '@ibms/db';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import { trimIfString, trimmedOrUndefined } from '../../../common/dto.util';
import {
  REVEAL_REASON_MAX_LENGTH,
  REVEAL_REASON_MIN_LENGTH,
} from '../../security/reveal-reason';
import { APPLICATION_KINDS } from '../office-form.types';
import { PRINT_FORMATS, type PrintFormat } from './office-form.dto';

const STATES: readonly FilledFormState[] = [
  'DRAFT',
  'COMPLETE',
  'SIGNED',
  'CANCELLED',
];

export class ListApplicationsQuery {
  @IsOptional()
  @IsUUID()
  customerId?: string;

  /** A line of insurance, the catalogue's or the office's own. */
  @IsOptional()
  @IsUUID()
  lineId?: string;

  @IsOptional()
  @IsIn(APPLICATION_KINDS)
  applicationKind?: ApplicationKind;

  @IsOptional()
  @IsUUID()
  formId?: string;

  @IsOptional()
  @IsIn(STATES)
  state?: FilledFormState;

  /** Those whose data left the office, or those whose data did not. */
  @IsOptional()
  @IsIn(['yes', 'no'])
  shared?: 'yes' | 'no';

  /** Part of the customer's name, or the application's number. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}

/** The record an application is opened from: only the forms of its own insurance are offered. */
export class ApplicationChoicesQuery {
  @IsOptional()
  @IsUUID()
  policyId?: string;

  @IsOptional()
  @IsUUID()
  renewalCaseId?: string;

  @IsOptional()
  @IsUUID()
  endorsementId?: string;
}

export class CreateApplicationDto {
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @IsUUID()
  insuranceLineId?: string;

  @IsOptional()
  @IsUUID()
  officeInsuranceLineId?: string;

  @IsIn(APPLICATION_KINDS)
  applicationKind!: ApplicationKind;

  @IsUUID()
  formId!: string;

  @IsOptional()
  @IsUUID()
  policyId?: string;

  @IsOptional()
  @IsUUID()
  opportunityId?: string;

  @IsOptional()
  @IsUUID()
  renewalCaseId?: string;

  @IsOptional()
  @IsUUID()
  endorsementId?: string;

  /** He was told that the same one is open already, and wants another: a second car, a second house. */
  @IsOptional()
  @IsBoolean()
  another?: boolean;
}

export class AnswerRowDto {
  /** One text, or several choices. */
  @IsOptional()
  value?: string | string[] | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  keepFrom?: number | null;
}

export class AnswerEditDto {
  @IsUUID()
  itemId!: string;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => AnswerRowDto)
  rows!: AnswerRowDto[];
}

export class SaveAnswersDto {
  /** The draft as it was opened; another person's save in between is not written over. */
  @IsISO8601()
  openedAt!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => AnswerEditDto)
  answers!: AnswerEditDto[];
}

export class AttachPaperDto {
  @IsUUID()
  itemId!: string;

  @IsUUID()
  paperId!: string;
}

export class SignedCopyDto {
  @IsUUID()
  paperId!: string;
}

export class OpenReasonDto {
  @Transform(trimIfString)
  @IsString()
  @Length(REVEAL_REASON_MIN_LENGTH, REVEAL_REASON_MAX_LENGTH)
  reason!: string;
}

export class OpenPaperDto {
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(REVEAL_REASON_MIN_LENGTH, REVEAL_REASON_MAX_LENGTH)
  reason?: string;
}

export class PrintApplicationDto extends OpenPaperDto {
  @IsOptional()
  @IsIn(PRINT_FORMATS)
  format?: PrintFormat;
}

export class ShareApplicationDto extends PrintApplicationDto {
  @IsUUID()
  insurerId!: string;
}

export class CancelApplicationDto {
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 500)
  reason!: string;
}

export class CorrectFileDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsUUID(undefined, { each: true })
  itemIds!: string[];

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(500)
  reason?: string;
}
