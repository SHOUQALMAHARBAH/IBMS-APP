import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { OFFICE_QUESTION_TYPES } from '../questionnaire.config';
import type { QuestionType } from '../needs-assessment.config';

const PROMPT_MAX = 300;

export class QuestionOptionDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  value?: string;

  @IsString()
  @MaxLength(120)
  labelAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string | null;
}

export class QuestionnaireItemDto {
  /** Absent on a question the office has just written. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  id?: string;

  @IsIn(['SYSTEM', 'OFFICE'])
  source!: 'SYSTEM' | 'OFFICE';

  @IsOptional()
  @IsString()
  @MaxLength(PROMPT_MAX)
  promptAr?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(PROMPT_MAX)
  prompt?: string | null;

  @IsOptional()
  @IsIn(OFFICE_QUESTION_TYPES)
  type?: QuestionType;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];

  @IsOptional()
  @IsBoolean()
  optional?: boolean;

  @IsOptional()
  @IsBoolean()
  stopped?: boolean;
}

/** The whole questionnaire of one kind of customer, as it is to be asked from now on. */
export class PublishQuestionnaireDto {
  /** The version the office was looking at: one somebody published meanwhile is never written over. */
  @IsInt()
  @Min(0)
  basedOn!: number;

  @IsArray()
  @ArrayMaxSize(80)
  @ValidateNested({ each: true })
  @Type(() => QuestionnaireItemDto)
  questions!: QuestionnaireItemDto[];
}
