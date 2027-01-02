import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { trimmedOrUndefined } from '../../../common/dto.util';
import type { ImportRowGroup } from '../../../repositories/legacy-import-batch.repository';

export const IMPORT_ROW_GROUPS = [
  'REFUSED',
  'INCOMPLETE',
  'NEEDS_EMPLOYEE',
  'REVIEW',
  'POLICIES',
] as const satisfies readonly ImportRowGroup[];

const toNumber = ({ value }: { value: unknown }): unknown =>
  value === undefined ? undefined : Number(value);

export class ListImportBatchesQueryDto {
  @IsOptional()
  @Transform(toNumber)
  @IsInt()
  page?: number;

  @IsOptional()
  @Transform(toNumber)
  @IsInt()
  pageSize?: number;
}

export class ListImportRowsQueryDto extends ListImportBatchesQueryDto {
  @IsIn(IMPORT_ROW_GROUPS)
  group!: ImportRowGroup;
}

/** The cells as they stand in the form. The columns are the template's; the service reads no other. */
export class CorrectImportRowDto {
  @IsObject()
  values!: Record<string, unknown>;

  /** «شخص آخر بنفس الاسم» — somebody looked at the customer who already has this name. */
  @IsOptional()
  @IsBoolean()
  differentPerson?: boolean;
}

/** The second person's answer to the policies of one file (decision 213/2). A refusal says why. */
export class AnswerBroughtInPoliciesDto {
  @IsIn(['APPROVED', 'REFUSED'])
  decision!: 'APPROVED' | 'REFUSED';

  @Transform(trimmedOrUndefined)
  @ValidateIf(
    (dto: AnswerBroughtInPoliciesDto) =>
      dto.decision === 'REFUSED' || dto.decisionReason !== undefined,
  )
  @Length(10, 1000)
  decisionReason?: string;

  /** The reason an office of combined duties writes. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @MaxLength(2000)
  combinedDutyReason?: string;
}
