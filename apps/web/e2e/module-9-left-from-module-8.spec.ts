import { expect, test } from '@playwright/test';
import type { ClaimMoneyPart } from '../lib/finance/money-api';
import { MEANS } from './support/payment-means';
import {
  cheque,
  cheques,
  claimRow,
  paged,
  serve,
  unpaid,
  unpaidPage,
  voucher,
} from './support/money-fixtures';

/** MODULE 9 — what was left of module 8 (owner decision 244): money in parts, and a cheque that comes back. */
const part = (over: Partial<ClaimMoneyPart>): ClaimMoneyPart => ({
  id: 'part-1',
  throughOffice: true,
  amount: '300.000',
  paidDirectOn: null,
  receivedOn: '2026-12-20',
  receivedVoucherId: 'v-1',
  receivedVoucherNumber: '2026/12',
  handOverDueOn: '2026-12-23',
  extendedByOfficeHoliday: false,
  daysLeft: 1,
  handedOverOn: null,
  handedOverLate: false,
  handedOverVoucherId: null,
  handedOverVoucherNumber: null,
  means: null,
  reference: null,
  hasProof: false,
  ...over,
});

test('claim money in parts: each has its own day and its own hand-over, and what is left stays in sight', async ({
  page,
}) => {
  const row = claimRow({
    movedAmount: '500.000',
    leftAmount: '200.000',
    parts: [
      part({
        handedOverOn: '2026-12-22',
        handedOverVoucherId: 'v-2',
        handedOverVoucherNumber: '2026/13',
        means: 'bank_transfer',
        hasProof: true,
        daysLeft: null,
      }),
      part({
        id: 'part-2',
        amount: '200.000',
        receivedOn: '2026-12-27',
        handOverDueOn: '2026-12-30',
      }),
    ],
  });
  const sent = await serve(page, {
    '/claim-money': paged([row], { counts: { expected: 1, held: 1, done: 0 } }),
    '/money-settings/payment-means': MEANS,
  });
  await page.goto('/refunds?tab=claims&state=held');
  const card = page.locator('[data-claim-money="cm-1"]');
  await expect(card.locator('[data-fact="claim-left"]')).toContainText('200');
  await expect(card.locator('[data-claim-part]')).toHaveCount(2);
  // The first part is handed over; the button is the second's alone.
  await expect(card.locator('[data-claim-money-hand-over]')).toHaveCount(1);
  await expect(
    card
      .locator('[data-claim-part="part-2"]')
      .locator('[data-claim-money-hand-over]'),
  ).toBeVisible();

  await card.locator('[data-claim-money-receive="cm-1"]').click();
  await expect(page.locator('[name="amount"]')).toHaveValue('200.000');
  expect(sent).toHaveLength(0);
});

test('money above the decision is shown, and nothing more is asked for', async ({
  page,
}) => {
  await serve(page, {
    '/claim-money': paged(
      [
        claimRow({
          movedAmount: '750.000',
          leftAmount: '0.000',
          overAmount: '50.000',
          parts: [part({ amount: '750.000' })],
        }),
      ],
      { counts: { expected: 0, held: 1, done: 0 } },
    ),
  });
  await page.goto('/refunds?tab=claims&state=held');
  await expect(page.locator('[data-fact="claim-over"]')).toContainText('50');
  await expect(page.locator('[data-claim-money-receive]')).toHaveCount(0);
});

test('part of an instalment paid straight to the insurer: the box holds what is left, and the amount goes with it', async ({
  page,
}) => {
  const row = unpaid({
    amount: '1180.000',
    left: '780.000',
    directPayments: [
      {
        id: 'd-1',
        amount: '400.000',
        paidOn: '2026-12-19',
        reference: 'INS-1',
        paperId: null,
        recordedByName: 'سامر العبادي',
      },
    ],
    chequesWaiting: [
      {
        id: 'c-1',
        chequeNumber: '700101',
        dueDate: '2027-01-10',
        amount: '80.000',
      },
    ],
  });
  const sent = await serve(page, { '/unpaid-premiums': unpaidPage([row]) });
  await page.goto('/unpaid-premiums');
  await expect(page.locator('[data-paid-direct="400.000"]')).toBeVisible();
  await page.locator('[data-direct-payment="n-1"]').click();
  const amount = page.getByTestId('direct-payment-amount');
  await expect(amount).toHaveValue('700.000');
  await amount.fill('');
  await page.getByTestId('direct-payment-submit').click();
  await expect(amount).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toHaveLength(0);
  await amount.fill('250.000');
  await page.getByTestId('direct-payment-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/unpaid-premiums/n-1/direct-payment',
    body: { amount: '250.000' },
  });
});

test('a cheque the office wrote comes back: its form says what is owed again, and the paper says the day', async ({
  page,
}) => {
  const written = cheque({
    id: 'c-9',
    direction: 'OUTGOING',
    chequeNumber: '900300',
    status: 'CASHED',
    voucherId: 'v-9',
    voucherNumber: '2026/9',
    nextSteps: ['RETURNED'],
  });
  const sent = await serve(page, {
    '/cheques': cheques([written]),
    '/trust-account/vouchers': paged(
      [voucher({ id: 'v-9', book: 'PAYMENT', returnedOn: '2026-12-28' })],
      { books: [] },
    ),
  });
  await page.goto('/cheques');
  await page.locator('[data-cheque-step="RETURNED"]').click();
  const panel = page.getByTestId('cheque-step-panel');
  await expect(panel).toContainText('التوريد أو المرتجع أو مال المطالبة');
  await panel.getByTestId('cheque-return-reason').fill('لا رصيد');
  await panel.getByTestId('cheque-step-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    body: { to: 'RETURNED', reason: 'لا رصيد' },
  });
});

const DECLARATION = {
  name: 'unpaid-premium',
  windowTitle: 'عنوان النافذة كما كتبه المستشار',
  articleText: 'نص المادة كما أتى من الخادم',
  reasonHint: 'لماذا يُقيَّد القسط على المكتب؟',
  acknowledgementText: 'أقرّ بأنني اطلعت على النص',
  releaseLine: 'سطر المطوّر',
  responsibilitySentence: 'جملة المسؤولية',
};
test('a premium is set against the commission only where a policy stands behind it', async ({
  page,
}) => {
  const sent = await serve(page, {
    '/unpaid-premiums': unpaidPage([
      unpaid({}),
      unpaid({
        instalmentId: 'n-old',
        isOpeningBalance: true,
        policyNumber: null,
      }),
    ]),
    '/money-settings/declarations/unpaid-premium': DECLARATION,
  });
  await page.goto('/unpaid-premiums');
  await page.locator('[data-carry="n-old"]').click();
  const panel = page.getByTestId('unpaid-act-panel');
  const way = panel.getByTestId('carry-way');
  await expect(way.locator('option[value="OFFICE_DEBT"]')).toBeAttached();
  await expect(
    way.locator('option[value="SET_AGAINST_COMMISSION"]'),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator('[data-carry="n-1"]').click();
  await way.selectOption('SET_AGAINST_COMMISSION');
  await panel
    .getByTestId('money-declaration-reason')
    .fill('اتفقنا مع الشركة على خصم القسط من العمولة');
  await panel.getByTestId('money-declaration-acknowledged').check();
  await panel.getByTestId('carry-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/unpaid-premiums/n-1/carrying',
    body: { way: 'SET_AGAINST_COMMISSION' },
  });
});
