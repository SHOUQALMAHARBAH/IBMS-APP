import { describe, expect, it } from 'vitest';
import { quantizeMoney, sumMoney } from '../../common/money.util';
import {
  partnerShareOfRows,
  receivedThatStands,
  sharesToWrite,
  splitOn,
  type Correction,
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
/** A day before any line of the partner's own ledger was written, and one after it. */
const EARLIER = d('2026-01-01');
const LATER = d('2026-12-01');
const NONE = new Map<string | null, Correction[]>();
let n = 0;
const store = (rows: readonly ShareToWrite[]): StoredShare[] =>
  rows.map((r) => ({
    ...r,
    id: `row-${++n}`,
    splitId: r.split.id,
    recordedAt: d('2026-06-30'),
  }));
const write = (
  pieces: Received[],
  stored: StoredShare[] = [],
  corrections: ReadonlyMap<string | null, readonly Correction[]> = NONE,
  splits: Split[] = [first],
) =>
  sharesToWrite({
    splits,
    pieces,
    corrections,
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
      new Map([['c', [{ on: d('2026-03-05'), recordedAt: LATER }]]]),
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

  it('on today’s day where the correction was followed already and something else took it back', () => {
    const stored = store(write([came('80.000', '2026-02-10')]));
    const [back] = write(
      [],
      stored,
      new Map([['c', [{ on: d('2026-01-10'), recordedAt: EARLIER }]]]),
    );
    expect(back.occurredOn).toEqual(d('2026-12-31'));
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
    recordedAt: EARLIER,
  });
  const settlement = (
    lines: ReturnType<typeof line>[],
    receipts: [string, string][],
  ) => ({
    id: 's',
    preparedOn: d('2026-01-05'),
    setOffAmount: m('0'),
    closedOn: null,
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
    const { pieces, corrections } = receivedThatStands({
      lines: [c, back],
      settlements: [settlement([c], [['116.000', '2026-01-10']])],
      before: null,
    });
    expect(pieces.map((p) => p.amount.toFixed(3))).toEqual(['70.000']);
    expect(corrections.has('c')).toBe(true);
    expect(
      receivedThatStands({ lines: [c], settlements: [], before: null }).pieces,
    ).toEqual([]);
  });

  const said = (facts: Parameters<typeof receivedThatStands>[0]) =>
    receivedThatStands(facts)
      .pieces.map((p) =>
        [
          p.commissionMovementId,
          p.amount.toFixed(3),
          p.on.toISOString().slice(0, 10),
        ].join(' '),
      )
      .sort();

  it('a line taken back is no money: in one settlement with others, nobody is owed before the insurer pays', () => {
    // The policy read is b’s: a and what corrects it are of another policy.
    const b = line('b', '100.000', null, 1);
    const a = line('a', '100.000', null, 2);
    const back = line('r', '-40.000', 'a', 3);
    const of = (receipts: [string, string][]) =>
      said({
        lines: [b],
        settlements: [settlement([b, a, back], receipts)],
        before: null,
      });
    expect(of([])).toEqual([]);
    expect(of([['58.000', '2026-03-01']])).toEqual(['b 50.000 2026-03-01']);
    expect(of([['185.600', '2026-03-01']])).toEqual(['b 100.000 2026-03-01']);
    expect(
      said({
        lines: [a, back],
        settlements: [settlement([b, a, back], [['185.600', '2026-03-01']])],
        before: null,
      }),
    ).toEqual(['a 60.000 2026-03-01']);
  });

  it('the line it corrects was paid by an earlier settlement: it pays for the next one on the day the insurer settles the rest', () => {
    const a = line('a', '100.000', null, 1);
    const back = line('r', '-40.000', 'a', 2);
    const b = line('b', '100.000', null, 3);
    const paid = { ...settlement([a], [['116.000', '2026-01-10']]), id: 's1' };
    const next = (receipts: [string, string][]) =>
      said({
        lines: [a, back, b],
        settlements: [paid, settlement([back, b], receipts)],
        before: null,
      });
    expect(next([])).toEqual(['a 60.000 2026-01-10']);
    expect(next([['69.600', '2026-03-01']])).toEqual([
      'a 60.000 2026-01-10',
      'b 40.000 2026-03-01',
      'b 60.000 2026-03-01',
    ]);
  });

  it('a line made smaller keeps its own place: a payment in part still reaches it first', () => {
    const a = line('a', '100.000', null, 1);
    const b = line('b', '100.000', null, 2);
    const back = line('r', '-40.000', 'a', 3);
    expect(
      said({
        lines: [a, b, back],
        settlements: [settlement([a, b, back], [['69.600', '2026-03-01']])],
        before: null,
      }),
    ).toEqual(['a 60.000 2026-03-01']);
  });

  it('a credit for a line the insurer has not paid yet is no money for another, until it pays it', () => {
    const a = line('a', '100.000', null, 1);
    const back = line('r', '-40.000', 'a', 2);
    const b = line('b', '100.000', null, 3);
    const of = (receipts: [string, string][]) =>
      receivedThatStands({
        lines: [a, back, b],
        settlements: [
          { ...settlement([a], receipts), id: 's1' },
          settlement([back, b], [['69.600', '2026-03-01']]),
        ],
        before: null,
      });
    const all = (facts: ReturnType<typeof of>) =>
      sumMoney(facts.pieces.map((p) => p.amount)).toFixed(3);
    expect(all(of([]))).toBe('60.000');
    expect(all(of([['116.000', '2026-04-01']]))).toBe('160.000');
  });

  it('and where nothing is left for the insurer to pay, on the day it was prepared', () => {
    const back = line('r', '-40.000', 'a', 2);
    const b = line('b', '40.000', null, 3);
    expect(
      said({
        lines: [b],
        settlements: [settlement([back, b], [])],
        before: null,
      }),
    ).toEqual(['b 40.000 2026-01-05']);
  });

  it('a premium set against it came when the settlement was prepared', () => {
    const c = line('c', '100.000');
    expect(
      said({
        lines: [c],
        settlements: [{ ...settlement([c], []), setOffAmount: m('58.000') }],
        before: null,
      }),
    ).toEqual(['c 50.000 2026-01-05']);
  });

  describe('of a commission paid before there was a ledger', () => {
    const before = { amount: m('100.000'), on: d('2025-06-01') };

    it('a reduction that is withdrawn is his again once the insurer pays it again', () => {
      const less = line('less', '-30.000', null, 1);
      const again = line('again', '30.000', 'less', 2);
      const lines = [less, again];
      expect(said({ lines: [less], settlements: [], before })).toEqual([
        ' 70.000 2025-06-01',
      ]);
      expect(said({ lines, settlements: [], before })).toEqual([
        ' 100.000 2025-06-01',
      ]);
      const credited = {
        ...settlement([less], [['0.000', '2026-02-01']]),
        id: 's1',
      };
      expect(said({ lines, settlements: [credited], before })).toEqual([
        ' 70.000 2025-06-01',
      ]);
      expect(
        said({
          lines,
          settlements: [
            credited,
            settlement([again], [['34.800', '2026-03-01']]),
          ],
          before,
        }),
      ).toEqual([' 100.000 2025-06-01']);
    });

    it('a policy cancelled whole takes back what was earned since too, in the one line', () => {
      const more = line('more', '50.000', null, 1);
      const all = line('all', '-150.000', null, 2);
      const settlements = [settlement([more], [['58.000', '2026-01-10']])];
      expect(said({ lines: [more], settlements, before })).toEqual([
        ' 100.000 2025-06-01',
        'more 50.000 2026-01-10',
      ]);
      const after = receivedThatStands({
        lines: [more, all],
        settlements,
        before,
      });
      expect(after.pieces).toEqual([]);
      expect(after.corrections.has('more')).toBe(true);
    });
  });
});

describe('his share beside the whole commission, in the reports (owner decision 252/15)', () => {
  const row = (id: string, rootId: string, came: string, left: string) => ({
    id,
    rootId,
    netReceived: m(came),
    netLeft: m(left),
  });
  const read = (
    rows: ReturnType<typeof row>[],
    owed: [string | null, string][],
    splits = [first],
  ) =>
    Object.fromEntries(
      [
        ...partnerShareOfRows(
          rows,
          { splits, owed: new Map(owed.map(([k, v]) => [k, m(v)])) },
          LATER,
        ),
      ].map(([id, part]) => [id, part.toFixed(3)]),
    );

  it('what stands in his ledger for what came, and his part of what is left', () => {
    expect(read([row('c', 'c', '40', '60')], [['c', '13.332']])).toEqual({
      c: '33.330',
    });
  });
  it('the lines of one family come to its figure to the fils, whatever rounding leaves', () => {
    const parts = read(
      [
        row('c', 'c', '10', '0'),
        row('up', 'c', '10', '0'),
        row('up2', 'c', '10', '0'),
      ],
      [['c', '10.000']],
    );
    expect(parts).toEqual({ c: '3.334', up: '3.333', up2: '3.333' });
  });
  it('a later agreement is read for what is left, and nothing below zero is shared', () => {
    expect(read([row('c', 'c', '0', '100')], [], [first, later])).toEqual({
      c: '50.000',
    });
    expect(read([row('c', 'c', '0', '-20')], [])).toEqual({ c: '0.000' });
  });
});
