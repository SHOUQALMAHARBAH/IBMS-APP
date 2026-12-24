import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined } from '../../../common/dto.util';

export class RecordApplicationDto {
  @IsUUID()
  quotationId!: string;

  /** The day the COMPANY received the formal application, `YYYY-MM-DD`. */
  @IsISO8601({ strict: true })
  receivedByInsurerOn!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(120)
  applicationReference?: string;
}

export class RecordApplicationResponseDto {
  @IsIn(['ACCEPTED', 'REFUSED'])
  kind!: 'ACCEPTED' | 'REFUSED';

  @IsISO8601({ strict: true })
  respondedOn!: string;

  @IsBoolean()
  inWriting!: boolean;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/**
 * Module 19 part 0 item 5. The reason's LENGTH is checked in the service, not here: a short
 * reason must answer with its own code and Arabic sentence, and a class-validator message is
 * neither.
 */
export class CorrectReceiptDateDto {
  @IsISO8601({ strict: true })
  receivedByInsurerOn!: string;

  @IsString()
  @MaxLength(1000)
  reason!: string;
}

export class WithdrawApplicationResponseDto {
  @IsString()
  @MaxLength(1000)
  reason!: string;
}

export class IssueLetterDto {
  @IsUUID()
  quotationId!: string;

  @IsIn(['ACCEPTANCE', 'APOLOGY'])
  kind!: 'ACCEPTANCE' | 'APOLOGY';
}

export class ByOpportunityOptionalQuery {
  @IsOptional()
  @IsUUID()
  opportunityId?: string;
}

/** Multipart fields arrive as strings; the file is the part named `file`. */
export class RecordCoverNoteDto {
  @IsUUID()
  quotationId!: string;

  /** Start and end BY HOUR AND MINUTE — a full ISO instant, never a bare date. */
  @IsISO8601({ strict: true })
  startsAt!: string;

  @IsISO8601({ strict: true })
  endsAt!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(120)
  coverNoteNumber?: string;
}

export class ByOpportunityRequiredQuery {
  @IsUUID()
  opportunityId!: string;
}
