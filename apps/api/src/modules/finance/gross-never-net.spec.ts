import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildInsurerPayables, computeInvoiceFigures } from './finance.config';
import {
  commissionBaseOf,
  CURRENT_INSURER_SHARE_RULE,
  insurerShareLeft,
  insurerShareOf,
} from './insurer-share';
import { planInstalments } from './instalments';
import { sumMoney } from '../../common/money.util';

/**
 * MODULE 7 ITEM 1 — GROSS, NEVER NET (owner decision 225; ruling 1 of 9 October).
 *
 * Premium 1,000 and commission 120 are two movements. The net, 880, was matched in four places: the
 * invoice, the remittance, the insurer accounts and the bank reconciliation. This file fails if any
 * of the four reads the commission again.
 *
 * MODULE 8 (owner decision 241/1) — and what goes to the insurer is the premium WITH its tax and its
 * fees, by one rule written in one place (`insurer-share.ts`) that all of them call.
 */
const API_SRC = join(__dirname, '../..');
const source = (path: string): string =>
  readFileSync(join(API_SRC, path), 'utf8')
    // Comments may name the rule; the code may not break it.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/^\s*--.*$/gm, '')
    // A premium the insurer already has, because it took it off the commission (owner decision 250), is named
    // by the way it went. What the commission comes to is still read by none of them.
    .replace(
      /SET_AGAINST_COMMISSION|taken_off_the_commission|REMITTANCE_TAKEN_OFF_THE_COMMISSION|takenOffCommissionOf/g,
      '',
    );

/** The text of one declaration, from its name to the next one at the same depth. */
function body(text: string, from: string, to: string): string {
  const start = text.indexOf(from);
  expect(start, `${from} is not where this test looks for it`).toBeGreaterThan(
    -1,
  );
  const end = text.indexOf(to, start + from.length);
  return text.slice(start, end === -1 ? undefined : end);
}

const FOUR_PLACES: [string, () => string][] = [
  [
    'the rule itself',
    () =>
      body(
        source('modules/finance/insurer-share.ts'),
        'export function insurerShareOf(',
        'export function commissionBaseOf(',
      ),
  ],
  [
    'the transfer to an insurer',
    () =>
      body(
        source('repositories/invoice.repository.ts'),
        'recordInsurerTransfer(input: {',
        'async findInstalmentsToRemit(',
      ),
  ],
  [
    'the remittance',
    () =>
      body(
        source('modules/finance/collection.service.ts'),
        'async recordRemittance(',
        'private async safeAudit(',
      ),
  ],
  [
    'the insurer accounts (the query)',
    () =>
      body(
        source('repositories/invoice.repository.ts'),
        'async loadInsurerObligations(',
        'async loadInsurerRemittances(',
      ),
  ],
  [
    'the insurer accounts (the report)',
    () =>
      body(
        source('modules/finance/finance.config.ts'),
        'export function buildInsurerPayables(',
        '\nexport ',
      ),
  ],
  [
    'the bank reconciliation',
    () => source('modules/finance/reconciliation.service.ts'),
  ],
];

describe('gross, never net', () => {
  it('the invoice total does not move with the commission rate', () => {
    const total = (rate: string) =>
      computeInvoiceFigures({
        premiumAmount: '1000.000',
        commissionRatePercent: rate,
        taxAmount: '80.000',
        feesAmount: '5.000',
      });
    expect(total('0').totalAmount.toFixed(3)).toBe('1085.000');
    expect(total('12').totalAmount.toFixed(3)).toBe('1085.000');
    // Non-vacuity: the commission is still worked out, beside the total.
    expect(total('12').commissionAmount?.toFixed(3)).toBe('120.000');
  });

  const THREE = {
    premiumAmount: '1000.000',
    taxAmount: '160.000',
    feesAmount: '20.000',
  };

  it('what is sent to the insurer is the premium with its tax and its fees', () => {
    const share = insurerShareOf(CURRENT_INSURER_SHARE_RULE, THREE);
    expect(share.premium.toFixed(3)).toBe('1000.000');
    expect(share.tax.toFixed(3)).toBe('160.000');
    expect(share.fees.toFixed(3)).toBe('20.000');
    expect(share.total.toFixed(3)).toBe('1180.000');
  });

  it('an invoice whose rule nobody wrote stops the act instead of guessing', () => {
    expect(() => insurerShareOf('SOMETHING_LATER', THREE)).toThrow(
      /Unknown insurer-share rule/,
    );
  });

  it('the commission base is the premium alone, whatever the tax and the fees are', () => {
    expect(commissionBaseOf(THREE).toFixed(3)).toBe('1000.000');
    expect(
      commissionBaseOf({ premiumAmount: THREE.premiumAmount }).toFixed(3),
    ).toBe('1000.000');
    // And the commission worked out on the invoice does not move with them either.
    const commission = (taxAmount: string, feesAmount: string) =>
      computeInvoiceFigures({
        premiumAmount: '1000.000',
        commissionRatePercent: '12',
        taxAmount,
        feesAmount,
      }).commissionAmount?.toFixed(3);
    expect(commission('160.000', '20.000')).toBe('120.000');
    expect(commission('0.000', '0.000')).toBe('120.000');
  });

  it('1,000 with tax 160 and fees 20 in three instalments: each is its three parts, and each part comes to the invoice', () => {
    const day = (n: number) => new Date(Date.UTC(2027, 0, n));
    const plan = planInstalments({
      totalAmount: '1180.000',
      ...THREE,
      rows: [
        { amount: '400.000', dueDate: day(1) },
        { amount: '400.000', dueDate: day(2) },
        { amount: '380.000', dueDate: day(3) },
      ],
    });
    for (const n of plan) {
      expect(
        sumMoney([n.premiumAmount, n.taxAmount, n.feesAmount]).toFixed(3),
      ).toBe(n.amount.toFixed(3));
      // The insurer is owed the whole of what the customer pays on it.
      expect(
        insurerShareOf(CURRENT_INSURER_SHARE_RULE, n).total.toFixed(3),
      ).toBe(n.amount.toFixed(3));
    }
    expect(sumMoney(plan.map((n) => n.premiumAmount)).toFixed(3)).toBe(
      '1000.000',
    );
    expect(sumMoney(plan.map((n) => n.taxAmount)).toFixed(3)).toBe('160.000');
    expect(sumMoney(plan.map((n) => n.feesAmount)).toFixed(3)).toBe('20.000');
    expect(sumMoney(plan.map((n) => commissionBaseOf(n))).toFixed(3)).toBe(
      '1000.000',
    );
  });

  it('whatever the amounts, every instalment is its three parts, none below zero, and every part comes to the invoice', () => {
    // A small generator with a fixed seed: the same cases on every run.
    let seed = 20270205;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    const fils = (n: number) => (n / 1000).toFixed(3);
    for (let run = 0; run < 400; run += 1) {
      const premium = 1 + next(5_000_000);
      const tax = next(4) === 0 ? 0 : next(900_000);
      const fees = next(3) === 0 ? 0 : next(90_000);
      const total = premium + tax + fees;
      const count = 1 + next(12);
      if (total < count) continue;
      // Random cuts of the total, each at least one fils.
      const cuts = new Set<number>();
      while (cuts.size < count - 1) cuts.add(1 + next(total - 1));
      const edges = [0, ...[...cuts].sort((a, b) => a - b), total];
      const rows = edges.slice(1).map((edge, i) => ({
        amount: fils(edge - edges[i]),
        dueDate: new Date(Date.UTC(2027, 0, 1 + i)),
      }));
      const plan = planInstalments({
        totalAmount: fils(total),
        premiumAmount: fils(premium),
        taxAmount: fils(tax),
        feesAmount: fils(fees),
        rows,
      });
      const say = `premium ${premium} tax ${tax} fees ${fees} in ${count}`;
      for (const n of plan) {
        expect(
          sumMoney([n.premiumAmount, n.taxAmount, n.feesAmount]).toFixed(3),
          say,
        ).toBe(n.amount.toFixed(3));
        expect(n.premiumAmount.isNegative(), say).toBe(false);
        expect(n.taxAmount.isNegative(), say).toBe(false);
        expect(n.feesAmount.isNegative(), say).toBe(false);
      }
      expect(sumMoney(plan.map((n) => n.premiumAmount)).toFixed(3), say).toBe(
        fils(premium),
      );
      expect(sumMoney(plan.map((n) => n.taxAmount)).toFixed(3), say).toBe(
        fils(tax),
      );
      expect(sumMoney(plan.map((n) => n.feesAmount)).toFixed(3), say).toBe(
        fils(fees),
      );
    }
  });

  it('what is owed to the insurer is what is left of its whole share', () => {
    const obligation = {
      invoiceId: 'i',
      instalmentId: 'n',
      series: 'GENERAL' as const,
      insurerId: 'a',
      insurerName: 'A',
      insurerNameAr: null,
      ...THREE,
      remittedPremium: '0.000',
      remittedTax: '0.000',
      remittedFees: '0.000',
      insurerShareRule: CURRENT_INSURER_SHARE_RULE,
      collectedAt: new Date('2026-12-20T00:00:00.000Z'),
      isOpeningBalance: false,
    };
    const owed = (o: typeof obligation) =>
      buildInsurerPayables({
        asOf: new Date('2026-12-28T00:00:00.000Z'),
        obligations: [o],
        remittances: [],
      }).totals.outstandingAmount;
    expect(owed(obligation)).toBe('1180.000');
    // An invoice from before: its premium went, its tax and fees are «باقٍ لشركة التأمين».
    const old = { ...obligation, remittedPremium: '1000.000' };
    expect(owed(old)).toBe('180.000');
    expect(insurerShareLeft(old.insurerShareRule, old).premium.toFixed(3)).toBe(
      '0.000',
    );
  });

  it.each(FOUR_PLACES)('%s does not read the commission', (_name, read) => {
    const text = read();
    expect(text.length).toBeGreaterThan(200);
    expect(text).not.toMatch(/commission/i);
  });
});
