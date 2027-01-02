import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class SendRfqMailDto {
  /** One of the addresses on the company's own record; the api refuses any other. */
  @IsEmail()
  to!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  subject!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  body!: string;

  /** The employee was told that the last one may have arrived, and sends another. */
  @IsOptional()
  @IsBoolean()
  evenIfArrived?: boolean;
}
