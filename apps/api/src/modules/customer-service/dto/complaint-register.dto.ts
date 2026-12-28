import {
  IsEmail,
  IsIn,
  IsISO8601,
  IsOptional,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import { COMPLAINT_LEVELS } from '../complaint-register.config';

/** MODULE 12 item 2 — a complaint goes up a level: when, and with what paper. */
export class MoveComplaintLevelDto {
  @IsIn([...COMPLAINT_LEVELS])
  toLevel!: (typeof COMPLAINT_LEVELS)[number];

  @IsISO8601({ strict: true })
  movedOn!: string;

  /** The reference of a paper kept elsewhere — asked for when no file is attached. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @MaxLength(200)
  paperReference?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @MaxLength(2000)
  note?: string;
}

/**
 * Item 3 — the office's own complaints contact. Every box is optional and an EMPTY box clears
 * what was there (decision 235 item 5: clearing an optional box clears it).
 */
export class SaveComplaintsContactDto {
  @IsOptional()
  @Transform(trimIfString)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @Transform(trimIfString)
  @MaxLength(60)
  phone?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @IsEmail()
  @MaxLength(200)
  email?: string;

  @IsOptional()
  @Transform(trimIfString)
  @MaxLength(500)
  address?: string;
}

export class MechanismPageQueryDto {
  @IsOptional()
  @IsIn(['AR', 'EN', 'DUAL'])
  language?: 'AR' | 'EN' | 'DUAL';
}
