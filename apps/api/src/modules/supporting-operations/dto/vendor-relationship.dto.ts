import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import type { VendorReviewResult } from '@ibms/db';
import { CombinedDutyDeclarationDto } from '../../../common/dto/combined-duty-declaration.dto';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import { DECLARATION_REASON_MIN_LENGTH } from '../../../common/declaration-reason';
import { FormAnswersDto } from '../../operation-form/dto/operation-form.dto';
import {
  AGREEMENT_CLAUSES,
  ASSESSMENT_DECISIONS,
  DISPOSAL_CHECKS,
  RISK_TIERS,
  type AgreementClause,
  type AssessmentDecision,
  type DisposalCheck,
  type RiskTier,
} from '../vendor.config';

const REVIEW_RESULTS: readonly VendorReviewResult[] = [
  'CONTINUE',
  'CONTINUE_WITH_CONDITIONS',
  'END',
];

/** PRIV-FRM-07. What the system works with has its own box; the rest are the form's. */
export class SaveVendorAssessmentDto extends FormAnswersDto {
  @IsBoolean()
  crossBorderTransfer!: boolean;

  @IsBoolean()
  usesSubProcessors!: boolean;

  @ValidateIf((o: SaveVendorAssessmentDto) => o.usesSubProcessors)
  @Transform(trimIfString)
  @IsString()
  @Length(2, 1000)
  subProcessorDetails?: string;

  @IsIn(RISK_TIERS)
  riskTier!: RiskTier;
}

export class DecideVendorAssessmentDto extends CombinedDutyDeclarationDto {
  @IsIn(ASSESSMENT_DECISIONS)
  decision!: AssessmentDecision;

  /** Why it is refused, or what is still asked. */
  @ValidateIf((o: DecideVendorAssessmentDto) => o.decision !== 'APPROVED')
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  note?: string;
}

export class VendorContractDto {
  @IsISO8601({ strict: true })
  contractStartedOn!: string;
}

export class RecordVendorReviewDto {
  @IsISO8601({ strict: true })
  reviewedOn!: string;

  @IsIn(REVIEW_RESULTS)
  result!: VendorReviewResult;

  /** PRIV-SOP-10, exception 2. */
  @IsBoolean()
  refusedUpdatedAgreement!: boolean;

  @ValidateIf(
    (o: RecordVendorReviewDto) =>
      o.refusedUpdatedAgreement || o.result !== 'CONTINUE' || !!o.note,
  )
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  note?: string;
}

export class AddSubProcessorDto {
  @Transform(trimIfString)
  @IsString()
  @Length(2, 200)
  name!: string;

  @Transform(trimIfString)
  @IsString()
  @Length(2, 500)
  service!: string;

  @IsBoolean()
  outsideJordan!: boolean;
}

export class ObjectToSubProcessorDto {
  @Transform(trimIfString)
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 1000)
  reason!: string;
}

export class VendorPaperDto {
  @IsUUID()
  paperId!: string;
}

export class VendorDisposalChecksDto {
  @IsArray()
  @ArrayUnique()
  @IsIn(DISPOSAL_CHECKS, { each: true })
  checks!: DisposalCheck[];
}

export class SignAgreementDto {
  @IsUUID()
  paperId!: string;

  @IsISO8601({ strict: true })
  signedOn!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601({ strict: true })
  expiresOn?: string;

  @IsArray()
  @ArrayUnique()
  @IsIn(AGREEMENT_CLAUSES, { each: true })
  clauses!: AgreementClause[];

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @IsString()
  @MaxLength(1000)
  missingClausesReason?: string;
}
