import { UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import {
  compareMoney,
  formatMoney,
  MONEY_CURRENCY,
  quantizeMoney,
  subtractMoney,
  sumMoney,
  type MoneyInput,
} from '../../common/money.util';
import { refusal } from '../../common/domain-refusal-codes';

/**
 * MODULE 7 PART 2 — INSTALMENTS, AND WHAT A MOVEMENT OF MONEY CARRIES (items 5 to 8).
 *
 * Pure. The database checks the same rules when the transaction ends
 * (migration `20270130130000_module_7_instalments_and_movements`).
 */

/** More than this in one invoice is a mistaken entry: every one of them is due within a year. */
export const MAX_INSTALMENTS = 24;

/** The seeded line whose cover is not split (item 6). ⚠️ A warning with a reason: we do not hold the
 * instrument that says so. */
export const COMPULSORY_MOTOR_LINE_CODE = 'MOTOR_TPL_COMPULSORY';

export interface InstalmentPlanRow {
  sequence: number;
  amount: Prisma.Decimal;
  premiumAmount: Prisma.Decimal;
  dueDate: Date;
}

/**
 * The instalments of one invoice. Their amounts are the office's; the premium inside each is its share
 * of the invoice's premium, and the last one takes what the rounding left, so both columns come to the
 * invoice exactly.
 */
export function planInstalments(input: {
  totalAmount: MoneyInput;
  premiumAmount: MoneyInput;
  rows: readonly { amount: MoneyInput; dueDate: Date }[];
}): InstalmentPlanRow[] {
  const total = quantizeMoney(input.totalAmount);
  const premium = quantizeMoney(input.premiumAmount);
  const amounts = input.rows.map((row) => quantizeMoney(row.amount));

  if (amounts.length > 1 && amounts.some((a) => compareMoney(a, '0') <= 0)) {
    throw new UnprocessableEntityException(
      refusal(
        'INSTALMENT_AMOUNT_NOT_POSITIVE',
        'Every instalment carries an amount above zero.',
      ),
    );
  }
  const sum = sumMoney(amounts);
  if (compareMoney(sum, total) !== 0) {
    throw new UnprocessableEntityException(
      refusal(
        'INSTALMENTS_DO_NOT_ADD_UP',
        `The instalments come to ${formatMoney(sum)} and the invoice is ${formatMoney(total)}.`,
        { المجموع: formatMoney(sum), الفاتورة: formatMoney(total) },
      ),
    );
  }
  for (let i = 1; i < input.rows.length; i += 1) {
    if (
      input.rows[i].dueDate.getTime() <= input.rows[i - 1].dueDate.getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'INSTALMENT_DATES_NOT_IN_ORDER',
          'Each instalment is due after the one before it.',
        ),
      );
    }
  }

  let placed = quantizeMoney('0');
  return input.rows.map((row, i) => {
    const last = i === input.rows.length - 1;
    const share = last
      ? subtractMoney(premium, placed)
      : quantizeMoney(premium.times(amounts[i]).dividedBy(total));
    placed = quantizeMoney(placed.plus(share));
    return {
      sequence: i + 1,
      amount: amounts[i],
      premiumAmount: share,
      dueDate: row.dueDate,
    };
  });
}

/** Two schedules are the same one: amount by amount and day by day. */
export function sameSchedule(
  a: readonly { amount: Prisma.Decimal; dueDate: Date }[],
  b: readonly { amount: Prisma.Decimal; dueDate: Date }[],
): boolean {
  return (
    a.length === b.length &&
    a.every(
      (row, i) =>
        compareMoney(row.amount, b[i].amount) === 0 &&
        row.dueDate.getTime() === b[i].dueDate.getTime(),
    )
  );
}

/** What moved, as it moved: the currency and, where it is not the dinar, that day's rate. */
export interface MovedMoney {
  amount: Prisma.Decimal;
  currency: string;
  amountInJod: Prisma.Decimal;
  exchangeRate: Prisma.Decimal | null;
  rateDate: Date | null;
  rateSource: string | null;
}

/** An exchange rate: dinars for one unit, up to six places. */
export const EXCHANGE_RATE = /^\d{1,6}(\.\d{1,6})?$/;

export function movedInDinars(amount: MoneyInput): MovedMoney {
  const quantized = quantizeMoney(amount);
  return {
    amount: quantized,
    currency: MONEY_CURRENCY,
    amountInJod: quantized,
    exchangeRate: null,
    rateDate: null,
    rateSource: null,
  };
}

/**
 * A payment in the currency it was made in. A dinar has no rate, and anything else has all three: the
 * rate, its day and where it came from.
 */
export function movedMoney(input: {
  amount: MoneyInput;
  currency?: string;
  exchangeRate?: string;
  rateDate?: Date;
  rateSource?: string;
}): MovedMoney {
  const currency = input.currency ?? MONEY_CURRENCY;
  if (currency === MONEY_CURRENCY) {
    if (input.exchangeRate || input.rateDate || input.rateSource) {
      throw new UnprocessableEntityException(
        refusal(
          'DINAR_HAS_NO_EXCHANGE_RATE',
          'A payment in dinars carries no exchange rate.',
        ),
      );
    }
    return movedInDinars(input.amount);
  }
  if (!input.exchangeRate || !input.rateDate || !input.rateSource?.trim()) {
    throw new UnprocessableEntityException(
      refusal(
        'FOREIGN_PAYMENT_NEEDS_ITS_RATE',
        `A payment in ${currency} keeps its exchange rate, the day of the rate and its source.`,
      ),
    );
  }
  const exchangeRate = new Prisma.Decimal(input.exchangeRate);
  if (!exchangeRate.greaterThan(0)) {
    throw new UnprocessableEntityException(
      refusal(
        'FOREIGN_PAYMENT_NEEDS_ITS_RATE',
        'The exchange rate is above zero.',
      ),
    );
  }
  const amount = quantizeMoney(input.amount);
  return {
    amount,
    currency,
    amountInJod: quantizeMoney(amount.times(exchangeRate)),
    exchangeRate,
    rateDate: input.rateDate,
    rateSource: input.rateSource.trim(),
  };
}
