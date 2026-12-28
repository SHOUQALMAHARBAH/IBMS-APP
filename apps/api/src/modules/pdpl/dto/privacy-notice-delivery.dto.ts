import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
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

/** How a customer is told without the mailbox. ⛔ No WhatsApp (owner decision 132). */
export const TOLD_ANOTHER_WAY = [
  'PHONE',
  'IN_PERSON',
  'TEXT_MESSAGE',
  'LETTER',
] as const;

export class RecordToldDto {
  @IsIn(TOLD_ANOTHER_WAY)
  channel: (typeof TOLD_ANOTHER_WAY)[number];

  /** The day he was told, on the office's own calendar. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  toldOn: string;
}
