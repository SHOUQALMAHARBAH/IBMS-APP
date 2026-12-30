import type { Page } from '@playwright/test';

const one = (means: string, over: object = {}) => ({
  means,
  on: true,
  outgoing: true,
  reference: false,
  party: false,
  cheque: false,
  ...over,
});

/** Module 8 — what `GET /money-settings/payment-means` answers: each means and what it asks for. */
export const MEANS = [
  one('bank_transfer', { reference: true }),
  one('cash'),
  one('cheque', { cheque: true }),
  one('card', { reference: true, outgoing: false }),
  one('wallet', { on: false, outgoing: false, reference: true, party: true }),
];

/** A form that receives or sends money asks for the office's means first, and shows none without them. */
export async function mockPaymentMeans(page: Page): Promise<void> {
  await page.route(
    'http://localhost:4000/money-settings/payment-means',
    (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: MEANS })
        : route.fallback(),
  );
}
