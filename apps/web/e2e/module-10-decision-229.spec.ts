import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import {
  anchoredCount,
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from './support/anchored';
import {
  CLAIMS_API,
  CLAIM_FILE_URL,
  claimFile,
  claimsPage,
  decidedClaim,
  decision,
  followFacts,
  lightClaim,
  sentClaim,
} from './fixtures/claim-file';
import { translate, type TranslationKey } from '../lib/i18n/translations';

/*
 * MODULE 10 — OWNER DECISION 229, AND WHAT THE MODULE'S OWN PICTURES SHOWED.
 *
 * `docs/decision-229-the-twelve-answers-for-module-10.md` holds the twelve answers; three of them
 * change what was built (5, 11, 12) and the coordinator read ten more things off the twenty-two
 * pictures. Each one that a screen can show has its test here, on routed fixtures; the acts
 * against the real api are `e2e/live/module-10-claims-items.live.spec.ts`.
 *
 * Every expected sentence is sliced from the dictionary through the product's own `translate`.
 */

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const ME_BASE = {
  id: 'user-1',
  email: 'claims@ibms.test',
  fullName: 'لينا حداد',
  languagePreference: 'AR',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  department: null,
  organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles,
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        permissions: permissionsForRoles(roles),
      },
    }),
  );
  await page.route('http://localhost:4000/notifications', (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

async function openFollow(page: Page) {
  const pane = page.getByTestId('claim-tab-follow');
  await expect(pane).toBeVisible();
  return pane;
}

const BOTH = ['CLAIMS_OFFICER', 'BRANCH_DEPARTMENT_MANAGER'];

// ═══════════════════════════════════════════════════════════════════════════════════════════
// PICTURE 1 — a corrected decision does not inherit the first decision's reason.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test("picture 1 — a correction opens with the company's reason EMPTY, and the rest carried over", async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  const refused = decision({
    decision: 'REFUSED',
    approvedAmount: null,
    companyReason: 'الخسارة خارج نطاق التغطية',
  });
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({
      status: 200,
      json: claimFile(
        decidedClaim({}, { decisions: [refused], decisionInForce: refused }),
      ),
    }),
  );
  await page.goto('/claims/clm-1');
  const follow = await openFollow(page);

  // The first decision keeps its own reason, in its own row…
  await expect(follow.getByTestId('claim-decision')).toContainText(
    'الخسارة خارج نطاق التغطية',
  );

  await follow.getByTestId('claim-act-correct').click();
  const panel = page.getByTestId('claim-act-panel');
  await expect(panel).toBeVisible();
  // …and the new one starts with none: it is the reason for THIS decision.
  await expect(panel.getByTestId('claim-field-companyReason')).toHaveValue('');
  // What IS carried: the kind and the date, so a one-field correction is one field.
  await expect(panel.getByTestId('claim-field-decision')).toHaveValue(
    'REFUSED',
  );
  await expect(panel.locator('[data-date-order]').first()).toHaveValue(
    '2026-09-20',
  );
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// ANSWER 5 — closing when the customer cannot be reached.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test('answer 5 — a decided claim offers «close without telling the customer», asks for a written reason, and sends the declaration', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(decidedClaim()) }),
  );
  const sent: unknown[] = [];
  await page.route(`${CLAIMS_API}/clm-1/closure`, async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({
      status: 201,
      json: decidedClaim({ status: 'CLOSED' }),
    });
  });
  await page.goto('/claims/clm-1');
  const follow = await openFollow(page);

  const block = follow.getByTestId('claim-close-unreached');
  await expect(block).toContainText(ar('m10CloseUnreachedWhen'));
  await block.getByTestId('claim-act-closeUnreached').click();

  const panel = page.getByTestId('claim-act-panel');
  await expect(panel).toContainText(ar('m10CloseUnreachedNote'));

  // ⛔ Never a silent close: with no reason the form refuses, under its own box, and sends nothing.
  await panel.getByTestId('claim-act-save').click();
  await expect(panel.getByTestId('claim-field-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toEqual([]);

  const reason = 'اتصلنا به ثلاث مرات خلال أسبوعين والرقم خارج الخدمة.';
  await panel.getByTestId('claim-field-reason').fill(reason);
  await panel.getByTestId('claim-act-save').click();
  await expect.poll(() => sent).toEqual([{ reason, customerNotReached: true }]);
});

test('answer 5 — a claim closed that way reads «أُغلقت بلا تبليغ العميل» on the record and in the list, never plain «مغلقة»', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  const untold = decidedClaim(
    { status: 'CLOSED', closedAt: '2026-10-02T09:00:00.000Z' },
    {
      nextStep: null,
      closedReason: 'تعذّر الوصول إلى العميل بعد ثلاث محاولات.',
      closedWithoutTellingCustomer: true,
    },
  );
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(untold) }),
  );
  await page.route(`${CLAIMS_API}?**`, (route) =>
    route.fulfill({
      status: 200,
      json: claimsPage([untold], { stageCounts: { CLOSED: 1 } }),
    }),
  );

  await page.goto('/claims/clm-1');
  await expect(page.locator('[data-record-status]')).toHaveText(
    ar('m10StateClosedUntold'),
  );
  const follow = await openFollow(page);
  await expect(follow.getByTestId('claim-closed-untold')).toHaveText(
    ar('m10ClosedUntoldLine'),
  );
  // ⛔ …and nothing on it says the customer was told.
  await expectAbsentWithin(follow, (f) => f.locator('[data-claim-notice]'));

  await page.goto('/claims?stage=CLOSED');
  const row = page.locator("[data-pipeline-row='clm-1']");
  await expect(row.locator("[data-claim-status='CLOSED']")).toHaveText(
    ar('m10StateClosedUntold'),
  );
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// ANSWER 2 — a claim settled before the change keeps its old word.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test('answer 2 — a claim settled before module 10 keeps its old word in the list; one decided since reads «قرّرت الشركة»', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  const oldSettled = lightClaim({
    id: 'clm-old',
    status: 'COMPANY_DECIDED',
    follow: followFacts({
      statusBeforeModule10: 'SETTLED',
      decisionInForce: null,
      decisions: [],
    }),
  });
  const decidedSince = decidedClaim({ id: 'clm-new' });
  await page.route(`${CLAIMS_API}?**`, (route) =>
    route.fulfill({
      status: 200,
      json: claimsPage([oldSettled, decidedSince], {
        stageCounts: { COMPANY_DECIDED: 2 },
      }),
    }),
  );
  await page.goto('/claims');
  await expect(
    page.locator(
      "[data-pipeline-row='clm-old'] [data-claim-status='COMPANY_DECIDED']",
    ),
  ).toHaveText(ar('claimStatusSettled'));
  await expect(
    page.locator(
      "[data-pipeline-row='clm-new'] [data-claim-status='COMPANY_DECIDED']",
    ),
  ).toHaveText(ar('m10StateDecided'));
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// ANSWER 11 — the customer's phone and e-mail, for whoever must tell him.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test('answer 11 — the contact the api sends is shown on the record and in the telling panel', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({
      status: 200,
      json: claimFile(decidedClaim(), {
        customerContact: { phone: '+962790000229', email: null },
      }),
    }),
  );
  await page.goto('/claims/clm-1');
  const follow = await openFollow(page);

  const onRecord = follow.getByTestId('claim-customer-contact');
  await expect(onRecord.locator("[data-claim-contact='phone']")).toHaveText(
    '+962790000229',
  );
  // An e-mail the customer's file does not hold SAYS so; it is not a dash.
  await expect(onRecord).toContainText(ar('m10ContactNone'));
  await expect(onRecord).toContainText(ar('m10ContactSource'));

  await follow.getByTestId('claim-act-tell').click();
  const panel = page.getByTestId('claim-act-panel');
  await expect(
    panel
      .getByTestId('claim-tell-contact')
      .locator("[data-claim-contact='phone']"),
  ).toHaveText('+962790000229');
});

test('answer 11 — a reader the api sends no contact to is shown none: no label, no dash', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  // Both shapes a reader without the code can meet: an explicit null, and a body with no field.
  for (const over of [{ customerContact: null }, {}]) {
    await page.route(CLAIM_FILE_URL, (route) =>
      route.fulfill({ status: 200, json: claimFile(decidedClaim(), over) }),
    );
    await page.goto('/claims/clm-1');
    const customer = (await openFollow(page)).getByTestId('claim-customer');
    await expect(customer).toBeVisible();
    await expectAbsentWithin(customer, (c) =>
      c.getByTestId('claim-customer-contact'),
    );
    await expectAbsentWithin(customer, (c) =>
      c.getByText(ar('m10ContactPhone')),
    );
  }
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// ANSWER 12 — the old follow-up alert and its «حلّ» button are off the record.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test('answer 12 — an open follow-up alert on the wire draws nothing on the record; the late line is the one line', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  const late = sentClaim();
  late.followUp = {
    ...late.followUp,
    followUpAlertOpen: true,
    followUpAlerts: [
      {
        id: 'alert-1',
        triggeredAt: '2026-09-25T07:00:00.000Z',
        resolvedAt: null,
      },
    ],
  };
  late.follow = followFacts({
    ...late.follow,
    late: true,
    lateSince: '2026-09-25T07:00:00.000Z',
  });
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(late) }),
  );
  await page.goto('/claims/clm-1');
  const follow = await openFollow(page);
  await expect(follow.getByTestId('claim-late')).toBeVisible();
  await expectAbsentWithin(follow, (f) => f.locator('[data-claim-alert]'));
  await expectAbsentWithin(follow, (f) => f.getByTestId('claim-alert-resolve'));
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// PICTURE 4 — the file control speaks the reader's language.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test('picture 4 — choosing a paper is an Arabic button and an Arabic «no file chosen», and the chosen file is named', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(sentClaim()) }),
  );
  await page.goto('/claims/clm-1');
  await page.getByRole('tab', { name: ar('m10TabPapers') }).click();
  const papers = page.getByTestId('claim-tab-papers');
  await papers.getByTestId('claim-act-upload').click();

  const panel = page.getByTestId('claim-act-panel');
  await expect(panel.getByTestId('claim-field-file-choose')).toHaveText(
    ar('impFileChoose'),
  );
  await expect(panel.getByTestId('claim-field-file-name')).toHaveText(
    ar('impFileNone'),
  );
  // The native control is still THE control — and it takes no room, so its English is not drawn.
  const native = panel.getByTestId('claim-field-file');
  const box = await native.boundingBox();
  expect(
    box === null || box.width <= 1,
    "the browser's own file button is drawn",
  ).toBe(true);

  await native.setInputFiles({
    name: 'تقرير-الحادث.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 fixture'),
  });
  await expect(panel.getByTestId('claim-field-file-name')).toHaveText(
    'تقرير-الحادث.pdf',
  );
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// PICTURES 5 AND 6 — two wordings on the list.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test('pictures 5 and 6 — the strip opens on «كل المفتوحة», and the late filter is «ردّ الشركة» with «الكل» and the late word', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  await page.route(`${CLAIMS_API}?**`, (route) =>
    route.fulfill({
      status: 200,
      json: claimsPage([sentClaim()], { stageCounts: { SENT_TO_COMPANY: 1 } }),
    }),
  );
  await page.goto('/claims');
  const list = page.locator('[data-pipeline="claims"]');
  await expect(list.locator("[data-pipeline-row='clm-1']")).toBeVisible();
  await expect(list.getByText(ar('m10StageAllOpen')).first()).toBeVisible();

  const filter = page.locator('[data-claim-alert-filter]');
  await expect(page.getByLabel(ar('m10ResponseFilterLabel'))).toHaveCount(1);
  await expect(filter.locator('option')).toHaveText([
    ar('m10ResponseFilterAll'),
    ar('m10LateBadge'),
  ]);
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// PICTURE 3 — at 390 the menu is closed behind one button and a claim is a card.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test.describe('picture 3 — on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test('the menu is closed behind one button, opens on it, and the page does not scroll sideways either way', async ({
    page,
  }) => {
    await mockAuth(page, BOTH);
    await page.route(`${CLAIMS_API}?**`, (route) =>
      route.fulfill({
        status: 200,
        json: claimsPage([sentClaim()], {
          stageCounts: { SENT_TO_COMPANY: 1 },
        }),
      }),
    );
    await page.goto('/claims');
    await expect(page.locator("[data-pipeline-row='clm-1']")).toBeVisible();

    const rail = page.locator('[data-app-rail]');
    const menu = rail.locator('[data-rail-menu]');
    await expect(menu).toBeVisible();
    await expect(menu).toHaveText(ar('navOpenMenu'));
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(rail.locator('[data-nav-scroll]')).toBeHidden();
    // Closed, the rail is its head: one line, not a screen of links above the content.
    const closed = await rail.boundingBox();
    expect(
      closed?.height ?? 999,
      'the closed rail is taller than a head',
    ).toBeLessThan(90);

    const sideways = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
    expect(
      await sideways(),
      'closed: the page scrolls sideways',
    ).toBeLessThanOrEqual(1);
    // ⚠️ The measurement above read 0 on a page whose picture was 514px wide: the top bar's last
    // items were off the edge. So the shell's pieces are measured themselves.
    expect(
      await shellPiecesOutsideWindow(page),
      'closed: a piece of the shell is off-screen',
    ).toEqual([]);

    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(menu).toHaveText(ar('navCloseMenu'));
    await expect(rail.locator('[data-nav-scroll]')).toBeVisible();
    expect(
      await sideways(),
      'open: the page scrolls sideways',
    ).toBeLessThanOrEqual(1);
    expect(
      await shellPiecesOutsideWindow(page),
      'open: a piece of the shell is off-screen',
    ).toEqual([]);

    await menu.click();
    await expect(rail.locator('[data-nav-scroll]')).toBeHidden();
  });

  test('a claim is a card: its state, its days waiting and its button are all inside the screen, each with its heading', async ({
    page,
  }) => {
    await mockAuth(page, BOTH);
    await page.route(`${CLAIMS_API}?**`, (route) =>
      route.fulfill({
        status: 200,
        json: claimsPage([sentClaim()], {
          stageCounts: { SENT_TO_COMPANY: 1 },
        }),
      }),
    );
    await page.goto('/claims');
    const row = page.locator("[data-pipeline-row='clm-1']");
    await expect(row).toBeVisible();

    // Every cell of the row is inside the 390px the reader has — none is off to the side.
    const cells = row.locator('td');
    const total = await anchoredCount(cells, row);
    expect(total, 'the row has no cells to measure').toBeGreaterThan(4);
    for (let i = 0; i < total; i += 1) {
      const box = await cells.nth(i).boundingBox();
      expect(box, `cell ${String(i)} is not drawn`).not.toBeNull();
      expect(
        box!.x,
        `cell ${String(i)} starts off-screen`,
      ).toBeGreaterThanOrEqual(-1);
      expect(
        box!.x + box!.width,
        `cell ${String(i)} ends off-screen`,
      ).toBeLessThanOrEqual(391);
    }
    // The state cell carries the column's own heading as its label.
    await expect(
      row.locator(`td[data-cell-label="${ar('claimsQueueColStage')}"]`),
    ).toBeVisible();
    await expect(
      row.locator(`td[data-cell-label="${ar('m10ColWaiting')}"]`),
    ).toBeVisible();
  });
});

test("picture 3 — at a desk width the phone's menu button is not drawn and the rail is its own menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuth(page, BOTH);
  await page.route(`${CLAIMS_API}?**`, (route) =>
    route.fulfill({ status: 200, json: claimsPage([sentClaim()]) }),
  );
  await page.goto('/claims');
  const rail = page.locator('[data-app-rail]');
  await expect(rail.locator('[data-nav-scroll]')).toBeVisible();
  await expect(rail.locator('[data-rail-menu]')).toBeHidden();
});
