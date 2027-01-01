import { expect, test, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

import { translate, type TranslationKey } from '../lib/i18n/translations';
import { pickEntity } from './support/pick-entity';
import { mockSignedIn } from './support/signed-in';
import {
  LONG_CUSTOMER,
  manyRows,
  sentMessage,
  sheet,
  statementRecord,
  statementRow,
} from './support/statement-fixture';

/**
 * MODULE 17 — the statement of account on the office's side and on the customer's, and the list of what
 * customers were sent. What the figures are, and what a link opens, is proved on the real api in
 * `module-17-statement.e2e-spec.ts` and `live/module-17-customer.live.spec.ts`.
 */
const API = 'http://localhost:4000';
const PREPARE = 'customer-statement.prepare';
const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);
const WIDTHS = [1440, 390] as const;

const listed = (items: { id: string }[], total = items.length) => ({
  items,
  total,
  page: 0,
  pageSize: 25,
});
async function answer(page: Page, path: string, body: unknown, status = 200) {
  await page.route(`${API}${path}`, (route) =>
    route.fulfill({ status, json: body }),
  );
}
const staysInside = async (page: Page, what: string) =>
  expect
    .poll(
      () =>
        page.evaluate(() => {
          const col = document.querySelector('[data-app-content]');
          return Math.max(
            document.documentElement.scrollWidth - window.innerWidth,
            col ? col.scrollWidth - col.clientWidth : 0,
          );
        }),
      { message: what },
    )
    .toBeLessThanOrEqual(0);
async function accessible(page: Page, scope: string) {
  const found = await new AxeBuilder({ page }).include(scope).analyze();
  expect(
    found.violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
    ),
  ).toEqual([]);
}
const picture = async (page: Page, name: string) => {
  if (process.env.MODULE_17_LOOK)
    await page.screenshot({
      path: `${process.env.MODULE_17_LOOK}/${name}.png`,
      fullPage: true,
    });
};

for (const width of WIDTHS) {
  test(`the list says what became of each statement, and its other states, at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockSignedIn(page, [PREPARE, 'customer-statement.schedule.manage']);
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    const at = '2026-12-31T08:10:00.000Z';
    const message = (state: 'SENT' | 'FAILED' | 'MAY_HAVE_ARRIVED') => [
      { id: 'm', at, state, byName: 'لينا حداد' },
    ];
    await page.route(`${API}/customer-statements?**`, async (route) => {
      await held;
      await route.fulfill({
        json: listed(
          [
            statementRow({ messages: message('SENT') }),
            statementRow({ id: 'st-2', messages: message('FAILED') }),
            statementRow({ id: 'st-3', messages: message('MAY_HAVE_ARRIVED') }),
            statementRow({
              id: 'st-4',
              scheduled: true,
              messages: message('SENT'),
              link: {
                expiresAt: at,
                openedAt: at,
                readableUntil: at,
                closedByWrongAnswers: false,
                neverLeft: false,
              },
            }),
            statementRow({
              id: 'st-5',
              handOvers: [
                {
                  id: 'h',
                  handedOn: '2026-12-31',
                  channel: 'IN_PERSON',
                  recordedByName: 'لينا حداد',
                },
              ],
            }),
            statementRow({ id: 'st-6' }),
          ],
          212,
        ),
      });
    });
    await page.goto('/customer-statements');
    await expect(page.locator('[data-pipeline="statements"]')).toBeVisible();
    const list = page.locator('[data-pipeline="statements"]');
    await expect(list.getByText(LONG_CUSTOMER)).toHaveCount(0);
    release();
    for (const key of [
      'm17StStateSent',
      'm17StStateFailed',
      'm17StStateMayHaveArrived',
      'm17StOpened',
      'm17StHandedOver',
      'm17StNotGivenYet',
      'm17StBySchedule',
    ] as const)
      await expect(
        list.getByText(ar(key), { exact: true }).first(),
      ).toBeVisible();
    await staysInside(page, 'the list');
    await picture(page, `list-${width}`);

    await answer(page, '/customer-statements?**', listed([]));
    await page.getByTestId('statements-search').fill('لا أحد');
    await expect(list).toContainText(ar('m17StEmptySearch'));
    await page.getByTestId('statements-search').fill('');
    await expect(list).toContainText(ar('m17StEmpty'));
    await answer(page, '/customer-statements?**', { message: 'boom' }, 500);
    await page.getByTestId('statements-search').fill('سامر');
    await expect(page.getByText(ar('authGenericError'))).toBeVisible();
  });

  test(`one statement: its sheet, its large type and how it reached him, at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockSignedIn(page, [PREPARE]);
    await answer(
      page,
      '/customer-statements/st-1',
      statementRecord({ sheet: manyRows(200) }),
    );
    await page.goto('/customer-statements/st-1');
    const own = page.getByTestId('statement-sheet');
    await expect(
      own.getByRole('rowheader', { name: '200 من 200' }),
    ).toBeVisible();
    await expect(page.getByTestId('statement-reached')).toContainText(
      ar('m17StReachedNobody'),
    );
    await staysInside(page, 'two hundred instalments');
    await answer(page, '/customer-statements/st-1', statementRecord());
    await page.reload();
    await expect(own).toBeVisible();
    // A narrow sheet is cards, and is still a table for whoever hears it.
    await expect(own.getByRole('table')).toHaveCount(3);
    await expect(own.getByRole('columnheader')).toHaveCount(15);
    await accessible(page, '[data-testid="statement-sheet"]');
    await staysInside(page, 'one statement');
    await picture(page, `record-${width}`);

    await page.getByTestId('statement-hand-over-open').click();
    await picture(page, `hand-over-${width}`);
    await staysInside(page, 'the hand-over panel');
  });

  test(`the customer opens it with four characters, once, at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route(`${API}/**`, (route) =>
      route.fulfill({ status: 404, json: {} }),
    );
    const asked: string[] = [];
    page.on('request', (request) => {
      if (request.url().startsWith(API)) asked.push(request.url());
    });
    await answer(page, '/customer-page/statement/open', {
      officeName: 'مكتب النور لوساطة التأمين',
    });
    await page.goto('/customer-page/statement#link-of-a-test');
    const own = page.getByTestId('customer-page');
    await expect(own).toContainText('مكتب النور لوساطة التأمين');
    await expect(page).toHaveTitle(/مكتب النور/);
    await expect(page.getByTestId('customer-page-before')).toHaveText(
      ar('m17CpOnce'),
    );
    // Before the digits, nothing about the customer.
    await expect(own).not.toContainText(LONG_CUSTOMER);
    await accessible(page, 'main');
    await staysInside(page, 'the digits');
    await picture(page, `digits-${width}`);

    const digits = page.getByTestId('customer-page-digits');
    await answer(
      page,
      '/customer-page/statement/view',
      { code: 'CUSTOMER_LINK_DIGITS_WRONG', params: { العدد: '4' } },
      422,
    );
    await digits.fill('1111');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('customer-page-refusal')).toBeVisible();

    await answer(page, '/customer-page/statement/view', {
      officeName: 'مكتب النور لوساطة التأمين',
      sheet: sheet(),
      readableUntil: '2027-01-03T08:12:00.000Z',
      files: { regular: btoa('%PDF-1.7 a'), large: btoa('%PDF-1.7 b') },
    });
    await digits.fill('4321');
    await page.keyboard.press('Enter');
    const paper = page.getByTestId('statement-sheet');
    await expect(paper.getByRole('heading', { level: 1 })).toHaveText(
      'كشف حساب',
    );
    await expect(own).toContainText(ar('m17CpKeepIt').split('{الوقت}')[0]);
    await expect(own).toContainText('2027');
    await accessible(page, 'main');
    await staysInside(page, 'the statement');
    await picture(page, `opened-${width}`);

    const saved = page.waitForEvent('download');
    await page.getByTestId('statement-save').click();
    expect((await saved).suggestedFilename()).toBe(
      `${ar('m17CpFileName')}.pdf`,
    );

    // Large type grows the words, and nothing leaves the window.
    const size = (at: Locator) =>
      at.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    const before = await size(paper.getByRole('cell').first());
    await page.getByTestId('statement-large').click();
    expect(await size(paper.getByRole('cell').first())).toBeGreaterThan(
      before * 1.4,
    );
    await staysInside(page, 'large type');
    await accessible(page, 'main');
    await picture(page, `opened-large-${width}`);
    // ⛔ No session is asked for, and nothing outside the two routes of this page.
    expect([...new Set(asked)].sort()).toEqual([
      `${API}/customer-page/statement/open`,
      `${API}/customer-page/statement/view`,
    ]);
  });

  test(`what customers were sent: four views, each with its figure, at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockSignedIn(page, ['customer-message.read', PREPARE]);
    const counts = { ALL: 214, FAILED: 1, MAY_HAVE_ARRIVED: 1, SENT: 212 };
    await page.route(`${API}/customer-messages?**`, (route) => {
      const stage = new URL(route.request().url()).searchParams.get('stage');
      const all = [
        sentMessage(),
        sentMessage({
          id: 'm-2',
          kind: 'mandate_request',
          state: 'FAILED',
          about: { type: 'Mandate', id: 'man-1' },
        }),
        sentMessage({
          id: 'm-3',
          kind: 'policy_end_notice',
          state: 'MAY_HAVE_ARRIVED',
          about: { type: 'Policy', id: 'pol-1' },
        }),
        sentMessage({
          id: 'm-4',
          kind: 'claim_decision',
          channel: 'PHONE',
          at: '2026-12-30',
          about: { type: 'Claim', id: 'cl-1' },
        }),
      ];
      const items =
        stage === 'ALL' ? all : all.filter((m) => m.state === stage);
      return route.fulfill({ json: { ...listed(items, 214), counts } });
    });
    await page.goto('/customer-messages');
    const list = page.locator('[data-pipeline="customer-messages"]');
    for (const key of [
      'm17StKindStatement',
      'm17MsKindMandate',
      'm17MsKindPolicyEnd',
      'm17MsKindClaim',
      'm17MsChPhone',
      'm17MsTold',
    ] as const)
      await expect(
        list.getByText(ar(key), { exact: true }).first(),
      ).toBeVisible();
    await staysInside(page, 'the list of messages');
    await picture(page, `messages-${width}`);
    await page
      .getByRole('button', { name: new RegExp(ar('m17StStateFailed')) })
      .first()
      .click();
    await expect(list.getByText(ar('m17MsKindMandate'))).toBeVisible();
    await expect(list.getByText(ar('m17MsKindClaim'))).toHaveCount(0);
    // A reader who may not open mandates is given no link to one.
    await expect(list.locator('a[href^="/mandates"]')).toHaveCount(0);
  });
}

test('a new statement: an empty form says what is missing, and a saved one opens', async ({
  page,
}) => {
  await mockSignedIn(page, [PREPARE]);
  await answer(page, '/customer-statements?**', listed([]));
  await page.goto('/customer-statements');
  await page.getByTestId('statements-new').click();
  const panel = page.getByTestId('statement-new-panel');
  await panel.getByTestId('statement-to').fill('');
  await panel.getByTestId('statement-prepare').click();
  await expect(panel.getByTestId('statement-to')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await panel.getByTestId('statement-from').fill('2026-01-01');
  await panel.getByTestId('statement-to').fill('2026-12-31');
  await pickEntity(
    page,
    'customer',
    { id: 'cust-1', legalName: 'سامر العلي', customerNumber: 41 },
    { route: `${API}/customers/search**`, term: 'سامر' },
  );
  await panel.getByText(ar('m17StLargeType')).click();
  let body: unknown;
  await page.route(`${API}/customer-statements`, (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { id: 'st-1' } });
  });
  await answer(page, '/customer-statements/st-1', statementRecord());
  await panel.getByTestId('statement-prepare').click();
  await expect(page).toHaveURL(/\/customer-statements\/st-1$/);
  expect(body).toEqual({
    customerId: 'cust-1',
    from: '2026-01-01',
    to: '2026-12-31',
    largeType: true,
  });
});

test('a sending that was cut off is asked about before another goes', async ({
  page,
}) => {
  await mockSignedIn(page, [PREPARE]);
  let now = statementRecord();
  await page.route(`${API}/customer-statements/st-1`, (route) =>
    route.fulfill({ json: now }),
  );
  const sent: unknown[] = [];
  await page.route(`${API}/customer-statements/st-1/send`, (route) => {
    sent.push(route.request().postDataJSON());
    if (sent.length > 1)
      return route.fulfill({ status: 201, json: { outcome: 'SENT' } });
    now = statementRecord({
      mayHaveArrived: { at: '2026-12-31T08:10:00.000Z', byName: 'لينا حداد' },
    });
    return route.fulfill({ status: 500, json: { message: 'boom' } });
  });
  await page.goto('/customer-statements/st-1');
  await page.getByTestId('statement-send-open').click();
  const panel = page.getByTestId('statement-send-panel');
  await panel.getByTestId('statement-send').click();
  await expect(
    panel.getByTestId('statement-send-again-question'),
  ).toContainText(ar('m17MsgAgainQuestion'));
  await expect(panel.getByTestId('statement-send')).toHaveText(
    ar('m17MsgSendAgain'),
  );
  await panel.getByTestId('statement-send').click();
  await expect(page.getByTestId('statement-send-outcome')).toContainText(
    ar('m4OutcomeSent'),
  );
  expect(sent).toEqual([{ evenIfArrived: false }, { evenIfArrived: true }]);
});

test('a sending that failed after one that arrived says that the link he holds is closed', async ({
  page,
}) => {
  await mockSignedIn(page, [PREPARE]);
  const message = (id: string, state: 'SENT' | 'FAILED') => ({
    id,
    at: '2026-12-31T08:10:00.000Z',
    state,
    byName: 'لينا حداد',
  });
  await page.route(`${API}/customer-statements/st-1`, (route) =>
    route.fulfill({
      json: statementRecord({
        messages: [message('m-2', 'FAILED'), message('m-1', 'SENT')],
        link: {
          expiresAt: '2027-01-07T08:10:00.000Z',
          openedAt: null,
          readableUntil: null,
          closedByWrongAnswers: false,
          neverLeft: true,
        },
      }),
    }),
  );
  await page.goto('/customer-statements/st-1');
  await expect(page.getByTestId('statement-reached')).toContainText(
    ar('m17StLinkNeverLeft'),
  );
});

test('a slower answer to an older search does not cover the newer one', async ({
  page,
}) => {
  await mockSignedIn(page, [PREPARE]);
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  let slowAsked = false;
  let slowAnswered = false;
  await page.route(`${API}/customer-statements?**`, async (route) => {
    const q = new URL(route.request().url()).searchParams.get('q');
    if (q === 'بطيء') {
      slowAsked = true;
      await held;
    }
    await route.fulfill({
      json: listed([
        statementRow({
          customer: {
            id: 'c-1',
            name: q === 'بطيء' ? 'عميل البحث القديم' : 'عميل البحث الجديد',
            number: 7,
          },
        }),
      ]),
    });
    if (q === 'بطيء') slowAnswered = true;
  });
  await page.goto('/customer-statements');
  const list = page.locator('[data-pipeline="statements"]');
  await expect(list.getByText('عميل البحث الجديد').first()).toBeVisible();
  await page.getByTestId('statements-search').fill('بطيء');
  await expect.poll(() => slowAsked).toBe(true);
  await page.getByTestId('statements-search').fill('سريع');
  await page.waitForResponse((res) =>
    decodeURIComponent(res.url()).includes('سريع'),
  );
  release();
  await expect.poll(() => slowAnswered).toBe(true);
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => done(null))),
  );
  await expect(list.getByText('عميل البحث الجديد').first()).toBeVisible();
  await expect(list.getByText('عميل البحث القديم')).toHaveCount(0);
});

test('on a demo with no mailbox the sending is offered, and says that the link stays on this screen', async ({
  page,
}) => {
  await mockSignedIn(page, [PREPARE]);
  await page.route(`${API}/customer-statements/st-1`, (route) =>
    route.fulfill({
      json: statementRecord({
        sending: {
          mailboxConnected: false,
          linkIsShownHere: true,
          missing: [],
        },
        messages: [
          {
            id: 'm',
            at: '2026-12-31T08:10:00.000Z',
            state: 'FAILED',
            byName: 'لينا حداد',
          },
        ],
        link: {
          expiresAt: '2027-01-07T08:10:00.000Z',
          openedAt: '2026-12-31T08:12:00.000Z',
          readableUntil: '2027-01-03T08:12:00.000Z',
          closedByWrongAnswers: false,
          neverLeft: false,
        },
      }),
    }),
  );
  await page.goto('/customer-statements/st-1');
  // The message did not leave, and the link was opened all the same: both are said.
  await expect(page.getByTestId('statement-reached')).toContainText(
    ar('m17StStateFailed'),
  );
  await expect(page.getByTestId('statement-reached')).toContainText(
    'فتحه العميل',
  );
  await page.getByTestId('statement-send-open').click();
  const send = page.getByTestId('statement-send-panel');
  await expect(send).toContainText(ar('m17StLinkShownHere'));
  await expect(send.getByTestId('statement-send')).toBeEnabled();
});

test('with no mailbox it is downloaded and its handing over is recorded', async ({
  page,
}) => {
  await mockSignedIn(page, [PREPARE]);
  let now = statementRecord({
    sending: {
      mailboxConnected: false,
      linkIsShownHere: false,
      missing: ['EMAIL'],
    },
  });
  await page.route(`${API}/customer-statements/st-1`, (route) =>
    route.fulfill({ json: now }),
  );
  await page.goto('/customer-statements/st-1');
  await page.getByTestId('statement-send-open').click();
  const send = page.getByTestId('statement-send-panel');
  await expect(send.getByTestId('statement-send-stopped')).toHaveCount(2);
  await expect(send.getByTestId('statement-send')).toBeDisabled();
  await expect(send).toContainText(ar('m17StOrByHand'));
  await send.getByRole('button', { name: ar('commonClose') }).click();

  await page.route(`${API}/customer-statements/st-1/file?large=true`, (route) =>
    route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.7' }),
  );
  const saved = page.waitForEvent('download');
  await page.getByTestId('statement-download-large').click();
  expect((await saved).suggestedFilename()).toBe(
    `${ar('m17CpFileNameLarge')}.pdf`,
  );

  await page.getByTestId('statement-hand-over-open').click();
  const hand = page.getByTestId('statement-hand-over-panel');
  await hand.getByTestId('statement-hand-over-save').click();
  await expect(hand.getByTestId('statement-hand-over-channel')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await hand
    .getByTestId('statement-hand-over-channel')
    .selectOption('IN_PERSON');
  let body: unknown;
  await page.route(`${API}/customer-statements/st-1/hand-overs`, (route) => {
    body = route.request().postDataJSON();
    now = {
      ...now,
      handOvers: [
        {
          id: 'h-1',
          handedOn: '2026-12-31',
          channel: 'IN_PERSON',
          recordedByName: 'لينا حداد',
        },
      ],
    };
    return route.fulfill({ status: 201, json: { id: 'h-1' } });
  });
  await hand.getByTestId('statement-hand-over-save').click();
  await expect(page.getByTestId('statement-reached')).toContainText(
    ar('m17StHandedOver'),
  );
  expect(body).toMatchObject({ channel: 'IN_PERSON' });
});

test('his consent is recorded and taken back', async ({ page }) => {
  await mockSignedIn(page, [PREPARE]);
  let now = statementRecord();
  await page.route(`${API}/customer-statements/st-1`, (route) =>
    route.fulfill({ json: now }),
  );
  await page.route(
    `${API}/customer-statements/customers/cust-1/email-consent`,
    (route) => {
      now = statementRecord({
        consent: {
          givenOn: '2026-12-31',
          takenBy: 'PHONE',
          recordedByName: 'لينا حداد',
        },
      });
      return route.fulfill({ status: 201, json: { id: 'c-1' } });
    },
  );
  await page.route(
    `${API}/customer-statements/customers/cust-1/email-consent/withdrawal`,
    (route) => {
      now = statementRecord();
      return route.fulfill({ status: 201, json: { withdrawn: true } });
    },
  );
  await page.goto('/customer-statements/st-1');
  const card = page.getByTestId('statement-consent');
  await expect(card).toContainText(ar('m17EmNone'));
  await card.getByTestId('consent-open').click();
  const panel = page.getByTestId('statement-consent-panel');
  await panel.getByTestId('consent-taken-by').selectOption('PHONE');
  await panel.getByTestId('consent-save').click();
  await expect(card).toContainText(ar('m17EmPhone'));
  await card.getByTestId('consent-open').click();
  await panel.getByTestId('consent-save').click();
  await expect(card).toContainText(ar('m17EmNone'));
});

test('the office chooses the automatic sending, and whoever only chooses sees that alone', async ({
  page,
}) => {
  await mockSignedIn(page, ['customer-statement.schedule.manage']);
  let every = 'OFF';
  await page.route(`${API}/customer-statements/schedule`, (route) => {
    if (route.request().method() === 'PUT')
      every = (route.request().postDataJSON() as { every: string }).every;
    return route.fulfill({
      json: {
        every,
        setAt: null,
        customersWhoAgreed: 2,
        mailboxConnected: false,
      },
    });
  });
  await page.goto('/customer-statements');
  await expect(page.getByTestId('schedule-agreed')).toHaveText(
    'وافق عميلان على البريد الإلكتروني.',
  );
  await expect(page.getByTestId('schedule-mailbox-off')).toBeVisible();
  await expect(page.locator('[data-pipeline="statements"]')).toHaveCount(0);
  await page.getByTestId('schedule-every').selectOption('MONTHLY');
  await page.getByTestId('schedule-save').click();
  await expect(page.getByTestId('schedule-saved')).toHaveText(
    ar('m17ScSavedOn'),
  );
  expect(every).toBe('MONTHLY');
  await page.reload();
  await expect(page.getByTestId('schedule-every')).toHaveValue('MONTHLY');
});

test('without the permission the screens say which one is missing, and ask nothing', async ({
  page,
}) => {
  await mockSignedIn(page, ['customer.read']);
  const asked: string[] = [];
  page.on('request', (request) => {
    if (/customer-(statements|messages)/.test(request.url()))
      if (request.url().startsWith(API)) asked.push(request.url());
  });
  for (const [path, act] of [
    ['/customer-statements', 'm17StRefusalAct'],
    ['/customer-statements/st-1', 'm17StRefusalAct'],
    ['/customer-messages', 'm17MsRefusalAct'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator('main').getByText(ar(act))).toBeVisible();
  }
  expect(asked).toEqual([]);
});

test('an English file is greeted and read in English', async ({ page }) => {
  await page.route(`${API}/**`, (route) =>
    route.fulfill({ status: 404, json: {} }),
  );
  await answer(page, '/customer-page/statement/open', {
    officeName: 'Al Nour Insurance Brokerage',
  });
  await page.goto('/customer-page/statement?language=en#link-of-a-test');
  const own = page.getByTestId('customer-page');
  await expect(own).toContainText(translate('EN', 'm17CpOnce'));
  await expect(own.locator('xpath=ancestor::div[@lang="en"]')).toHaveCount(1);
});
