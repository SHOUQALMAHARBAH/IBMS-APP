import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mockSignedIn } from './support/signed-in';
import { difference, paged } from './support/money-fixtures';

/**
 * MODULE 17 (owner decision 247/2) — the transfer an office made to an insurer, on its two screens and in the
 * office's list of differences. The figures and the isolation are proved in `module-17-transfer-to-insurer`.
 */
const API = 'http://localhost:4000';
const LONG =
  'شركة مجموعة الشمال الدولية للوساطة في أعمال التأمين وإعادة التأمين والاستشارات المحدودة المسؤولية';
const RECEIVE = 'gate.receivable.record';

const line = (n: number, over: object = {}) => ({
  id: `l-${n}`,
  policyNumber: `POL-2026-${n}`,
  insuranceLineNameAr: 'تأمين المركبات الشامل',
  insuranceLineNameEn: 'Motor comprehensive',
  instalmentNumber: 1,
  instalmentCount: 3,
  ofEndorsement: false,
  endorsementNumber: null,
  premium: '500.000',
  taxes: '80.000',
  fees: '10.000',
  total: '590.000',
  ...over,
});
const transfer = (over: object = {}) => ({
  id: 't-1',
  state: 'SENT',
  reference: 'TRF-2026-118',
  transferredOn: '2026-12-29',
  premium: '1000.000',
  taxes: '160.000',
  fees: '20.000',
  total: '1180.000',
  lines: [
    line(1, { ofEndorsement: true, endorsementNumber: 'E-4471' }),
    line(2, { policyNumber: null }),
  ],
  answers: [],
  returnedOn: null,
  paperCancelled: false,
  officeNameAr: LONG,
  officeNameEn: null,
  insurerName: 'Jordan Insurance',
  insurerNameAr: 'شركة التأمين الأردنية',
  voucherSeries: 'GENERAL',
  voucherNumber: '2026/7',
  ...over,
});
const ARRIVED = {
  id: 'a-1',
  kind: 'ARRIVED',
  arrivedOn: '2026-12-30',
  arrivedAmount: null,
  note: null,
  answeredAt: '2026-12-30T08:00:00.000Z',
  answeredByName: 'ليلى حداد',
};
const DIFFERS = {
  ...ARRIVED,
  id: 'a-2',
  kind: 'DIFFERS',
  arrivedOn: null,
  arrivedAmount: '590.000',
  note: 'الوثيقة الثانية ليست لشركتنا',
};
const listed = (items: { state: string }[]) => ({
  ...paged(items),
  counts: {
    SENT: items.filter((i) => i.state === 'SENT').length,
    DIFFERS: items.filter((i) => i.state === 'DIFFERS').length,
    CONFIRMED: items.filter((i) => i.state === 'CONFIRMED').length,
    RETURNED: items.filter((i) => i.state === 'RETURNED').length,
  },
});

async function open(
  page: Page,
  side: 'company' | 'office',
  answer: () => object | 'fail',
) {
  await mockSignedIn(page, [
    side === 'company' ? RECEIVE : 'remittance.record',
  ]);
  if (side === 'company') {
    // The same reader, at an insurance company.
    await page.route('**/auth/me', async (route) => {
      await route.fulfill({
        json: {
          id: 'user-1',
          email: 'cashier@insurer.test',
          fullName: 'ليلى حداد',
          languagePreference: 'AR',
          mfaEnabled: false,
          mfaPolicySatisfied: true,
          accessValidUntil: null,
          idleTimeoutMinutes: 15,
          hardLogoutAfterIdleMinutes: 30,
          stepUpFresh: true,
          organizationType: 'INSURANCE_COMPANY',
          roles: ['EMPLOYEE'],
          permissions: ['gate.request.read', RECEIVE],
        },
      });
    });
    await page.route(`${API}/company-gate/requests**`, (route) =>
      route.fulfill({ json: [] }),
    );
  } else {
    await page.route(`${API}/insurer-transfers/**`, (route) =>
      route.fulfill({ json: [] }),
    );
  }
  const sent: Record<string, unknown>[] = [];
  const root = side === 'company' ? 'company-gate' : 'rfq-gate';
  await page.route(`${API}/${root}/transfers**`, (route) => {
    const body = answer();
    return body === 'fail'
      ? route.fulfill({ status: 500, json: { message: 'boom' } })
      : route.fulfill({ json: body });
  });
  await page.route(`${API}/${root}/transfers/*/answer`, (route) => {
    sent.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({ status: 201, json: answer() });
  });
  await page.goto(
    side === 'company'
      ? '/company-gate?pane=transfers'
      : '/insurer-transfers?tab=sent',
  );
  return sent;
}
const staysInside = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(0);

test('the company reads what the transfer covers, and confirms it with its day', async ({
  page,
}) => {
  let now = transfer();
  const sent = await open(page, 'company', () => listed([now]));
  let booksRead = 0;
  await page.route(`${API}/company-gate/policies`, (route) => {
    booksRead += 1;
    return route.fulfill({ json: [] });
  });
  const card = page.locator('[data-gate-transfer="t-1"]');
  await expect(card).toContainText(LONG);
  await expect(card).toContainText('TRF-2026-118');
  await expect(card.locator('[data-transfer-total]')).toContainText('1,180');
  await expect(card.locator('[data-transfer-line="l-1"]')).toContainText(
    '1 من 3',
  );
  // Of a change, by the company's own number for it: «1 of 3» is the policy's own too.
  await expect(
    card.locator('[data-transfer-line="l-1"] [data-of-endorsement]'),
  ).toContainText('E-4471');
  await expect(
    card.locator('[data-transfer-line="l-2"] [data-of-endorsement]'),
  ).toHaveCount(0);
  // An amount older than the system has no policy number, and says so.
  await expect(card.locator('[data-transfer-line="l-2"]')).toContainText(
    'مبلغ أقدم من هذا النظام',
  );
  // The office's paper number is the office's.
  await expect(card).not.toContainText('2026/7');

  await card.locator('[data-confirm-transfer="t-1"]').click();
  const panel = page.getByTestId('transfer-answer-panel');
  await panel.getByTestId('transfer-answer-submit').click();
  await expect(panel.getByLabel('يوم وصوله')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toHaveLength(0);
  await panel.getByLabel('يوم وصوله').fill('2026-12-30');
  now = transfer({ state: 'CONFIRMED', answers: [ARRIVED] });
  await panel.getByTestId('transfer-answer-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toEqual({ answer: 'ARRIVED', arrivedOn: '2026-12-30' });
  await expect(panel).toBeHidden();
  await expect(card.locator('[data-transfer-answer="ARRIVED"]')).toContainText(
    'أكّدت الشركة وصوله',
  );
  await expect(page.getByTestId('money-act-done')).toContainText(
    'سُجّل وصول التحويل.',
  );
  // It wrote the company's receipts, so its policies are read again.
  expect(booksRead).toBeGreaterThan(0);
});

test('or it writes what differs; a refusal of the server stands in the open panel with what was typed', async ({
  page,
}) => {
  const sent = await open(page, 'company', () =>
    listed([transfer({ state: 'CONFIRMED', answers: [ARRIVED] })]),
  );
  await page.locator('[data-transfer-differs="t-1"]').click();
  const panel = page.getByTestId('transfer-answer-panel');
  await expect(panel).toContainText('يُسحب ما سُجّل مستلَماً منه');
  await panel.getByLabel('المبلغ الذي وصل').fill('590');
  await panel.getByTestId('transfer-note').fill('قصير');
  await panel.getByTestId('transfer-answer-submit').click();
  await expect(panel.getByTestId('transfer-note')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toHaveLength(0);

  await page.route(`${API}/company-gate/transfers/*/answer`, (route) =>
    route.fulfill({
      status: 409,
      json: {
        statusCode: 409,
        code: 'GATE_TRANSFER_ANSWER_ALREADY_STANDS',
        message: 'x',
      },
    }),
  );
  await panel.getByTestId('transfer-note').fill(DIFFERS.note);
  await panel.getByTestId('transfer-answer-submit').click();
  await expect(panel).toContainText(
    'هذا هو جواب شركتك المسجّل على هذا التحويل. لم يتغيّر شيء.',
  );
  await expect(panel.getByTestId('transfer-note')).toHaveValue(DIFFERS.note);
});

test('the office reads what it sent and what the company said', async ({
  page,
}) => {
  await open(page, 'office', () =>
    listed([transfer({ state: 'DIFFERS', answers: [DIFFERS, ARRIVED] })]),
  );
  const card = page.locator('[data-gate-transfer="t-1"]');
  await expect(card).toContainText('شركة التأمين الأردنية');
  await expect(card).toContainText('2026/7');
  await expect(card.locator('[data-transfer-answer="DIFFERS"]')).toContainText(
    DIFFERS.note,
  );
  // The office answers nothing in the company's place.
  await expect(card.getByRole('button')).toHaveCount(0);
  await page.locator('[data-tab="waiting"]').click();
  await expect(card).toHaveCount(0);
});

for (const width of [1440, 390]) {
  test(`a transfer whose cheque came back says its day and asks nothing, at ${width} @a11y`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page, 'company', () =>
      listed([
        transfer({
          state: 'RETURNED',
          returnedOn: '2026-12-29',
          answers: [ARRIVED],
        }),
      ]),
    );
    const card = page.locator('[data-gate-transfer="t-1"]');
    await expect(card).toContainText('رجع شيكه');
    await expect(card).toContainText('المبلغ ما زال مستحقاً لشركة التأمين');
    await expect(page.locator('[data-confirm-transfer]')).toHaveCount(0);
    await expect(page.locator('[data-transfer-differs]')).toHaveCount(0);
    await staysInside(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  });
}

test('a transfer the office cancelled says so, and never that a cheque came back (module 14)', async ({
  page,
}) => {
  await open(page, 'company', () =>
    listed([
      transfer({
        state: 'RETURNED',
        returnedOn: '2026-12-29',
        paperCancelled: true,
        answers: [ARRIVED],
      }),
    ]),
  );
  const card = page.locator('[data-gate-transfer="t-1"]');
  await expect(card).toContainText('ألغى المكتب هذا التحويل');
  await expect(card).toContainText('المبلغ ما زال مستحقاً لشركة التأمين');
  await expect(card).not.toContainText('شيك');
  await expect(page.locator('[data-confirm-transfer]')).toHaveCount(0);
});

for (const side of ['company', 'office'] as const) {
  test(`${side}: nothing yet, then a failed read that is tried again`, async ({
    page,
  }) => {
    let body: object | 'fail' = 'fail';
    await open(page, side, () => body);
    const failure = page.getByTestId('money-load-failed');
    await expect(failure).toBeVisible();
    body = listed([]);
    await failure.getByRole('button', { name: 'حاول مرة أخرى' }).click();
    await expect(page.getByText('لا تحويلات بعد')).toBeVisible();
  });

  test(`${side}: a long list stays inside a phone's window @a11y`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, side, () =>
      listed([
        transfer({ state: 'DIFFERS', answers: [DIFFERS] }),
        ...Array.from({ length: 24 }, (_, n) => transfer({ id: `t-x${n}` })),
      ]),
    );
    await expect(page.locator('[data-gate-transfer="t-1"]')).toBeVisible();
    await staysInside(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      ),
    ).toEqual([]);
  });
}

test('the office’s list of differences carries the company’s words, and says when it confirmed since', async ({
  page,
}) => {
  await mockSignedIn(page, [
    'trust-account.read',
    'client-accounting.read',
    'reconciliation-exception.investigate',
  ]);
  await page.route(`${API}/money-differences**`, (route) =>
    route.fulfill({
      json: {
        ...paged([
          {
            ...difference,
            kind: 'INSURER_SAYS_IT_DIFFERS',
            theirWords: DIFFERS.note,
            insurerConfirmedLater: true,
          },
        ]),
        openTotal: 1,
      },
    }),
  );
  await page.goto('/trust-account?tab=differences');
  const card = page.locator('[data-difference="d-1"]');
  await expect(card).toContainText('شركة التأمين تقول إن التحويل يختلف');
  await expect(card.locator('[data-their-words]')).toContainText(DIFFERS.note);
  await expect(card.locator('[data-confirmed-later]')).toBeVisible();
});
