import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildInsurerPayables,
  computeInvoiceFigures,
  computeRemittanceAmount,
} from './finance.config';

/**
 * MODULE 7 ITEM 1 — GROSS, NEVER NET (owner decision 225; ruling 1 of 9 October).
 *
 * Premium 1,000 and commission 120 are two movements. The net, 880, was matched in four places: the
 * invoice, the remittance, the insurer accounts and the bank reconciliation. This file fails if any
 * of the four reads the commission again.
 */
const API_SRC = join(__dirname, '../..');
const source = (path: string): string =>
  readFileSync(join(API_SRC, path), 'utf8')
    // Comments may name the rule; the code may not break it.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/^\s*--.*$/gm, '');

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
    expect(total('12').commissionAmount.toFixed(3)).toBe('120.000');
  });

  it('what is sent to the insurer is the whole premium, and takes no second figure', () => {
    expect(computeRemittanceAmount('1000.000').toFixed(3)).toBe('1000.000');
    expect(computeRemittanceAmount).toHaveLength(1);
  });

  it('what is owed to the insurer is the whole premium', () => {
    const report = buildInsurerPayables({
      asOf: new Date('2026-12-28T00:00:00.000Z'),
      obligations: [
        {
          invoiceId: 'i',
          insurerId: 'a',
          insurerName: 'A',
          insurerNameAr: null,
          premiumAmount: '1000.000',
          collectedAt: new Date('2026-12-20T00:00:00.000Z'),
          isOpeningBalance: false,
        },
      ],
      remittances: [],
    });
    expect(report.totals.outstandingAmount).toBe('1000.000');
  });

  it.each(FOUR_PLACES)('%s does not read the commission', (_name, read) => {
    const text = read();
    expect(text.length).toBeGreaterThan(200);
    expect(text).not.toMatch(/commission/i);
  });
});
