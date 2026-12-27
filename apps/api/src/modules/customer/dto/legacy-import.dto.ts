import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsObject, IsOptional } from 'class-validator';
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
