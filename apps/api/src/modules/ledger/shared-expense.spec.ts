import { describe, expect, it } from 'vitest';
import { Prisma } from '@ibms/db';
import { sumMoney } from '../../common/money.util';
import { openingProblems, openingRows } from './opening-import.config';
import { splitShared } from './shared-expense';

const D = (x: string) => new Prisma.Decimal(x);
const line = (accountId: string, debit: string, credit: string) => ({
  accountId,
  debit: D(debit),
  credit: D(credit),
});
const sum = (lines: readonly { debit: Prisma.Decimal }[]) =>
  sumMoney(lines.map((l) => l.debit)).toFixed(3);

describe('an expense life and general share (252/11)', () => {
  it('becomes two entries that balance and come back to what was typed', () => {
    const shares = splitShared(
      [line('rent', '300.000', '0'), line('bank', '0', '300.000')],
      D('40'),
    )!;
    expect(shares.LIFE.map((l) => l.debit.plus(l.credit).toFixed(3))).toEqual([
      '120.000',
      '120.000',
    ]);
    expect(sum(shares.GENERAL)).toBe('180.000');
  });

  it('🔴 to the fils, whatever the percentage and however many lines: no fils appears and none is lost', () => {
    const debits = ['10.001', '10.001', '0.333', '7.777', '0.001'];
    const credits = ['20.002', '8.111'];
    const lines = [
      ...debits.map((d, i) => line(`d${i}`, d, '0')),
      ...credits.map((c, i) => line(`c${i}`, '0', c)),
    ];
    for (let p = 1; p < 10_000; p += 37) {
      const shares = splitShared(lines, D(String(p)).dividedBy(100))!;
      for (const own of [shares.LIFE, shares.GENERAL]) {
        expect(sum(own)).toBe(sumMoney(own.map((l) => l.credit)).toFixed(3));
        expect(own.every((l) => !l.debit.isNegative())).toBe(true);
        expect(own.every((l) => l.debit.isZero() !== l.credit.isZero())).toBe(
          true,
        );
      }
      for (const l of lines) {
        const back = [...shares.LIFE, ...shares.GENERAL].filter(
          (x) => x.accountId === l.accountId,
        );
        expect(sumMoney(back.map((x) => x.debit)).equals(l.debit)).toBe(true);
        expect(sumMoney(back.map((x) => x.credit)).equals(l.credit)).toBe(true);
      }
    }
  });

  it('a share of nothing is no entry', () => {
    const tiny = [line('a', '0.001', '0'), line('b', '0', '0.001')];
    expect(splitShared(tiny, D('10'))).toBeNull();
    expect(splitShared(tiny, D('90'))).toBeNull();
  });
});

describe('the balances an office begins with, out of Excel (252/9)', () => {
  const cell = (text: string, value?: number) => ({ text, value });
  const sheet = (...rows: ReturnType<typeof cell>[][]) => [
    {
      name: 'x',
      date1904: false,
      rows: [
        [cell('رقم الحساب'), cell('اسم الحساب'), cell('مدين'), cell('دائن')],
        ...rows,
      ].map((cells, i) => ({
        line: i + 1,
        cells: new Map(
          cells.flatMap((c, at) => (c.text === '' ? [] : [[at, c] as const])),
        ),
      })),
    },
  ];
  const accounts = [
    ['1', 'الأصول', false, true],
    ['11', 'البنك', false, false],
    ['12', 'قديم', true, false],
    ['31', 'رأس المال', false, false],
  ].map(([code, nameAr, retired, gathers]) => ({
    id: String(code),
    code: String(code),
    nameAr: String(nameAr),
    retired: Boolean(retired),
    gathers: Boolean(gathers),
  }));

  it('reads an amount however it was written, and passes over an account with none', () => {
    const rows = openingRows(
      sheet(
        [cell('١١'), cell('البنك'), cell('١٬٢٥٠٫٥'), cell('')],
        [cell('12'), cell('قديم'), cell(''), cell('0', 0)],
        [cell('31', 31), cell('رأس المال'), cell(''), cell('1250.5', 1250.5)],
        [cell('11'), cell(''), cell('0.1', 0.1 + 0.2), cell('')],
      ),
    )!;
    expect(rows.map((r) => [r.line, r.code, r.debit, r.credit])).toEqual([
      [2, '11', '1250.500', null],
      [4, '31', null, '1250.500'],
      [5, '11', '0.300', null],
    ]);
  });

  it('names every fault of every line, by its line', () => {
    const rows = openingRows(
      sheet(
        [cell('1'), cell(''), cell('5'), cell('')],
        [cell('12'), cell(''), cell('5'), cell('')],
        [cell(''), cell('المجموع'), cell('10'), cell('10')],
        [cell('99'), cell(''), cell('-4'), cell('')],
        [cell('11'), cell(''), cell('1.0005'), cell('')],
        [cell('11'), cell(''), cell('2'), cell('')],
      ),
    )!;
    expect([...openingProblems(rows, accounts)]).toEqual([
      [2, ['ACCOUNT_GATHERS']],
      [3, ['ACCOUNT_RETIRED']],
      [4, ['CODE_MISSING', 'BOTH_SIDES']],
      [5, ['CODE_UNKNOWN', 'AMOUNT_WRONG']],
      [6, ['AMOUNT_WRONG']],
      [7, ['CODE_TWICE_IN_THE_FILE']],
    ]);
  });
});
