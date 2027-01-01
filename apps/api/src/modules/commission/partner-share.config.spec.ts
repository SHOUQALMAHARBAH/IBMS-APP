import { describe, expect, it } from 'vitest';
import { quantizeMoney, sumMoney } from '../../common/money.util';
import {
  receivedThatStands,
  sharesToWrite,
  splitOn,
  type Received,
  type ShareToWrite,
  type Split,
  type StoredShare,
} from './partner-share.config';

const d = (day: string) => new Date(`${day}T00:00:00.000Z`);
const m = (v: string) => quantizeMoney(v);
const first: Split = {
  id: 'first',
  partnerId: 'p',
  partnerPercent: m('33.33'),
  governsFrom: null,
};
const later: Split = {
  id: 'later',
  partnerId: 'p',
  partnerPercent: m('50'),
  governsFrom: d('2026-06-01'),
};
const came = (
  amount: string,
  on: string,
  key: string | null = 'c',
): Received => ({
  commissionMovementId: key,
  amount: m(amount),
  on: d(on),
  settlementId: 's',
  receiptId: null,
});
const NONE = new Map<string | null, Date>();
let n = 0;
const store = (rows: readonly ShareToWrite[]): StoredShare[] =>
  rows.map((r) => ({ ...r, id: `row-${++n}`, splitId: r.split.id }));
const write = (
  pieces: Received[],
  stored: StoredShare[] = [],
  correctedOn: ReadonlyMap<string | null, Date> = NONE,
  splits: Split[] = [first],
) =>
  sharesToWrite({
    splits,
    pieces,
    correctedOn,
    stored,
    today: d('2026-12-31'),
  });
const total = (
  rows: readonly Pick<StoredShare, 'partnerAmount' | 'commissionAmount'>[],
) => sumMoney(rows.map((r) => r.partnerAmount)).toFixed(3);

describe('the split a day is under', () => {
  it('is the first one until the later agreement’s own day, and that one from it on', () => {
    expect(splitOn([later, first], d('2026-05-31'))?.id).toBe('first');
    expect(splitOn([later, first], d('2026-06-01'))?.id).toBe('later');
    expect(splitOn([later], d('2026-05-31'))).toBeNull();
  });
});

describe('in parts, however small, the partner ends with his percentage of the whole to the fils', () => {
  it('a hundred parts of 0.001 and the rest come to what one payment comes to', () => {
    const pieces: Received[] = [];
    let stored: StoredShare[] = [];
    for (let i = 0; i < 100; i += 1) {
      pieces.push(came('0.001', '2026-01-01'));
      stored = [...stored, ...store(write(pieces, stored))];
    }
    pieces.push(came('99.900', '2026-02-01'));
    stored = [...stored, ...store(write(pieces, stored))];
    expect(total(stored)).toBe('33.330');
    expect(total(write([came('100.000', '2026-01-01')]))).toBe('33.330');
    // Nothing is left to write.
    expect(write(pieces, stored)).toEqual([]);
  });

  it('both parts of every line come to its commission', () => {
    for (const row of write([came('77.777', '2026-01-01')])) {
      expect(row.partnerAmount.add(row.officeAmount).toFixed(3)).toBe('77.777');
    }
  });
});

describe('what is taken back', () => {
  it('leaves from the latest line, names it, and carries the day of the correction', () => {
    const pieces = [came('60.000', '2026-01-10'), came('40.000', '2026-02-10')];
    const stored = store(write(pieces));
    const back = write(
      [came('50.000', '2026-01-10')],
      stored,
      new Map([['c', d('2026-03-05')]]),
    );
    expect(
      back.map((b) => [
        b.kind,
        b.originalId,
        b.commissionAmount.toFixed(3),
        b.occurredOn.toISOString().slice(0, 10),
      ]),
    ).toEqual([
      ['REVERSED', stored[1].id, '-40.000', '2026-03-05'],
      ['REVERSED', stored[0].id, '-10.000', '2026-03-05'],
    ]);
    const all = [...stored, ...store(back)];
    expect(total(all)).toBe('16.665');
    expect(write([came('50.000', '2026-01-10')], all)).toEqual([]);
  });

  it('whole: he is owed nothing, to the fils', () => {
    const stored = store(
      write([came('33.333', '2026-01-10'), came('0.007', '2026-01-11')]),
    );
    expect(total([...stored, ...store(write([], stored))])).toBe('0.000');
  });
});

describe('what was received and stands', () => {
  const line = (
    id: string,
    amount: string,
    originalId: string | null = null,
    number = 1,
  ) => ({
    id,
    amount: m(amount),
    taxAmount: m((Number(amount) * 0.16).toFixed(3)),
    occurredOn: d('2026-01-01'),
    number,
    originalId,
  });
  const settlement = (
    lines: ReturnType<typeof line>[],
    receipts: [string, string][],
  ) => ({
    id: 's',
    preparedOn: d('2026-01-05'),
    setOffAmount: m('0'),
    closed: false,
    lines,
    receipts: receipts.map(([amount, on], i) => ({
      id: `r${i}`,
      amount: m(amount),
      receivedOn: d(on),
    })),
  });

  it('is before tax, in the days it came', () => {
    const c = line('c', '100.000');
    const { pieces } = receivedThatStands({
      lines: [c],
      settlements: [
        settlement(
          [c],
          [
            ['58.000', '2026-01-10'],
            ['58.000', '2026-02-10'],
          ],
        ),
      ],
      before: null,
    });
    expect(
      pieces.map((p) => [
        p.amount.toFixed(3),
        p.on.toISOString().slice(0, 10),
        p.receiptId,
      ]),
    ).toEqual([
      ['50.000', '2026-01-10', 'r0'],
      ['50.000', '2026-02-10', 'r1'],
    ]);
  });

  it('is never more than what is still due, and nothing is invented for a line nobody paid', () => {
    const c = line('c', '100.000');
    const back = line('b', '-30.000', 'c', 2);
    const { pieces, correctedOn } = receivedThatStands({
      lines: [c, back],
      settlements: [settlement([c], [['116.000', '2026-01-10']])],
      before: null,
    });
    expect(pieces.map((p) => p.amount.toFixed(3))).toEqual(['70.000']);
    expect(correctedOn.has('c')).toBe(true);
    expect(
      receivedThatStands({ lines: [c], settlements: [], before: null }).pieces,
    ).toEqual([]);
  });
});
