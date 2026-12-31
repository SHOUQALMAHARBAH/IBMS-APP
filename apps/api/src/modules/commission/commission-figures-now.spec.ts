import { describe, expect, it } from 'vitest';
import { Prisma } from '@ibms/db';
import { formatMoney, subtractMoney, sumMoney } from '../../common/money.util';
import { commissionKept, linesToWrite } from './commission-accrual.config';
import { frozen, type FrozenPolicy } from './fixtures/demo-commission';
import {
  computeCommissionAmount,
  computeCommissionVat,
  resolveGovernedRate,
} from './commission.config';

/**
 * MODULE 9 — WHAT THE SAME DEMO POLICIES COME TO UNDER THE NEW RULE, figure by figure beside
 * `commission-figures-before-module-9.spec.ts`. Every figure that differs is named here with its reason.
 */
const day = (text: string) => new Date(`${text.slice(0, 10)}T00:00:00.000Z`);
const TODAY = day('2026-12-31');

function now(p: FrozenPolicy) {
  const governed = resolveGovernedRate(
    (p.windows ?? []).map((w, i) => ({
      id: String(i),
      ratePercent: new Prisma.Decimal(w.ratePercent),
      vatRatePercent: new Prisma.Decimal(w.vatRatePercent),
      effectiveFrom: day(w.effectiveFrom),
      effectiveTo: w.effectiveTo ? day(w.effectiveTo) : null,
    })),
    // The day of issue; the demo's old rows hold none, so the day they were entered.
    day(p.createdOn),
  );
  if (!governed) return null;
  const amount = computeCommissionAmount(p.issuedPremium, governed.ratePercent);
  const tax = computeCommissionVat(amount, governed.vatRatePercent);
  const reductions = (p.reductions ?? []).map((r, i) => ({
    endorsementId: String(i),
    premium: r.returnPremium,
    occurredOn: TODAY,
  }));
  const kept = commissionKept(amount, p.issuedPremium, reductions).at(-1);
  const lines = linesToWrite(
    {
      commission: amount,
      tax,
      premium: p.issuedPremium,
      earning: 'PER_INSTALMENT',
      instalments: (p.instalments ?? []).map((n, i) => ({
        id: String(i),
        sequence: i + 1,
        premiumAmount: n.premium,
        premiumPaid: n.collectedOn ? n.premium : '0',
        paidOn: n.collectedOn ? day(n.collectedOn) : null,
      })),
      reductions,
    },
    [],
    TODAY,
  );
  return {
    amount: formatMoney(amount),
    tax: formatMoney(tax),
    reversed: formatMoney(kept ? subtractMoney(amount, kept) : '0'),
    lines,
  };
}
const rows = frozen.map((p) => ({ p, now: now(p) }));

describe('the demo’s commission under the rule of module 9', () => {
  it('the rate and the commission of a policy do not move: every one of the thirty-three entries is as it was', () => {
    const had = rows.filter((r) => r.p.ledger);
    expect(had).toHaveLength(33);
    for (const r of had) {
      expect([r.p.key, r.now?.amount, r.now?.tax]).toEqual([
        r.p.key,
        r.p.ledger!.amount,
        r.p.ledger!.tax,
      ]);
    }
  });

  it('CHANGES (1): nine reductions are taken back at the rate the policy earned at, not at the quotation’s', () => {
    const changed = rows.flatMap(({ p, now: n }) =>
      p.reductions ? [[p.key, p.ledger?.reversed, n?.reversed]] : [],
    );
    //  policy, what was taken back before, what is taken back now
    expect(changed).toEqual([
      ['6b91994d', '6.250', '6.000'],
      ['9a2f1904', '10.000', '16.000'],
      ['ed841ced', '4.438', '3.905'],
      ['829946f2', '4.438', '7.100'],
      ['94c4bc75', '10.000', '8.800'],
      ['bd6d3ae3', '6.250', '5.500'],
      ['7c179516', '6.250', '8.000'],
      ['c22b05c7', '10.000', '12.800'],
      ['e021a36c', '4.438', '6.035'],
    ]);
    expect(formatMoney(sumMoney(changed.map((c) => c[2]!)))).toBe('74.140');
  });

  it('CHANGES (2): an invoice carries the recorded rate’s commission and no longer the quotation’s — fourteen differed from their own ledger', () => {
    const differed = rows.flatMap(({ p, now: n }) =>
      p.invoiceCommission && n && p.invoiceCommission !== n.amount
        ? [[p.key, p.invoiceCommission, n.amount]]
        : [],
    );
    expect(differed).toEqual([
      ['1b458866', '2060.125', '3296.200'],
      ['323e6197', '1111.500', '978.120'],
      ['74f751d6', '3495.125', '3075.710'],
      ['76bfb100', '844.625', '743.270'],
      ['9a2f1904', '508.250', '813.200'],
      ['baa5ec9e', '2023.750', '1780.900'],
      ['cdd99756', '1381.625', '1215.830'],
      ['ed841ced', '3964.375', '3488.650'],
      ['2a70c94d', '378.250', '453.900'],
      ['47498047', '4913.125', '4323.550'],
      ['475b587b', '971.000', '854.480'],
      ['94c4bc75', '2031.125', '1787.390'],
      ['bd6d3ae3', '4835.125', '4254.910'],
      ['e626e54f', '1132.250', '1811.600'],
    ]);
  });

  it('CHANGES (3): a commission is owed only for what was paid — of 62,342.940 computed, 30,583.971 was earned', () => {
    const lines = rows.flatMap((r) => r.now?.lines ?? []);
    const of = (kind: string) => lines.filter((l) => l.kind === kind);
    expect(of('EARNED')).toHaveLength(26);
    expect(formatMoney(sumMoney(of('EARNED').map((l) => l.amount)))).toBe(
      '30583.971',
    );
    expect(formatMoney(sumMoney(of('REVERSED').map((l) => l.amount)))).toBe(
      '-63.135',
    );
  });

  it('CHANGES (4): four invoiced policies with a rate had no commission at all, and have one now; three have no rate and wait', () => {
    expect(
      rows.filter((r) => !r.p.ledger && r.p.instalments && r.now),
    ).toHaveLength(4);
    expect(rows.filter((r) => !r.now).map((r) => r.p.key)).toEqual([
      '5871e6a9',
      'e3a70906',
      'e644c735',
    ]);
  });
});
