import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { shellPiecesOutsideWindow } from '../support/anchored';
import {
  apiFor,
  freshCustomers,
  getJson,
  type LiveCustomer,
} from '../support/broker-relations-live';
import { openTab } from '../support/claims-live';
import {
  ensureEnrolled,
  LIVE_API_URL,
  liveStackReason,
  nextUnspentCode,
  passwordFor,
  settleLive,
  signInLive,
  signInNewOfficeAdminLive,
} from '../support/live';
import { fillDay, officeDay, throughTheRail } from '../support/module-16-live';
import { identityPanel, proveIdentity } from '../support/module-11-identity';

/**
 * MODULE 11 items 12 and 13 — A CUSTOMER'S RIGHTS OVER HIS DATA, AND THE OFFICE'S COPY OF ITS OWN, on
 * the real api. Nothing here intercepts a request; the api is asked directly only to prepare a record
 * and to prove what a screen says.
 *
 * Pictures go to `docs/screens/module-11/` only when `MODULE_11_PICTURES=1`.
 */
const OUT = path.resolve(__dirname, '../../../../docs/screens/module-11');
const STAMP = Date.now().toString(36);
/** A long page is very tall on a phone: such a picture is cut here. */
const TALLEST_PICTURE = 3600;

async function atBothWidths(page: Page, name: string): Promise<void> {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    // A panel and a tab's underline move for 320 ms.
    await page.waitForFunction(() =>
      document
        .getAnimations()
        // One that never ends is a mark that pulses, not a panel on its way in.
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .every((a) => a.playState !== 'running'),
    );
    await expect
      .poll(() => shellPiecesOutsideWindow(page), {
        message: `«${name}» at ${String(width)}: a piece of the shell is outside`,
      })
      .toEqual([]);
    const [overflow, tall] = await page.evaluate(() => [
      document.documentElement.scrollWidth - window.innerWidth,
      document.documentElement.scrollHeight,
    ]);
    expect(
      overflow,
      `«${name}» at ${String(width)} is wider than its window`,
    ).toBeLessThanOrEqual(1);
    if (process.env.MODULE_11_PICTURES !== '1') continue;
    // A side panel slides in: the picture is taken once it has stopped.
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.playState !== 'running'),
    );
    await page.screenshot({
      path: path.join(OUT, `live-${name}-${String(width)}.jpg`),
      type: 'jpeg',
      quality: 60,
      fullPage: true,
      ...(tall > TALLEST_PICTURE
        ? { clip: { x: 0, y: 0, width, height: TALLEST_PICTURE } }
        : {}),
    });
  }
}

/** The answer, or the failure with what the api said. */
async function ok<T>(
  answer: ReturnType<APIRequestContext['post']>,
  what: string,
): Promise<T> {
  const res = await answer;
  const text = await res.text();
  expect(
    res.ok(),
    `${what} answered ${res.status()}: ${text.slice(0, 300)}`,
  ).toBe(true);
  return (text === '' ? null : JSON.parse(text)) as T;
}

/** Logs a request through the panel of the list, and opens it on its own page. */
async function logAndOpen(
  page: Page,
  customer: LiveCustomer,
  type: string,
  words: string,
): Promise<string> {
  await throughTheRail(page, '/dsr');
  await page.getByTestId('dsr-new').click();
  const panel = page.getByTestId('dsr-form');
  await panel
    .locator('[data-entity-search-term="dataSubject"]')
    .fill(customer.legalName.trim());
  const option = page.locator(`[data-entity-search-option="${customer.id}"]`);
  await expect(option).toBeVisible({ timeout: 20_000 });
  await option.click();
  await panel.locator('select[name="type"]').selectOption(type);
  await panel.locator('textarea').first().fill(words);
  const logged = page.waitForResponse(
    (r) => r.url().endsWith('/dsr') && r.request().method() === 'POST',
  );
  await panel.locator('button[type="submit"]').last().click();
  const answer = await logged;
  expect(answer.status(), await answer.text()).toBe(201);
  const { id } = (await answer.json()) as { id: string };
  await expect(panel).toBeHidden({ timeout: 30_000 });
  await page.getByTestId(`dsr-open-${id}`).click();
  await expect(page.getByTestId('dsr-request-head')).toContainText(
    customer.legalName.trim(),
    { timeout: 30_000 },
  );
  return id;
}

async function verifyAndStart(page: Page): Promise<void> {
  await page
    .getByTestId('dsr-verification-means')
    .fill('البطاقة الشخصية');
  await page.getByTestId('dsr-verify').click();
  await page.getByTestId('dsr-start').click();
  await expect(page.getByTestId('dsr-outcome-form')).toBeVisible({
    timeout: 30_000,
  });
}

async function answer(
  page: Page,
  outcome: 'DONE' | 'REFUSED',
  reason: string,
): Promise<Locator> {
  const card = page.getByTestId('dsr-outcome');
  await card.getByTestId('dsr-outcome-choice').selectOption(outcome);
  await card.getByTestId('dsr-outcome-reason').fill(reason);
  await card.getByTestId('dsr-outcome-save').click();
  const written = card.locator(`[data-dsr-outcome="${outcome}"]`);
  await expect(written).toContainText(reason, { timeout: 30_000 });
  return written;
}

/** The demo office's tax audit holds its invoices: a customer who has one is under a court hold, and
 * the answer about him is that, whatever his period says. */
async function oneWithoutAnInvoice(): Promise<LiveCustomer> {
  for (const customer of await freshCustomers(10)) {
    const { status, body } = await getJson<{ total: number }>(
      'finance',
      `/invoices?customerId=${customer.id}&open=false`,
    );
    expect(status, 'GET /invoices').toBe(200);
    if (body.total === 0) return customer;
  }
  throw new Error('each of the first ten customers has an invoice');
}

test.describe('live — module 11: his rights over his data, and the office’s copy', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 12 — a request to hide his data: his marketing consent is taken back on the request’s page, and the outcome says so', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const [customer] = await freshCustomers(1);
    const api = await apiFor('dpo');
    let consentId = '';
    try {
      const consent = await ok<{ id: string }>(
        api.post('/consent-records', {
          data: {
            customerId: customer.id,
            purpose: 'MARKETING',
            granted: true,
            channel: 'IN_PERSON',
          },
        }),
        'POST /consent-records',
      );
      consentId = consent.id;
    } finally {
      await api.dispose();
    }
    await signInLive(page, 'dpo');
    await logAndOpen(
      page,
      customer,
      'RESTRICTION',
      `لا أريد أن تُستعمل بياناتي في العروض ${STAMP}`,
    );
    await verifyAndStart(page);
    const row = page.locator(`[data-dsr-consent="${consentId}"]`);
    await expect(row).toHaveAttribute('data-stands', 'true');
    await atBothWidths(page, 'dsr-hiding');
    await row.getByRole('button').click();
    await page
      .getByTestId(`dsr-consent-withdraw-${consentId}`)
      .getByRole('button', { name: 'اسحبها' })
      .click();
    await expect(row).toHaveAttribute('data-stands', 'false', {
      timeout: 30_000,
    });
    const written = await answer(
      page,
      'DONE',
      `توقّف إرسال العروض إليه ${STAMP}`,
    );
    await expect(written).toContainText('سُحبت موافقته على التسويق');
    await atBothWidths(page, 'dsr-answered');
  });

  test('item 12 — a request to erase: the law’s years in plain words, not due yet, refused with its reason, and nothing is erased', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const customer = await oneWithoutAnInvoice();
    await signInLive(page, 'dpo');
    await logAndOpen(page, customer, 'DELETION', `أريد محو بياناتي ${STAMP}`);
    await verifyAndStart(page);
    const card = page.getByTestId('dsr-erasure');
    await expect(card.locator('[data-erasure-answer]')).toHaveAttribute(
      'data-erasure-answer',
      'NOT_DUE',
    );
    await expect(card).toContainText('لا يقصّر هذه المدّة');
    await atBothWidths(page, 'dsr-erasure');
    // «Done» is not true of a file that is still here, and the api says so.
    const outcome = page.getByTestId('dsr-outcome');
    await outcome.getByTestId('dsr-outcome-choice').selectOption('DONE');
    await outcome
      .getByTestId('dsr-outcome-reason')
      .fill(`مُحيت بياناته ${STAMP}`);
    await outcome.getByTestId('dsr-outcome-save').click();
    await expect(outcome.getByRole('alert').first()).toBeVisible({
      timeout: 30_000,
    });
    await answer(page, 'REFUSED', `ملفه داخل مدّة الحفظ القانونية ${STAMP}`);
    await expect(page.getByTestId('dsr-request-head')).toContainText(
      customer.legalName.trim(),
    );
  });

  test('item 12 — a request to see his data gives a file, and one to correct them opens his own file', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const [, , customer] = await freshCustomers(3);
    await signInLive(page, 'dpo');
    await logAndOpen(page, customer, 'ACCESS', `أريد نسخة من بياناتي ${STAMP}`);
    await verifyAndStart(page);
    await expect(page.getByTestId('dsr-copy-sections')).not.toHaveText('');
    await atBothWidths(page, 'dsr-copy');
    const saved = page.waitForEvent('download', { timeout: 90_000 });
    await page.getByTestId('dsr-copy-download').click();
    // The proof he gave at sign-in runs out after a while: asked again, he answers, and the file comes.
    const panel = identityPanel(page);
    await Promise.race([saved, panel.waitFor()]);
    if (await panel.isVisible())
      await proveIdentity(page, {
        password: await passwordFor('dpo'),
        code: await nextUnspentCode('dpo', await ensureEnrolled('dpo')),
      });
    const download = await saved;
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    const bytes = readFileSync(await download.path());
    expect(bytes.subarray(0, 2).toString('latin1')).toBe('PK');
    await expect(page.getByTestId('dsr-copy-taken')).toBeVisible({
      timeout: 30_000,
    });
    await answer(page, 'DONE', `سُلّمت النسخة إليه بيده ${STAMP}`);

    await logAndOpen(page, customer, 'CORRECTION', `رقم هاتفي تغيّر ${STAMP}`);
    await atBothWidths(page, 'dsr-correction');
    await expect(page.getByTestId('dsr-open-customer')).toHaveAttribute(
      'href',
      `/customers/${customer.id}`,
    );
  });

  test('longer keeping — the consent carries its purpose and its last day, and his file is then kept until that day', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const kept = await getJson<{ customerId: string }[]>(
      'dpo',
      '/retention-notices/keeping-consents',
    );
    const customer = (await freshCustomers(8))
      .slice(3)
      .find((c) => !kept.body.some((k) => k.customerId === c.id))!;
    const purpose = `ليجد مطالباته القديمة إذا عاد ${STAMP}`;
    const until = officeDay(900);
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/consent');
    await page.getByTestId('consent-new').click();
    const form = page.locator('[data-consent-capture]').first();
    await form
      .locator('[data-entity-search-term="dataSubject"]')
      .fill(customer.legalName.trim());
    await page.locator(`[data-entity-search-option="${customer.id}"]`).click();
    await form
      .locator('select[name="purpose"]')
      .selectOption('KEEPING_RECORDS_LONGER');
    await form.getByTestId('consent-stated-purpose').fill(purpose);
    await fillDay(form, 'consent-valid-until', until);
    await form.locator('[data-consent-box="processing"]').check();
    await form.locator('[data-consent-channel-option="IN_PERSON"]').check();
    await atBothWidths(page, 'consent-longer-keeping');
    await form.locator('button[type="submit"]').click();
    await expect(
      page.locator('[data-longer-keeping="stands"]').filter({
        hasText: purpose,
      }),
    ).toHaveCount(1, { timeout: 30_000 });

    await throughTheRail(page, '/retention-disposal');
    await openTab(page, 'notices');
    const row = page
      .locator('[data-keeping-consent]')
      .filter({ hasText: purpose });
    await expect(row).toBeVisible({ timeout: 30_000 });
    await row.getByRole('button').click();
    const panel = page.getByTestId('keep-longer-form');
    await panel
      .getByTestId('keep-longer-note')
      .fill(`طلب أن يجد مطالباته القديمة ${STAMP}`);
    await atBothWidths(page, 'keeping-longer');
    await panel.getByTestId('keep-longer-save').click();
    await expect(page.getByTestId('keeping-consents-saved')).toBeVisible({
      timeout: 30_000,
    });
    await expect(row.getByRole('button')).toHaveCount(0);
  });

  test('item 13 — an office registered today, an old session: the copy is asked for with a reason, made in the background, and handed over after a second proof', async ({
    page,
  }) => {
    test.setTimeout(480_000);
    const office = await signInNewOfficeAdminLive(page);
    const api = await playwrightRequest.newContext({
      baseURL: LIVE_API_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${office.accessToken}` },
    });
    try {
      // A new office's one person builds the role he needs and takes it, as a real one does first.
      const role = await ok<{ id: string }>(
        api.post('/rbac/roles', {
          data: {
            name: 'OFFICE_OWNER',
            nameAr: 'صاحب المكتب',
            nameEn: 'Office owner',
            permissionCodes: ['office-data.export'],
          },
        }),
        'POST /rbac/roles',
      );
      await ok(
        api.post(`/admin/users/${office.administratorUserId}/roles`, {
          data: { roleId: role.id },
        }),
        'POST /admin/users/:id/roles',
      );
      // One minute, so the session of this act is old when the file is taken.
      await ok(
        api.put('/auth/security-config', { data: { stepUpMaxAgeMinutes: 1 } }),
        'PUT /auth/security-config',
      );
    } finally {
      await api.dispose();
    }
    const signedInAt = Date.now();
    await page.reload();
    await settleLive(page);
    await throughTheRail(page, '/settings/office-copy');
    await expect(page.getByTestId('office-copy-none')).toBeVisible();
    await expect(page.getByTestId('office-copy-never')).toContainText(
      'كلمات المرور',
    );
    await atBothWidths(page, 'office-copy-empty');

    await page.getByTestId('office-copy-settings-open').click();
    const settings = page.getByTestId('office-copy-settings-panel');
    await settings.getByTestId('office-copy-format').selectOption('CSV');
    await settings.getByTestId('office-copy-days').fill('10');
    await settings.getByTestId('office-copy-settings-save').click();
    await expect(settings).toBeHidden({ timeout: 30_000 });
    await expect(page.getByTestId('office-copy-settings')).toContainText('10');

    await page.getByTestId('office-copy-new').click();
    const form = page.getByTestId('office-copy-new-form');
    await form
      .getByTestId('office-copy-reason')
      .fill(`ينتقل المكتب إلى نظام آخر ${STAMP}`);
    await form.getByTestId('office-copy-start').click();
    const card = page.locator('[data-office-copy]').filter({ hasText: STAMP });
    // Nobody presses anything: the page itself asks until the copy is ready.
    await expect(card).toHaveAttribute('data-copy-state', 'READY', {
      timeout: 180_000,
    });
    await atBothWidths(page, 'office-copy-ready');

    await expect
      .poll(() => Date.now() - signedInAt, {
        timeout: 90_000,
        intervals: [5_000],
      })
      .toBeGreaterThan(65_000);
    await card
      .locator('[data-copy-part="CONTENTS"]')
      .getByRole('button')
      .click();
    const proofForm = identityPanel(page);
    await expect(proofForm).toBeVisible({ timeout: 30_000 });
    await atBothWidths(page, 'second-proof');
    const proof = await office.secondProof();
    const saved = page.waitForEvent('download', { timeout: 60_000 });
    await proveIdentity(page, proof);
    const bytes = readFileSync(await (await saved).path());
    expect(bytes.length).toBeGreaterThan(100);
    await expect(proofForm).toBeHidden();
  });
});
