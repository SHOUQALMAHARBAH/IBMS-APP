import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import {
  MANDATE_REASON_MAX,
  MANDATE_REASON_MIN,
  WARNED_OPERATIONS,
} from '../mandate.config';

const ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** One or more ids separated by commas: a multipart form carries a list as one text field. */
const ID_LIST_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(,[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})*$/i;

class MandateTermsDto {
  @Matches(ID_SHAPE)
  customerId!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  opportunityId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  startsOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  endsOn?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(ID_SHAPE)
  replacesMandateId?: string;
}

export class RequestMandateDto extends MandateTermsDto {
  /** ⛔ A claims-collection mandate is not offered here: it is a signed document, always. */
  @IsIn(['GENERAL', 'ONE_REQUEST'])
  kind!: 'GENERAL' | 'ONE_REQUEST';

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @Matches(ID_SHAPE, { each: true })
  lineIds!: string[];
}

export class MandatePaperDto extends MandateTermsDto {
  @IsIn(['GENERAL', 'ONE_REQUEST', 'CLAIMS_COLLECTION'])
  kind!: 'GENERAL' | 'ONE_REQUEST' | 'CLAIMS_COLLECTION';

  @Matches(ID_LIST_SHAPE)
  lineIds!: string;
}

export class SendMandateLinkDto {
  /** The last one may have reached the customer, and the employee sends another knowing that. */
  @IsOptional()
  @IsBoolean()
  evenIfArrived?: boolean;
}

export class WithdrawMandateDto {
  /** Offered, never asked for: a withdrawal has no condition. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class ListMandatesQuery {
  @IsOptional()
  @IsIn(['WAITING', 'ENDING', 'ALL'])
  view?: 'WAITING' | 'ENDING' | 'ALL';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;
}

const OPERATIONS = Object.keys(
  WARNED_OPERATIONS,
) as (keyof typeof WARNED_OPERATIONS)[];

export class MandateStandingQuery {
  @IsIn(OPERATIONS)
  operation!: keyof typeof WARNED_OPERATIONS;

  /** The record the act hangs on: the request, the policy or the claim. */
  @Matches(ID_SHAPE)
  subjectId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  insuranceLine?: string;
}

export class WriteMandateReasonDto {
  @Transform(trimIfString)
  @IsString()
  @MinLength(MANDATE_REASON_MIN)
  @MaxLength(MANDATE_REASON_MAX)
  reason!: string;
}

export class PublishMandateTextDto {
  @IsIn(['MANDATE', 'CLAIMS_COLLECTION'])
  kind!: 'MANDATE' | 'CLAIMS_COLLECTION';

  @Transform(trimIfString)
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  bodyAr!: string;
}

/** The customer's page: the token is in the body, never in the address and never in a log. */
export class CustomerLinkDto {
  @IsString()
  @MaxLength(200)
  token!: string;
}

export class CustomerIdentityDto extends CustomerLinkDto {
  @IsString()
  @MaxLength(20)
  digits!: string;
}

export class CustomerAnswerDto extends CustomerIdentityDto {
  @IsIn(['AGREE', 'DISAGREE'])
  answer!: 'AGREE' | 'DISAGREE';
}
