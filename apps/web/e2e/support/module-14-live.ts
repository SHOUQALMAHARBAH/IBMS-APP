import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { LiveActor } from './live';
import { open } from './module-8-live';
import { read, send, shoot as shootInto } from './module-7-live';

/**
 * MODULE 14 — what the live acts of the ledger share. The office's accounts come from the example file, by
 * the import screen; where each movement goes is this map, which is an example and nobody's advice.
 * ⛔ Nothing intercepts a request.
 */
const WALKTHROUGH = path.resolve(__dirname, '../../../../docs/walkthrough');
export const EXAMPLE_CHART = path.join(
  WALKTHROUGH,
  'chart-of-accounts-example.xlsx',
);
export const CHART_WITH_MISTAKES = path.join(
  WALKTHROUGH,
  'chart-of-accounts-with-mistakes.xlsx',
);
/** Owner decision 252/9 — the balances the example office begins with, and the same file with three mistakes. */
export const EXAMPLE_OPENING = path.join(
  WALKTHROUGH,
  'opening-balances-example.xlsx',
);
export const OPENING_WITH_MISTAKES = path.join(
  WALKTHROUGH,
  'opening-balances-with-mistakes.xlsx',
);

export const shoot = (page: Page, name: string) => shootInto(page, name, '14');

/** The account debited and the one credited, by the numbers of the example file. */
export const EXAMPLE_RULES: Record<string, readonly [string, string]> = {
  'INVOICE_ISSUED.PREMIUM': ['1300', '2100'],
  'INVOICE_ISSUED.TAX': ['1300', '2100'],
  'INVOICE_ISSUED.FEES': ['1300', '2100'],
  'OPENING_BALANCE.OWED_TO_INSURER': ['1300', '2100'],
  'OPENING_BALANCE.OWED_TO_OFFICE': ['1350', '3100'],
  'PREMIUM_RECEIVED.TO_TRUST': ['1100', '1300'],
  'PREMIUM_RECEIVED.TO_OFFICE': ['1200', '1300'],
  'PREMIUM_PAID_DIRECT.AMOUNT': ['2100', '1300'],
  'PREMIUM_SENT.FROM_TRUST': ['2100', '1100'],
  'PREMIUM_SENT.FROM_OFFICE': ['2100', '1200'],
  'PREMIUM_CARRIED_AS_DEBT.AMOUNT': ['1350', '1300'],
  'PREMIUM_SET_OFF.OF_DEBT': ['2100', '1400'],
  'PREMIUM_SET_OFF.OF_INCOME': ['2100', '4100'],
  'PREMIUM_SET_OFF.OF_TAX': ['2100', '2400'],
  'PREMIUM_TAKEN_TO_OFFICE.AMOUNT': ['1200', '1100'],
  'DEBT_CLOSED_UNCOLLECTED.AMOUNT': ['2100', '1300'],
  'DEBT_CLOSED_UNCOLLECTED.OF_OFFICE_DEBT': ['5300', '1350'],
  'DEBT_CLOSED_UNCOLLECTED.OF_SET_OFF': ['5300', '1300'],
  'REFUND_OWED.AMOUNT': ['1500', '2200'],
  'REFUND_CREDITED.AMOUNT': ['1100', '1500'],
  'REFUND_PAID.AMOUNT': ['2200', '1100'],
  'CLAIM_MONEY_RECEIVED.AMOUNT': ['1100', '2300'],
  'CLAIM_MONEY_HANDED_OVER.AMOUNT': ['2300', '1100'],
  'INSURER_SURPLUS_RECEIVED.AMOUNT': ['1100', '2500'],
  'INSURER_SURPLUS_SENT.AMOUNT': ['2500', '1100'],
  'OTHER_PURPOSE_IN.AMOUNT': ['1100', '2500'],
  'OTHER_PURPOSE_OUT.AMOUNT': ['2500', '1100'],
  'INSURER_DIFFERENCE_CLOSED.AMOUNT': ['5300', '1500'],
  'BANK_DIFFERENCE_CLOSED.AMOUNT': ['1100', '5300'],
  'COMMISSION_EARNED.NET': ['1400', '4100'],
  'COMMISSION_EARNED.TAX': ['1400', '2400'],
  'COMMISSION_RECEIVED.OF_DEBT': ['1200', '1400'],
  'COMMISSION_RECEIVED.OF_INCOME': ['1200', '4100'],
  'COMMISSION_RECEIVED.OF_TAX': ['1200', '2400'],
  'COMMISSION_BEFORE_LEDGER.NET': ['1200', '4100'],
  'COMMISSION_BEFORE_LEDGER.TAX': ['1200', '2400'],
  'COMMISSION_DIFFERENCE_CLOSED.OF_DEBT': ['5300', '1400'],
  'CUSTOMER_FEE.AMOUNT': ['1350', '4200'],
  // Module 13 part 2: what a partner broker is owed of a commission, is paid, and gives back.
  'PARTNER_SHARE_OWED.AMOUNT': ['5500', '2600'],
  'PARTNER_SHARE_PAID.AMOUNT': ['2600', '1200'],
  'PARTNER_SHARE_GIVEN_BACK.AMOUNT': ['1200', '2600'],
  // Owner decision 252/3: what another currency came to above or below what it settled.
  'EXCHANGE_DIFFERENCE.GAIN': ['1100', '5300'],
  'EXCHANGE_DIFFERENCE.LOSS': ['5300', '1100'],
};

export interface LiveAccount {
  id: string;
  code: string;
  nameAr: string;
  inUse: boolean;
  retiredOn: string | null;
}
export const accountsNow = async (
  actor: LiveActor = 'finance',
): Promise<LiveAccount[]> =>
  (await read<{ items: LiveAccount[] }>(actor, '/ledger/accounts')).items;
export async function accountOf(code: string): Promise<LiveAccount> {
  const found = (await accountsNow()).find((a) => a.code === code);
  expect(found, `account ${code}`).toBeDefined();
  return found!;
}

export interface LiveWaiting {
  total: number;
  counts: Record<'NO_RULE' | 'NO_RATE' | 'NO_YEAR' | 'ORIGINAL_WAITS', number>;
  items: { id: string; eventKind: string; reason: string; missing: string[] }[];
}
export const waitingNow = () =>
  read<LiveWaiting>('finance', '/ledger/waiting?pageSize=100');

/** Every rule the act did not set on the screen, from the map above. */
export async function setTheOtherRules(): Promise<void> {
  const ids = new Map((await accountsNow()).map((a) => [a.code, a.id]));
  const { items } = await read<{
    items: {
      eventKind: string;
      parts: { part: string; rule: object | null }[];
    }[];
  }>('finance', '/ledger/rules');
  for (const kind of items) {
    for (const part of kind.parts) {
      if (part.rule !== null) continue;
      const key = `${kind.eventKind}.${part.part}`;
      const sides = EXAMPLE_RULES[key];
      expect(sides, `the example has no accounts for ${key}`).toBeDefined();
      await send(
        'finance',
        `/ledger/rules/${kind.eventKind}/${part.part}`,
        {
          debitAccountId: ids.get(sides[0]),
          creditAccountId: ids.get(sides[1]),
        },
        'put',
      );
    }
  }
}

export interface TrialRow {
  account: { id: string; code: string; gathers: boolean };
  closingDebit: string;
  closingCredit: string;
}
export const trialNow = (query = '') =>
  read<{
    balances: boolean;
    waiting: number;
    rows: TrialRow[];
    totals: Omit<TrialRow, 'account'>;
  }>('finance', `/ledger/reports/trial-balance?${query}`);
/** What an account holds, in fils: above zero on the debit side. */
export async function heldOn(code: string): Promise<number> {
  const row = (await trialNow()).rows.find((r) => r.account.code === code);
  return row === undefined
    ? 0
    : Math.round((Number(row.closingDebit) - Number(row.closingCredit)) * 1000);
}

/** Presses a file button and answers the name of the file that came down whole. */
export async function comesDown(page: Page, testId: string): Promise<string> {
  const download = page.waitForEvent('download');
  await page.getByTestId(testId).click();
  const file = await download;
  expect(await file.failure(), testId).toBeNull();
  return file.suggestedFilename();
}

export async function openTab(page: Page, address: string): Promise<void> {
  await open(page, address);
  await expect(page.locator('[role="tab"]').first()).toBeVisible();
}
