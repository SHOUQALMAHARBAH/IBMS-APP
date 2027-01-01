import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsString,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { OPERATION_ANSWER_MAX_LENGTH } from '../operation-form.config';

/** One box of the office's own form, by its key on that form. Empty takes the answer away. */
export class FormAnswerDto {
  @IsString()
  @Length(1, 60)
  key!: string;

  @IsString()
  @MaxLength(OPERATION_ANSWER_MAX_LENGTH)
  value!: string;
}

export class FormAnswersDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => FormAnswerDto)
  answers!: FormAnswerDto[];
}
