import { Transform } from 'class-transformer';
import { IsOptional, IsUUID } from 'class-validator';
import { emptyStringToUndefined } from '../../../common/dto.util';
import { FormAnswersDto } from '../../operation-form/dto/operation-form.dto';

/** PRIV-FRM-10. What was destroyed, how many and who approved it are the batch's own and are not asked. */
export class IssueCertificateDto extends FormAnswersDto {
  /** The outside party that destroyed it. Left out: the office did. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  vendorId?: string;

  /** That party's own certificate. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  paperId?: string;
}
