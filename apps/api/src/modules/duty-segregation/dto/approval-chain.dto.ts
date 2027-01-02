import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MAX_APPROVAL_STAGES, STAND_IN_DAYS } from '../approval-chain.config';

export class SaveApprovalChainDto {
  /** The roles of the stages in their order. Empty: one second person, as before. */
  @IsArray()
  @ArrayMaxSize(MAX_APPROVAL_STAGES)
  @IsUUID('4', { each: true })
  roleIds!: string[];

  @IsInt()
  @Min(STAND_IN_DAYS.least)
  @Max(STAND_IN_DAYS.most)
  standInAfterDays!: number;
}

export class ApproveStageDto {
  /** Only where he approves in the place of a role he does not hold. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  standInReason?: string;
}

export class ListApprovalsQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === '1' || value === true)
  mine?: boolean;
}
