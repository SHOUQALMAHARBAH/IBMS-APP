import { describe, expect, it } from 'vitest';
import { formatMoney, sumMoney } from '../../common/money.util';
import {
  linesToWrite,
  type AccrualFacts,
  type LedgerLine,
  type LineToWrite,
} from './commission-accrual.config';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const TODAY = day('2026-12-01');

/** Four instalments that do not divide: 1,000.001 of premium at 12.5% is 125.000. */
const PREMIUMS = ['250.001', '250.000', '250.000', '250.000'];
const PAID_ON = ['2026-01-10', '2026-04-12', '2026-07-09', '2026-10-11'];

function facts(over: Partial<AccrualFacts> & { paid?: number } = {}) {
  const { paid = 0, ...rest } = over;
  return {
    commission: '125.000',
    tax: '20.001',
    premium: '1000.001',
    earning: 'PER_INSTALMENT',
    instalments: PREMIUMS.map((premiumAmount, i) => ({
      id: `n${i + 1}`,
      sequence: i + 1,
      premiumAmount,
      paidOn: i < paid ? day(PAID_ON[i]) : null,
      premiumPaid: i < paid ? premiumAmount : '0',
    })),
    reductions: [],
    ...rest,
  } satisfies AccrualFacts;
}

/** What the database keeps of the lines written: each with an id, the new ones named by it. */
function kept(ledger: LedgerLine[], lines: LineToWrite[]): LedgerLine[] {
  const base = ledger.length;
  return [
    ...ledger,
    ...lines.map((l, i) => ({
      ...l,
      id: `m${base + i + 1}`,
      originalId: l.originalId?.startsWith('new:')
        ? `m${base + Number(l.originalId.slice(4)) + 1}`
        : l.originalId,
    })),
  ];
}
const step = (ledger: LedgerLine[], f: AccrualFacts) =>
  kept(ledger, linesToWrite(f, ledger, TODAY));
const net = (ledger: readonly LedgerLine[]) =>
  formatMoney(sumMoney(ledger.map((l) => l.amount)));
const netTax = (ledger: readonly LedgerLine[]) =>
  formatMoney(sumMoney(ledger.map((l) => l.taxAmount)));

describe('one policy of four instalments — both ways an agreement may say it (item 4)', () => {
  it('in proportion: each instalment earns its share on its own day, and the four come to the commission to the fils', () => {
    let ledger: LedgerLine[] = [];
    const after: string[] = [];
    for (let paid = 1; paid <= 4; paid += 1) {
      ledger = step(ledger, facts({ paid }));
      after.push(net(ledger));
    }
    expect(after).toEqual(['31.250', '62.500', '93.750', '125.000']);
    expect(ledger.map((l) => l.instalmentId)).toEqual(['n1', 'n2', 'n3', 'n4']);
    expect(ledger.map((l) => l.occurredOn)).toEqual(PAID_ON.map(day));
    expect(netTax(ledger)).toBe('20.001');
  });

  it('whole on the first instalment: all of it the day the first is paid, and nothing on the other three', () => {
    let ledger: LedgerLine[] = [];
    for (let paid = 1; paid <= 4; paid += 1) {
      ledger = step(
        ledger,
        facts({ paid, earning: 'WHOLE_ON_FIRST_INSTALMENT' }),
      );
      expect(ledger).toHaveLength(1);
    }
    expect(ledger[0]).toMatchObject({
      instalmentId: 'n1',
      occurredOn: day(PAID_ON[0]),
    });
    expect(net(ledger)).toBe('125.000');
    expect(netTax(ledger)).toBe('20.001');
  });

  it('comes to the commission to the fils whatever the instalments are', () => {
    for (const parts of [
      ['333.334', '333.333', '333.334'],
      ['0.001', '999.999', '0.001'],
      ['700.000', '300.001'],
    ]) {
      const ledger = step(
        [],
        facts({
          commission: '99.999',
          tax: '16.000',
          premium: '1000.001',
          instalments: parts.map((premiumAmount, i) => ({
            id: `n${i}`,
            sequence: i + 1,
            premiumAmount,
            paidOn: day('2026-02-01'),
            premiumPaid: premiumAmount,
          })),
        }),
      );
      expect(net(ledger)).toBe('99.999');
      expect(netTax(ledger)).toBe('16.000');
    }
  });

  it('nothing paid, nothing owed; asked twice, nothing is added', () => {
    expect(linesToWrite(facts(), [], TODAY)).toEqual([]);
    const f = facts({ paid: 2 });
    const ledger = step([], f);
    expect(linesToWrite(f, ledger, TODAY)).toEqual([]);
  });

  it('a debt closed short earns only on the premium that was paid', () => {
    const one = facts({ paid: 1 });
    const f = {
      ...one,
      instalments: one.instalments.map((n) =>
        n.sequence === 2
          ? { ...n, paidOn: day('2026-05-01'), premiumPaid: '100.000' }
          : n,
      ),
    };
    // 31.250 of a full instalment, times 100 out of 250.
    expect(step([], f).map((l) => formatMoney(l.amount))).toEqual([
      '31.250',
      '12.500',
    ]);
  });
});

describe('what is given back takes its share with it, beside the original (item 8)', () => {
  const half = (endorsementId: string, premium: string) => ({
    endorsementId,
    premium,
    occurredOn: day('2026-11-02'),
  });

  it('a cancellation after two instalments takes back only what was earned above the premium kept', () => {
    const paid = facts({ paid: 2 });
    const before = step([], paid);
    // 750.001 is given back: 250.000 of premium is kept, whose commission is 31.250.
    const after = step(before, {
      ...paid,
      reductions: [half('e1', '750.001')],
    });
    expect(net(after)).toBe('31.250');
    expect(after.slice(0, 2)).toEqual(before);
    expect(after[2]).toMatchObject({
      kind: 'REVERSED',
      endorsementId: 'e1',
      originalId: 'm2',
    });
  });

  it('one that reaches past the last instalment names each line it takes from', () => {
    const paid = facts({ paid: 4 });
    const after = step(step([], paid), {
      ...paid,
      reductions: [half('e1', '600.000')],
    });
    const back = after.filter((l) => l.kind === 'REVERSED');
    expect(back.map((l) => l.originalId)).toEqual(['m4', 'm3', 'm2']);
    expect(formatMoney(sumMoney(back.map((l) => l.amount)))).toBe('-75.000');
    expect(net(after)).toBe('50.000');
  });

  it('two reductions to nothing leave nothing, and each says its own part', () => {
    const paid = facts({ paid: 4 });
    const first = { ...paid, reductions: [half('e1', '400.000')] };
    const both = {
      ...paid,
      reductions: [half('e1', '400.000'), half('e2', '600.001')],
    };
    const ledger = step(step(step([], paid), first), both);
    expect(net(ledger)).toBe('0.000');
    expect(netTax(ledger)).toBe('0.000');
    const of = (e: string) => net(ledger.filter((l) => l.endorsementId === e));
    expect([of('e1'), of('e2')]).toEqual(['-50.000', '-75.000']);
    expect(linesToWrite(both, ledger, TODAY)).toEqual([]);
  });

  it('nothing paid yet: nothing was earned, so nothing is taken back, and what is paid later earns less', () => {
    const reductions = [half('e1', '500.000')];
    expect(linesToWrite({ ...facts(), reductions }, [], TODAY)).toEqual([]);
    const ledger = step([], { ...facts({ paid: 4 }), reductions });
    expect(net(ledger)).toBe('62.500');
  });
});

describe('an override approved after money was earned is a line beside it, never an edit (item 8)', () => {
  it('up and then down, the first lines stay as they were', () => {
    const paid = facts({ paid: 2 });
    const before = step([], paid);
    const up = step(before, { ...paid, commission: '150.000', tax: '24.000' });
    expect(up.slice(0, 2)).toEqual(before);
    expect(up.slice(2).map((l) => [l.kind, l.originalId])).toEqual([
      ['ADJUSTED', 'm1'],
      ['ADJUSTED', 'm2'],
    ]);
    expect(net(up)).toBe('75.000');
    const down = step(up, { ...paid, commission: '100.000', tax: '16.000' });
    expect(net(down)).toBe('50.000');
    expect(netTax(down)).toBe('8.000');
  });

  it('after a reduction, both the earned part and what was taken back follow', () => {
    const f = {
      ...facts({ paid: 4 }),
      reductions: [
        { endorsementId: 'e1', premium: '500.000', occurredOn: TODAY },
      ],
    };
    const before = step([], f);
    const after = step(before, { ...f, commission: '100.000', tax: '16.000' });
    expect(after.slice(0, before.length)).toEqual(before);
    expect(net(after)).toBe('50.000');
    expect(
      linesToWrite(
        { ...f, commission: '100.000', tax: '16.000' },
        after,
        TODAY,
      ),
    ).toEqual([]);
  });
});

describe('what the independent review of module 9 found', () => {
  it('an instalment of a cancelled invoice earned nothing: its line is brought to zero, once', () => {
    const f = facts({ paid: 2 });
    const before = step([], f);
    const again = {
      ...f,
      instalments: f.instalments.map((n) => ({ ...n, id: `again-${n.id}` })),
    };
    const after = step(before, again);
    expect(net(after)).toBe('62.500');
    expect(after.slice(0, 2)).toEqual(before);
    expect(
      after
        .filter((l) => l.kind === 'ADJUSTED')
        .map((l) => [l.originalId, formatMoney(l.amount)]),
    ).toEqual([
      ['m1', formatMoney(before[0].amount.toString().replace(/^/, '-'))],
      ['m2', formatMoney(before[1].amount.toString().replace(/^/, '-'))],
    ]);
    expect(linesToWrite(again, after, TODAY)).toEqual([]);
  });

  it('whole on the first instalment, and the only one that paid anything is closed short: its share is earned', () => {
    const f = facts();
    const short = {
      ...f,
      earning: 'WHOLE_ON_FIRST_INSTALMENT' as const,
      instalments: f.instalments.map((n, i) =>
        i === 0
          ? { ...n, paidOn: day('2026-05-01'), premiumPaid: '100.000' }
          : n,
      ),
    };
    const ledger = step([], short);
    // 125.000 × 100.000 ÷ 1,000.001
    expect(ledger.map((l) => formatMoney(l.amount))).toEqual(['12.500']);
    // Another one paid whole after it: the whole commission, and not a fils more.
    const then = step(ledger, {
      ...short,
      instalments: short.instalments.map((n, i) =>
        i === 1
          ? { ...n, paidOn: day('2026-06-01'), premiumPaid: n.premiumAmount }
          : n,
      ),
    });
    expect(net(then)).toBe('125.000');
  });

  it('paid before there was a ledger: only what is taken back of it is written, once, and names no line', () => {
    const f = {
      ...facts({ paid: 4 }),
      reductions: [
        { endorsementId: 'e1', premium: '500.000', occurredOn: TODAY },
      ],
    };
    const old = { ...f, paidBeforeLedger: true };
    const lines = linesToWrite(old, [], TODAY);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ kind: 'REVERSED', originalId: null });
    expect(formatMoney(lines[0].amount)).toBe('-62.500');
    expect(linesToWrite(old, kept([], lines), TODAY)).toEqual([]);
    // The endorsement is withdrawn: what had been taken back is owed again, and the line it corrects is named.
    const withdrawn = {
      ...old,
      reductions: [
        { endorsementId: 'e1', premium: '0.000', occurredOn: TODAY },
      ],
    };
    const again = linesToWrite(withdrawn, kept([], lines), TODAY);
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ kind: 'ADJUSTED' });
    expect(again[0].originalId).not.toBeNull();
    expect(formatMoney(again[0].amount)).toBe('62.500');
    expect(
      linesToWrite(withdrawn, kept(kept([], lines), again), TODAY),
    ).toEqual([]);
    expect(
      linesToWrite(
        { ...facts({ paid: 4 }), paidBeforeLedger: true },
        [],
        TODAY,
      ),
    ).toEqual([]);
  });
});
