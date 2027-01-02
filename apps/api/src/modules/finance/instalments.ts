import type { OtherCurrency } from '../../repositories/other-currency';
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
  /** MODULE 8 (owner decision 241/1) — this instalment's part of the tax and of the fees. */
  taxAmount: Prisma.Decimal;
  feesAmount: Prisma.Decimal;
  dueDate: Date;
}

const ZERO = quantizeMoney('0');
const ONE_FILS = quantizeMoney('0.001');

/**
 * The instalments of one invoice. Their amounts are the office's. Inside each stand its part of the
 * premium, of the tax and of the fees, so that
 *
 *  - every instalment is exactly its three parts, and
 *  - every one of the three comes to the invoice's own figure, to the fils.
 *
 * Each part is the instalment's share of the invoice; the last instalment takes what the rounding
 * left, and inside an instalment the last amount the invoice really has takes what its own rounding
 * left. Where that leaves a part one fils below zero, the fils is moved from a neighbour, which keeps
 * both sums.
 *
 * `taxAmount` and `feesAmount` are left out by a caller that has none: an opening balance, an old test.
 */
export function planInstalments(input: {
  totalAmount: MoneyInput;
  premiumAmount: MoneyInput;
  taxAmount?: MoneyInput;
  feesAmount?: MoneyInput;
  rows: readonly { amount: MoneyInput; dueDate: Date }[];
}): InstalmentPlanRow[] {
  const total = quantizeMoney(input.totalAmount);
  const premium = quantizeMoney(input.premiumAmount);
  const given = input.taxAmount !== undefined || input.feesAmount !== undefined;
  // A caller that names neither puts everything that is not premium under tax-and-fees as one.
  const tax = given ? quantizeMoney(input.taxAmount ?? '0') : ZERO;
  const fees = given
    ? quantizeMoney(input.feesAmount ?? '0')
    : subtractMoney(total, premium);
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
  if (compareMoney(sumMoney([premium, tax, fees]), total) !== 0) {
    throw new UnprocessableEntityException(
      refusal(
        'INVOICE_TOTAL_IS_NOT_ITS_THREE_AMOUNTS',
        'The invoice is its premium, its tax and its fees together.',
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

  const parts = shareOut(amounts, total, [premium, tax, fees]);
  return input.rows.map((row, i) => ({
    sequence: i + 1,
    amount: amounts[i],
    premiumAmount: parts[i][0],
    taxAmount: parts[i][1],
    feesAmount: parts[i][2],
    dueDate: row.dueDate,
  }));
}

/**
 * Shares `columns` (each a figure of the invoice) over `rows` (the instalments), so that every row
 * comes to its own amount and every column to its own figure.
 */
function shareOut(
  rows: readonly Prisma.Decimal[],
  total: Prisma.Decimal,
  columns: readonly Prisma.Decimal[],
): Prisma.Decimal[][] {
  // The last column the invoice really has takes what is left of each row.
  let residual = columns.length - 1;
  while (residual > 0 && compareMoney(columns[residual], '0') === 0) {
    residual -= 1;
  }
  const placed = columns.map(() => ZERO);
  const out = rows.map((amount, i) => {
    const last = i === rows.length - 1;
    const cells = columns.map((column, c) => {
      if (last) return subtractMoney(column, placed[c]);
      if (c > residual || compareMoney(total, '0') === 0) return ZERO;
      return quantizeMoney(column.times(amount).dividedBy(total));
    });
    if (!last) {
      const others = sumMoney(cells.filter((_, c) => c !== residual));
      cells[residual] = subtractMoney(amount, others);
    }
    cells.forEach((cell, c) => {
      placed[c] = quantizeMoney(placed[c].plus(cell));
    });
    return cells;
  });

  // A fils below zero is taken from a neighbour: one fils across in the same instalment, and the
  // same fils back in another instalment, so neither sum moves.
  for (let guard = 0; guard < 1000; guard += 1) {
    let i = -1;
    let c = -1;
    out.forEach((cells, row) =>
      cells.forEach((cell, column) => {
        if (i < 0 && compareMoney(cell, '0') < 0) {
          i = row;
          c = column;
        }
      }),
    );
    if (i < 0) return out;
    let moved = false;
    for (let k = 0; k < columns.length && !moved; k += 1) {
      if (k === c || compareMoney(out[i][k], ONE_FILS) < 0) continue;
      for (let m = 0; m < rows.length && !moved; m += 1) {
        if (m === i || compareMoney(out[m][c], ONE_FILS) < 0) continue;
        out[i][c] = quantizeMoney(out[i][c].plus(ONE_FILS));
        out[i][k] = subtractMoney(out[i][k], ONE_FILS);
        out[m][c] = subtractMoney(out[m][c], ONE_FILS);
        out[m][k] = quantizeMoney(out[m][k].plus(ONE_FILS));
        moved = true;
      }
    }
    if (!moved) break;
  }
  throw new UnprocessableEntityException(
    refusal(
      'INSTALMENTS_CANNOT_SHARE_THE_AMOUNTS',
      'These instalments cannot share the premium, the tax and the fees to the fils. Change an amount by a fils.',
    ),
  );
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

/** The same, as a numbered paper keeps it: null where it moved in dinars. */
export function otherCurrencyOf(moved: MovedMoney): OtherCurrency | null {
  const { exchangeRate, rateDate, rateSource } = moved;
  return exchangeRate && rateDate && rateSource
    ? {
        currency: moved.currency,
        currencyAmount: moved.amount,
        exchangeRate,
        rateDate,
        rateSource,
      }
    : null;
}
