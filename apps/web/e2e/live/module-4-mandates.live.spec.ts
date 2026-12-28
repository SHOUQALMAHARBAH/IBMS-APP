/**
 * MODULE 4 — mandates and the customer's own page, one live act per numbered item of the brief.
 *
 * ⛔ No request is intercepted. The customer opens his page in a browser of his own, on a phone, with
 * no session in it. The link comes off the local development switch (item 12), because no demo office
 * has a mailbox connected; what a CONNECTED mailbox changes is proved by the api suite
 * (`apps/api/test/module-4-mandates.e2e-spec.ts`).
 *
 * `MODULE_04_PICTURES=1` also writes the pictures of `docs/screens/module-04/`.
 */
import path from 'node:path';
import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
} from '@playwright/test';
import {
  liveNationalNumber,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { A_PDF, apiFor, getJson } from '../support/broker-relations-live';
import {
  expectAbsentWithin,
  shellPiecesOutsideWindow,
} from '../support/anchored';
import { openDropdown } from '../support/pick';

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-04');

/** Nothing runs off the side at either width; the picture itself only when asked for. */
async function shoot(page: Page, name: string): Promise<void> {
  const before = page.viewportSize();
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    // A side panel slides in: it is measured once it has stopped. The customer's page has no shell.
    if (new URL(page.url()).pathname !== '/customer-page')
      await expect
        .poll(() => shellPiecesOutsideWindow(page), {
          message: `${name} at ${width}`,
        })
        .toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
      `«${name}» at ${width} scrolls sideways`,
    ).toBeLessThanOrEqual(1);
    if (process.env.MODULE_04_PICTURES === '1') {
      await page.waitForTimeout(500);
      const tall = await page.evaluate(() => document.body.scrollHeight);
      await page.screenshot({
        path: path.join(OUT, `${name}-${width}.jpg`),
        type: 'jpeg',
        quality: 60,
        fullPage: true,
        ...(tall > 3200 ? { clip: { x: 0, y: 0, width, height: 3200 } } : {}),
      });
    }
  }
  if (before) await page.setViewportSize(before);
}

interface Made {
  id: string;
  name: string;
  digits: string;
}

async function makeCustomer(label: string): Promise<Made> {
  const nationalId = liveNationalNumber();
  const api = await apiFor('sales');
  try {
    const res = await api.post('/customers', {
      data: {
        customerType: 'INDIVIDUAL',
        givenName: 'سلمى',
        fatherName: 'خليل',
        familyName: label,
        nationality: 'JO',
        nationalId,
        dateOfBirth: '1990-04-12',
        contactPhone: '+962790000044',
        contactEmail: `m4.${nationalId}@example.test`,
        languagePreference: 'AR',
      },
    });
    expect(res.status(), (await res.text()).slice(0, 300)).toBe(201);
    const body = (await res.json()) as { id: string; legalName: string };
    return { id: body.id, name: body.legalName, digits: nationalId.slice(-4) };
  } finally {
    await api.dispose();
  }
}

const pane = (page: Page): Locator =>
  page.getByTestId('customer-pane-mandates');

async function openPane(page: Page, customerId: string): Promise<Locator> {
  await page.goto(`/customers/${customerId}?pane=mandates`);
  await expect(pane(page).getByTestId('mandate-standing')).toBeVisible({
    timeout: 30_000,
  });
  return pane(page);
}

/** Asks for a general mandate over the first lines offered, and answers the customer's link. */
async function askForMandate(page: Page, lines: number): Promise<string> {
  await pane(page).getByTestId('mandate-ask').click();
  const panel = page.getByTestId('mandate-request-panel');
  const list = await openDropdown(panel.getByTestId('mandate-lines'));
  for (let i = 0; i < lines; i += 1)
    await list.locator('[data-pick-option]').nth(i).click();
  await page.keyboard.press('Escape');
  await panel.getByTestId('mandate-send').click();
  await expect(panel).toBeHidden({ timeout: 20_000 });
  const link = pane(page).getByTestId('mandate-dev-link');
  await expect(link).toBeVisible();
  return (await link.getAttribute('href')) ?? '';
}

/** A phone of the customer's own: no cookie, no storage, nothing of the office in it. */
async function customersPhone(browser: Browser, link: string): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const phone = await context.newPage();
  await phone.goto(link);
  return phone;
}

async function giveDigits(phone: Page, digits: string): Promise<void> {
  await phone.getByTestId('customer-page-digits').fill(digits);
  await phone.getByTestId('customer-page-continue').click();
}

const wrongFor = (digits: string) => (digits === '0000' ? '1111' : '0000');

test.describe('live — module 4: mandates and the customer’s own page', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    test.setTimeout(240_000);
  });

  test('items 1 · 6 · 7 · 8 · 9 · 10 · 12 · 14 — asked from the file, read and agreed to on the customer’s own phone', async ({
    page,
    browser,
  }) => {
    const customer = await makeCustomer('الناصر');
    await signInLive(page, 'sales');
    const file = await openPane(page, customer.id);
    await expect(file.getByTestId('mandate-none')).toContainText(
      'لم يُطلَب تفويض من هذا العميل بعد',
    );
    // Items 12 and 14: what is not connected and what is not enabled are both said.
    await expect(file.getByTestId('mandate-mailbox-off')).toContainText(
      'بريد المكتب غير متصل بعد',
    );
    await expect(file.getByTestId('mandate-sms-off')).toContainText(
      'الرسائل النصية غير مفعّلة',
    );
    await shoot(page, '01-file-no-mandate');

    // An empty form says what is missing instead of sending.
    await file.getByTestId('mandate-ask').click();
    const panel = page.getByTestId('mandate-request-panel');
    await expect(panel).toContainText('نوع التفويض');
    await shoot(page, '02-file-request-panel');
    await panel.getByTestId('mandate-send').click();
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: 'إغلاق' }).first().click();

    const link = await askForMandate(page, 2);
    await expect(file.getByTestId('mandate-outcome')).toContainText(
      'لم يصل إلى العميل، لأن بريد المكتب غير متصل',
    );
    await expect(
      file.locator('[data-mandate-state="AWAITING_CUSTOMER"]'),
    ).toBeVisible();
    // The token stays out of every request line: it is after the «#».
    expect(new URL(link).pathname).toBe('/customer-page');
    expect(new URL(link).hash.length).toBeGreaterThan(20);
    await shoot(page, '03-file-waiting');

    // ── the customer ──────────────────────────────────────────────────────────────────────
    const phone = await customersPhone(browser, link);
    const calls: { url: string; authorization: boolean; cookie: boolean }[] =
      [];
    phone.on('request', (request) => {
      if (request.url().includes('/customer-page/')) {
        const headers = request.headers();
        calls.push({
          url: request.url(),
          authorization: 'authorization' in headers,
          cookie: 'cookie' in headers,
        });
      }
    });
    const own = phone.getByTestId('customer-page');
    await expect(own.getByRole('heading')).toContainText('تفويض من');
    // Item 7: the office's name, and nothing about him.
    await expect(own).not.toContainText('سلمى');
    await expect(own).not.toContainText('الناصر');
    await expectAbsentWithin(own, (s) => s.getByTestId('customer-page-text'));
    await shoot(phone, '04-customer-page-digits');

    await giveDigits(phone, wrongFor(customer.digits));
    await expect(own.getByTestId('customer-page-refusal')).toContainText('4');
    await giveDigits(phone, customer.digits);
    await expect(own.getByTestId('customer-page-text')).toBeVisible();
    await expect(own).toContainText('سلمى');
    await expect(
      own.getByTestId('customer-page-lines').locator('li'),
    ).toHaveCount(2);
    await expect(own.getByTestId('customer-page-text')).not.toContainText(
      /حصري|وحيد/,
    );
    // Module 12 item 3: the complaints mechanism, in the office's own name, on his page.
    const complaints = own.getByTestId('customer-page-complaints');
    await expect(complaints.locator('[data-complaint-level]')).toHaveCount(3);
    await expect(complaints).toContainText('البنك المركزي الأردني');
    const read = await own.getByTestId('customer-page-text').innerText();
    await shoot(phone, '05-customer-page-text');
    await own.getByTestId('customer-page-agree').click();
    await expect(own.getByTestId('customer-page-done')).toContainText(
      'سُجِّلت موافقتك',
    );
    await shoot(phone, '06-customer-page-done');
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call.url).not.toContain(new URL(link).hash.slice(1));
      expect(call.authorization, call.url).toBe(false);
      expect(call.cookie, call.url).toBe(false);
    }

    // The link worked once.
    await phone.reload();
    await expect(phone.getByTestId('customer-page-closed')).toBeVisible();
    await shoot(phone, '07-customer-page-closed');
    await phone.context().close();

    // ── the office comes back to the file ─────────────────────────────────────────────────
    await openPane(page, customer.id);
    const row = file.locator('[data-mandate-state="IN_FORCE"]');
    await expect(row).toBeVisible();
    await expect(row.getByTestId('mandate-history')).toContainText(
      'وافق العميل',
    );
    // The text he read is the text that was stored.
    await row.getByTestId('mandate-read-text').locator('summary').click();
    const stored = await row
      .getByTestId('mandate-read-text')
      .locator('p')
      .innerText();
    expect(stored.replace(/\s+/g, ' ')).toBe(read.replace(/\s+/g, ' '));
    await shoot(page, '08-file-in-force');

    // Item 8: no route lets an employee answer for him.
    const api = await apiFor('sales');
    try {
      const forged = await api.post('/customer-page/answer', {
        data: {
          token: new URL(link).hash.slice(1),
          digits: customer.digits,
          answer: 'AGREE',
        },
      });
      expect(forged.status()).toBeGreaterThanOrEqual(400);
    } finally {
      await api.dispose();
    }
  });

  test('items 3 · 5 — withdrawn by the customer or recorded by an employee with no condition, and work without a mandate asks for its reason', async ({
    page,
    browser,
  }) => {
    const customer = await makeCustomer('الزعبي');
    await signInLive(page, 'sales');
    const file = await openPane(page, customer.id);

    // By the customer himself, from a link of his own.
    let phone = await customersPhone(browser, await askForMandate(page, 1));
    await giveDigits(phone, customer.digits);
    await phone.getByTestId('customer-page-agree').click();
    await expect(phone.getByTestId('customer-page-done')).toBeVisible();
    await phone.context().close();

    await openPane(page, customer.id);
    await file.getByTestId('mandate-withdrawal-link').click();
    const withdrawalLink =
      (await file.getByTestId('mandate-dev-link').getAttribute('href')) ?? '';
    phone = await customersPhone(browser, withdrawalLink);
    await giveDigits(phone, customer.digits);
    await expect(phone.getByTestId('customer-page')).toContainText(
      'لا شرط على السحب ولا رسوم',
    );
    await shoot(phone, '09-customer-page-withdrawal');
    await phone
      .getByTestId('customer-page')
      .getByRole('button', { name: 'اسحب التفويض' })
      .click();
    await phone
      .getByRole('dialog')
      .getByRole('button', { name: 'اسحب التفويض' })
      .click();
    await expect(phone.getByTestId('customer-page-done')).toContainText(
      'سُحب تفويضك',
    );
    await phone.context().close();
    await openPane(page, customer.id);
    await expect(file.locator('[data-mandate-state="WITHDRAWN"]')).toHaveCount(
      1,
    );

    // Recorded by an employee, with the note left empty: there is no condition.
    phone = await customersPhone(browser, await askForMandate(page, 1));
    await giveDigits(phone, customer.digits);
    await phone.getByTestId('customer-page-agree').click();
    await expect(phone.getByTestId('customer-page-done')).toBeVisible();
    await phone.context().close();
    await openPane(page, customer.id);
    await file.getByTestId('mandate-withdraw').click();
    await page.getByTestId('mandate-withdraw-panel-save').click();
    await expect(file.locator('[data-mandate-state="WITHDRAWN"]')).toHaveCount(
      2,
    );
    await shoot(page, '10-file-withdrawn');

    // Work without a mandate: a demo opportunity whose customer has none for the line.
    const ready = await getJson<{
      items: { id: string; customerId?: string }[];
    }>('placement', '/opportunities?readyForRfq=true&pageSize=50');
    let opportunityId = '';
    let line = '';
    for (const candidate of [...ready.body.items].reverse()) {
      const lines = await getJson<{ insuranceLine: string }[]>(
        'placement',
        `/rfqs/available-lines?opportunityId=${candidate.id}`,
      );
      for (const option of lines.body) {
        const standing = await getJson<{ gap: string | null }>(
          'placement',
          `/mandates/standing?operation=REQUEST_QUOTES&subjectId=${candidate.id}&insuranceLine=${encodeURIComponent(option.insuranceLine)}`,
        );
        if (standing.body.gap !== null) {
          opportunityId = candidate.id;
          line = option.insuranceLine;
          break;
        }
      }
      if (opportunityId) break;
    }
    expect(opportunityId, 'no opportunity ready without a mandate').not.toBe(
      '',
    );

    await signInLive(page, 'placement');
    await page.goto(`/rfqs/new?opportunityId=${opportunityId}`);
    await settleLive(page);
    await page.locator('#insuranceLine').selectOption(line);
    await expect(page.getByTestId('mandate-gap')).toBeVisible({
      timeout: 20_000,
    });
    const companies = page.locator('fieldset input[type="checkbox"]');
    for (let i = 0; i < 3; i += 1) await companies.nth(i).check();
    const create = page.getByRole('button', { name: 'إنشاء طلب عرض الأسعار' });
    // Pressed without the reason, the form names the box and stays.
    await create.click();
    await expect(page.getByTestId('mandate-reason')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await shoot(page, '11-quotes-without-mandate');
    const reason = `العميل مسافر ووافق هاتفياً ${Date.now().toString(36)}`;
    await page.getByTestId('mandate-reason').fill(reason);
    // ⛔ A warning, never a block: the request is created.
    await create.click();
    await page.waitForURL(/\/rfqs\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const rfqId = page.url().split('/').pop()!;
    const rfq = await getJson<{
      opportunity?: { customer?: { id: string }; customerId?: string };
      customer?: { id: string };
    }>('placement', `/rfqs/${rfqId}`);
    expect(rfq.status).toBe(200);
    const customerId =
      rfq.body.customer?.id ??
      rfq.body.opportunity?.customer?.id ??
      rfq.body.opportunity?.customerId ??
      '';
    expect(customerId, JSON.stringify(rfq.body).slice(0, 400)).not.toBe('');
    // The placement officer may not open the customer's file: the same tab stands without it.
    await page.goto(`/mandates?customer=${customerId}`);
    await expect(file.getByTestId('mandate-warnings')).toContainText(reason);
    await shoot(page, '12-file-warnings');
  });

  test('item 2 — the mandate text is published in versions beside the consent text, and the next customer reads the new one', async ({
    page,
  }) => {
    await signInLive(page, 'compliance');
    await page.goto('/consent-text');
    await page.locator('[data-tab="mandate"]').click();
    const text = page.locator('[data-mandate-text="MANDATE"]');
    const box = text.getByTestId('mandate-text-body');
    await expect(box).not.toHaveValue('');
    const before = await box.inputValue();
    expect(before).not.toMatch(/حصري|وحيد/);
    await shoot(page, '13-mandate-text');
    const stamp = Date.now().toString(36);
    await box.fill(`${before}\nنسخة المشية ${stamp}.`);
    await text.getByTestId('mandate-text-publish').click();
    await expect(text.getByTestId('mandate-text-published')).toBeVisible();
    await expect(text.getByTestId('mandate-text-older')).toBeVisible();

    const customer = await makeCustomer('العبادي');
    await signInLive(page, 'sales');
    const file = await openPane(page, customer.id);
    await file.getByTestId('mandate-ask').click();
    const panel = page.getByTestId('mandate-request-panel');
    await panel.getByTestId('mandate-text-to-show').locator('summary').click();
    await expect(panel.getByTestId('mandate-text-to-show')).toContainText(
      stamp,
    );
  });

  test('items 4 · 13 — a collection mandate is a signed paper and never a link; a paper is marked «ورقي» and opened again', async ({
    page,
  }) => {
    const customer = await makeCustomer('المومني');
    await signInLive(page, 'sales');
    const file = await openPane(page, customer.id);

    // The link's own form does not offer the collection kind.
    await file.getByTestId('mandate-ask').click();
    const request = page.getByTestId('mandate-request-panel');
    await expect(request.getByTestId('mandate-kind')).toBeVisible();
    await expect(request).not.toContainText('تحصيل المطالبات');
    await request.getByRole('button', { name: 'إغلاق' }).first().click();

    for (const kind of ['mandate-paper', 'mandate-collection'] as const) {
      await file.getByTestId(kind).click();
      const panel = page.getByTestId('mandate-paper-panel');
      const lines = await openDropdown(panel.getByTestId('mandate-lines'));
      await lines.locator('[data-pick-option]').first().click();
      await page.keyboard.press('Escape');
      // Without the paper it is refused.
      await panel.getByTestId('mandate-paper-save').click();
      const missing = panel.getByText('أدخل الورقة الموقّعة.');
      await expect(missing).toBeVisible();
      await panel.locator('input[type="file"]').setInputFiles(A_PDF);
      await expect(missing).toBeHidden();
      if (kind === 'mandate-collection')
        await shoot(page, '14-collection-paper-panel');
      await panel.getByTestId('mandate-paper-save').click();
      await expect(panel).toBeHidden({ timeout: 20_000 });
    }
    const rows = file.locator('[data-mandate-state="IN_FORCE"]');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('ورقي');
    await expect(rows.first()).toContainText('تحصيل المطالبات');
    const download = page.waitForEvent('download');
    await rows.first().getByTestId('mandate-open-paper').click();
    expect((await download).suggestedFilename()).toContain('.pdf');
    await shoot(page, '15-file-papers');
  });

  test('a claims employee may not open the customer’s file, and asks for the mandate from the list', async ({
    page,
  }) => {
    const customer = await makeCustomer('العبادي');
    await signInLive(page, 'claims');
    await page.goto('/mandates');
    await settleLive(page);
    await page.getByTestId('mandates-choose-customer').click();
    const choose = page.getByTestId('mandates-choose-panel');
    // Nothing chosen: refused under its box.
    await choose.getByRole('button', { name: 'افتح تفويضاته' }).click();
    await expect(choose).toContainText('أدخل العميل.');
    await choose
      .locator('[data-entity-search-term="customer"]')
      .fill(customer.name);
    // By his own record: another act of this file makes a customer of the same name.
    await choose
      .locator(`[data-entity-search-option="${customer.id}"]`)
      .click();
    await shoot(page, '19-choose-customer');
    await choose.getByRole('button', { name: 'افتح تفويضاته' }).click();
    await page.waitForURL(new RegExp(`/mandates\\?customer=${customer.id}`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      customer.name,
    );
    await expect(pane(page).getByTestId('mandate-standing')).toBeVisible();
    expect(await askForMandate(page, 1)).toContain('/customer-page#');
    await shoot(page, '20-one-customer');
    await page.getByTestId('mandates-back').click();
    await expect(
      page.locator('[data-pipeline="mandates"] tbody tr').first(),
    ).toBeVisible();
  });

  test('item 7 — five wrong answers close the link, the office is told, and a new link is sent from the file', async ({
    page,
    browser,
  }) => {
    const customer = await makeCustomer('الخصاونة');
    await signInLive(page, 'sales');
    const file = await openPane(page, customer.id);
    const link = await askForMandate(page, 1);
    const phone = await customersPhone(browser, link);
    for (const left of ['4', '3', '2', '1']) {
      await giveDigits(phone, wrongFor(customer.digits));
      await expect(phone.getByTestId('customer-page-refusal')).toContainText(
        left,
      );
    }
    await giveDigits(phone, wrongFor(customer.digits));
    await expect(phone.getByTestId('customer-page-closed')).toBeVisible();
    await phone.context().close();

    await page.goto('/');
    await settleLive(page);
    const bell = await getJson<{ items: { kind: string; count: number }[] }>(
      'sales',
      '/notifications',
    );
    expect(
      bell.body.items.find((item) => item.kind === 'mandate_link_closed')
        ?.count,
    ).toBeGreaterThanOrEqual(1);
    await page.goto('/mandates');
    const listed = page
      .locator('[data-pipeline="mandates"] tbody tr')
      .filter({ hasText: 'الخصاونة' })
      .first();
    await expect(listed).toContainText('أُغلق بعد خمس محاولات', {
      timeout: 20_000,
    });
    await shoot(page, '16-mandates-waiting');
    await listed.getByRole('link').first().click();
    await expect(file.getByTestId('mandate-standing')).toBeVisible();
    await expect(
      file.locator('[data-mandate-link="WRONG_ATTEMPTS"]'),
    ).toBeVisible();
    await file.getByTestId('mandate-resend').click();
    await expect(file.getByTestId('mandate-dev-link')).toBeVisible();
    await expect(file.locator('[data-mandate-link="OPEN"]')).toBeVisible();
  });

  test('the list of mandates — waiting, about to end, and all of them', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await page.goto('/');
    await settleLive(page);
    // Reached from the menu, not typed.
    await page
      .getByRole('navigation')
      .getByRole('button', { name: 'العملاء', exact: true })
      .click();
    await page.locator('nav a[href="/mandates"]').first().click();
    const list = page.locator('[data-pipeline="mandates"]');
    await expect(list.locator('tbody tr').first()).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole('button', { name: 'تقترب من الانتهاء' }).click();
    await expect(list.locator('tbody tr').first()).toContainText('سارٍ');
    await shoot(page, '17-mandates-ending');
    await page.getByRole('button', { name: 'كل التفويضات' }).click();
    await expect(list).toContainText('مسحوب');
  });

  test('item 15 — the customers not yet told of a changed privacy notice, and the one act that tells them', async ({
    page,
  }) => {
    await signInLive(page, 'dpo');
    await page.goto('/privacy-notices');
    await page.locator('[data-tab="tell"]').click();
    const told = page.getByTestId('notice-delivery');
    await expect(told.getByTestId('notice-not-told')).toBeVisible();
    await expect(
      told.getByTestId('notice-customers').locator('li').first(),
    ).toBeVisible();
    // No mailbox, so nothing is sent and the screen says why.
    await expect(told.getByTestId('notice-mailbox-off')).toContainText(
      'بريد المكتب غير متصل',
    );
    await expect(
      told.getByRole('button', { name: 'أرسل الإشعار إلى من لم يُبلَّغ' }),
    ).toBeDisabled();
    await shoot(page, '18-privacy-notice-tell');
  });

  test('without its codes the tab, the list and the text are not offered, and the api refuses', async ({
    page,
  }) => {
    await signInLive(page, 'finance');
    await page.goto('/mandates');
    await expect(page.locator('main')).toContainText('رؤية التفويضات');
    const refused = await getJson<unknown>('finance', '/mandates?view=ALL');
    expect(refused.status).toBe(403);
    const text = await getJson<unknown>('finance', '/mandate-text');
    expect(text.status).toBe(403);
  });
});
