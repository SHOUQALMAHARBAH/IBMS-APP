import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { trimIfString } from '../../../common/dto.util';

export class RequestOfficeExportDto {
  /** Its floor is refused by code in the service, so the screen words it. */
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class OfficeExportSettingsDto {
  @IsIn(['EXCEL', 'CSV'])
  format!: 'EXCEL' | 'CSV';

  @IsInt()
  availableDays!: number;
}
