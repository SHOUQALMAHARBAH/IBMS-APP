import { IsDateString, IsIn, IsString, Length } from 'class-validator';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';
import { DSR_WRITTEN_CHANNELS } from '../dsr.config';

/**
 * `POST /dsr/:id/apply-extension` (`dsr.handle`). The one +15 business-day extension, ACCESS only and
 * once. PRIV-SOP-05 exception 1b: he is told in writing, with the reason, before the first period ends,
 * so the day he was told and the way are part of the act.
 */
export class ApplyDsrExtensionDto {
  @IsString()
  @Length(1, 1000)
  @NoLongDigitRun()
  reason!: string;

  @IsDateString()
  noticeSentOn!: string;

  @IsIn(DSR_WRITTEN_CHANNELS)
  noticeChannel!: string;
}
