import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class PrivacyNoticeCustomersQuery {
  @IsOptional()
  @IsIn(['NOT_TOLD', 'TOLD'])
  view?: 'NOT_TOLD' | 'TOLD';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;
}

export class SendPrivacyNoticeDto {
  /** The last customer the previous batch reached. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  after?: string;
}
