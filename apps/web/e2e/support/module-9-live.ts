import { expect, type Locator, type Page } from '@playwright/test';
import { day } from './claims-live';
import {
  aContract,
  aPolicyToIssue,
  putInForce,
  read,
  send,
  shoot as shootInto,
  type LiveCompany,
  type LiveMarket,
  type PlacedPolicy,
} from './module-7-live';
import { fils, invoiceOf, open } from './module-8-live';

/**
 * MODULE 9 — what the live acts of the commission share. The acts bring their own insurance companies, so
 * each figure they read is theirs alone and no demo figure moves. ⛔ Nothing intercepts a request.
 */

export const PROPERTY = 'Property All Risks';
export const GROUP_LIFE = 'Group Life';

export const shoot = (page: Page, name: string) => shootInto(page, name, '09');

export interface LiveInsurer {
  id: string;
  nameAr: string;
}

export async function anInsurer(
  nameEn: string,
  nameAr: string,
): Promise<LiveInsurer> {
  const lines = await read<{ id: string; nameEn: string }[]>(
    'officeAdmin',
    '/insurance-lines',
  );
  const made = await send<{ id: string }>('officeAdmin', '/insurers', {
    legalName: nameEn,
    legalNameAr: nameAr,
    structure: 'CONVENTIONAL',
    companyPhone: '+962 6 400 0009',
    companyEmail: `m9-${String(Date.now()).slice(-9)}@example.test`,
    lineIds: lines
      .filter((l) => [PROPERTY, GROUP_LIFE].includes(l.nameEn))
      .map((l) => l.id),
  });
  return { id: made.id, nameAr };
}

/** A policy of one company in force: concluded on a day of its own, which is the day its rate is read. */
export async function aPolicyOf(
  customer: LiveCompany,
  insurer: LiveInsurer,
  site: string,
  concludedOn: string,
  market: LiveMarket = {},
): Promise<PlacedPolicy> {
  const dates = { inceptionDate: concludedOn, expiryDate: day(200) };
  const placed = await aPolicyToIssue(customer, site, '1000.000', dates, {
    insurerId: insurer.id,
    ...market,
  });
  expect(placed.insurerId, 'the company of the act').toBe(insurer.id);
  await send(
    'placement',
    `/policies/${placed.policyId}/issuance`,
    aContract({ ...dates, content: { concludedOn } }),
  );
  await putInForce(placed.policyId);
  return placed;
}

export const invoiced = (policyId: string, amounts?: string[]) =>
  send<{ id: string }>('finance', '/invoices', {
    policyId,
    taxAmount: '160.000',
    feesAmount: '20.000',
    ...(amounts
      ? {
          instalments: amounts.map((amount, i) => ({
            amount,
            dueDate: day(i * 30),
          })),
        }
      : { dueDate: day(0) }),
  });

/** The customer pays one instalment of an invoice, on a day. */
export async function paid(
  invoiceId: string,
  part: number,
  on: string,
): Promise<void> {
  const instalment = (await invoiceOf(invoiceId)).instalments[part - 1];
  await send('finance', `/invoices/${invoiceId}/receipt`, {
    instalmentId: instalment.id,
    amount: instalment.outstandingAmount,
    method: 'bank_transfer',
    reference: `M9-IN-${invoiceId.slice(0, 8)}-${part}`,
    receivedAt: on,
  });
}

export interface LiveMovement {
  id: string;
  kind: string;
  netAmount: string;
  taxAmount: string;
  number: { series: string; year: number; sequence: number };
  original: { sequence: number } | null;
  policy: { id: string };
  settlement: { id: string } | null;
  due: { dueOn: string | null };
}
export const movementsOf = async (
  insurerId: string,
  series: 'GENERAL' | 'LIFE' = 'GENERAL',
): Promise<LiveMovement[]> =>
  (
    await read<{ items: LiveMovement[] }>(
      'finance',
      `/commission/movements?series=${series}&insurerId=${insurerId}&pageSize=200`,
    )
  ).items;

export const total = (amounts: string[]): string =>
  (amounts.reduce((sum, a) => sum + fils(a), 0) / 1000).toFixed(3);

export interface LiveSettlement {
  id: string;
  expected: string;
  difference: string;
  state: string;
  netAmount: string;
  taxAmount: string;
  setOffAmount: string;
  taxInvoice: { number: string } | null;
  creditNoteOwed: { total: string } | null;
}
export const settlementOf = (id: string) =>
  read<LiveSettlement>('finance', `/commission/settlements/${id}`);

/** Prepares the settlement of one company from its own form, and answers its id. */
export async function prepareSettlement(
  page: Page,
  insurer: LiveInsurer,
  picture?: string,
): Promise<string> {
  await open(page, '/commission?tab=settlements');
  await page.getByTestId('commission-settlement-new').click();
  const panel = page.getByTestId('commission-settlement-panel');
  await panel
    .locator('[data-entity-search-term="insurer"]')
    .fill(insurer.nameAr);
  await page.locator(`[data-entity-search-option="${insurer.id}"]`).click();
  await panel.getByTestId('commission-draft-show').click();
  await expect(panel.locator('[data-commission-draft]')).toBeVisible();
  if (picture) await shoot(page, picture);
  await panel.getByTestId('commission-draft-make').click();
  await page.waitForURL(/\/commission\/settlements\/[0-9a-f-]{36}/);
  return page.url().split('/').at(-1)!;
}

/** A sum of money as a screen writes it, whatever the space or the mark beside it. */
export const holdsAmount = (at: Locator, amount: string) =>
  expect(at).toContainText(
    new RegExp(
      amount.replace(/\B(?=(\d{3})+(?!\d))/g, ',?').replace('.', '\\.'),
    ),
  );
