import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { AccessRequestState } from '@ibms/db';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import {
  emptyStringToUndefined,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { IsCalendarDate } from '../../../common/is-calendar-date.validator';
import { ACCESS_REQUEST_STATES } from '../access-request.config';

const ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Roles or permissions asked for at once: more than these is another role, not a request. */
const MOST_AT_ONCE = 20;

class ReasonDto {
  @Transform(trimIfString)
  @IsString()
  @MinLength(DECLARATION_REASON_MIN_LENGTH)
  @MaxLength(1000)
  reason!: string;
}

export class PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10_000)
  page?: number;
}

export class GiveTemporaryPermissionDto extends ReasonDto {
  @Matches(ID_SHAPE)
  userId!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @ArrayMaxSize(MOST_AT_ONCE)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  permissionCodes!: string[];

  @IsCalendarDate()
  untilDay!: string;
}

export class AskForAccessDto extends ReasonDto {
  @Matches(ID_SHAPE)
  employeeId!: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MOST_AT_ONCE)
  @Matches(ID_SHAPE, { each: true })
  roleIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MOST_AT_ONCE)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  permissionCodes?: string[];

  @Transform(emptyStringToUndefined)
  @IsOptional()
  @IsCalendarDate()
  untilDay?: string;
}

export class AccessRequestsQueryDto extends PageQueryDto {
  @Transform(emptyStringToUndefined)
  @IsOptional()
  @IsIn(ACCESS_REQUEST_STATES)
  state?: AccessRequestState;
}

export class GrantAccessDto {
  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  decisionReason?: string;
}

export class RefuseAccessDto {
  @Transform(trimIfString)
  @IsString()
  @MinLength(DECLARATION_REASON_MIN_LENGTH)
  @MaxLength(1000)
  decisionReason!: string;
}
