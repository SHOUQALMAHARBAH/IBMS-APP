import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsString, Length } from 'class-validator';
import { trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';
import { DSR_INTAKE_CHANNELS } from '../dsr.config';

/** `POST /dsr/:id/verify-identity` — how he was identified. Never the number on his card. */
export class VerifyDsrIdentityDto {
  @Transform(trimIfString)
  @IsString()
  @Length(3, 500)
  @NoLongDigitRun()
  verificationMeans!: string;
}

/** `POST /dsr/:id/legal-advice` — what the legal adviser answered (PRIV-SOP-05 exception 2). */
export class RecordDsrLegalAdviceDto {
  @Transform(trimIfString)
  @IsString()
  @Length(10, 2000)
  @NoLongDigitRun()
  legalAdviceNote!: string;
}

/** `POST /dsr/:id/answer` — the day he was answered and the way (PRIV-SOP-05 step 9). */
export class RecordDsrAnswerDto {
  @IsDateString()
  answeredOn!: string;

  @IsIn(DSR_INTAKE_CHANNELS)
  answeredChannel!: string;
}
