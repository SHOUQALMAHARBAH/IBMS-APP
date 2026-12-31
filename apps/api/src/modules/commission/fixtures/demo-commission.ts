import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The demo's policies as they stood on `main` = 0657fb7c, before module 9 touched the calculation. */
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
      join(__dirname, 'demo-commission-before-module-9.json'),
      'utf8',
    ),
  ) as { policies: FrozenPolicy[] }
).policies;
