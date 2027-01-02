import { IsOptional, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../common/dto.util';

export class IssuePrivacyReportDto {
  /** What the officer adds to the figures. */
  @IsOptional()
  @Transform(trimIfString)
  @MaxLength(1000)
  note?: string;
}
