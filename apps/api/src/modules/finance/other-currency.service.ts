import {
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import {
  compareMoney,
  formatMoney,
  MONEY_CURRENCY,
  subtractMoney,
} from '../../common/money.util';
import { InvoiceRepository } from '../../repositories/invoice.repository';
import {
  inDinars,
  type OtherCurrency,
} from '../../repositories/other-currency';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type {
  ExchangeRateDto,
  OtherCurrencyDto,
} from './dto/other-currency.dto';
import { movedMoney } from './instalments';
import { calendarDay } from './money-day';
import { positive } from './money-amount';

/** Owner decision 252/3 — one reading of «it was paid in another currency», for a cheque, a transfer and a refund. */
@Injectable()
export class OtherCurrencyService {
  constructor(private readonly invoices: InvoiceRepository) {}

  /** What moved, or null where it was dinars. */
  async read(dto: OtherCurrencyDto): Promise<OtherCurrency | null> {
    const currency = dto.currency ?? MONEY_CURRENCY;
    if (currency === MONEY_CURRENCY) {
      // Refuses a rate written beside dinars.
      movedMoney({ amount: '0', currency, ...this.rate(dto) });
      return null;
    }
    if (!dto.currencyAmount) {
      throw new UnprocessableEntityException(
        refusal(
          'FOREIGN_PAYMENT_NEEDS_ITS_AMOUNT',
          `Say how much was paid in ${currency}.`,
        ),
      );
    }
    if (!(await this.invoices.currencyIsOffered(currency))) {
      throw new UnprocessableEntityException(
        refusal(
          'PAYMENT_CURRENCY_NOT_OFFERED',
          `${currency} is not on the list of currencies.`,
        ),
      );
    }
    return this.atRate(currency, positive(dto.currencyAmount), dto);
  }

  /** The same amount at the rate of another day: a cheque the bank collected after it was taken. */
  atRate(
    currency: string,
    amount: Prisma.Decimal,
    dto: ExchangeRateDto,
  ): OtherCurrency {
    const moved = movedMoney({
      amount: amount.toString(),
      currency,
      ...this.rate(dto),
    });
    return {
      currency,
      currencyAmount: moved.amount,
      exchangeRate: moved.exchangeRate!,
      rateDate: moved.rateDate!,
      rateSource: moved.rateSource!,
    };
  }

  /**
   * ⛔ What moved is not what it settles: a person says he saw it. A digit too many would otherwise close a debt with
   * a «difference» of thousands.
   */
  assertDifferenceSeen(
    other: OtherCurrency | null,
    settles: Prisma.Decimal,
    seen: boolean | undefined,
  ): void {
    if (!other || seen) return;
    const worth = inDinars(other);
    if (compareMoney(worth, settles) === 0) return;
    throw new ConflictException(
      refusal(
        'EXCHANGE_DIFFERENCE_NOT_SEEN',
        `It comes to ${formatMoney(worth)} and settles ${formatMoney(settles)}.`,
        {
          المقابل: formatMoney(worth),
          المستحق: formatMoney(settles),
          الفرق: formatMoney(subtractMoney(worth, settles).abs()),
        },
      ),
    );
  }

  private rate(dto: ExchangeRateDto) {
    const rateDate = dto.rateDate ? calendarDay(dto.rateDate) : undefined;
    if (rateDate && rateDate.getTime() > todayInJordan().getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'RATE_DAY_NOT_VALID',
          `rateDate ${dto.rateDate} is not a day that has come.`,
        ),
      );
    }
    return {
      exchangeRate: dto.exchangeRate,
      rateDate,
      rateSource: dto.rateSource,
    };
  }
}

/** What a screen is told of a paper or a cheque in another currency; null where it is in dinars. */
export function otherCurrencyView(row: {
  currency: string;
  currencyAmount: Prisma.Decimal | null;
  exchangeRate: Prisma.Decimal | null;
  rateDate: Date | null;
  rateSource: string | null;
}) {
  if (!row.currencyAmount || !row.exchangeRate) return null;
  return {
    currency: row.currency,
    amount: formatMoney(row.currencyAmount),
    exchangeRate: row.exchangeRate.toString(),
    rateDate: row.rateDate?.toISOString().slice(0, 10) ?? null,
    rateSource: row.rateSource,
    inDinars: formatMoney(
      inDinars({
        currencyAmount: row.currencyAmount,
        exchangeRate: row.exchangeRate,
      }),
    ),
  };
}
export type OtherCurrencyView = ReturnType<typeof otherCurrencyView>;
