import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  MONEY_STRING,
  trimIfString,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import {
  CANCELLATION_BASES,
  CANCELLATION_CHANGE_TYPE,
} from '../../endorsement/endorsement.config';
import {
  COMPANY_NOTICE_KINDS,
  type CompanyNoticeKind,
} from '../company-notice.config';
import { SCREENING_WARNING_REASON_MIN_LENGTH } from '../../../common/dto/screening-warning-reason.dto';
import {
  LOSS_REPORTING_UNITS,
  type LossReportingUnit,
} from '../../policy/policy-content.config';
import { GATE_PARTY_ROLES, type GatePartyRole } from '../gate-issue.config';

/**
 * MODULE 19, PART 2 — what the two sides send.
 *
 * ⚠️ THE POLICY FORM IS SAVED HALF-FILLED. The DTO bounds each box and refuses a day that is no day; what
 * is missing or wrong is the service's to say, box by box, so the company leaves and comes back to what
 * it had typed.
 */

const nullIfBlank = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === ''
    ? null
    : typeof value === 'string'
      ? value.trim()
      : value;

/** A day, or nothing yet. */
const DAY_OR_EMPTY = /^(\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]))?$/;
/** A figure as typed so far. */
const FIGURE_LENGTH = 24;

export class CoverFigureDto {
  @Transform(trimIfString)
  @IsString()
  @MaxLength(120)
  code!: string;

  @Transform(trimIfString)
  @IsString()
  @MaxLength(FIGURE_LENGTH)
  amount!: string;
}

export class GatePartyDto {
  @IsIn(GATE_PARTY_ROLES)
  role!: GatePartyRole;

  @Transform(trimIfString)
  @IsString()
  @MaxLength(300)
  fullName!: string;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsString()
  @MaxLength(500)
  address!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsString()
  @MaxLength(6)
  sharePercent!: string | null;
}

export class GateContractContentDto {
  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsString()
  @MaxLength(500)
  insurerAddress!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsString()
  @MaxLength(2000)
  subjectMatter!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsString()
  @MaxLength(2000)
  natureOfRisks!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsISO8601({ strict: true })
  concludedOn!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  inceptionTime!: string | null;

  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(3650)
  lossReportingPeriod!: number | null;

  @ValidateIf((_, v) => v !== null)
  @IsIn(LOSS_REPORTING_UNITS)
  lossReportingUnit!: LossReportingUnit | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsISO8601({ strict: true })
  insurerSignedOn!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsISO8601({ strict: true })
  insuredSignedOn!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsString()
  @MaxLength(2000)
  otherData!: string | null;
}

export class GateInstalmentDto {
  @Transform(trimIfString)
  @IsString()
  @MaxLength(FIGURE_LENGTH)
  amount!: string;

  @Matches(DAY_OR_EMPTY)
  dueDate!: string;
}

export class PolicyFormDto {
  @Transform(trimIfString)
  @IsString()
  @MaxLength(120)
  policyNumber!: string;

  @Matches(DAY_OR_EMPTY)
  issuedOn!: string;

  @Matches(DAY_OR_EMPTY)
  inceptionDate!: string;

  @Matches(DAY_OR_EMPTY)
  expiryDate!: string;

  @Transform(trimIfString)
  @IsString()
  @MaxLength(FIGURE_LENGTH)
  premium!: string;

  @Transform(trimIfString)
  @IsString()
  @MaxLength(FIGURE_LENGTH)
  taxes!: string;

  @Transform(trimIfString)
  @IsString()
  @MaxLength(FIGURE_LENGTH)
  fees!: string;

  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => CoverFigureDto)
  sumsInsured!: CoverFigureDto[];

  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => CoverFigureDto)
  limits!: CoverFigureDto[];

  @IsArray()
  @ArrayMaxSize(80)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  namedPerils!: string[];

  @IsArray()
  @ArrayMaxSize(80)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  extensions!: string[];

  @Transform(trimIfString)
  @IsString()
  @MaxLength(FIGURE_LENGTH)
  deductible!: string;

  @IsString()
  @MaxLength(4000)
  exclusions!: string;

  @IsString()
  @MaxLength(4000)
  conditions!: string;

  @ValidateNested()
  @Type(() => GateContractContentDto)
  content!: GateContractContentDto;

  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => GatePartyDto)
  parties!: GatePartyDto[];

  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => GateInstalmentDto)
  instalments!: GateInstalmentDto[];

  @IsString()
  @MaxLength(1000)
  splitReason!: string;

  @IsString()
  @MaxLength(1000)
  correctionNote!: string;
}

export class SavePolicyDraftDto {
  @ValidateNested()
  @Type(() => PolicyFormDto)
  form!: PolicyFormDto;

  /** A new policy file, already uploaded. Left out, the one already there stays. */
  @IsOptional()
  @IsUUID()
  paperId?: string;

  /** The draft this was typed over, as the reader received it. Null when there was none. */
  @ValidateIf((_, v) => v !== null)
  @IsISO8601()
  savedAt!: string | null;
}

export class IssuePolicyDto {
  /** The draft being issued: what a colleague changed since is not issued unread. */
  @IsISO8601()
  savedAt!: string;
}

export class SendAgainDto {
  @IsOptional()
  @IsUUID()
  paperId?: string;
}

/** «أعدها للشركة», and every other act that asks only for its reason. */
export class GateReasonDto {
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  reason!: string;
}

/** What module 7 asks when a policy is issued, for the one the company sent. */
export class ReceivePolicyDto {
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  missingContentReason?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  similarPolicyReason?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  splitReason?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(1000)
  mandateReason?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(SCREENING_WARNING_REASON_MIN_LENGTH, 1000)
  screeningWarningReason?: string;
}

export class AnswerChangeDto {
  @IsIn(['CONFIRMED', 'REFUSED'])
  answer!: 'CONFIRMED' | 'REFUSED';

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(120)
  endorsementNumber?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsISO8601({ strict: true })
  issuedOn?: string;

  /** Never signed: the change says whether it adds or returns. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING)
  premium?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING)
  taxes?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING)
  fees?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(1000)
  reason?: string;

  /** The endorsement itself, already uploaded. */
  @IsOptional()
  @IsUUID()
  paperId?: string;
}

/** The cover after a change the company begins, whole: it takes the place of the one before it. */
export class NoticeCoverageDto {
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => CoverFigureDto)
  sumsInsured!: CoverFigureDto[];

  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => CoverFigureDto)
  limits!: CoverFigureDto[];

  @IsArray()
  @ArrayMaxSize(80)
  @IsString({ each: true })
  namedPerils!: string[];

  @IsArray()
  @ArrayMaxSize(80)
  @IsString({ each: true })
  extensions!: string[];
}

/**
 * MODULE 17 (owner decision 247/1) — the company begins a cancellation or a change. ⛔ A beneficiary is
 * changed by the insured's own written notice, so it is not among what a company may begin.
 */
export class CompanyNoticeDto {
  @IsIn(COMPANY_NOTICE_KINDS)
  changeType!: CompanyNoticeKind;

  /** A cancellation always gives back; any other change says whether it adds or gives back. */
  @ValidateIf(
    (o: CompanyNoticeDto) => o.changeType !== CANCELLATION_CHANGE_TYPE,
  )
  @IsIn(['POSITIVE', 'NEGATIVE'])
  direction?: 'POSITIVE' | 'NEGATIVE';

  @ValidateIf(
    (o: CompanyNoticeDto) => o.changeType === CANCELLATION_CHANGE_TYPE,
  )
  @IsIn([...CANCELLATION_BASES])
  basis?: (typeof CANCELLATION_BASES)[number];

  @IsISO8601({ strict: true })
  effectiveFrom!: string;

  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  reason!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(120)
  endorsementNumber?: string;

  /** Never signed. Left empty where no money moves. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING)
  premium?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING)
  taxes?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING)
  fees?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => NoticeCoverageDto)
  newCoverage?: NoticeCoverageDto;

  /** The notice itself, already uploaded. */
  @IsUUID()
  paperId!: string;
}

/** The office records what the company began: the figures are the company's, so nothing is typed again. */
export class RecordCompanyNoticeDto {
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(1000)
  mandateReason?: string;
}

export class CompanyNoticesQueryDto {
  @IsOptional()
  @IsIn(['SENT', 'RECORDED', 'DECLINED'])
  state?: 'SENT' | 'RECORDED' | 'DECLINED';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;
}

export class DeclareChangeModeDto {
  @IsIn(['SEGREGATED', 'COMBINED'])
  mode!: 'SEGREGATED' | 'COMBINED';
}

export class RenewalNoticeDto {
  @IsBoolean()
  wishesToRenew!: boolean;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING)
  premium?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING)
  taxes?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING)
  fees?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @Matches(MONEY_STRING)
  deductible?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => CoverFigureDto)
  sumsInsured?: CoverFigureDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => CoverFigureDto)
  limits?: CoverFigureDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(80)
  @IsString({ each: true })
  namedPerils?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(80)
  @IsString({ each: true })
  extensions?: string[];

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(4000)
  exclusions?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(4000)
  conditions?: string;
}

export class RecordReceiptDto {
  @Transform(trimIfString)
  @Matches(MONEY_STRING)
  amount!: string;

  @IsISO8601({ strict: true })
  receivedOn!: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @MaxLength(120)
  reference?: string;
}

/** MODULE 17 — «it arrived», with its day; or what differs, with what reached the company. */
export class AnswerTransferDto {
  @IsIn(['ARRIVED', 'DIFFERS'])
  answer!: 'ARRIVED' | 'DIFFERS';

  @ValidateIf((o: AnswerTransferDto) => o.answer === 'ARRIVED')
  @IsISO8601({ strict: true })
  arrivedOn?: string;

  /** Zero where nothing arrived. */
  @ValidateIf((o: AnswerTransferDto) => o.answer === 'DIFFERS')
  @Transform(trimIfString)
  @Matches(MONEY_STRING)
  arrivedAmount?: string;

  @ValidateIf((o: AnswerTransferDto) => o.answer === 'DIFFERS')
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  note?: string;
}

export class TransfersQueryDto {
  @IsOptional()
  @IsIn(['SENT', 'CONFIRMED', 'DIFFERS', 'RETURNED'])
  state?: 'SENT' | 'CONFIRMED' | 'DIFFERS' | 'RETURNED';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

const CARD_LENGTHS = { address: 500, phone: 40, website: 300, email: 200 };

/** What the offices read of the company, and its own weekly days off. Its name and licence are not here. */
export class CompanyCardDto {
  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsString()
  @MaxLength(CARD_LENGTHS.address)
  address!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsString()
  @MinLength(5)
  @MaxLength(CARD_LENGTHS.phone)
  phone!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsEmail()
  @MaxLength(CARD_LENGTHS.email)
  email!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsString()
  @MaxLength(CARD_LENGTHS.website)
  website!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsEmail()
  @MaxLength(CARD_LENGTHS.email)
  quotationEmail!: string | null;

  @ValidateIf((_, v) => v !== null)
  @Transform(nullIfBlank)
  @IsEmail()
  @MaxLength(CARD_LENGTHS.email)
  claimsEmail!: string | null;

  /** 0 is Sunday. Empty: the company stated nothing, and each office's own calendar stands. */
  @IsArray()
  @ArrayMaxSize(6)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  companyRestDays!: number[];
}
