import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { ConsentChannel } from '@prisma/client';
import { trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

const CHANNELS = Object.values(ConsentChannel);

/** `POST /consent-records/:id/confirm-withdrawal`. He need not say why (PRIV-FRM-05). */
export class ConfirmConsentWithdrawalDto {
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @Length(1, 500)
  @NoLongDigitRun()
  reason?: string;

  /** He was told at the same moment that it was carried out, and by which way. */
  @IsOptional()
  @IsIn(CHANNELS)
  toldChannel?: ConsentChannel;
}

/** `POST /consent-records/not-for-contract/withdrawal` — the consents the employee was shown, no others. */
export class WithdrawNotForContractDto extends ConfirmConsentWithdrawalDto {
  @IsUUID()
  customerId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  consentIds!: string[];
}

/** `POST /consent-records/:id/withdrawal-told` (PRIV-SOP-04 step 10). */
export class RecordWithdrawalToldDto {
  @IsDateString()
  toldOn!: string;

  @IsIn(CHANNELS)
  toldChannel!: ConsentChannel;
}
