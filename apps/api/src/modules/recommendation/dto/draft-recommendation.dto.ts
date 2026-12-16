import {
  IsDefined,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';

/**
 * 🔴 OWNER DECISION 167 RULING 12 — «قائمة جاهزة لكل عامل وملاحظة اختيارية». One factor's
 * answer: a reason PICKED from that factor's ready list, and a note where the reason alone does
 * not carry it. Message 74 row 7k.
 *
 * ⛔ THE OBLIGATION TO ADDRESS ALL SIX IS UNCHANGED — Part 3.3's «never price alone» control. The
 * ruling changes HOW each is answered, not WHETHER.
 */
export class RationaleFactorDto {
  /**
   * ⚠️ VALIDATED AGAINST THE FACTOR'S OWN LIST, NOT A SHARED ONE. «The lowest deductible offered»
   * is not a reason about COVERAGE, and a single union would accept it there — which is the
   * defect a ready list is supposed to remove rather than relocate. The per-factor check is in
   * `normalizeRecommendationRationale`, which is where the factor's NAME is in hand.
   */
  @IsString()
  @Transform(trimIfString)
  @MinLength(1)
  @MaxLength(64)
  code!: string;

  /**
   * ⚠️ OPTIONAL, WHICH IS THE RULING'S OWN WORD («ملاحظة اختيارية»). ⛔ And a `MinLength` is NOT
   * imposed on it: a note that must be three characters long is a note somebody types «ok» into,
   * and the ready list is what carries the answer.
   */
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(2000)
  note?: string;
}

/** The six documented-rationale dimensions the backlog enumerates. Every factor is required and
 *  must name a reason from its own list — a recommendation addresses each one, not just price
 *  (the "never price alone" controls rule, Part 3.3). The per-factor list membership and the
 *  refusal that names the factor are enforced in `recommendation.config.ts`. */
export class RationaleFactorsDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => RationaleFactorDto)
  coverage!: RationaleFactorDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => RationaleFactorDto)
  price!: RationaleFactorDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => RationaleFactorDto)
  financialStrength!: RationaleFactorDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => RationaleFactorDto)
  claimsService!: RationaleFactorDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => RationaleFactorDto)
  deductible!: RationaleFactorDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => RationaleFactorDto)
  policyConditions!: RationaleFactorDto;
}

/** Process 16 — draft the broker recommendation for an Opportunity. The
 * Opportunity must be at `COMPARISON_BUILT` and the `recommendedQuotationId`
 * must be a current-version `Quotation` on one of its RFQs. */
export class DraftRecommendationDto {
  @IsUUID()
  opportunityId!: string;

  @IsUUID()
  recommendedQuotationId!: string;

  @IsString()
  @Transform(trimIfString)
  @MinLength(10)
  @MaxLength(8000)
  rationale!: string;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => RationaleFactorsDto)
  rationaleFactors!: RationaleFactorsDto;
}
