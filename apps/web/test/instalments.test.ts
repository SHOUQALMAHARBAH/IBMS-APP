import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Invoice } from '../lib/finance/invoice-api';
import {
  equalSchedule,
  inDinars,
  MAX_INSTALMENTS,
  monthsAfter,
  stepOf,
  toFils,
} from '../lib/finance/instalments';

describe('the instalments of an invoice, as the web works them out', () => {
  it('allows as many as the api does', () => {
    const api = readFileSync(
      '../api/src/modules/finance/instalments.ts',
      'utf8',
    );
    expect(/MAX_INSTALMENTS = (\d+)/.exec(api)?.[1]).toBe(
      String(MAX_INSTALMENTS),
    );
  });

  it('offers to send an old debt to its insurer only when it names one', () => {
    const debt = (goesToInsurer: boolean) => {
      const instalments = [{ id: 'i' }] as Invoice['instalments'];
      return stepOf(
        {
          status: 'RECONCILED',
          instalments,
          openingBalance: {
            oldReference: null,
            reason: 'رصيد من دفاتر المكتب',
            recordedByName: null,
            goesToInsurer,
          },
        },
        instalments[0],
      );
    };
    expect(debt(true)).toBe('remittance');
    expect(debt(false)).toBeNull();
  });

  it('offers nothing while a difference with the insurer’s statement is open', () => {
    const [first, second] = [
      { id: 'i', collectedAt: '2027-01-01', reconciledAt: '2027-01-02', remittedAt: null },
      { id: 'j', collectedAt: '2027-02-01', reconciledAt: '2027-02-02', remittedAt: null },
    ] as Invoice['instalments'];
    const at = (status: string) =>
      stepOf(
        { status, instalments: [first, second], openingBalance: null } as Parameters<
          typeof stepOf
        >[0],
        first,
      );
    expect(at('EXCEPTION_RAISED')).toBeNull();
    expect(at('EXCEPTION_RESOLVED')).toBeNull();
    expect(at('RECONCILED')).toBe('remittance');
  });

  it('splits to the fils and gives the last one what is left', () => {
    const rows = equalSchedule(toFils('1000'), 3, '2027-01-31');
    expect(rows.map((r) => r.amount)).toEqual([
      '333.333',
      '333.333',
      '333.334',
    ]);
    expect(rows.map((r) => r.dueDate)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
    ]);
    for (const count of [1, 2, 7, MAX_INSTALMENTS]) {
      const sum = equalSchedule(1_234_567, count, '').reduce(
        (all, r) => all + (toFils(r.amount) ?? 0),
        0,
      );
      expect(sum).toBe(1_234_567);
    }
  });

  it('crosses the year and keeps to the month', () => {
    expect(monthsAfter('2027-11-30', 3)).toBe('2028-02-29');
  });

  it('reads an amount or nothing at all', () => {
    expect(toFils('12.5')).toBe(12_500);
    for (const typed of ['', '1,000', '1.0005', '-1', 'abc'])
      expect(toFils(typed)).toBeNull();
  });

  it('turns a foreign amount into dinars, half a fils up', () => {
    expect(inDinars('1000', '0.709')).toBe('709.000');
    expect(inDinars('0.001', '0.5')).toBe('0.001');
    expect(inDinars('0.001', '0.4999')).toBe('0.000');
    expect(inDinars('10', '')).toBeNull();
  });
});
