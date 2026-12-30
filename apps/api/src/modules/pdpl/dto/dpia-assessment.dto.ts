import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
  DpiaLevel,
  DpiaLikelihood,
  DpiaMeasureEffect,
  DpiaSeverity,
  type DpiaSignatureRow,
} from '@ibms/db';
import { CombinedDutyDeclarationDto } from '../../../common/dto/combined-duty-declaration.dto';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import { DPIA_SIGNATURE_ROWS } from '../dpia-official-form.config';
import { DPIA_STAGES, type DpiaStage } from '../dpia-assessment.config';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

const SHORT = 300;
const LONG = 8_000;
const ROWS = 60;

/** A box of the form: sent only when its section is saved. An empty one is cleared. */
function Box(max: number): PropertyDecorator {
  return (target, key) => {
    IsOptional()(target, key);
    Transform(trimIfString)(target, key);
    IsString()(target, key);
    MaxLength(max)(target, key);
  };
}

/** A free text, where an account number has no business. A phone box is not one: +962 is twelve digits. */
function Prose(max: number): PropertyDecorator {
  return (target, key) => {
    Box(max)(target, key);
    NoLongDigitRun()(target, key);
  };
}

export class ListDpiaAssessmentsQuery {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(DPIA_STAGES)
  stage?: DpiaStage;

  /** Matched against the subject, case-insensitively. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 200)
  search?: string;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  page?: number;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  pageSize?: number;
}

export class CreateDpiaAssessmentDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, SHORT)
  @NoLongDigitRun()
  subject!: string;

  /** The short screening this full assessment is opened from, so that the two name each other. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  screeningId?: string;
}

export class DpiaRiskDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 2_000)
  description!: string;

  @IsIn(Object.values(DpiaLikelihood))
  likelihood!: DpiaLikelihood;

  @IsIn(Object.values(DpiaSeverity))
  severity!: DpiaSeverity;

  @IsIn(Object.values(DpiaLevel))
  result!: DpiaLevel;
}

export class DpiaMeasureDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 2_000)
  riskNature!: string;

  @Transform(trimIfString)
  @IsString()
  @Length(1, 2_000)
  measures!: string;

  @IsIn(Object.values(DpiaMeasureEffect))
  effect!: DpiaMeasureEffect;

  @IsIn(Object.values(DpiaLevel))
  residualRisk!: DpiaLevel;

  @IsBoolean()
  approved!: boolean;
}

/** The record as the editor opened it, so that of two saves only one lands. */
export class DpiaOpenedAtDto {
  @IsISO8601()
  openedAt!: string;
}

export class UpdateDpiaAssessmentDto extends DpiaOpenedAtDto {
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @Length(1, SHORT)
  controllerName?: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @Length(1, SHORT)
  subject?: string;

  @Box(SHORT) controllerPhones?: string;
  @Box(SHORT) officerName?: string;
  @Box(SHORT) officerPhones?: string;

  @Transform(trimIfString)
  @ValidateIf((_o, v) => v !== undefined && v !== '')
  @IsEmail()
  controllerEmail?: string;

  @Transform(trimIfString)
  @ValidateIf((_o, v) => v !== undefined && v !== '')
  @IsEmail()
  officerEmail?: string;

  @Prose(LONG) need?: string;
  @Prose(LONG) processingNature?: string;
  @Prose(LONG) processingScope?: string;
  @Prose(LONG) processingContext?: string;
  @Prose(LONG) processingPurposes?: string;
  @Prose(LONG) consultation?: string;
  @Prose(LONG) complianceProcedures?: string;

  /** The whole table each time: a row taken off the screen is taken off the record. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ROWS)
  @ValidateNested({ each: true })
  @Type(() => DpiaRiskDto)
  risks?: DpiaRiskDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ROWS)
  @ValidateNested({ each: true })
  @Type(() => DpiaMeasureDto)
  measures?: DpiaMeasureDto[];
}

export class SignDpiaAssessmentDto extends CombinedDutyDeclarationDto {
  @IsIn(DPIA_SIGNATURE_ROWS)
  row!: DpiaSignatureRow;

  /** «الوظيفة» — as the signer writes it on the form. */
  @Transform(trimIfString)
  @IsString()
  @Length(1, 120)
  jobShown!: string;

  @Prose(4_000) notes?: string;
  @Prose(LONG) summary?: string;
}

/**
 * OWNER DECISION 242/5 — the officer's row, signed on paper by an officer from outside the office.
 * The paper is the answer of `POST /papers`; the summary is the recommendation as the paper has
 * it, and the job is the one written beside his name on it.
 */
export class DpiaOfficerPaperDto {
  @IsUUID()
  paperId!: string;

  @Transform(trimIfString)
  @IsString()
  @Length(1, 120)
  jobShown!: string;

  @Prose(4_000) notes?: string;
  @Prose(LONG) summary?: string;
}
