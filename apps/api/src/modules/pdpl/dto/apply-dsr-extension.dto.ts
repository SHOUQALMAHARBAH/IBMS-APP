import { IsString, Length } from 'class-validator';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/** M04 — `POST /dsr/:id/apply-extension` (`dsr.handle`). The one +15
 * business-day extension, ACCESS type only, write-once
 * (`canApplyDsrExtension` / `accessExtensionAppliedAt IS NULL`). */
export class ApplyDsrExtensionDto {
  @IsString()
  @Length(1, 1000)
  @NoLongDigitRun()
  reason!: string;
}
