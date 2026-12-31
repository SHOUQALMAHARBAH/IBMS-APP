import { UnprocessableEntityException } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { compareMoney, quantizeMoney } from '../../common/money.util';

/** An amount somebody typed for money that moved: above zero, to the fils. */
export function positive(text: string): Prisma.Decimal {
  const amount = quantizeMoney(text);
  if (compareMoney(amount, '0') <= 0) {
    throw new UnprocessableEntityException(
      refusal(
        'COLLECTION_AMOUNT_NOT_POSITIVE',
        'amount must be greater than zero.',
      ),
    );
  }
  return amount;
}
