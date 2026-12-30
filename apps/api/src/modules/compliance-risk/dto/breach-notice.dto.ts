import { IsBoolean, IsIn, IsISO8601, IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { IncidentNoticeParty } from '@ibms/db';
import { trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/** `POST /incidents/:id/discovery` — for a report written before the field existed. */
export class RecordIncidentDiscoveryDto {
  @IsISO8601()
  discoveredAt!: string;
}

/** `POST /incidents/:id/serious-harm` — the condition of both notices, with its reason. */
export class AnswerSeriousHarmDto {
  @IsBoolean()
  likely!: boolean;

  @Transform(trimIfString)
  @IsString()
  @Length(10, 2000)
  @NoLongDigitRun()
  reason!: string;
}

/** `POST /incidents/:id/notices` — one notice given: to whom, when, how, and what it said. */
export class RecordIncidentNoticeDto {
  @IsIn(Object.values(IncidentNoticeParty))
  party!: IncidentNoticeParty;

  @IsISO8601()
  givenAt!: string;

  @Transform(trimIfString)
  @IsString()
  @Length(1, 200)
  channel!: string;

  @Transform(trimIfString)
  @IsString()
  @Length(1, 8000)
  @NoLongDigitRun()
  text!: string;
}
