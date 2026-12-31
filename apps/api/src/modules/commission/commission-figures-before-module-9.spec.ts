import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatMoney, quantizeMoney, sumMoney } from '../../common/money.util';
import { commissionReversalAmount } from '../endorsement/endorsement.config';
import {
  computeCommissionAmount,
  computeCommissionVat,
  resolveGovernedRate,
} from './commission.config';
import { Prisma } from '@ibms/db';

/**
 * MODULE 9 — THE COMMISSION OF THE DEMO DATA AS IT STOOD BEFORE THIS MODULE TOUCHED THE CALCULATION
 * (owner decision 225). Taken from a walk database built from nothing on `main` = 0657fb7c: fifty-five
 * issued policies of three offices, thirty-three with a ledger entry, nine with a reducing endorsement.
 *
 * ⛔ THIS FILE IS NOT UPDATED WHEN THE RULE CHANGES. It says what the old rule gave; what the new rule
 * gives for the same policies, and why each figure that differs does, is `commission-figures-now.spec.ts`.
 */
export interface FrozenPolicy {
  key: string;
  office: string;
  insurer: string;
  line: string;
  status: string;
  issuedPremium: string;
  inceptionDate: string | null;
  concludedOn: string | null;
  createdOn: string;
  windows:
    | {
        ratePercent: string;
        vatRatePercent: string;
        effectiveFrom: string;
        effectiveTo: string | null;
      }[]
    | null;
  quotationRate: string | null;
  reductions: { returnPremium: string; reversed: string }[] | null;
  ledger: {
    amount: string;
    tax: string;
    reversed: string | null;
    status: string;
  } | null;
  invoiceCommission: string | null;
  instalments: { premium: string; collectedOn: string | null }[] | null;
}

export const frozen = (
  JSON.parse(
    readFileSync(
      join(__dirname, 'fixtures/demo-commission-before-module-9.json'),
      'utf8',
    ),
  ) as { policies: FrozenPolicy[] }
).policies;

const at = (day: string) => new Date(`${day.slice(0, 10)}T00:00:00.000Z`);

describe('the commission of the demo data before module 9', () => {
  it('holds fifty-five policies, thirty-three of them with a commission of 62,342.940 and its tax', () => {
    const withEntry = frozen.flatMap((p) => (p.ledger ? [p.ledger] : []));
    expect(frozen).toHaveLength(55);
    expect(withEntry).toHaveLength(33);
    expect(formatMoney(sumMoney(withEntry.map((l) => l.amount)))).toBe(
      '62342.940',
    );
    expect(formatMoney(sumMoney(withEntry.map((l) => l.tax)))).toBe('9974.870');
    expect(formatMoney(sumMoney(withEntry.map((l) => l.reversed ?? '0')))).toBe(
      '62.064',
    );
  });

  it('was the rate in force on the day the cover began, on the premium alone', () => {
    for (const p of frozen) {
      if (!p.ledger) continue;
      const governed = resolveGovernedRate(
        (p.windows ?? []).map((w, i) => ({
          id: String(i),
          ratePercent: new Prisma.Decimal(w.ratePercent),
          vatRatePercent: new Prisma.Decimal(w.vatRatePercent),
          effectiveFrom: at(w.effectiveFrom),
          effectiveTo: w.effectiveTo ? at(w.effectiveTo) : null,
        })),
        at(p.inceptionDate ?? p.createdOn),
      );
      const amount = computeCommissionAmount(
        p.issuedPremium,
        governed!.ratePercent,
      );
      expect([p.key, formatMoney(amount)]).toEqual([p.key, p.ledger.amount]);
      expect([
        p.key,
        formatMoney(computeCommissionVat(amount, governed!.vatRatePercent)),
      ]).toEqual([p.key, p.ledger.tax]);
    }
  });

  it('took a reduction back at the rate of the QUOTATION, not at the rate it was earned at', () => {
    const reduced = frozen.filter((p) => p.reductions);
    expect(reduced).toHaveLength(9);
    for (const p of reduced) {
      for (const r of p.reductions ?? []) {
        expect([
          p.key,
          formatMoney(
            commissionReversalAmount(
              quantizeMoney(r.returnPremium),
              new Prisma.Decimal(p.quotationRate!),
            ),
          ),
        ]).toEqual([p.key, r.reversed]);
        expect(p.windows?.[0].ratePercent).not.toBe(p.quotationRate);
      }
    }
  });
});
