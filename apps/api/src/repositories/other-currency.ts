import { Prisma } from '@ibms/db';
import type { MoneyMovement, Voucher } from '@ibms/db';
import {
  compareMoney,
  MONEY_CURRENCY,
  quantizeMoney,
  subtractMoney,
} from '../common/money.util';
import type { MoneyTx } from './money-paper';

/**
 * Owner decision 252/3 — WHAT REALLY MOVED, WHERE IT WAS NOT DINARS: the amount in its currency, the rate, the
 * rate's day and where it came from. ⛔ No rate is fetched and none is guessed.
 *
 * What it SETTLED stays in dinars on the paper (`Voucher.totalAmount`) and on each instalment, refund or cheque.
 */
export interface OtherCurrency {
  currency: string;
  currencyAmount: Prisma.Decimal;
  exchangeRate: Prisma.Decimal;
  rateDate: Date;
  rateSource: string;
}

/** What it comes to in dinars at its own rate. */
export const inDinars = (o: {
  currencyAmount: Prisma.Decimal;
  exchangeRate: Prisma.Decimal;
}): Prisma.Decimal => quantizeMoney(o.currencyAmount.times(o.exchangeRate));

/** One currency as it stands in the trust account: how much of it, and the dinars it was received for. */
export interface HeldCurrency {
  currency: string;
  amount: Prisma.Decimal;
  dinars: Prisma.Decimal;
}

const INTO = Prisma.sql`(v."book" = 'RECEIPT' AND v."purpose" <> 'CURRENCY_EXCHANGE')`;
/** A paper that was cancelled, or whose cheque the bank returned, holds nothing: its dinars went back with it. */
const STANDS = Prisma.sql`(v."cancelledOn" IS NULL AND NOT EXISTS (
  SELECT 1 FROM "Cheque" c WHERE c."voucherId" = v."id" AND c."status" = 'RETURNED'))`;

/**
 * Every currency but the dinar, as the numbered papers say it stands in the trust account. The dinars beside it are
 * the trust account's own: with them taken out of its balance, what is left is what stands there in dinars.
 */
export function heldCurrencies(
  tx: { $queryRaw: MoneyTx['$queryRaw'] },
  of: {
    /** One of the office's accounts (null: papers written before one was recorded); left out, all of them. */
    trustAccountId?: string | null;
    currency?: string;
    /** The paper being written now. */
    except?: string;
  } = {},
): Promise<HeldCurrency[]> {
  const where = [
    Prisma.sql`v."currency" <> ${MONEY_CURRENCY} AND NOT v."fromDinars"`,
    ...(of.trustAccountId === undefined
      ? []
      : [
          Prisma.sql`v."trustAccountId" IS NOT DISTINCT FROM ${of.trustAccountId}`,
        ]),
    ...(of.currency ? [Prisma.sql`v."currency" = ${of.currency}`] : []),
    ...(of.except ? [Prisma.sql`v."id" <> ${of.except}`] : []),
  ];
  return tx.$queryRaw<HeldCurrency[]>`
    SELECT v."currency",
           COALESCE(SUM(CASE WHEN ${INTO} THEN v."currencyAmount" ELSE -v."currencyAmount" END) FILTER (WHERE ${STANDS}), 0) AS amount,
           COALESCE(SUM(moved.dinars), 0)
             - COALESCE(SUM(v."totalAmount") FILTER (WHERE v."purpose" = 'CURRENCY_EXCHANGE' AND ${STANDS}), 0) AS dinars
      FROM "Voucher" v
      LEFT JOIN LATERAL (
        SELECT SUM(CASE WHEN m."toSide" = 'TRUST_ACCOUNT' THEN 1 ELSE -1 END * COALESCE(m."amountInJod", m."amount")) AS dinars
          FROM "MoneyMovement" m
         WHERE m."voucherId" = v."id" AND (m."fromSide" = 'TRUST_ACCOUNT' OR m."toSide" = 'TRUST_ACCOUNT')) moved ON TRUE
     WHERE ${Prisma.join(where, ' AND ')}
     GROUP BY v."currency" ORDER BY v."currency"
  `;
}

/** What stands of one currency in one account, read while nobody else may draw on it. */
export async function heldForPaying(
  tx: MoneyTx,
  of: { trustAccountId: string | null; currency: string; except?: string },
): Promise<HeldCurrency | null> {
  await tx.$queryRaw`SELECT "id" FROM "TrustAccount" ORDER BY "id" FOR UPDATE`;
  return (await heldCurrencies(tx, of))[0] ?? null;
}

/**
 * 🔴 THE DIFFERENCE IS A MOVEMENT OF ITS OWN, never hidden in rounding. Called once every movement of the paper is
 * written:
 *
 *  - money in came to more or less, at its rate, than what it settled;
 *  - money out of a currency the account HELD cost the dinars that currency was received for;
 *  - money out of a currency it did not hold cost what the bank took for it, at the rate of the paper.
 *
 * It is the office's: what it gained stands for it in the trust account, and what it lost it owes there.
 */
export async function writeExchangeDifference(
  tx: MoneyTx,
  voucher: Voucher,
  recordedByUserId: string,
): Promise<MoneyMovement | null> {
  const { currencyAmount, exchangeRate, totalAmount } = voucher;
  if (!currencyAmount || !exchangeRate) return null;
  const into =
    voucher.book === 'RECEIPT' && voucher.purpose !== 'CURRENCY_EXCHANGE';
  const atItsRate = inDinars({ currencyAmount, exchangeRate });
  let gain: Prisma.Decimal;
  if (into) gain = subtractMoney(atItsRate, totalAmount);
  else if (voucher.fromDinars) gain = subtractMoney(totalAmount, atItsRate);
  else {
    const held = await heldForPaying(tx, {
      trustAccountId: voucher.trustAccountId,
      currency: voucher.currency,
      except: voucher.id,
    });
    gain = subtractMoney(totalAmount, costOf(held, currencyAmount));
  }
  if (compareMoney(gain, '0') === 0) return null;
  const gained = compareMoney(gain, '0') > 0;
  return tx.moneyMovement.create({
    data: {
      kind: 'EXCHANGE_DIFFERENCE',
      fromSide: gained ? 'EXCHANGE' : 'TRUST_ACCOUNT',
      toSide: gained ? 'TRUST_ACCOUNT' : 'EXCHANGE',
      heldFor: 'OFFICE',
      amount: gain.abs(),
      currency: MONEY_CURRENCY,
      amountInJod: gain.abs(),
      voucherId: voucher.id,
      trustAccountId: voucher.trustAccountId,
      occurredAt: voucher.occurredOn,
      recordedByUserId,
    },
  });
}

/** The dinars `amount` of a currency was received for: its part of what stands there, and all of it with the last. */
export function costOf(
  held: HeldCurrency | null,
  amount: Prisma.Decimal,
): Prisma.Decimal {
  if (!held || held.amount.isZero()) return new Prisma.Decimal(0);
  return compareMoney(held.amount, amount) === 0
    ? held.dinars
    : quantizeMoney(amount.times(held.dinars).dividedBy(held.amount));
}
