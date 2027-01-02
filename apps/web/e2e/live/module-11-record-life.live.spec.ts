import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  anchoredTextContents,
  expectAbsentWithin,
  expectNone,
  shellPiecesOutsideWindow,
} from '../support/anchored';
import { A_PDF, apiFor, getJson } from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import {
  liveNationalNumber,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { answerIdentityIfAsked } from '../support/module-11-identity-live';
import { fillDay, officeDay, throughTheRail } from '../support/module-16-live';

/**
 * MODULE 11, PART 1 — THE LIFE OF A RECORD, on the real api: one act per item. Nothing here intercepts
 * a request; the api is asked directly to prepare a record and to prove what a screen says.
 *
 * ⚠️ NOBODY IS ERASED BY THESE ACTS, and that is the product and not a gap: the seven days after an
 * approval are counted by the database, and no act may shorten them. The erasure itself, on the eighth
 * day, is proved on a real database by `apps/api/test/module-11-erasure.e2e-spec.ts`.
 *
 * The people who left are written by `seed-demo-module-11-life.ts`. Pictures go to
 * `docs/screens/module-11/` only when `MODULE_11_PICTURES=1`.
 */
const OUT = path.resolve(__dirname, '../../../../docs/screens/module-11');
const STAMP = Date.now().toString(36);
const WHY = `طلب نسخة من وثيقته القديمة ${STAMP}`;
/** Nine digits: this one reaches a list, where a base-36 stamp can spell a Latin word. */
const NINE = String(Date.now()).slice(-9);

interface Blocked {
  customerId: string;
  customerNumber: number;
  customerName: string;
}
interface Batch {
  id: string;
  status: string;
  createdAt: string;
  items: {
    id: string;
    /** Null on a line that names a lead who never became a customer (owner decision 242/1). */
    customerNumber: number | null;
    state: string;
    customerName: string | null;
  }[];
}

async function atBothWidths(page: Page, name: string): Promise<void> {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() => shellPiecesOutsideWindow(page), {
        message: `«${name}» at ${String(width)}: a piece of the shell is outside`,
      })
      .toEqual([]);
    // A side panel slides in: the picture is taken once it has stopped.
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.playState !== 'running'),
    );
    if (process.env.MODULE_11_PICTURES === '1') {
      await page.screenshot({
        path: path.join(OUT, `live-${name}-${String(width)}.jpg`),
        type: 'jpeg',
        quality: 60,
      });
    }
  }
}

/** A run that stopped between the two approvals leaves its customer named, and the demo has one to name. */
async function freeWhomAStoppedRunLeft(): Promise<void> {
  const due = await read<unknown[]>('manager', '/disposal-batches/due');
  if (due.length > 0) return;
  const batches = await read<Batch[]>('manager', '/disposal-batches');
  const newest = batches
    .filter((b) => b.items.some((i) => i.state === 'OPEN'))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const item = newest?.items.find((i) => i.state === 'OPEN');
  if (!item) return;
  const api = await apiFor('dpo');
  try {
    const res = await api.post(
      `/disposal-batches/${newest.id}/items/${item.id}/cancel`,
      { data: { reason: `جولة سابقة توقفت قبل نهايتها ${STAMP}` } },
    );
    expect(res.ok(), 'the customer of a stopped run is set free').toBe(true);
  } finally {
    await api.dispose();
  }
}

async function read<T>(
  actor: 'manager' | 'compliance' | 'dpo',
  route: string,
): Promise<T> {
  const { status, body } = await getJson<T>(actor, route);
  expect(status, `GET ${route}`).toBe(200);
  return body;
}

async function openRetention(page: Page, tab: string): Promise<void> {
  await throughTheRail(page, '/retention-disposal');
  await openTab(page, tab);
}

test.describe('live — module 11: the life of a record', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('items 1 and 3 — the nine records with their rows, and the four kinds of the anti-laundering record', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/office-records');
    await expect(page.locator('[data-nine-record]')).toHaveCount(9);
    // A number is opened into the rows it counted.
    const nine = page.getByTestId('nine-records');
    const part = nine
      .locator('[data-part]')
      .first()
      .getByRole('button')
      .first();
    await part.click();
    const rows = page.getByTestId('nine-record-rows');
    await expect(rows).toBeVisible();
    await atBothWidths(page, 'nine-records');
    await rows.getByRole('button', { name: 'إغلاق' }).first().click();
    await expect(rows).toBeHidden();

    await openTab(page, 'aml');
    await expect(page.locator('[data-aml-kind]')).toHaveCount(4);
    // How many reports went to the Unit is not said here to anybody (module 15, art. 16/ج).
    await expectAbsentWithin(
      page.locator('[data-aml-kind="UNIT_REPORTS"]'),
      (s) => s.locator('[data-count]'),
    );
    await atBothWidths(page, 'aml-records');

    await openTab(page, 'ownerless');
    await expect(page.getByTestId('ownerless-documents')).toBeVisible();
    await atBothWidths(page, 'ownerless-documents');
    await openTab(page, 'kept');
    await expect(page.getByTestId('kept-longer')).toBeVisible();
  });

  test('items 2 and 4 — whoever left is in no list and no search, is opened for a day with a written reason, and comes back when he returns', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    // The act makes its own former customer and spends nobody the demo seeded (module 18, left from
    // module 11): a customer recorded now, whose one line left the office a year ago. A year, so he
    // is blocked and not due — the erasure acts are left their people.
    const family = `الراحل${NINE}`;
    let customerId = '';
    let customerNumber = 0;
    const sales = await apiFor('sales');
    try {
      const created = await sales.post('/customers', {
        data: {
          customerType: 'INDIVIDUAL',
          givenName: 'سامر',
          familyName: family,
          nationality: 'JO',
          nationalId: liveNationalNumber(),
          dateOfBirth: '1981-05-01',
          contactPhone: '+962790000118',
          contactEmail: `gone.${NINE}@example.test`,
          languagePreference: 'AR',
        },
      });
      expect(created.status(), 'POST /customers').toBe(201);
      ({ id: customerId, customerNumber } = (await created.json()) as {
        id: string;
        customerNumber: number;
      });
      const lines = await sales.get('/insurance-lines');
      expect(lines.status(), 'GET /insurance-lines').toBe(200);
      const [line] = (await lines.json()) as { id: string }[];
      const left = await sales.post('/broker-moves/departures', {
        multipart: {
          customerId,
          lineIds: line.id,
          leftOn: officeDay(-365),
          note: `انتقل إلى وسيط آخر قبل سنة ${NINE}`,
        },
      });
      expect(left.status(), 'POST /broker-moves/departures').toBe(201);
    } finally {
      await sales.dispose();
    }
    const blockedNow = async () =>
      (
        await read<{ items: Blocked[] }>(
          'compliance',
          `/blocked-records?search=${String(customerNumber)}&pageSize=50`,
        )
      ).items.find((r) => r.customerId === customerId);
    // The night has not come: he left, and his file is not blocked yet.
    expect(await blockedNow(), 'blocked before the list was written').toBe(
      undefined,
    );

    await signInLive(page, 'compliance');
    // «حدِّث القائمة الآن» writes tonight's list now, and says how many files are blocked.
    await openRetention(page, 'blocked');
    await page.getByTestId('blocked-refresh').click();
    await expect(page.getByTestId('blocked-done')).toContainText(
      'حُدّثت القائمة',
    );
    const gone = await blockedNow();
    expect(gone, 'he is not blocked after the list was written').toBeDefined();
    const { customerName } = gone!;
    expect(customerName).toContain(family);

    await throughTheRail(page, '/customers');
    const search = page.getByPlaceholder('الاسم أو رقم العميل');
    await search.fill(String(customerNumber));
    await search.press('Enter');
    await settleLive(page);
    await expectNone(
      page.locator(`[data-customer-number="${customerId}"]`),
      page.locator('main'),
    );
    await page.goto(`/customers/${customerId}`);
    await settleLive(page);
    await expect(page.locator('main')).toContainText('هذا الملف محجوب');
    await expect(page.locator('main')).not.toContainText(customerName);

    await openRetention(page, 'blocked');
    await page.getByTestId('blocked-search').fill(String(customerNumber));
    await expect(
      page.locator(`[data-blocked="${String(customerNumber)}"]`),
    ).toContainText(customerName);
    await atBothWidths(page, 'blocked-records');
    await page.getByTestId(`open-blocked-${String(customerNumber)}`).click();
    const panel = page.getByTestId('blocked-panel');
    // Tried empty first: nothing opens without its reason.
    await panel.getByTestId('open-blocked-submit').click();
    await expect(panel).toContainText('أدخل السبب.');
    await panel.getByTestId('open-blocked-basis').selectOption({ index: 1 });
    await panel.getByTestId('open-blocked-reason').fill(WHY);
    await panel.getByTestId('open-blocked-submit').click();
    await expect(page.getByTestId('blocked-done')).toBeVisible();
    await page
      .locator(`[data-blocked="${String(customerNumber)}"]`)
      .getByRole('link')
      .click();
    await settleLive(page);
    await expect(
      page.locator(`[data-customer-number="${customerId}"]`).first(),
    ).toContainText(String(customerNumber));

    // He came back: his file returns to daily work, and stays there.
    await openRetention(page, 'blocked');
    await page.getByTestId('blocked-search').fill(String(customerNumber));
    await page.getByTestId(`return-blocked-${String(customerNumber)}`).click();
    await panel
      .getByTestId('return-blocked-reason')
      .fill(`عاد العميل ويريد عرضاً جديداً ${STAMP}`);
    await panel.getByTestId('return-blocked-submit').click();
    await expect(page.getByTestId('blocked-done')).toBeVisible();
    await throughTheRail(page, '/customers');
    await search.fill(String(customerNumber));
    await search.press('Enter');
    await expect(
      page.locator(`[data-customer-number="${customerId}"]`),
    ).toBeVisible({ timeout: 30_000 });
  });

  test('item 5 — a customer who is due is named and approved by two, waits seven days, and is taken out again with a reason', async ({
    page,
    browser,
  }) => {
    test.setTimeout(420_000);
    await freeWhomAStoppedRunLeft();
    await signInLive(page, 'manager');
    await openRetention(page, 'batches');
    const due = page.getByTestId('due-for-erasure');
    await expect(due, 'nobody is due in the demo').toBeVisible();
    await atBothWidths(page, 'due-for-erasure');
    const row = due.locator('[data-due-customer]').first();
    const number = await row.getAttribute('data-due-customer');
    await row.getByRole('checkbox').check();
    await page.getByTestId('nominate-for-erasure-trigger').click();
    await page
      .getByTestId('nominate-for-erasure')
      .getByRole('button', { name: 'رشّح', exact: true })
      .click();
    const item = page.locator(
      `[data-disposal-item="${String(number)}"][data-state="OPEN"]`,
    );
    await expect(item).toBeVisible({ timeout: 30_000 });

    const all = await read<Batch[]>('manager', '/disposal-batches');
    const batch = all.find((b) =>
      b.items.some((i) => String(i.customerNumber) === number),
    );
    expect(batch, 'the batch just made').toBeDefined();
    const card = page
      .getByTestId('disposal-batches')
      .locator('> li')
      .filter({ has: item });
    await card.getByRole('button', { name: 'اعتماد المدير' }).click();
    await expect(card).toContainText('اعتمده المدير');

    const officerPage = await browser.newPage();
    await signInLive(officerPage, 'dpo');
    await openRetention(officerPage, 'batches');
    await officerPage.getByTestId(`dpo-approve-${batch!.id}-trigger`).click();
    await officerPage
      .getByTestId(`dpo-approve-${batch!.id}`)
      .locator('[data-confirm="true"]')
      .click();
    const waiting = officerPage.getByTestId(`batch-waiting-${batch!.id}`);
    await answerIdentityIfAsked(officerPage, 'dpo', waiting);
    await expect(waiting).toBeVisible({ timeout: 30_000 });
    await atBothWidths(officerPage, 'erasure-waits');
    // Decision 240 — both who approved read in the bell that an erasure waits, and it leads here.
    for (const who of ['manager', 'dpo'] as const) {
      const bell = await read<{ items: { kind: string; href?: string }[] }>(
        who,
        '/notifications',
      );
      expect(
        bell.items.find((i) => i.kind === 'erasure_waiting')?.href,
        `${who} is not told that an erasure waits`,
      ).toContain('/retention-disposal');
    }
    // The database refuses to do it a day early, whoever asks.
    const api = await apiFor('dpo');
    try {
      const early = await api.post(`/disposal-batches/${batch!.id}/execute`);
      expect(early.ok(), 'an erasure ran before its seven days').toBe(false);
    } finally {
      await api.dispose();
    }

    // Either of the two takes him out, and says why.
    await officerPage.getByTestId(`cancel-erasure-${String(number)}`).click();
    const cancel = officerPage.getByTestId('cancel-erasure-panel');
    await cancel
      .getByTestId('cancel-erasure-reason')
      .fill(`طلب العميل بقاء ملفه ${STAMP}`);
    await cancel.getByTestId('cancel-erasure-submit').click();
    await expect(
      officerPage
        .locator(
          `[data-disposal-item="${String(number)}"][data-state="CANCELLED"]`,
        )
        .filter({ hasText: STAMP }),
    ).toBeVisible({ timeout: 30_000 });
    await officerPage.close();
  });

  test('item 8 — a backup is deleted only when the office manager approves the request', async ({
    page,
    browser,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/office-records');
    await openTab(page, 'backups');
    await page.getByTestId('backup-new').click();
    const panel = page.getByTestId('backup-request-panel');
    await panel.getByTestId('backup-send').click();
    await expect(panel).toContainText('أدخل اسم النسخة أو رقمها.');
    const reference = `نسخة تجريبية ${STAMP}`;
    await panel.getByTestId('backup-reference').fill(reference);
    await fillDay(panel, 'backup-taken-on', '2026-01-05');
    await panel
      .getByTestId('backup-reason')
      .fill('نسخة قديمة تجاوزت مدة حفظ النسخ الاحتياطية.');
    await panel.getByTestId('backup-send').click();
    await expect(page.getByTestId('backup-list')).toContainText(reference);

    const boss = await browser.newPage();
    await signInLive(boss, 'manager');
    await throughTheRail(boss, '/office-records');
    await openTab(boss, 'backups');
    const row = boss
      .getByTestId('backup-list')
      .locator('> li')
      .filter({ hasText: reference });
    await row.locator('[data-testid^="backup-answer-"]').click();
    const answer = boss.getByTestId('backup-answer-panel');
    await answer.getByTestId('backup-decision').selectOption({ index: 1 });
    await answer
      .getByTestId('backup-decision-reason')
      .fill('توجد نسخة أحدث منها محفوظة ومجرَّبة.');
    await answer.getByTestId('backup-save-answer').click();
    await expect(answer).toBeHidden({ timeout: 30_000 });
    await atBothWidths(boss, 'backup-deletions');
    await boss.close();
  });

  test('from module 13 — a paper attached to nothing is listed with its days, and is attached from there', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    // An agreement that lacks a paper, and a paper of the same customer that nobody attached.
    interface Agreement {
      id: string;
      customer: { id: string };
      subject: string;
      conditions: Record<string, { paper: unknown }>;
    }
    const { items } = await read<{ items: Agreement[] }>(
      'manager',
      '/co-brokerage-agreements?pageSize=100',
    );
    const lacking = items.find((a) =>
      Object.values(a.conditions).some((c) => c.paper === null),
    );
    expect(lacking, 'no agreement lacks a paper').toBeDefined();
    const api = await apiFor('manager');
    let documentId = '';
    try {
      const stored = await api.post('/co-brokerage-agreements/papers', {
        multipart: { customerId: lacking!.customer.id, file: A_PDF },
      });
      expect(stored.ok(), await stored.text()).toBe(true);
      documentId = ((await stored.json()) as { documentId: string }).documentId;
    } finally {
      await api.dispose();
    }
    const { items: loose } = await read<{
      items: { id: string; documentId: string; daysLeft: number }[];
    }>('manager', '/co-brokerage-agreements/papers/unattached');
    const paper = loose.find((p) => p.documentId === documentId);
    expect(paper?.daysLeft).toBe(7);

    await signInLive(page, 'manager');
    await throughTheRail(page, '/co-brokerage');
    await openTab(page, 'papers');
    const card = page.locator(`[data-loose-paper="${paper!.id}"]`);
    await expect(card).toContainText('7');
    await atBothWidths(page, 'papers-not-attached');
    await card.getByTestId(`attach-paper-${paper!.id}`).click();
    const panel = page.getByTestId('attach-paper-panel');
    await expect(panel.getByTestId('attach-paper-kind')).toBeVisible();
    const kinds = await anchoredTextContents(
      panel.getByTestId('attach-paper-kind').locator('option'),
      panel,
    );
    // The kind this agreement lacks: tried in turn until the agreement is offered.
    for (let at = 1; at < kinds.length; at += 1) {
      await panel.getByTestId('attach-paper-kind').selectOption({ index: at });
      const offered = await anchoredTextContents(
        panel.getByTestId('attach-paper-target').locator('option'),
        panel,
      );
      if (offered.some((o) => o.includes(lacking!.subject))) break;
    }
    await panel.getByTestId('attach-paper-target').selectOption(lacking!.id);
    await panel.getByTestId('attach-paper-submit').click();
    await expect(card).toBeHidden({ timeout: 30_000 });
  });

  test('refused — an employee without the codes meets no door and a refusal in words', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'finance');
    await expectAbsentWithin(page.locator('[data-app-rail]'), (s) =>
      s.locator('a[href="/office-records"]'),
    );
    await page.goto('/office-records');
    await settleLive(page);
    await expect(page.getByTestId('office-records-refused')).toBeVisible();
    await atBothWidths(page, 'office-records-refused');
  });
});
