import { expect, test } from '@playwright/test';
import { expectNone } from './support/anchored';
import { MEANS } from './support/payment-means';
import {
  carriedByOffice,
  payment,
  serve,
  unpaid,
  unpaidPage,
} from './support/money-fixtures';

/** THE CLOSING STAGE, ITEM 10 (owner decision 252/8) — the screen of a premium the office carried and pays itself. */
const PATH = '/unpaid-premiums?state=carried';
const screen = (...payments: Parameters<typeof payment>) => ({
  '/unpaid-premiums': unpaidPage([
    unpaid({ carried: carriedByOffice(payments.map((p) => payment(p))) }),
  ]),
  '/money-settings/payment-means': MEANS,
});

test('the tab stands inside the window at 1440 and at 390, with a long name and three papers', async ({
  page,
}) => {
  const paid = {
    voucherId: 'v-9',
    voucherNumber: '2026/91',
    amount: '1180.000',
    paidOn: '2026-12-22',
    reference: 'OWN-1',
    cancelledOn: '2026-12-23',
  };
  const answered = {
    decision: 'APPROVED',
    decidedByName: 'سامر العبادي',
    decidedAt: '2026-12-22T08:00:00.000Z',
  } as const;
  await serve(page, {
    '/unpaid-premiums': unpaidPage([
      unpaid({
        carried: carriedByOffice([
          payment({ id: 'cp-3' }),
          payment({ id: 'cp-2', ...answered, paid }),
          payment({
            ...answered,
            decision: 'REFUSED',
            decisionReason: 'العميل سيدفع غداً',
          }),
        ]),
      }),
    ]),
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PATH);
    await expect(page.locator('[data-carried-paid="2026/91"]')).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
      `${width}`,
    ).toBeLessThanOrEqual(0);
  }
});

test('asking needs a reason, and goes with it alone', async ({ page }) => {
  const sent = await serve(page, screen());
  await page.goto(PATH);
  await page.locator('[data-carried-ask="n-1"]').click();
  const reason = page.getByTestId('carried-ask-reason');
  await page.getByTestId('carried-ask-submit').click();
  await expect(reason).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toHaveLength(0);
  await reason.fill('تطلبه الشركة هذا الأسبوع');
  await page.getByTestId('carried-ask-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/unpaid-premiums/n-1/insurer-payments',
    body: { reason: 'تطلبه الشركة هذا الأسبوع' },
  });
});

test('who asked does not approve his own request', async ({ page }) => {
  await serve(page, screen({ requestedByUserId: 'user-1' }));
  await page.goto(PATH);
  await page.locator('[data-carried-approve="cp-1"]').click();
  const note = page.getByTestId('closure-second-person');
  await expect(note).toBeVisible();
  await expectNone(page.getByTestId('closure-decide-submit'), note);
});

test('who holds only the approval answers, and has no button to ask or to pay', async ({
  page,
}) => {
  const sent = await serve(page, screen({}), ['carried-premium.pay.approve']);
  await page.goto(PATH);
  const approve = page.locator('[data-carried-approve="cp-1"]');
  await expect(approve).toBeVisible();
  await expectNone(
    page.locator('[data-carried-ask], [data-carried-pay], [data-closure-ask]'),
    approve,
  );
  await approve.click();
  await page.getByTestId('closure-decide-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/unpaid-premiums/insurer-payments/cp-1/decision',
    body: { decision: 'APPROVED' },
  });
});

test('an approved one is paid with its day, its means and its reference', async ({
  page,
}) => {
  const sent = await serve(
    page,
    screen({
      decision: 'APPROVED',
      decidedByName: 'سامر العبادي',
      decidedAt: '2026-12-22T08:00:00.000Z',
    }),
  );
  await page.goto(PATH);
  await page.locator('[data-carried-pay="cp-1"]').click();
  await page.getByTestId('carried-pay-submit').click();
  const reference = page.getByTestId('carried-means-reference');
  await expect(reference).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toHaveLength(0);
  await reference.fill('OWN-77');
  await page.getByTestId('carried-pay-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/unpaid-premiums/insurer-payments/cp-1/payment',
    body: { means: 'bank_transfer', reference: 'OWN-77' },
  });
});
