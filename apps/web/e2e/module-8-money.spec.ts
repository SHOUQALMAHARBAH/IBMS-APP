import { expect, test } from '@playwright/test';
import { expectNone } from './support/anchored';

import { MEANS } from './support/payment-means';
import {
  API,
  paged,
  voucher,
  difference,
  summary,
  statement,
  cheque,
  cheques,
  unpaid,
  closure,
  unpaidPage,
  refund,
  refunds,
  claimRow,
  barredKinds,
  cancellation,
  cancellations,
  serve,
} from './support/money-fixtures';
import type { StatementPreview, Voucher } from '../lib/finance/money-api';

/**
 * MODULE 8 — the six screens of the money that is not the office's: the trust account and one of its
 * statements, cheques, unpaid premiums, refunds and claim money, and the office's own settings.
 * Every state of each: a very long name at both widths, empty, failed, refused.
 */
interface Screen {
  name: string;
  path: string;
  answers: Record<string, object>;
  /** What stands on the screen once its record is there. */
  loaded: string;
  /** The list whose failure and emptiness the reader meets. */
  list: string;
  empty?: { body: object; testId: string };
  refused: string;
}
const SCREENS: Screen[] = [
  {
    name: 'the trust account',
    path: '/trust-account',
    answers: { '/trust-account': summary },
    loaded: '[data-trust-balance="1180.000"]',
    list: '/trust-account',
    empty: {
      body: { ...summary, accounts: [], trustBalance: '0.000' },
      testId: 'trust-account-none',
    },
    refused: 'trust-account-refused',
  },
  {
    name: 'the differences',
    path: '/trust-account?tab=differences',
    answers: { '/money-differences': paged([difference], { openTotal: 1 }) },
    loaded: '[data-difference="d-1"]',
    list: '/money-differences',
    empty: {
      body: paged([], { openTotal: 0 }),
      testId: 'money-differences-empty',
    },
    refused: 'trust-account-refused',
  },
  {
    name: 'vouchers somebody asked to cancel',
    path: '/trust-account?tab=cancellations',
    answers: {
      '/trust-account/voucher-cancellations': cancellations([cancellation()]),
    },
    loaded: '[data-cancellation="2026/7"]',
    list: '/trust-account/voucher-cancellations',
    empty: {
      body: cancellations([]),
      testId: 'voucher-cancellations-empty',
    },
    refused: 'trust-account-refused',
  },
  {
    name: 'one bank statement',
    path: '/trust-account/statements/s-1',
    answers: { '/trust-account/statements/s-1': statement },
    loaded: '[data-testid="statement-record"]',
    list: '/trust-account/statements/s-1',
    refused: 'trust-statement-refused',
  },
  {
    name: 'cheques',
    path: '/cheques',
    answers: { '/cheques': cheques([cheque()]) },
    loaded: '[data-cheque="700101"]',
    list: '/cheques',
    empty: { body: cheques([]), testId: 'cheques-empty' },
    refused: 'cheques-refused',
  },
  {
    name: 'unpaid premiums',
    path: '/unpaid-premiums',
    answers: { '/unpaid-premiums': unpaidPage([unpaid()]) },
    loaded: '[data-unpaid="n-1"]',
    list: '/unpaid-premiums',
    empty: { body: unpaidPage([]), testId: 'unpaid-premiums-empty' },
    refused: 'unpaid-premiums-refused',
  },
  {
    name: 'refunds',
    path: '/refunds',
    answers: { '/refunds': refunds([refund()]) },
    loaded: '[data-refund="r-1"]',
    list: '/refunds',
    empty: { body: refunds([]), testId: 'refunds-empty' },
    refused: 'refunds-refused',
  },
  {
    name: 'claim money',
    path: '/refunds?tab=claims',
    answers: {
      '/claim-money': paged([claimRow()], {
        counts: { expected: 1, held: 0, done: 0 },
      }),
    },
    loaded: '[data-claim-money="cm-1"]',
    list: '/claim-money',
    empty: {
      body: paged([], { counts: { expected: 0, held: 0, done: 0 } }),
      testId: 'claim-money-empty',
    },
    refused: 'refunds-refused',
  },
  {
    name: 'the office’s money settings',
    path: '/settings/money',
    answers: { '/money-settings/payment-means': MEANS },
    loaded: '[data-means="cash"]',
    list: '/money-settings/payment-means',
    refused: 'money-settings-refused',
  },
];

for (const screen of SCREENS) {
  test(`${screen.name}: stands inside the window at 1440 and at 390, with a very long name`, async ({
    page,
  }) => {
    await serve(page, screen.answers);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(screen.path);
      await expect(page.locator(screen.loaded).first()).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
        `${width}`,
      ).toBeLessThanOrEqual(0);
    }
  });

  test(`${screen.name}: a failed read says so and asks again`, async ({
    page,
  }) => {
    await serve(page, { ...screen.answers, [screen.list]: 'fail' });
    await page.goto(screen.path);
    const failed = page.getByTestId('money-load-failed');
    await expect(failed).toBeVisible();
    await page.route(
      (url) => url.origin === API && url.pathname === screen.list,
      (route) => route.fulfill({ json: screen.answers[screen.list] }),
    );
    await failed.getByRole('button').click();
    await expect(page.locator(screen.loaded).first()).toBeVisible();
  });

  test(`${screen.name}: who holds none of its codes is told which`, async ({
    page,
  }) => {
    await serve(page, screen.answers, ['customer.360-view.read']);
    await page.goto(screen.path);
    await expect(page.getByTestId(screen.refused)).toBeVisible();
    await expectNone(
      page.locator(screen.loaded),
      page.getByTestId(screen.refused),
    );
  });

  if (screen.empty) {
    const { body, testId } = screen.empty;
    test(`${screen.name}: an empty one says so`, async ({ page }) => {
      await serve(page, { ...screen.answers, [screen.list]: body });
      await page.goto(screen.path);
      await expect(page.getByTestId(testId)).toBeVisible();
    });
  }
}

test('a returned cheque asks why, and says nothing was moved without it', async ({
  page,
}) => {
  const sent = await serve(page, { '/cheques': cheques([cheque()]) });
  await page.goto('/cheques');
  await page.locator('[data-cheque-step="RETURNED"]').click();
  await page.getByTestId('cheque-step-submit').click();
  const reason = page.getByTestId('cheque-return-reason');
  await expect(reason).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toHaveLength(0);
  await reason.fill('بلا رصيد كافٍ');
  await page.getByTestId('cheque-step-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/cheques/c-1/steps',
    body: { to: 'RETURNED', reason: 'بلا رصيد كافٍ' },
  });
  await expect(page.getByTestId('money-act-done')).toContainText('700101');
});

test('the declared window shows the lawful way first, then counsel’s words as they came', async ({
  page,
}) => {
  const text = {
    name: 'unpaid-premium',
    windowTitle: 'عنوان النافذة كما كتبه المستشار',
    articleText: 'نص المادة كما أتى من الخادم',
    reasonHint: 'لماذا يُقيَّد القسط على المكتب؟',
    acknowledgementText: 'أقرّ بأنني اطلعت على النص',
    releaseLine: 'سطر المطوّر',
    responsibilitySentence: 'جملة المسؤولية',
  };
  const sent = await serve(page, {
    '/unpaid-premiums': unpaidPage([unpaid()]),
    '/money-settings/declarations/unpaid-premium': text,
  });
  await page.goto('/unpaid-premiums');
  await page.locator('[data-carry="n-1"]').click();
  const window = page.locator('[data-money-declaration="unpaid-premium"]');
  await expect(window.locator('[data-declaration-article]')).toHaveText(
    text.articleText,
  );
  // The lawful way stands above the article.
  const top = async (where: string) =>
    (await window.locator(where).boundingBox())?.y ?? 0;
  expect(await top('[data-lawful-way]')).toBeLessThan(
    await top('[data-declaration-article]'),
  );
  await page.getByTestId('carry-way').selectOption('OFFICE_DEBT');
  await page.getByTestId('carry-submit').click();
  await expect(page.getByTestId('money-declaration-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toHaveLength(0);
  await page
    .getByTestId('money-declaration-reason')
    .fill('اتفق المكتب مع الشركة كتابةً على ذلك');
  await page.getByTestId('money-declaration-acknowledged').check();
  await page.getByTestId('carry-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/unpaid-premiums/n-1/carrying',
    body: { way: 'OFFICE_DEBT', declarationAcknowledged: true },
  });

  // And leaving it as the customer's debt writes nothing.
  await page.locator('[data-carry="n-1"]').click();
  await page.getByTestId('leave-as-debt').click();
  await expect(page.getByTestId('unpaid-act-panel')).toBeHidden();
  expect(sent).toHaveLength(1);
});

test('who asked to close a debt does not answer his own request', async ({
  page,
}) => {
  await serve(page, {
    '/unpaid-premiums': unpaidPage([
      unpaid({
        closures: [{ ...closure, requestedByUserId: 'user-1' }],
      }),
    ]),
  });
  await page.goto('/unpaid-premiums?state=waiting');
  await page.locator('[data-closure-approve="cl-1"]').click();
  await expect(page.getByTestId('closure-second-person')).toBeVisible();
  await expectNone(
    page.getByTestId('closure-decide-submit'),
    page.getByTestId('closure-second-person'),
  );
});

test('a second person closes it; refusing asks for a reason', async ({
  page,
}) => {
  const sent = await serve(page, {
    '/unpaid-premiums': unpaidPage([unpaid({ closures: [closure] })]),
  });
  await page.goto('/unpaid-premiums?state=waiting');
  await page.locator('[data-closure-refuse="cl-1"]').click();
  await page.getByTestId('closure-decide-submit').click();
  await expect(page.getByTestId('closure-decision-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await page.keyboard.press('Escape');
  await page.locator('[data-closure-approve="cl-1"]').click();
  await page.getByTestId('closure-decide-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/unpaid-premiums/closures/cl-1/decision',
    body: { decision: 'APPROVED' },
  });
});

test('a bank line is matched only when the vouchers come to it, and an open difference asks why', async ({
  page,
}) => {
  const sent = await serve(page, {
    '/trust-account/statements/s-1': statement,
  });
  await page.goto('/trust-account/statements/s-1');
  await page.locator('[data-match-line="2"]').click();
  const panel = page.getByTestId('statement-match-panel');
  await panel.getByTestId('candidate-v-2').check();
  await expect(panel.locator('[data-match-sum]')).toHaveAttribute(
    'data-match-sum',
    '1000.000',
  );
  await expectNone(
    panel.getByTestId('match-submit'),
    panel.locator('[data-match-sum]'),
  );
  await panel.getByTestId('candidate-v-3').check();
  await panel.getByTestId('match-submit').click();
  await expect(panel.getByTestId('match-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await panel.getByTestId('match-reason').fill('دفعتان بحوالة واحدة');
  await panel.getByTestId('match-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/trust-account/statement-lines/l-2/match',
    body: { voucherIds: ['v-2', 'v-3'] },
  });
});

test('every numbered paper says what it is for, and which way a surplus went', async ({
  page,
}) => {
  const kinds: [Voucher['purpose'], Voucher['book'], string][] = [
    ['PREMIUM_RECEIPT', 'RECEIPT', 'قبض'],
    ['INSURER_TRANSFER', 'PAYMENT', 'توريد'],
    ['CLAIM_MONEY_HANDED_OVER', 'PAYMENT', 'مال مطالبة سُلِّم للعميل'],
    ['INSURER_SURPLUS', 'RECEIPT', 'زيادة من شركة التأمين'],
    ['INSURER_SURPLUS', 'PAYMENT', 'زيادة أُعيدت لشركة التأمين'],
  ];
  await serve(page, {
    '/trust-account': summary,
    '/trust-account/vouchers': paged(
      kinds.map(([purpose, book], i) =>
        voucher({ id: `v-${i}`, number: `2026/${i + 1}`, purpose, book }),
      ),
      { books: [] },
    ),
  });
  await page.goto('/trust-account?tab=papers');
  for (const [i, [, , word]] of kinds.entries()) {
    await expect(
      page.locator(`[data-voucher="2026/${i + 1}"]`).getByText(word, {
        exact: true,
      }),
    ).toBeVisible();
  }
});

test('the bank’s file is read on being chosen: how many lines, and what they come to', async ({
  page,
}) => {
  const line = {
    lineNumber: 1,
    bookedOn: '2026-12-20',
    amount: '1180.000',
    reference: 'BNK-100',
    description: 'حوالة واردة',
  };
  const read: StatementPreview = {
    readable: true,
    lines: [line, { ...line, lineNumber: 2, amount: '20.000' }],
    total: '1200.000',
    from: '2026-12-20',
    to: '2026-12-20',
  };
  await serve(page, {
    '/trust-account': summary,
    '/trust-account/statements': [],
  });
  await page.route(
    (url) => url.pathname === '/trust-account/statements/preview',
    (route) => route.fulfill({ json: read }),
  );
  await page.goto('/trust-account?tab=statements');
  await page.getByTestId('statement-upload-open').click();
  await page.getByTestId('statement-file').setInputFiles({
    name: 'december.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('x', 'utf8'),
  });
  await expect(page.getByTestId('statement-read')).toHaveText(
    /^السطور المقروءة: 2، ومجموعها .*1,200\.000.*\.$/,
  );
});

test('a difference is closed only with a reason', async ({ page }) => {
  const sent = await serve(page, {
    '/money-differences': paged([difference], { openTotal: 1 }),
  });
  await page.goto('/trust-account?tab=differences');
  await page.locator('[data-close-difference="d-1"]').click();
  await page.getByTestId('difference-close-submit').click();
  await expect(page.getByTestId('difference-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toHaveLength(0);
  await page
    .getByTestId('difference-reason')
    .fill('اقتطع البنك عمولة الحوالة وأعادها');
  await page.getByTestId('difference-close-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].path).toBe('/money-differences/d-1/closing');
});

test('finance pays a refund from its own screen, by a means and with its reference', async ({
  page,
}) => {
  const sent = await serve(page, {
    '/refunds': refunds([refund()]),
    '/money-settings/payment-means': MEANS,
  });
  await page.goto('/refunds');
  await page.locator('[data-refund-pay="r-1"]').click();
  await expect(page.getByTestId('refund-before-credit')).toBeVisible();
  await page.getByTestId('refund-pay-means').selectOption('bank_transfer');
  await page.getByTestId('refund-pay-means-reference').fill('OUT-50');
  await page.getByTestId('refund-pay-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/refunds/r-1/disburse',
    body: { means: 'bank_transfer', reference: 'OUT-50' },
  });
});

test('claim money is not handed over without the proof he signed', async ({
  page,
}) => {
  const held = claimRow({
    movedAmount: '700.000',
    leftAmount: '0.000',
    parts: [
      {
        id: 'part-1',
        throughOffice: true,
        amount: '700.000',
        paidDirectOn: null,
        receivedOn: '2026-12-28',
        receivedVoucherId: 'v-in',
        receivedVoucherNumber: '2026/12',
        handOverDueOn: '2026-12-31',
        extendedByOfficeHoliday: false,
        daysLeft: 1,
        handedOverOn: null,
        handedOverLate: false,
        handedOverVoucherId: null,
        handedOverVoucherNumber: null,
        means: 'bank_transfer',
        reference: 'CM-1',
        hasProof: false,
      },
    ],
  });
  const sent = await serve(page, {
    '/claim-money': paged([held], {
      counts: { expected: 0, held: 1, done: 0 },
    }),
    '/money-settings/payment-means': MEANS,
  });
  await page.goto('/refunds?tab=claims&state=held');
  await page.locator('[data-claim-money-hand-over="cm-1"]').click();
  const panel = page.getByTestId('claim-money-panel');
  await panel.getByTestId('claim-money-submit').click();
  await expect(panel.locator('[aria-invalid="true"]').first()).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('an office switches a means off, and the law’s own kinds keep their names', async ({
  page,
}) => {
  const sent = await serve(page, {
    '/money-settings/payment-means': MEANS,
    '/money-settings/barred-kinds': barredKinds,
  });
  await page.goto('/settings/money');
  await page.locator('[data-means="cash"]').getByRole('button').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/money-settings/payment-means/cash',
    body: { on: false },
  });

  await page.getByRole('tab').nth(1).click();
  await page.locator('[data-barred-kind-edit="ب"]').click();
  const panel = page.getByTestId('barred-kind-panel');
  await expectNone(
    panel.getByTestId('barred-kind-name'),
    panel.getByTestId('barred-kind-in-force'),
  );
  await panel.getByTestId('barred-line-line-2').check();
  await panel.getByTestId('barred-kind-submit').click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1].body).toMatchObject({
    insuranceLineIds: ['line-1', 'line-2'],
  });
});
