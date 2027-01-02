import { expect, test, type Page } from '@playwright/test';

import { translate, type TranslationKey } from '../lib/i18n/translations';
import type { OwedInstalment } from '../lib/finance/money-api';
import { expectNone } from './support/anchored';
import { paidAtOnce } from './support/instalments';
import {
  ALL,
  API,
  cheque,
  cheques,
  claimRow,
  paged,
  refund,
  refunds,
  serve,
  summary,
  unpaid,
  unpaidPage,
  voucher,
} from './support/money-fixtures';
import { choosePaper, mockPapers } from './support/paper';
import { MEANS } from './support/payment-means';

/**
 * MODULE 8 — what the independent review of the screens found, one test for each. Every one of these
 * was on a screen whose own tests were green.
 */
const ar = (key: TranslationKey) => translate('AR', key);
const ROW_ELSEWHERE = '7a1f0c0d-0000-4000-8000-00000000000f';
const WAITING = '7a1f0c0d-0000-4000-8000-0000000000aa';

const BARRED_CODE = 'declared-act.barred-premium.declare';
const DECLARATION = {
  name: 'barred-premium',
  windowTitle: 'عنوان النافذة',
  articleText: 'نص المادة كما أتى من الخادم',
  reasonHint: 'لماذا؟',
  acknowledgementText: 'أقرّ بأنني اطلعت على النص',
  releaseLine: 'سطر المطوّر',
  responsibilitySentence: 'جملة المسؤولية',
};
const owed: OwedInstalment = {
  instalmentId: 'n-1',
  invoiceId: 'inv-1',
  invoiceNumber: { series: 'GENERAL', year: 2026, sequence: 14 },
  policyNumber: 'POL-2026-0451',
  sequence: 1,
  instalmentCount: 1,
  dueDate: '2026-12-30',
  left: '50.000',
};

/** The bell with one notice, and what it takes to press it. */
async function bellWith(page: Page, href: string) {
  await page.route(`${API}/notifications**`, (route) =>
    route.fulfill({
      json: {
        items: [
          {
            kind: 'unsaved_paper_waiting',
            count: 1,
            severity: 'action',
            href,
          },
        ],
        total: 1,
      },
    }),
  );
  return async () => {
    await page.getByRole('button', { name: /^الإشعارات/ }).click();
    await page
      .getByRole('group', { name: ar('notifPanelAria') })
      .getByRole('button')
      .first()
      .click();
  };
}
/** A list whose asked-for record stands on another page of it: only `?only=` brings it. */
async function elsewhere(
  page: Page,
  path: string,
  rest: object,
  one: object,
): Promise<void> {
  await page.route(
    (url) =>
      url.origin === API &&
      url.pathname === path &&
      url.searchParams.has('only'),
    (route) => route.fulfill({ json: { ...rest, items: [one], total: 1 } }),
  );
}
const paperOffered = (page: Page, boxName: string) =>
  mockPapers(page, undefined, [
    { id: WAITING, fileName: 'إثبات.pdf', boxName },
  ]);

const held = (claimId: string) =>
  claimRow({
    claimId,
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
const claims = (items: object[]) =>
  paged(items, { counts: { expected: 0, held: 1, done: 0 } });

const LEFT_BEHIND = [
  {
    name: 'the proof that he paid the insurer himself',
    address: `/unpaid-premiums?instalment=${ROW_ELSEWHERE}&act=direct`,
    list: '/unpaid-premiums',
    rest: unpaidPage([unpaid()]),
    one: unpaid({ instalmentId: ROW_ELSEWHERE }),
    box: 'paper',
    panel: 'direct-payment-panel',
    use: 'direct-payment-paper-offer-use',
    send: 'direct-payment-submit',
    fill: async () => undefined,
    sentTo: `/unpaid-premiums/${ROW_ELSEWHERE}/direct-payment`,
  },
  {
    name: 'his consent to keep the refund as his balance',
    address: `/refunds?keep=${ROW_ELSEWHERE}`,
    list: '/refunds',
    rest: refunds([refund()]),
    one: refund({ id: ROW_ELSEWHERE }),
    box: 'paper',
    panel: 'refund-panel',
    use: 'refund-consent-paper-offer-use',
    send: 'refund-keep-submit',
    fill: async () => undefined,
    sentTo: `/refunds/${ROW_ELSEWHERE}/keeping`,
  },
  {
    name: 'the proof he signed for his claim money',
    address: `/refunds?tab=claims&claim=${ROW_ELSEWHERE}`,
    list: '/claim-money',
    rest: claims([held('cm-1')]),
    one: held(ROW_ELSEWHERE),
    box: 'paper',
    panel: 'claim-money-panel',
    use: 'claim-money-proof-paper-offer-use',
    send: 'claim-money-submit',
    fill: async (page: Page) => {
      await page.getByTestId('hand-over-means').selectOption('bank_transfer');
      await page.getByTestId('hand-over-means-reference').fill('OUT-7');
    },
    sentTo: `/claim-money/${ROW_ELSEWHERE}/hand-over`,
  },
] as const;

for (const left of LEFT_BEHIND) {
  test(`the bell opens the form of ${left.name}, wherever its record stands, and the form stays open once the paper is used`, async ({
    page,
  }) => {
    const sent = await serve(page, {
      [left.list]: left.rest,
      '/money-settings/payment-means': MEANS,
    });
    await elsewhere(page, left.list, left.rest, left.one);
    await paperOffered(page, left.box);
    await page.goto(`${left.address}&unsavedPaper=${WAITING}`);
    const panel = page.getByTestId(left.panel);
    await panel.getByTestId(left.use).click();
    // The address forgets the paper; the form it was used in does not close with it.
    await expect(page).not.toHaveURL(/unsavedPaper/);
    await expect(panel).toBeVisible();
    await left.fill(page);
    await panel.getByTestId(left.send).click();
    await expect.poll(() => sent.map((s) => s.path)).toEqual([left.sentTo]);
    expect(JSON.stringify(sent[0].body)).toContain(WAITING);
  });
}

test('a paper whose record no longer waits for that act is said, and opens nothing on another record', async ({
  page,
}) => {
  await serve(page, { '/unpaid-premiums': unpaidPage([unpaid()]) });
  await page.route(
    (url) =>
      url.pathname === '/unpaid-premiums' && url.searchParams.has('only'),
    (route) => route.fulfill({ json: unpaidPage([]) }),
  );
  await paperOffered(page, 'paper');
  await page.goto(
    `/unpaid-premiums?instalment=${ROW_ELSEWHERE}&act=direct&unsavedPaper=${WAITING}`,
  );
  const said = page.getByTestId('money-act-done');
  await expect(said).toContainText(ar('m8ArrivedNotWaiting'));
  await expectNone(page.getByTestId('direct-payment-panel'), said);
});

test('what was typed for one instalment never stands on the next', async ({
  page,
}) => {
  const sent = await serve(page, {
    '/unpaid-premiums': unpaidPage([unpaid(), unpaid({ instalmentId: 'n-2' })]),
  });
  await mockPapers(page);
  await page.goto('/unpaid-premiums');
  await page.locator('[data-direct-payment="n-1"]').click();
  await page.getByTestId('direct-payment-reference').fill('REF-OF-THE-FIRST');
  await page
    .getByTestId('direct-payment-panel')
    .getByRole('button', { name: ar('commonClose') })
    .click();
  await page.locator('[data-direct-payment="n-2"]').click();
  await expect(page.getByTestId('direct-payment-reference')).toHaveValue('');
  expect(sent).toHaveLength(0);
});

const HEARD = [
  {
    name: '/cheques',
    first: '/cheques',
    href: '/cheques?state=returned',
    answers: { '/cheques': cheques([cheque()]) },
    away: '[data-tab="waiting"]',
    there: '[data-tab="returned"][aria-selected="true"]',
  },
  {
    name: '/unpaid-premiums',
    first: '/unpaid-premiums',
    href: '/unpaid-premiums?state=waiting',
    answers: { '/unpaid-premiums': unpaidPage([unpaid()]) },
    away: '[data-tab="owed"]',
    there: '[data-tab="waiting"][aria-selected="true"]',
  },
  {
    name: '/trust-account',
    first: '/trust-account',
    href: '/trust-account?tab=differences',
    answers: {
      '/trust-account': summary,
      '/money-differences': paged([], { openTotal: 0 }),
    },
    away: '[data-tab="balance"]',
    there: '[data-testid="money-differences-empty"]',
  },
  {
    name: '/refunds',
    first: '/refunds',
    href: '/refunds?tab=claims&state=held',
    answers: {
      '/refunds': refunds([refund()]),
      '/claim-money': claims([held('cm-1')]),
    },
    away: '[data-state="expected"]',
    there: '[data-state="held"][aria-pressed="true"]',
  },
] as const;
for (const screen of HEARD) {
  test(`${screen.name}: the bell is heard by a reader who is there already, and again after he moved away`, async ({
    page,
  }) => {
    await serve(page, screen.answers);
    const press = await bellWith(page, screen.href);
    await page.goto(screen.first);
    await press();
    await expect(page.locator(screen.there)).toBeVisible();
    await page.locator(screen.away).click();
    await expect(page.locator(screen.there)).toBeHidden();
    // The address does not move this time: the press alone is the arrival.
    await press();
    await expect(page.locator(screen.there)).toBeVisible();
  });
}

test('a cheque that paid nothing is voided with its reason, and says that its payment is not recorded', async ({
  page,
}) => {
  const written = cheque({
    direction: 'OUTGOING',
    status: 'WRITTEN',
    chequeNumber: '900200',
    nextSteps: ['HANDED_OVER', 'VOIDED'],
    invoiceId: null,
    invoiceNumber: null,
  });
  const sent = await serve(page, { '/cheques': cheques([written]) });
  await page.goto('/cheques');
  await expect(page.locator('[data-cheque-unpaid]')).toHaveText(
    ar('m8ChWaitsPayment'),
  );
  await page.locator('[data-cheque-step="VOIDED"]').click();
  await page.getByTestId('cheque-step-submit').click();
  const reason = page.getByTestId('cheque-return-reason');
  await expect(reason).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toHaveLength(0);
  await reason.fill('كُتب بمبلغ خاطئ');
  await page.getByTestId('cheque-step-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].body).toMatchObject({
    to: 'VOIDED',
    reason: 'كُتب بمبلغ خاطئ',
  });
});

test('an insurer’s cheque is recorded on the day the bank collected it, and a post-dated one is not offered', async ({
  page,
}) => {
  await serve(page, {
    '/claim-money': paged([claimRow()], {
      counts: { expected: 1, held: 0, done: 0 },
    }),
    '/money-settings/payment-means': MEANS,
  });
  await page.goto('/refunds?tab=claims');
  await page.locator('[data-claim-money-receive="cm-1"]').click();
  const means = page.getByTestId('claim-money-means');
  await means.selectOption('cheque');
  await expect(
    page.getByTestId('claim-money-means-cheque-collected'),
  ).toHaveText(ar('m8MeansChequeCollected'));
  await expectNone(means.locator('option[value="post_dated_cheque"]'), means);
});

/** The api refuses the first press with `code`, and takes the next one. */
async function asksOnce(page: Page, path: string, code: string) {
  let presses = 0;
  await page.route(`${API}${path}`, (route) => {
    if (route.request().method() === 'GET' || ++presses > 1)
      return route.fallback();
    return route.fulfill({ status: 409, json: { code, message: 'x' } });
  });
}

test('the same movement twice in a day is asked about, and goes in once he says it is another', async ({
  page,
}) => {
  const sent = await serve(page, {
    '/trust-account': summary,
    '/trust-account/vouchers': paged([voucher()], { books: [] }),
    '/money-settings/payment-means': MEANS,
  });
  await asksOnce(
    page,
    '/trust-account/other-movements',
    'MONEY_LOOKS_REPEATED',
  );
  await page.goto('/trust-account?tab=papers');
  await page.getByTestId('other-movement-open').click();
  await page.getByTestId('other-movement-way').selectOption('out');
  await page.getByTestId('other-movement-series').selectOption('GENERAL');
  await page.getByTestId('other-movement-amount').fill('25.000');
  await page.getByTestId('other-means').selectOption('bank_transfer');
  await page.getByTestId('other-means-reference').fill('OUT-25');
  await page
    .getByTestId('other-movement-reason')
    .fill('رسوم بنكية على الحساب نفسه');
  const submit = page.getByTestId('other-movement-submit');
  await submit.click();
  const another = page.getByTestId('other-movement-another');
  await expect(another).toBeVisible();
  // Asked and not answered: nothing more is sent.
  await submit.click();
  await expect(another).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toHaveLength(0);
  await expect(page.locator('[data-field-error]')).toHaveText(
    'أكمل هذه الخانة.',
  );
  await another.check();
  await submit.click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].body).toMatchObject({ anotherPayment: true });
});

test('a balance that pays a premium of a barred kind is declared on the spot, with the lawful way first', async ({
  page,
}) => {
  const sent = await serve(
    page,
    {
      '/refunds': refunds([refund({ keptAsBalanceAt: '2026-12-20' })]),
      '/refunds/r-1/instalments': [owed],
      '/money-settings/declarations/barred-premium': DECLARATION,
    },
    [...ALL, BARRED_CODE],
  );
  await asksOnce(
    page,
    '/refunds/r-1/balance-uses',
    'BARRED_PREMIUM_NEEDS_DECLARATION',
  );
  await page.goto('/refunds?state=kept');
  await page.locator('[data-refund-spend="r-1"]').click();
  await page.getByTestId('refund-spend-instalment').selectOption('n-1');
  await page.getByTestId('refund-spend-amount').fill('50.000');
  const submit = page.getByTestId('refund-spend-submit');
  await submit.click();
  const window = page.locator('[data-money-declaration="barred-premium"]');
  await expect(window.locator('[data-lawful-way]')).toContainText(
    ar('m8LawfulBalance'),
  );
  await window
    .getByTestId('money-declaration-reason')
    .fill('طلب العميل ذلك كتابةً');
  await window.getByTestId('money-declaration-acknowledged').check();
  await submit.click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].body).toMatchObject({ declarationAcknowledged: true });
});

test('the invoice: a declaration covers one receipt, and the lawful way opens the direct payment', async ({
  page,
}) => {
  const invoice = paidAtOnce({
    id: 'inv-1',
    policyId: 'pol-1',
    customerId: 'cust-1',
    invoiceType: 'new_business_premium',
    invoiceNumber: { series: 'GENERAL', year: 2026, sequence: 14 },
    premiumAmount: '1000.000',
    taxAmount: '0.000',
    feesAmount: '0.000',
    commissionAmount: '0.000',
    totalAmount: '1000.000',
    currency: 'JOD',
    dueDate: '2026-12-31T00:00:00.000Z',
    status: 'INVOICED',
    createdAt: '2026-12-01T00:00:00.000Z',
    receipts: [],
    receipt: null,
    collectedAmount: '0.000',
    outstandingAmount: '1000.000',
    fullyCollected: false,
    remittance: null,
    grossCorrection: null,
    cancellation: null,
    customerLegalName: 'شركة ناصر للتجارة',
    policyNumber: 'POL-2026-0451',
    insurerId: 'ins-1',
    insurerName: 'Jordan Insurance Co',
    insurerNameAr: 'شركة التأمين الأردنية',
  });
  await serve(
    page,
    {
      '/invoices/inv-1': invoice,
      '/money-settings/payment-means': MEANS,
      '/money-settings/declarations/barred-premium': DECLARATION,
    },
    [...ALL, BARRED_CODE, 'client-accounting.read'],
  );
  const bodies: Record<string, unknown>[] = [];
  await page.route(`${API}/invoices/inv-1/receipt`, (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    if (body.declarationAcknowledged !== true)
      return route.fulfill({
        status: 409,
        json: { code: 'BARRED_PREMIUM_NEEDS_DECLARATION', message: 'x' },
      });
    bodies.push(body);
    return route.fulfill({ status: 201, json: invoice });
  });
  await page.goto('/invoices/inv-1');
  const form = page.locator('[data-collection-form="inv-1"]');
  const receive = async () => {
    await form.getByTestId('receipt-means').selectOption('cash');
    await form.locator('[name="amount"]').fill('400.000');
    await form.getByTestId('record-receipt-inv-1').click();
  };
  const window = form.locator('[data-money-declaration="barred-premium"]');
  await receive();
  await expect(window).toBeVisible();

  // The lawful way opens the panel on this same page — and once more after it was closed.
  for (let i = 0; i < 2; i += 1) {
    await window.getByTestId('lawful-direct').click();
    const panel = page.getByTestId('direct-payment-panel');
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: ar('commonClose') }).click();
    await expect(panel).toBeHidden();
  }

  await window
    .getByTestId('money-declaration-reason')
    .fill('طلب العميل ذلك كتابةً');
  await window.getByTestId('money-declaration-acknowledged').check();
  await form.getByTestId('record-receipt-inv-1').click();
  await expect.poll(() => bodies.length).toBe(1);
  // The next receipt begins with no declaration, and is asked for its own.
  await expect(window).toBeHidden();
  await receive();
  await expect(window.getByTestId('money-declaration-reason')).toHaveValue('');
  expect(bodies).toHaveLength(1);
});

test('after a form was saved with its paper, one press of «back» leaves one screen', async ({
  page,
}) => {
  await serve(page, {
    '/unpaid-premiums': unpaidPage([unpaid()]),
    '/cheques': cheques([cheque()]),
    '/refunds': refunds([refund()]),
  });
  await mockPapers(page);
  await page.goto('/unpaid-premiums');
  await page.locator('[data-direct-payment="n-1"]').click();
  const panel = page.getByTestId('direct-payment-panel');
  await choosePaper(panel, 'direct-payment-paper');
  await expect(panel.locator('[data-paper-unsaved]')).toBeVisible();
  await panel.getByTestId('direct-payment-submit').click();
  await expect(panel).toBeHidden();

  const go = async (path: string, loaded: string) => {
    await page.locator(`nav a[href="${path}"]`).first().click();
    await expect(page.locator(loaded)).toBeVisible();
  };
  await go('/cheques', '[data-cheque="700101"]');
  await go('/refunds', '[data-refund="r-1"]');
  await page.goBack();
  await expect(page).toHaveURL(/\/cheques$/);
  await expect(page.locator('[data-cheque="700101"]')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/unpaid-premiums$/);

  // A second form on another page has its own question, though the first left an entry behind.
  await go('/cheques', '[data-cheque="700101"]');
  await page.getByTestId('cheque-record-in').click();
  await choosePaper(page.getByTestId('cheque-panel'), 'cheque-picture');
  await expect(
    page.getByTestId('cheque-panel').locator('[data-paper-unsaved]'),
  ).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('unsaved-paper-leave')).toBeVisible();
  await expect(page).toHaveURL(/\/cheques$/);
  await page
    .getByTestId('unsaved-paper-leave')
    .getByRole('button', { name: ar('unsavedPaperLeaveDelete') })
    .click();
  await expect(page).toHaveURL(/\/unpaid-premiums$/);
});
