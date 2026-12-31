import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DAY } from '../../finance/money-day';
import {
  MESSAGE_STAGES,
  type MessageStage,
} from '../../../repositories/customer-message-list.repository';

export class ListStatementsQuery {
  @IsOptional()
  @IsUUID()
  customerId?: string;

  /** Part of the customer's name. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}

export class PrepareStatementDto {
  @IsUUID()
  customerId!: string;

  @Matches(DAY)
  from!: string;

  @Matches(DAY)
  to!: string;

  /** Large type, where he asked for it. Either size is printed again at any time. */
  @IsOptional()
  @IsBoolean()
  largeType?: boolean;
}

export class SendStatementDto {
  /** He was told that the last one may have arrived, and sends it again. */
  @IsOptional()
  @IsBoolean()
  evenIfArrived?: boolean;
}

/** How a paper leaves the office by hand. ⛔ Never WhatsApp (the rulings of 9 October, no. 44). */
export const HAND_OVER_CHANNELS = ['IN_PERSON', 'EMAIL', 'LETTER'] as const;

export class HandOverStatementDto {
  @Matches(DAY)
  handedOn!: string;

  @IsIn(HAND_OVER_CHANNELS)
  channel!: (typeof HAND_OVER_CHANNELS)[number];
}

export class RecordChannelConsentDto {
  @Matches(DAY)
  givenOn!: string;

  @IsIn(['IN_PERSON', 'PHONE', 'SIGNED_FORM'])
  takenBy!: 'IN_PERSON' | 'PHONE' | 'SIGNED_FORM';
}

export class WithdrawChannelConsentDto {
  @Matches(DAY)
  withdrawnOn!: string;
}

export class StatementScheduleDto {
  @IsIn(['OFF', 'MONTHLY', 'QUARTERLY'])
  every!: 'OFF' | 'MONTHLY' | 'QUARTERLY';
}

export class ListCustomerMessagesQuery extends ListStatementsQuery {
  @IsOptional()
  @IsIn(MESSAGE_STAGES)
  stage?: MessageStage;
}
