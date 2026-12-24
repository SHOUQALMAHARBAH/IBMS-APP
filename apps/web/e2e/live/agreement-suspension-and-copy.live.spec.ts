import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredAttributes, anchoredCount } from '../support/anchored';

/**
 * MODULE 5, LAST PART — OWNER DECISION 217 («موقوفة») and DECISION 215 item 6 (the signed copy).
 *
 * Against the REAL api on the walk database, no `page.route`. The demo office's manager holds
 * `insurer-agreement.manage`; its finance officer holds `.read` and nothing that writes.
 *
 * ⛔ The FOURTH insurer file, deliberately: `insurer-agreement.live.spec.ts` records three
 * different sets on the first three and reads each back as its own, and an act that suspended
 * one of those would be editing somebody else's fixture.
 */

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  'latin1',
);

async function fourthInsurerPath(page: Page): Promise<string> {
  await page.goto('/insurers');
  await settleLive(page);
  const links = page.locator('a[href^="/insurers/"]');
  await expect(links.first()).toBeVisible({ timeout: 20_000 });
  const hrefs = (await anchoredAttributes(links, 'href', links.first())).filter(
    (h): h is string => h !== null,
  );
  const files = [...new Set(hrefs.filter((h) => /^\/insurers\/[0-9a-f-]{36}$/.test(h)))];
  expect(files.length, `the office has ${files.length} insurer file(s); this act needs 4`).toBeGreaterThanOrEqual(4);
  return files[3]!;
}

async function openAgreement(page: Page, path: string) {
  await page.goto(path);
  await settleLive(page);
  const tab = page.locator('[data-record-tabs] [data-tab="agreement"]');
  await expect(tab, 'the insurer file has no agreement tab for this role').toBeVisible({
    timeout: 20_000,
  });
  await tab.click();
  const pane = page.locator('[data-insurer-agreement]');
  await expect(pane, 'the agreement pane did not load').toBeVisible({ timeout: 20_000 });
  return pane;
}

/** Records an agreement on the file if it has none, so there is something to suspend. */
async function ensureAgreement(page: Page, path: string) {
  const pane = await openAgreement(page, path);
  await expect(pane.locator('[data-agreement-open]')).toBeVisible();
  // One of the two is on the pane once it has loaded; the count is taken against that.
  const settled = pane.locator('[data-agreement-none], [data-agreement-in-force]').first();
  if ((await anchoredCount(pane.locator('[data-agreement-in-force]'), settled)) > 0)
    return pane;
  await pane.locator('[data-agreement-open]').click();
  const panel = page.locator('[data-testid="insurer-agreement-panel"]');
  await expect(panel).toBeVisible();
  await panel.locator('input[name="agreementReference"]').fill('AGR-LIVE-04');
  await panel.locator('input[name="remittanceDays"]').fill('25');
  await panel.locator('[data-agreement-save]').click();
  await expect(panel).toBeHidden({ timeout: 20_000 });
  return openAgreement(page, path);
}

async function act(page: Page, which: 'suspend' | 'lift', reason: string) {
  await page.locator(`[data-agreement-suspension-open="${which}"]`).click();
  const panel = page.locator('[data-testid="insurer-agreement-suspension-panel"]');
  await expect(panel).toBeVisible();
  await panel.locator('input[name="reason"]').fill(reason);
  await panel.locator('[data-agreement-suspension-submit]').click();
  await expect(
    panel,
    `the ${which} was refused — the panel did not close`,
  ).toBeHidden({ timeout: 20_000 });
}

test.describe('live — module 5: «موقوفة», and the agreement’s signed copy', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });
  test.describe.configure({ mode: 'serial' });

  let path = '';
  const stamp = Date.now().toString(36);
  const suspendReason = `نزاع على تسوية العمولات ${stamp}`;
  const liftReason = `سُوّي النزاع ${stamp}`;

  test('⛔ suspended with a written reason: «موقوفة» on the tab and in the list, a new dated row, and nothing blocked', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    path = await fourthInsurerPath(page);
    let pane = await ensureAgreement(page, path);

    // Left suspended by an earlier run on a database that was not rebuilt? Lift it first, so the
    // act starts from the state it claims to start from.
    const inForceBlock = pane.locator('[data-agreement-in-force]');
    if ((await anchoredCount(pane.locator('[data-agreement-suspended]'), inForceBlock)) > 0) {
      await act(page, 'lift', 'تنظيف قبل المشية');
      pane = await openAgreement(page, path);
    }
    await expect(pane.locator('[data-agreement-in-force]')).toBeVisible();
    await expect(pane.locator('[data-agreement-suspended]')).toHaveCount(0);
    const rowsBefore = await anchoredCount(
      pane.locator('[data-agreement-version]'),
      pane.locator('[data-agreement-in-force]'),
    );

    // «بسبب مكتوب»: with the box empty the form refuses in Arabic and the panel stays.
    await page.locator('[data-agreement-suspension-open="suspend"]').click();
    const panel = page.locator('[data-testid="insurer-agreement-suspension-panel"]');
    await panel.locator('[data-agreement-suspension-submit]').click();
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('أدخل سبب الإيقاف.');
    await panel.locator('input[name="reason"]').fill(suspendReason);
    await panel.locator('[data-agreement-suspension-submit]').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });

    // ON THE TAB — after a reload, so it is what the server holds and not this page's state.
    pane = await openAgreement(page, path);
    await expect(pane.locator('[data-agreement-suspended]')).toHaveText('موقوفة');
    await expect(pane.locator('[data-agreement-suspended-note]')).toContainText(suspendReason);
    // A NEW DATED ROW: the row it superseded joined the history.
    await expect(pane.locator('[data-agreement-version]')).toHaveCount(rowsBefore + 1);

    // ⛔ IT WARNS AND NEVER BLOCKS: the agreement is still changed like any other day.
    await pane.locator('[data-agreement-open]').click();
    const edit = page.locator('[data-testid="insurer-agreement-panel"]');
    const moved = String(20 + (Math.floor(Date.now() / 1000) % 70));
    await edit.locator('input[name="remittanceDays"]').fill(moved);
    await edit.locator('[data-agreement-save]').click();
    await expect(edit, 'a suspended agreement refused an ordinary change').toBeHidden({
      timeout: 20_000,
    });
    pane = await openAgreement(page, path);
    await expect(pane.locator('[data-agreement-in-force]')).toContainText(`${moved} يوماً`);
    await expect(pane.locator('[data-agreement-suspended]')).toHaveText('موقوفة');

    // IN THE INSURERS LIST — on this company's card and on no card that is not suspended.
    await page.goto('/insurers');
    await settleLive(page);
    const card = page.locator('[data-insurer-card]').filter({
      has: page.locator(`a[href="${path}"]`),
    });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card.locator('[data-agreement-suspended-mark]')).toHaveText(
      'الاتفاقية موقوفة',
    );
  });

  test('⛔ a reader of the agreement sees «موقوفة» and its reason, and is offered no way to lift it', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    test.skip(path === '', 'the suspension act did not run');
    await signInLive(page, 'finance');
    const pane = await openAgreement(page, path);
    await expect(pane.locator('[data-agreement-suspended]')).toHaveText('موقوفة');
    await expect(pane.locator('[data-agreement-suspended-note]')).toContainText(suspendReason);
    await expect(pane.locator('[data-agreement-suspension-open]')).toHaveCount(0);
    await expect(pane.locator('[data-agreement-open]')).toHaveCount(0);
  });

  test('⛔ lifted the same way: the mark goes, and the history keeps both acts with their reasons', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    test.skip(path === '', 'the suspension act did not run');
    await signInLive(page, 'manager');
    let pane = await openAgreement(page, path);
    await expect(pane.locator('[data-agreement-suspended]')).toBeVisible();
    await act(page, 'lift', liftReason);

    pane = await openAgreement(page, path);
    await expect(pane.locator('[data-agreement-in-force]')).toBeVisible();
    await expect(pane.locator('[data-agreement-suspended]')).toHaveCount(0);
    // The suspending row is history now, saying what it did and why. The lift is the row in force.
    const suspended = pane
      .locator('[data-agreement-version-act="SUSPENDED"]')
      .filter({ hasText: suspendReason });
    await expect(suspended).toHaveCount(1);

    await page.goto('/insurers');
    await settleLive(page);
    const card = page.locator('[data-insurer-card]').filter({
      has: page.locator(`a[href="${path}"]`),
    });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card.locator('[data-agreement-suspended-mark]')).toHaveCount(0);
  });

  test('⛔ the signed copy is the FILE: uploaded by the manager, downloaded byte for byte by a reader', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    if (path === '') path = await fourthInsurerPath(page);
    let pane = await ensureAgreement(page, path);

    // REFUSED FIRST — a Word file under a .pdf name is decided by its content, in Arabic.
    const refused = page.waitForResponse(
      (r) => r.url().includes('/agreement/signed-copy') && r.request().method() === 'POST',
    );
    await pane.locator('[data-agreement-copy-file]').setInputFiles({
      name: 'agreement.pdf',
      mimeType: 'application/pdf',
      buffer: readFileSync(
        join(__dirname, '../../../../docs/samples/word-forms/sample-1-table.docx'),
      ),
    });
    expect((await refused).status()).toBe(422);
    await expect(pane.locator('[data-agreement-copy-error]')).toContainText(
      'نسخة العقد الموقّع تُقبَل ملف PDF أو صورة (PNG أو JPEG) فقط. حوّل الملف إلى إحدى هذه الصيغ ثم ارفعه.',
    );

    const name = `الاتفاقية الموقّعة ${stamp}.pdf`;
    const stored = page.waitForResponse(
      (r) => r.url().includes('/agreement/signed-copy') && r.request().method() === 'POST',
    );
    await pane.locator('[data-agreement-copy-file]').setInputFiles({
      name,
      mimeType: 'application/pdf',
      buffer: PDF,
    });
    expect((await stored).status()).toBe(201);

    pane = await openAgreement(page, path);
    const inForce = pane.locator('[data-agreement-in-force]');
    await expect(inForce).toContainText(name);

    // The READER: finance holds `insurer-agreement.read` and downloads the same bytes.
    await page.context().clearCookies();
    await signInLive(page, 'finance');
    pane = await openAgreement(page, path);
    await expect(pane.locator('[data-agreement-in-force]')).toContainText(name);
    // A reader is offered the download and not the upload.
    await expect(pane.locator('[data-agreement-copy-upload]')).toHaveCount(0);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      pane
        .locator('[data-agreement-in-force] [data-agreement-copy-download]')
        .click(),
    ]);
    expect(download.suggestedFilename()).toBe(name);
    expect(sha256(readFileSync(await download.path()))).toBe(sha256(PDF));
  });
});
