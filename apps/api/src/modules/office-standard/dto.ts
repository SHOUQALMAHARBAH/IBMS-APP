import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Length,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { trimIfString } from '../../common/dto.util';
import { DAY } from '../finance/money-day';
import { APPROVER_LINES, STANDARD_KEYS } from './standards.config';
import type { StandardKey } from './standards.config';

export class PaperToIssueDto {
  @IsIn(STANDARD_KEYS)
  key!: StandardKey;

  /** The version on the screen of whoever issues it: 0 before the first. */
  @IsInt()
  @Min(0)
  afterVersion!: number;
}

export class ApproverDto {
  @Transform(trimIfString)
  @Length(2, 120)
  name!: string;

  @Transform(trimIfString)
  @Length(2, 120)
  title!: string;
}

export class IssueStandardsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(STANDARD_KEYS.length)
  @ArrayUnique((paper: PaperToIssueDto) => paper.key)
  @ValidateNested({ each: true })
  @Type(() => PaperToIssueDto)
  papers!: PaperToIssueDto[];

  @Transform(trimIfString)
  @Matches(DAY, { message: 'issuedOn must be a calendar date, YYYY-MM-DD' })
  issuedOn!: string;

  /** Who prepared it, who reviewed it and who approved it, in the order of the paper's own table. */
  @IsArray()
  @ArrayMinSize(APPROVER_LINES)
  @ArrayMaxSize(APPROVER_LINES)
  @ValidateNested({ each: true })
  @Type(() => ApproverDto)
  approvers!: ApproverDto[];
}

export class AcknowledgeStandardDto {
  /** The version that was read. */
  @IsUUID()
  standardId!: string;
}

export class StandardFileQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version?: number;
}
