import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import { openDropdown } from './support/pick';
import type {
  CustomerMandates,
  Mandate,
  MandateList,
  MandateWarning,
} from '../lib/mandate/mandate-api';
import type { NoticeCustomer } from '../lib/pdpl/privacy-notice-delivery-api';
import { translate, type TranslationKey } from '../lib/i18n/translations';
import { permissionNameAr } from '../lib/admin/permission-names';

/*
 * MODULE 4 — THE STATES GATE FOR ITS FIVE SCREENS.
 *
 *     /mandates                       three views
 *     /customers/:id?pane=mandates    standing · request · paper · withdrawal · warnings
 *     /consent-text (two tabs)        the texts and their versions
 *     /privacy-notices («tell»)       who was told of a changed notice
 *     /customer-page                  the page outside the sign-in wall
 *
 * Loading, empty with its next step, an error in plain Arabic, a refusal with its reason, a very long
 * name and two hundred rows, at 1440 and at 390. Expected sentences are sliced from the dictionary.
 *
 * ⚠️ FIXTURES ONLY: what it proves is what the screen does with an answer. That the api gives that
 * answer is `live/module-4-mandates.live.spec.ts` and the api suite.
 */

const WIDTHS = [1440, 390] as const;
const API = 'http://localhost:4000';
const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const LONG_NAME =
  'شركة الاسم الطويل جداً للتجارة والمقاولات والاستيراد والتصدير '
    .repeat(4)
    .trim();
const DAY = 86_400_000;
const day = (offset: number) =>
  new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

const LINES = [
  { id: 'line-1', nameAr: 'تأمين المركبات' },
  { id: 'line-2', nameAr: 'التأمين الطبي' },
];
const TEXT = 'أفوّض المكتب بأن يعمل باسمي لدى شركات التأمين.';

function mandate(part: Partial<Mandate> = {}): Mandate {
  return {
    id: 'man-1',
    customer: { id: 'cust-1', name: 'سامر العلي' },
    kind: 'GENERAL',
    onPaper: false,
    state: 'AWAITING_CUSTOMER',
    lines: LINES,
    opportunity: null,
    textVersionNumber: 2,
    textShown: TEXT,
    startsOn: day(0),
    endsOn: null,
    signedPaper: null,
    replacesMandateId: null,
    createdByName: 'لينا حداد',
    createdAt: new Date().toISOString(),
    canWithdraw: false,
    link: {
      state: 'OPEN',
      sent: true,
      sentAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7 * DAY).toISOString(),
    },
    events: [],
    ...part,
  };
}
const IN_FORCE = mandate({
  id: 'man-2',
  state: 'IN_FORCE',
  canWithdraw: true,
  link: null,
  endsOn: day(12),
  events: [
    {
      kind: 'CONFIRMED_BY_CUSTOMER',
      at: new Date().toISOString(),
      byName: null,
      note: null,
    },
  ],
});
const WARNING: MandateWarning = {
  id: 'warn-1',
  operation: 'SEND_CLAIM',
  gap: 'WITHDRAWN',
  lineName: 'تأمين المركبات',
  recordedAt: new Date().toISOString(),
  recordedByName: 'لينا حداد',
  reason: null,
  reasonByName: null,
  reasonAt: null,
};

const HELD: CustomerMandates = {
  customerName: 'سامر العلي',
  mandates: [],
  warnings: [],
  requests: [
    { id: 'opp-1', createdAt: new Date().toISOString(), lines: LINES },
  ],
  lines: LINES,
  texts: {
    MANDATE: { versionNumber: 2, bodyAr: TEXT },
    CLAIMS_COLLECTION: { versionNumber: 1, bodyAr: 'أفوّض المكتب بالتحصيل.' },
  },
  missing: [],
  channels: { emailConnected: true, smsEnabled: false },
};

const json =
  (body: unknown, status = 200) =>
  (route: Route) =>
    route.fulfill({ status, json: body });

async function mockAuth(page: Page, permissions: string[]) {
  await page.route(
    `${API}/**`,
    json({ message: 'not answered by this fixture' }, 404),
  );
  await page.route('**/auth/refresh', json({ accessToken: 'fake' }));
  await page.route(
    '**/auth/me',
    json({
      id: 'user-1',
      email: 'sales@ibms.test',
      fullName: 'لينا حداد',
      languagePreference: 'AR',
      mfaEnabled: true,
      mfaPolicySatisfied: true,
      accessValidUntil: null,
      department: null,
      organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
      organizationType: 'BROKERAGE',
      idleTimeoutMinutes: 15,
      hardLogoutAfterIdleMinutes: 30,
      stepUpFresh: true,
      roles: ['SALES_EXECUTIVE'],
      roleNames: [{ ar: 'موظف مبيعات', en: 'Sales' }],
      permissions,
    }),
  );
  await page.route(`${API}/notifications`, json({ items: [], total: 0 }));
}

async function expectInsideWindow(page: Page, what: string) {
  // The customer's page is outside the shell, so it has no pieces of one to measure.
  if (new URL(page.url()).pathname !== '/customer-page')
    expect(await shellPiecesOutsideWindow(page), what).toEqual([]);
  expect(
    await page.evaluate(() => {
      const col = document.querySelector('[data-app-content]');
      return Math.max(
        document.documentElement.scrollWidth - window.innerWidth,
        col ? col.scrollWidth - col.clientWidth : 0,
      );
    }),
    `${what} scrolls sideways`,
  ).toBeLessThanOrEqual(1);
}

async function expectPlainArabic(target: Locator) {
  await expect(target).toBeVisible();
  const text = (await target.innerText()).trim();
  expect(text).toMatch(/[\u0600-\u06FF]/);
  expect(text, 'a Latin word reached the reader').not.toMatch(/[A-Za-z]{2,}/);
}

const FAULT = json({ message: 'Internal server error' }, 500);

async function mockFile(page: Page, held: CustomerMandates | 500) {
  await page.route(
    `${API}/customers/cust-1`,
    json({
      id: 'cust-1',
      prospectId: null,
      customerType: 'INDIVIDUAL',
      legalName: 'سامر العلي',
      registrationNumber: null,
      taxRegistrationNumber: null,
      registeredAddress: 'عمّان',
      natureOfBusiness: null,
      languagePreference: 'AR',
      status: 'ACTIVE',
      classification: 'CONFIDENTIAL',
      ownerUserId: 'user-1',
      createdAt: '2026-08-26T00:00:00.000Z',
      updatedAt: '2026-08-26T00:00:00.000Z',
      nationalId: null,
      contactPhone: '***-7890',
      contactEmail: '***@example.test',
    }),
  );
  await page.route(`${API}/customers/cust-1/ubos`, json([]));
  await page.route(`${API}/customers/cust-1/documents`, json([]));
  await page.route(
    `${API}/mandates/customers/cust-1`,
    held === 500 ? FAULT : json(held),
  );
}

const FILE = '/customers/cust-1?pane=mandates';
const FILE_CODES = [
  'customer.read',
  'mandate.read',
  'mandate.request',
  'mandate.withdraw',
];

for (const width of WIDTHS) {
  test.describe(`module 4 screens at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('choosing a customer — empty is refused under its own box, and the refusal goes when one is chosen', async ({
      page,
    }) => {
      await mockAuth(page, [
        'mandate.read',
        'mandate.request',
        'customer.read',
      ]);
      const none: MandateList = {
        items: [],
        total: 0,
        counts: { WAITING: 0, ENDING: 0, ALL: 0 },
        endingBy: '2027-01-27',
        page: 0,
        pageSize: 25,
      };
      await page.route(`${API}/mandates?**`, json(none));
      await page.route(`${API}/mandates/customers/cust-1`, json(HELD));
      await page.route(
        `${API}/customers/search**`,
        json([
          {
            id: 'cust-1',
            legalName: HELD.customerName,
            status: 'ACTIVE',
            registrationNumber: null,
            taxRegistrationNumber: null,
          },
        ]),
      );
      await page.goto('/mandates');
      await page.getByTestId('mandates-choose-customer').click();
      const panel = page.getByTestId('mandates-choose-panel');
      const go = panel.getByRole('button', { name: ar('m4OpenGo') });
      await expect(go).toHaveAttribute('data-variant', 'primary');
      await go.click();
      const refusal = panel
        .locator('[data-entity-search="customer"]')
        .getByRole('alert');
      await expect(refusal).toHaveText(
        ar('errRequired', { الخانة: ar('m4OpenCustomer') }),
      );
      const box = panel.locator('[data-entity-search-term="customer"]');
      await expect(box).toHaveAttribute('aria-invalid', 'true');
      await box.fill('تجريبي');
      await panel.locator('[data-entity-search-option="cust-1"]').click();
      await expect(box).toHaveValue(HELD.customerName);
      await expect(refusal).toHaveCount(0);
      await go.click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        HELD.customerName,
      );
    });

    test('the list — loading, rows, two hundred with pages, empty, a fault, and a reader without the code', async ({
      page,
    }) => {
      await mockAuth(page, ['mandate.read']);
      const book = Array.from({ length: 200 }, (_, n) =>
        mandate({
          id: `man-${n}`,
          customer: {
            id: `cust-${n}`,
            name: n === 0 ? LONG_NAME : `عميل تجريبي ${n}`,
          },
          ...(n === 1
            ? {
                link: {
                  state: 'WRONG_ATTEMPTS' as const,
                  sent: true,
                  sentAt: null,
                  expiresAt: null,
                },
              }
            : {}),
        }),
      );
      const asked: string[] = [];
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      await page.route(`${API}/mandates?**`, async (route) => {
        await gate;
        const q = new URL(route.request().url()).searchParams;
        const at = Number(q.get('page'));
        asked.push(`${q.get('view')}:${at}`);
        const items = q.get('view') === 'WAITING' ? book : [];
        const answer: MandateList = {
          items: items.slice(at * 25, at * 25 + 25),
          total: items.length,
          counts: { WAITING: book.length, ENDING: 0, ALL: book.length + 7 },
          endingBy: '2027-01-27',
          page: at,
          pageSize: 25,
        };
        await route.fulfill({ status: 200, json: answer });
      });
      await page.goto('/mandates');
      const list = page.locator('[data-pipeline="mandates"]');
      await expect(page.locator('main')).toContainText(ar('commonLoading'));
      release();
      await expect(list.locator('tbody tr')).toHaveCount(25);
      await expect(list).toContainText(ar('m4LinkShortWrong'));
      // Each view says how many it holds, before it is opened.
      await expect(list.locator('[data-step-count]')).toHaveText([
        '200',
        '0',
        '207',
      ]);
      await expect(
        list.locator('tbody tr').nth(1).getByRole('link').first(),
      ).toHaveAttribute('href', '/mandates?customer=cust-1');
      await expectInsideWindow(page, 'mandates, two hundred rows');
      await page.getByRole('button', { name: ar('commonNext') }).click();
      await expect.poll(() => asked).toContain('WAITING:1');

      await page
        .getByRole('button', { name: ar('m4ViewEnding') })
        .first()
        .click();
      await expect(page.locator('main')).toContainText(ar('m4EmptyEnding'));

      // Not his to open the file: the same tab opens without it, under the customer's name.
      await page.route(`${API}/mandates/customers/cust-1`, json(HELD));
      await page.goto('/mandates?customer=cust-1');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        HELD.customerName,
      );
      await expect(page.getByTestId('mandate-standing')).toBeVisible();
      await expect(page.getByTestId('mandate-ask')).toHaveCount(0);
      await expectInsideWindow(page, 'one customer’s mandates');
      await page.getByTestId('mandates-back').click();
      await expect(list.locator('tbody tr')).toHaveCount(25);

      await page.route(`${API}/mandates?**`, FAULT);
      await page.goto('/mandates');
      await expect(page.locator('main')).toContainText(ar('authGenericError'));

      await mockAuth(page, ['customer.read']);
      await page.goto('/mandates');
      await expect(page.locator('main')).toContainText(
        permissionNameAr('mandate.read') ?? '',
      );
    });

    test('the customer’s file — nothing yet, what is missing first, waiting, in force, and a fault with a way back', async ({
      page,
    }) => {
      await mockAuth(page, FILE_CODES);
      await mockFile(page, HELD);
      await page.goto(FILE);
      const pane = page.getByTestId('customer-pane-mandates');
      await expect(pane.getByTestId('mandate-none')).toContainText(
        ar('m4None'),
      );
      await expect(pane.getByTestId('mandate-none')).toContainText(
        ar('m4NoneNext'),
      );
      await expect(pane.getByTestId('mandate-sms-off')).toHaveText(
        ar('m4SmsOff'),
      );
      // The mailbox is connected, so the temporary paper way is closed (item 13).
      await expectAbsentWithin(pane, (p) => p.getByTestId('mandate-paper'));
      await expectInsideWindow(page, 'file, nothing yet');

      await mockFile(page, {
        ...HELD,
        missing: ['EMAIL', 'IDENTITY'],
        channels: { emailConnected: false, smsEnabled: false },
      });
      await page.goto(FILE);
      await expect(pane.getByTestId('mandate-missing')).toContainText(
        ar('m4MissingEmail'),
      );
      await expect(pane.getByTestId('mandate-missing')).toContainText(
        ar('m4MissingIdentity'),
      );
      await expect(pane.getByTestId('mandate-ask')).toBeDisabled();
      await expect(pane.getByTestId('mandate-mailbox-off')).toBeVisible();
      await expect(pane.getByTestId('mandate-paper')).toBeVisible();

      await mockFile(page, {
        ...HELD,
        mandates: [mandate(), IN_FORCE],
        warnings: [WARNING],
      });
      await page.goto(FILE);
      const waiting = pane.locator('[data-mandate="man-1"]');
      const inForce = pane.locator('[data-mandate="man-2"]');
      await expect(waiting).toContainText(ar('m4StAwaiting'));
      await expect(waiting.getByTestId('mandate-resend')).toBeVisible();
      await expect(inForce).toContainText(ar('m4StInForce'));
      await expect(inForce.getByTestId('mandate-withdraw')).toBeVisible();
      await expect(pane.getByTestId('mandate-warnings')).toContainText(
        ar('m4WarnNoReason'),
      );
      await expectPlainArabic(pane.getByTestId('mandate-warnings'));
      await expectInsideWindow(page, 'file, with a history');

      await mockFile(page, 500);
      await page.goto(FILE);
      await expect(pane).toContainText(ar('authGenericError'));
      await mockFile(page, HELD);
      await pane.getByRole('button').click();
      await expect(pane.getByTestId('mandate-none')).toBeVisible();
    });

    test('the customer’s file — the request says what is missing, a refusal is read inside the panel, and a saved reason goes with its words', async ({
      page,
    }) => {
      await mockAuth(page, FILE_CODES);
      await mockFile(page, { ...HELD, warnings: [WARNING] });
      await page.goto(FILE);
      const pane = page.getByTestId('customer-pane-mandates');
      await pane.getByTestId('mandate-ask').click();
      const panel = page.getByTestId('mandate-request-panel');
      await panel.getByTestId('mandate-send').click();
      await expect(panel).toContainText(
        ar('errChooseFromList', { الخانة: ar('m4Lines') }),
      );
      const lines = await openDropdown(panel.getByTestId('mandate-lines'));
      await lines.locator('[data-pick-option]').first().click();
      await page.keyboard.press('Escape');
      await page.route(
        `${API}/mandates`,
        json({ message: 'Something failed' }, 500),
      );
      await panel.getByTestId('mandate-send').click();
      await expect(panel).toContainText(ar('authGenericError'));
      await expect(panel).not.toContainText('Something failed');
      await expectInsideWindow(page, 'file, request panel');
      await panel
        .getByRole('button', { name: ar('commonClose') })
        .first()
        .click();

      let sent: unknown;
      await page.route(`${API}/mandates/warnings/warn-1/reason`, (route) => {
        sent = route.request().postDataJSON();
        return route.fulfill({ status: 201, json: {} });
      });
      await pane.getByTestId('mandate-write-reason').click();
      await page
        .getByTestId('mandate-reason-panel-text')
        .fill('العميل وافق هاتفياً');
      await page.getByTestId('mandate-reason-panel-save').click();
      await expect(pane.getByTestId('mandate-outcome')).toHaveText(
        ar('m4WarnSaved'),
      );
      expect(sent).toEqual({ reason: 'العميل وافق هاتفياً' });
    });

    test('the customer’s file — a reader who may not ask or withdraw is offered neither', async ({
      page,
    }) => {
      await mockAuth(page, ['customer.read', 'mandate.read']);
      await mockFile(page, {
        ...HELD,
        mandates: [IN_FORCE],
        warnings: [WARNING],
      });
      await page.goto(FILE);
      const pane = page.getByTestId('customer-pane-mandates');
      await expect(pane.getByTestId('mandate-list')).toBeVisible();
      for (const act of [
        'mandate-ask',
        'mandate-paper',
        'mandate-collection',
        'mandate-change',
        'mandate-withdraw',
        'mandate-write-reason',
      ])
        await expectAbsentWithin(pane, (p) => p.getByTestId(act));
    });

    test('the texts — the shipped one, a published one with the older beside it, and a fault', async ({
      page,
    }) => {
      const version = (n: number, by: string | null) => ({
        id: `v-${n}`,
        versionNumber: n,
        bodyAr: `${TEXT} ${n}`,
        publishedAt: '2026-12-01T08:00:00.000Z',
        publishedByNameShown: by,
      });
      await mockAuth(page, ['mandate-text.publish']);
      await page.route(
        `${API}/mandate-text`,
        json({
          texts: [
            {
              kind: 'MANDATE',
              series: [version(2, 'لينا حداد'), version(1, null)],
            },
            {
              kind: 'CLAIMS_COLLECTION',
              series: [version(1, null)],
            },
          ],
        }),
      );
      await page.goto('/consent-text');
      await page.locator('[data-tab="mandate"]').click();
      const text = page.locator('[data-mandate-text="MANDATE"]');
      await expect(text.getByTestId('mandate-text-in-force')).toContainText(
        'لينا حداد',
      );
      await expect(text.getByTestId('mandate-text-older')).toBeVisible();
      await expect(text.getByTestId('mandate-text-body')).toHaveValue(
        `${TEXT} 2`,
      );
      await expectInsideWindow(page, 'mandate text');
      await page.locator('[data-tab="collection"]').click();
      const collection = page.locator(
        '[data-mandate-text="CLAIMS_COLLECTION"]',
      );
      await expect(collection.getByTestId('mandate-text-in-force')).toHaveText(
        ar('m4TextInForceDefault', { رقم: 1 }),
      );
      await expectAbsentWithin(collection, (c) =>
        c.getByTestId('mandate-text-older'),
      );

      await page.route(`${API}/mandate-text`, FAULT);
      await page.goto('/consent-text');
      await page.locator('[data-tab="mandate"]').click();
      await expect(page.locator('main')).toContainText(ar('authGenericError'));
    });

    test('the changed notice — nothing changed, two hundred to tell, the sending counted, and no mailbox', async ({
      page,
    }) => {
      await mockAuth(page, ['privacy-notice.notify']);
      await page.route(
        `${API}/privacy-notice-deliveries`,
        json({ emailConnected: true, notices: [] }),
      );
      await page.goto('/privacy-notices');
      await expect(page.getByTestId('notice-delivery-none')).toContainText(
        ar('m4PnNoneNext'),
      );

      const customers: NoticeCustomer[] = Array.from(
        { length: 200 },
        (_, n) => ({
          id: `cust-${n}`,
          name: n === 0 ? LONG_NAME : `عميل تجريبي ${n}`,
          hasEmail: n !== 1,
          delivery: n === 2 ? 'FAILED' : n === 3 ? 'INTERRUPTED' : 'NONE',
          toldAt: null,
          toldBy: null,
          toldByName: null,
        }),
      );
      const changed = (emailConnected: boolean) =>
        json({
          emailConnected,
          notices: [
            {
              id: 'notice-2',
              touchpoint: 'onboarding_kyc',
              versionNumber: 2,
              publishedAt: '2026-12-01T08:00:00.000Z',
              told: 5,
              notTold: 200,
              noEmail: 1,
            },
          ],
        });
      await page.route(`${API}/privacy-notice-deliveries`, changed(true));
      await page.route(
        `${API}/privacy-notice-deliveries/notice-2/customers?**`,
        json({
          items: customers.slice(0, 25),
          total: 200,
          page: 0,
          pageSize: 25,
        }),
      );
      const asked: unknown[] = [];
      await page.route(
        `${API}/privacy-notice-deliveries/notice-2/send`,
        (route) => {
          asked.push(route.request().postDataJSON());
          return route.fulfill({
            status: 201,
            json:
              asked.length === 1
                ? { sent: 10, failed: 1, stopped: false, next: 'cust-10' }
                : { sent: 4, failed: 0, stopped: false, next: null },
          });
        },
      );
      await page.goto('/privacy-notices');
      const pane = page.getByTestId('notice-delivery');
      await expect(
        pane.getByTestId('notice-customers').locator('li'),
      ).toHaveCount(25);
      await expect(pane.getByTestId('notice-customers')).toContainText(
        ar('m4PnRowNoEmail'),
      );
      await expectInsideWindow(page, 'notice, two hundred customers');
      await pane.getByRole('button', { name: ar('m4PnSend') }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: ar('m4PnSend') })
        .click();
      const outcome = pane.getByTestId('notice-delivery-outcome');
      await expect(outcome).toContainText(ar('m4PnSent', { العدد: 14 }));
      await expect(outcome).toContainText(ar('m4PnFailed', { العدد: 1 }));
      expect(asked).toEqual([{}, { after: 'cust-10' }]);

      await page.route(`${API}/privacy-notice-deliveries`, changed(false));
      await page.goto('/privacy-notices');
      await expect(pane.getByTestId('notice-mailbox-off')).toHaveText(
        ar('m4PnMailboxOff'),
      );
      await expect(
        pane.getByRole('button', { name: ar('m4PnSend') }),
      ).toBeDisabled();

      await page.route(`${API}/privacy-notice-deliveries`, FAULT);
      await page.goto('/privacy-notices');
      await expect(page.locator('main')).toContainText(ar('authGenericError'));
    });

    test('the customer’s page — no session is asked for, a wrong answer, too many, a long name, both answers, and a link that is closed', async ({
      page,
    }) => {
      await page.route(`${API}/**`, json({ message: 'unexpected' }, 404));
      const refreshed: string[] = [];
      await page.route('**/auth/**', (route) => {
        refreshed.push(route.request().url());
        return route.fulfill({ status: 401, json: {} });
      });
      await page.route(
        `${API}/customer-page/open`,
        json({ officeName: 'مكتب النور لوساطة التأمين' }),
      );
      const own = page.getByTestId('customer-page');
      const next = () => page.getByTestId('customer-page-continue').click();
      await page.goto('/customer-page#link-of-a-test');
      await expect(own.getByRole('heading')).toHaveText(
        ar('m4CpTitle', { المكتب: 'مكتب النور لوساطة التأمين' }),
      );
      await next();
      await expect(own).toContainText(
        ar('errRequired', { الخانة: ar('m4CpDigits') }),
      );
      const digits = page.getByTestId('customer-page-digits');
      const refusal = page.getByTestId('customer-page-refusal');
      await page.route(
        `${API}/customer-page/view`,
        json({ code: 'CUSTOMER_LINK_DIGITS_WRONG', params: { العدد: 3 } }, 422),
      );
      await digits.fill('1234');
      await next();
      await expect(refusal).toHaveText(
        ar('drCustomerLinkDigitsWrong', { العدد: 3 }),
      );
      await expect(digits).toHaveValue('');
      await page.route(`${API}/customer-page/view`, json({}, 429));
      await digits.fill('1234');
      await next();
      await expect(refusal).toHaveText(ar('m4CpTooMany'));
      await expectInsideWindow(page, 'customer page, digits');

      await page.route(
        `${API}/customer-page/view`,
        json({
          purpose: 'CONFIRM',
          officeName: 'مكتب النور',
          customerName: LONG_NAME,
          text: `${TEXT} `.repeat(30),
          lines: ['تأمين المركبات', 'التأمين الطبي'],
          startsOn: day(0),
          endsOn: null,
          complaints: {
            title: 'آلية تقديم الشكاوى',
            lead: 'لكم أن تتقدّموا بشكواكم لدى مكتب النور.',
            levels: [
              {
                level: 'OFFICE',
                heading: 'أولاً: لدى مكتب النور',
                lines: [`العنوان: ${LONG_NAME} ${LONG_NAME}`],
              },
              { level: 'INSURER', heading: 'ثانياً', lines: ['سطر'] },
              { level: 'CENTRAL_BANK', heading: 'ثالثاً', lines: ['سطر'] },
            ],
          },
        }),
      );
      await digits.fill('5678');
      await next();
      await expect(
        own.getByTestId('customer-page-lines').locator('li'),
      ).toHaveCount(2);
      // Module 12 item 3: how he may complain, at its three levels, and it holds back no answer.
      const complaints = own.getByTestId('customer-page-complaints');
      await expect(complaints.locator('[data-complaint-level]')).toHaveCount(3);
      await expect(complaints).toContainText('أولاً: لدى مكتب النور');
      await expect(own.getByTestId('customer-page-agree')).toBeEnabled();
      await expectInsideWindow(page, 'customer page, text');

      // A dropped connection keeps the page and says so; the second press goes through.
      await page.route(`${API}/customer-page/answer`, (route) => route.abort());
      await own.getByTestId('customer-page-disagree').click();
      await expect(refusal).toHaveText(ar('m4CpFailed'));
      let answered: unknown;
      await page.route(`${API}/customer-page/answer`, (route) => {
        answered = route.request().postDataJSON();
        return route.fulfill({ status: 200, json: {} });
      });
      await own.getByTestId('customer-page-disagree').click();
      await expect(own.getByTestId('customer-page-done')).toHaveText(
        ar('m4CpDisagreed', { المكتب: 'مكتب النور' }),
      );
      expect(answered).toEqual({
        token: 'link-of-a-test',
        digits: '5678',
        answer: 'DISAGREE',
      });

      // Taking back one mandate while another stands: what still stands is said.
      await page.route(
        `${API}/customer-page/view`,
        json({
          purpose: 'WITHDRAW',
          officeName: 'مكتب النور',
          customerName: LONG_NAME,
          text: TEXT,
          lines: ['التأمين الطبي'],
          startsOn: day(0),
          endsOn: null,
        }),
      );
      await page.route(
        `${API}/customer-page/withdrawal`,
        json({ withdrawn: true, stillInForce: ['تأمين المركبات'] }),
      );
      await page.goto('/customer-page#link-to-take-back');
      await digits.fill('5678');
      await next();
      const takeBack = ar('m4CpWithdraw');
      await own.getByRole('button', { name: takeBack }).click();
      await page
        .getByTestId('customer-page-withdraw')
        .getByRole('button', { name: takeBack })
        .click();
      await expect(own.getByTestId('customer-page-done')).toContainText(
        ar('m4CpStillInForce', { الفروع: 'تأمين المركبات' }),
      );
      await expectInsideWindow(page, 'customer page, taken back');

      await page.route(`${API}/customer-page/open`, json({}, 410));
      await page.goto('/customer-page#another-link');
      await expect(own.getByTestId('customer-page-closed')).toHaveText(
        ar('drCustomerLinkNotUsable'),
      );
      await page.goto('/customer-page');
      await expect(own.getByTestId('customer-page-closed')).toBeVisible();
      expect(refreshed, 'the page asked for a session').toEqual([]);
    });
  });
}
