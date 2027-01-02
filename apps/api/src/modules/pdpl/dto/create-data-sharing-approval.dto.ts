import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { DataClassification, DataSharingChannel } from '@ibms/db';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import { CombinedDutyDeclarationDto } from '../../../common/dto/combined-duty-declaration.dto';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import { FormAnswersDto } from '../../operation-form/dto/operation-form.dto';

const CLASSIFICATIONS = Object.values(DataClassification);
const CHANNELS = Object.values(DataSharingChannel);

/** PRIV-FRM-09. Who receives, why, what and on what legal basis are boxes of the office's own form. */
export class CreateDataSharingApprovalDto extends FormAnswersDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  vendorId?: string;

  @IsIn(CLASSIFICATIONS, {
    message: `classification must be one of: ${CLASSIFICATIONS.join(', ')}`,
  })
  classification!: (typeof CLASSIFICATIONS)[number];

  /** Left out only where no secure channel exists with the recipient. */
  @ValidateIf((o: CreateDataSharingApprovalDto) => !o.noSecureChannelReason)
  @IsIn(CHANNELS, { message: `channel must be one of: ${CHANNELS.join(', ')}` })
  channel?: (typeof CHANNELS)[number];

  /** PRIV-SOP-06, exception 1: why there is none. The officer names the safe way. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  noSecureChannelReason?: string;

  @IsOptional()
  @IsBoolean()
  isRegulatoryChannel?: boolean;

  /** PRIV-SOP-06, exception 2: through which official channel, and with which legal adviser. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  regulatorVerifiedHow?: string;
}

export class ApproveDataSharingDto extends CombinedDutyDeclarationDto {
  /** The safe way the officer names, where the request said there is none. */
  @IsOptional()
  @IsIn(CHANNELS, { message: `channel must be one of: ${CHANNELS.join(', ')}` })
  channel?: (typeof CHANNELS)[number];

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @IsString()
  @Length(2, 1000)
  note?: string;
}

export class DataSharingNoteDto {
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  note!: string;
}
