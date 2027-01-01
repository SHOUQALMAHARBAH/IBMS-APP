import { describe, expect, it } from 'vitest';
import { formatMoney, quantizeMoney, sumMoney } from '../../common/money.util';
import {
  creditNoteOwed,
  netReceived,
  settlementStanding,
  standingOfLines,
  statementRows,
  statementTotals,
  taxInvoiceOf,
} from './commission-settlement.config';

const d = quantizeMoney;
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const line = (
  id: string,
  amount: string,
  taxAmount = '0',
  occurredOn = '2026-01-10',
) => ({
  id,
  amount: d(amount),
  taxAmount: d(taxAmount),
  occurredOn: day(occurredOn),
  number: Number(id.slice(1)),
});
const receipt = (amount: string, on: string) => ({
  amount: d(amount),
  receivedOn: day(on),
});

describe('what came of each line of a settlement', () => {
  it('covers the oldest first, and says the day each was completed', () => {
    const lines = [
      line('m2', '100', '16', '2026-02-10'),
      line('m1', '50', '8', '2026-01-10'),
    ];
    const got = standingOfLines(lines, {
      setOffAmount: d('0'),
      closed: false,
      receipts: [receipt('100', '2026-04-20'), receipt('74', '2026-04-08')],
    });
    // 74 came first: 58 closes the older line, 16 begins the next, and the later 100 completes it.
    expect(formatMoney(got.get('m1')!.received)).toBe('58.000');
    expect(got.get('m1')!.completedOn).toEqual(day('2026-04-08'));
    expect(formatMoney(got.get('m2')!.received)).toBe('116.000');
    expect(got.get('m2')!.completedOn).toEqual(day('2026-04-20'));
  });

  it('what was taken back and what was set off count before the money', () => {
    const lines = [line('m1', '100'), line('m2', '-30'), line('m3', '50')];
    const got = standingOfLines(lines, {
      setOffAmount: d('20'),
      closed: false,
      receipts: [receipt('100', '2026-04-08')],
    });
    const all = [...got.values()].map((s) => s.received);
    expect(all.map(formatMoney).sort()).toEqual([
      '-30.000',
      '100.000',
      '50.000',
    ]);
    // Everything in the settlement comes to what was paid and what was set off.
    expect(formatMoney(sumMoney(all))).toBe('120.000');
  });

  it('a difference somebody closed is given up, not received', () => {
    const got = standingOfLines([line('m1', '100', '16')], {
      setOffAmount: d('0'),
      closed: true,
      receipts: [receipt('110', '2026-04-08')],
    }).get('m1')!;
    expect([got.received, got.closed].map(formatMoney)).toEqual([
      '110.000',
      '6.000',
    ]);
    expect(
      formatMoney(netReceived(line('m1', '100', '16'), got.received)),
    ).toBe('94.828');
  });

  it('says whether it waits, came short, came whole, came over or was closed', () => {
    const of = (...amounts: string[]) =>
      settlementStanding({
        netAmount: d('100'),
        taxAmount: d('16'),
        setOffAmount: d('6'),
        closedAt: null,
        withdrawnAt: null,
        receipts: amounts.map((a) => ({ amount: d(a) })),
      });
    expect(of().state).toBe('WAITING');
    expect(of('100').state).toBe('SHORT');
    expect(formatMoney(of('100').difference)).toBe('-10.000');
    expect(of('100', '10').state).toBe('PAID');
    expect(of('111').state).toBe('OVER');
  });
});

describe('the statement of due and late commission (item 7)', () => {
  const asOf = day('2026-05-01');
  const row = (
    l: ReturnType<typeof line>,
    dueOn: string | null,
    received: string | null = null,
    over: { originalId?: string; completedOn?: string } = {},
  ) => ({
    ...l,
    originalId: over.originalId ?? null,
    dueOn: dueOn === null ? null : day(dueOn),
    standing:
      received === null
        ? null
        : {
            received: d(received),
            closed: d('0'),
            completedOn: over.completedOn ? day(over.completedOn) : null,
          },
  });

  it('names what is late and by how many days, and what is not due yet', () => {
    const rows = statementRows(
      [
        row(line('m1', '100', '16'), '2026-04-09'),
        row(line('m2', '100', '16'), '2026-05-01'),
        row(line('m3', '100', '16'), null),
        row(line('m4', '100', '16'), '2026-02-09', '116', {
          completedOn: '2026-02-12',
        }),
      ],
      asOf,
    );
    expect(rows.map((r) => [r.state, r.daysLate])).toEqual([
      ['LATE', 22],
      ['DUE', 0],
      ['NO_DATE', 0],
      ['RECEIVED', 3],
    ]);
    expect(statementTotals(rows)).toMatchObject({
      due: '464.000',
      received: '116.000',
      left: '348.000',
      late: '116.000',
      lateCount: 1,
      mostDaysLate: 22,
      withoutADate: 1,
    });
  });

  it('a reversal stands in the row it reverses, whichever settlement holds it', () => {
    const rows = statementRows(
      [
        row(line('m1', '100'), '2026-04-09', '100', {
          completedOn: '2026-04-01',
        }),
        row(line('m2', '-40'), '2026-06-09', null, { originalId: 'm1' }),
        row(line('m3', '80'), '2026-04-09'),
        row(line('m4', '-80'), '2026-06-09', null, { originalId: 'm3' }),
      ],
      asOf,
    );
    expect(rows.map((r) => [r.id, r.state, formatMoney(r.left)])).toEqual([
      ['m1', 'TO_RETURN', '-40.000'],
      ['m3', 'REVERSED', '0.000'],
    ]);
    expect(statementTotals(rows)).toMatchObject({
      due: '60.000',
      left: '0.000',
      toReturn: '40.000',
    });
  });
});

describe('the settlement’s own tax invoice (item 14)', () => {
  const tax = (
    id: string,
    amount: string,
    taxAmount: string,
    originalId: string | null = null,
    originalSettlementId: string | null = null,
  ) => ({
    id,
    amount: d(amount),
    taxAmount: d(taxAmount),
    originalId,
    originalSettlementId,
  });

  it('leaves out what corrects an earlier settlement: that asks for a credit note', () => {
    const got = taxInvoiceOf('s2', [
      tax('m1', '100', '16'),
      tax('m2', '-10', '-1.6', 'm1', 's2'),
      tax('m3', '-40', '-6.4', 'm0', 's1'),
    ]);
    expect([got.net, got.tax, got.total].map(formatMoney)).toEqual([
      '90.000',
      '14.400',
      '104.400',
    ]);
    const correction = {
      ...tax('m3', '-40', '-6.4', 'm0', 's1'),
      settlementId: 's2',
    };
    const owed = creditNoteOwed('s1', [correction], [])!;
    expect([owed.net, owed.tax, owed.total].map(formatMoney)).toEqual([
      '40.000',
      '6.400',
      '46.400',
    ]);
    expect(
      creditNoteOwed(
        's1',
        [correction],
        [{ netAmount: d('40'), taxAmount: d('6.4') }],
      ),
    ).toBeNull();
    expect(
      creditNoteOwed(
        's2',
        [{ ...tax('m2', '-10', '-1.6', 'm1', 's2'), settlementId: 's2' }],
        [],
      ),
    ).toBeNull();
  });
});
