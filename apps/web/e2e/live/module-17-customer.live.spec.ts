import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import { anchoredTexts, expectAbsentWithin } from '../support/anchored';
import {
  LIVE_API_URL,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { fillDay, officeDay, throughTheRail } from '../support/module-16-live';
import {
  aCustomer,
  collectedPortalPolicy,
  customersPhone,
  fillStatement,
  giveDigits,
  invoicesOf,
  preparedByRoute,
  sendAndTakeLink,
  shoot,
  stamp,
  wrongFor,
  type StatementCustomer,
} from '../support/module-17-live';
import { answerOf, LIVE_COMPANY_ONE } from '../support/module-19-live';
import { read, send } from '../support/module-7-live';

/**
 * MODULE 17 — WHAT THE CUSTOMER RECEIVES, on the running system: the statement of account, the message
 * that carries it, his own page, the paper, and the office's list of what was sent. ⛔ Nothing here
 * intercepts a request.
 */

const ar = (key: TranslationKey) => translate('AR', key);

/** One customer with money on his policy, made once for the acts that read him. */
let shared:
  | (Awaited<ReturnType<typeof collectedPortalPolicy>> & {
      customer: { id: string; legalName: string };
      digits: string;
    })
  | null = null;

async function aPayingCustomer() {
  if (shared === null) {
    const made = await collectedPortalPolicy(
      LIVE_COMPANY_ONE,
      `شركة السنابل ${stamp()} للتجارة`,
    );
    const { registrationNumber } = await read<{ registrationNumber: string }>(
      'sales',
      `/customers/${made.journey.customer.id}`,
    );
    shared = {
      ...made,
      customer: made.journey.customer,
      digits: registrationNumber.slice(-4),
    };
  }
  return shared;
}

const openStatement = async (page: Page, id: string): Promise<void> => {
  await page.goto(`/customer-statements/${id}`);
  await settleLive(page);
  await expect(page.getByTestId('statement-sheet')).toBeVisible({
    timeout: 30_000,
  });
};

/** The figure beside a line of the statement's summary, as it is printed. */
const summaryLine = (page: Page, label: string) =>
  page
    .locator('[data-statement-summary] tr')
    .filter({ hasText: label })
    .locator('td')
    .first();

/** Latin words, which an Arabic paper must not hold. An address, a number and a reference are not words. */
const latinWords = (text: string): string[] =>
  text
    .replace(/[\p{Cf}]/gu, '')
    .replace(/\S+@\S+/gu, ' ')
    .match(/(?<![\w-])[A-Za-z]{3,}(?![\w-])/gu) ?? [];

test.describe('live — module 17: what the customer receives', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    test.setTimeout(420_000);
  });

  test('the full act — his money is collected, his statement is prepared from the menu, sent, opened by him on his phone, and the office reads that it was opened', async ({
    page,
    browser,
  }) => {
    const him = await aPayingCustomer();
    await signInLive(page, 'finance');
    await throughTheRail(page, '/customer-statements');
    await page.getByTestId('statements-new').click();
    const panel = await fillStatement(page, him.customer);
    await shoot(page, 'statement-new');
    await panel.getByTestId('statement-prepare').click();
    await expect(page.getByTestId('statement-record')).toBeVisible({
      timeout: 40_000,
    });
    const sheet = page.getByTestId('statement-sheet');
    await expect(sheet).toContainText(him.customer.legalName);
    await expect(sheet).toContainText(him.policyNumber);
    await shoot(page, 'statement-record');
    const address = page.url();

    // Left and come back: it is the same paper.
    await throughTheRail(page, '/customer-statements');
    await page.getByTestId('statements-search').fill(him.customer.legalName);
    await page
      .locator('[data-pipeline="statements"]')
      .getByText(him.customer.legalName)
      .first()
      .click();
    await page.waitForURL(address);
    await expect(sheet).toContainText(him.policyNumber);

    const link = await sendAndTakeLink(page);
    await shoot(page, 'statement-sent');
    const phone = await customersPhone(browser, link);
    try {
      const door = phone.getByTestId('customer-page');
      await expect(door).toBeVisible({ timeout: 30_000 });
      await expect(door).not.toContainText(him.customer.legalName);
      await shoot(phone, 'customer-page-before');
      await giveDigits(phone, him.digits);
      const his = phone.getByTestId('statement-sheet');
      await expect(his).toBeVisible({ timeout: 40_000 });
      await expect(his).toContainText(him.policyNumber);
      await shoot(phone, 'customer-page-statement');
      const saved = phone.waitForEvent('download');
      await phone.getByTestId('statement-save').click();
      const file = readFileSync(await (await saved).path());
      expect(file.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    } finally {
      await phone.context().close();
    }

    await openStatement(page, address.split('/').pop() ?? '');
    await expect(page.getByTestId('statement-reached')).toContainText(
      'فتحه العميل',
    );
    await throughTheRail(page, '/customer-messages');
    await page.getByTestId('messages-search').fill(him.customer.legalName);
    // One message went to him, so one row is left: a first row alone would also pass before the
    // search has answered, over the whole office's list.
    const hisRows = page.locator(
      '[data-pipeline="customer-messages"] tbody tr',
    );
    await expect(hisRows).toHaveCount(1, { timeout: 20_000 });
    await expect(hisRows).toContainText('كشف حساب');
    await shoot(page, 'customer-messages-of-one');
  });

  test('item 1 — there is no customer account and no portal: nothing on the sign-in page or in a customer’s file offers one, and his link is no session', async ({
    page,
    browser,
  }) => {
    const him = await aPayingCustomer();
    const id = await preparedByRoute(him.customer.id);
    await signInLive(page, 'finance');
    await openStatement(page, id);
    const link = await sendAndTakeLink(page);
    const phone = await customersPhone(browser, link);
    try {
      await giveDigits(phone, him.digits);
      await expect(phone.getByTestId('statement-sheet')).toBeVisible({
        timeout: 40_000,
      });
      // Nothing to click that leads further, no password asked, and no cookie or key left behind.
      const his = phone.getByTestId('customer-page');
      await expectAbsentWithin(his, (at) => at.locator('a[href^="/"]'));
      await expectAbsentWithin(his, (at) =>
        at.locator('input[type="password"], [data-app-rail]'),
      );
      expect(await phone.context().cookies()).toEqual([]);
      expect(
        await phone.evaluate(
          () => JSON.stringify(localStorage) + JSON.stringify(sessionStorage),
        ),
      ).not.toMatch(/token|session/iu);
      // The office's own screens stay shut to him.
      await phone.goto(`/customer-statements/${id}`);
      await phone.waitForURL(/\/login/u, { timeout: 30_000 });
      const login = phone.locator('main');
      await expect(login).toBeVisible();
      await expect(login).not.toContainText(/حساب جديد للعميل|بوابة العميل/u);
    } finally {
      await phone.context().close();
    }
    const list = await phoneless(`/customer-statements/${id}`);
    expect(list).toBe(401);
  });

  test('item 2 — the statement equals the money: what was invoiced, what was paid and what is left come to the invoice to the fils, with no commission and nobody else in it', async ({
    page,
  }) => {
    const him = await aPayingCustomer();
    const [invoice] = await invoicesOf(him.customer.id);
    const fils = (v: string) => Math.round(Number(v) * 1000);
    const left = invoice.instalments.reduce(
      (sum, part) => sum + fils(part.outstandingAmount),
      0,
    );
    const paid = fils(invoice.totalAmount) - left;
    const id = await preparedByRoute(him.customer.id);
    await signInLive(page, 'finance');
    await openStatement(page, id);
    const shown = async (label: string) =>
      fils(
        ((await summaryLine(page, label).textContent()) ?? '').replace(
          /[^\d.-]/gu,
          '',
        ),
      );
    expect(await shown('فواتير صدرت خلال الفترة')).toBe(
      fils(invoice.totalAmount),
    );
    expect(await shown('دفعته للمكتب خلال الفترة')).toBe(paid);
    expect(await shown('الباقي عليك في آخر الفترة')).toBe(left);
    const sheet = page.getByTestId('statement-sheet');
    // His three figures and the way he paid, by the reference of his own transfer.
    for (const words of ['القسط', 'الضريبة', 'الرسوم', 'تحويل بنكي'])
      await expect(sheet).toContainText(words);
    await expect(sheet).not.toContainText('عمولة');

    // A period before his first policy holds none of it, and says so rather than standing empty.
    const before = await preparedByRoute(him.customer.id, {
      from: officeDay(-400),
      to: officeDay(-380),
    });
    await openStatement(page, before);
    await expect(sheet).toContainText('لا وثائق ولا دفعات في هذه الفترة.');
    await expect(sheet).not.toContainText(him.policyNumber);
    await shoot(page, 'statement-of-an-empty-period');
  });

  test('item 2 — tried wrong: empty, a period turned round, one not over yet, and the same statement pressed twice', async ({
    page,
  }) => {
    const him = await aPayingCustomer();
    await signInLive(page, 'finance');
    await throughTheRail(page, '/customer-statements');
    await page.getByTestId('statements-new').click();
    const panel = page.getByTestId('statement-new-panel');
    await panel.getByTestId('statement-prepare').click();
    await expect(panel.locator('[aria-invalid="true"]').first()).toBeVisible();
    await shoot(page, 'statement-new-refused');
    await fillStatement(page, him.customer, officeDay(-1), officeDay(-30));
    await panel.getByTestId('statement-prepare').click();
    await expect(
      panel
        .getByTestId('statement-refusal')
        .or(panel.locator('[aria-invalid="true"]'))
        .first(),
    ).toBeVisible();
    await expect(panel).toBeVisible();
    await fillDay(panel, 'statement-from', officeDay(-30));
    await fillDay(panel, 'statement-to', officeDay(3));
    await panel.getByTestId('statement-prepare').click();
    await expect(
      panel
        .getByTestId('statement-refusal')
        .or(panel.locator('[aria-invalid="true"]'))
        .first(),
    ).toBeVisible();
    // Two presses in one breath make one statement.
    const { total: were } = await read<{ total: number }>(
      'finance',
      `/customer-statements?customerId=${him.customer.id}`,
    );
    await fillDay(panel, 'statement-to', officeDay());
    await panel.getByTestId('statement-prepare').dblclick();
    await expect(page.getByTestId('statement-record')).toBeVisible({
      timeout: 40_000,
    });
    const { total } = await read<{ total: number }>(
      'finance',
      `/customer-statements?customerId=${him.customer.id}`,
    );
    expect(total).toBe(were + 1);
  });

  test('item 3 — it is in Arabic, right to left, in the office’s name with its registration, contacts and complaints path and no English word; in English only for a customer whose file says so', async ({
    page,
  }) => {
    const him = await aPayingCustomer();
    await signInLive(page, 'finance');
    await openStatement(page, await preparedByRoute(him.customer.id));
    const sheet = page.getByTestId('statement-sheet');
    await expect(sheet).toHaveAttribute('dir', 'rtl');
    await expect(sheet).toHaveAttribute('lang', 'ar');
    await expect(sheet.locator('[data-statement-office]')).not.toBeEmpty();
    await expect(sheet).toContainText('رقم الترخيص لدى البنك المركزي الأردني');
    await expect(sheet).toContainText('الهاتف:');
    await expect(sheet).toContainText('رقم العميل:');
    await expect(sheet.locator('[data-complaint-level]')).toHaveCount(3);
    expect(latinWords(await sheet.innerText())).toEqual([]);

    const abroad = await aCustomer(`سامر حداد ${stamp()}`, 'EN');
    await openStatement(page, await preparedByRoute(abroad.id));
    await expect(sheet).toHaveAttribute('dir', 'ltr');
    await expect(sheet).toHaveAttribute('lang', 'en');
    await expect(sheet).toContainText('Statement of account');
    await shoot(page, 'statement-in-english');
  });

  test('item 4 — with no mailbox nothing claims to have been sent: the paper is downloaded, and how and when it was handed over is recorded and stays', async ({
    page,
  }) => {
    const him = await aPayingCustomer();
    const id = await preparedByRoute(him.customer.id);
    await signInLive(page, 'finance');
    await openStatement(page, id);
    await expect(page.getByTestId('statement-reached')).toContainText(
      ar('m17StReachedNobody'),
    );
    await sendAndTakeLink(page);
    await expect(page.getByTestId('statement-send-outcome')).toContainText(
      ar('m17StNotConnected'),
    );
    await expect(page.getByTestId('statement-reached')).not.toContainText(
      ar('m17StStateSent'),
    );
    const saved = page.waitForEvent('download');
    await page.getByTestId('statement-download').click();
    const file = readFileSync(await (await saved).path());
    expect(file.subarray(0, 5).toString('latin1')).toBe('%PDF-');

    await page.getByTestId('statement-hand-over-open').click();
    const panel = page.getByTestId('statement-hand-over-panel');
    // Left empty, and then a day still to come.
    await panel.getByTestId('statement-hand-over-save').click();
    await expect(panel.locator('[aria-invalid="true"]').first()).toBeVisible();
    await panel
      .getByTestId('statement-hand-over-channel')
      .selectOption('IN_PERSON');
    await fillDay(panel, 'statement-hand-over-day', officeDay(2));
    await panel.getByTestId('statement-hand-over-save').click();
    await expect(
      panel.locator('[aria-invalid="true"], [role="alert"]').first(),
    ).toBeVisible();
    await fillDay(panel, 'statement-hand-over-day', officeDay());
    await shoot(page, 'statement-hand-over');
    await panel.getByTestId('statement-hand-over-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await openStatement(page, id);
    await expect(page.getByTestId('statement-reached')).toContainText('باليد');
  });

  test('item 4 — the automatic sending is the office’s choice and only for whoever agreed to e-mail: his consent is recorded, counted, and taken back', async ({
    page,
  }) => {
    const him = await aPayingCustomer();
    const schedule = () =>
      read<{ every: string; customersWhoAgreed: number }>(
        'manager',
        '/customer-statements/schedule',
      );
    const before = await schedule();
    await signInLive(page, 'finance');
    await openStatement(page, await preparedByRoute(him.customer.id));
    const consent = page.getByTestId('statement-consent');
    await expect(consent).toContainText(ar('m17EmNone'));
    await page.getByTestId('consent-open').click();
    const panel = page.getByTestId('statement-consent-panel');
    await panel.getByTestId('consent-taken-by').selectOption('SIGNED_FORM');
    await fillDay(panel, 'consent-day', officeDay());
    await shoot(page, 'consent-to-email');
    await panel.getByTestId('consent-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(consent).not.toContainText(ar('m17EmNone'));
    expect((await schedule()).customersWhoAgreed).toBe(
      before.customersWhoAgreed + 1,
    );

    // The office's choice, by who holds it, from the menu; it is put back as it was.
    await signInLive(page, 'manager');
    await throughTheRail(page, '/customer-statements');
    const every = page.getByTestId('schedule-every');
    await expect(every).toBeVisible({ timeout: 30_000 });
    try {
      await every.selectOption('MONTHLY');
      await page.getByTestId('schedule-save').click();
      await expect(page.getByTestId('schedule-saved')).toBeVisible({
        timeout: 30_000,
      });
      await shoot(page, 'automatic-sending');
      await page.reload();
      await settleLive(page);
      await expect(every).toHaveValue('MONTHLY');
    } finally {
      await send(
        'manager',
        '/customer-statements/schedule',
        { every: before.every },
        'put',
      );
    }

    await signInLive(page, 'finance');
    await openStatement(page, await preparedByRoute(him.customer.id));
    await page.getByTestId('consent-open').click();
    await panel.getByTestId('consent-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(consent).toContainText(ar('m17EmNone'));
    expect((await schedule()).customersWhoAgreed).toBe(
      before.customersWhoAgreed,
    );
  });

  test('item 5 — the link opens again for three days with the four digits, closes after wrong answers, and says nothing about the customer before his four digits', async ({
    page,
    browser,
  }) => {
    const him = await aPayingCustomer();
    await signInLive(page, 'finance');
    const statementId = await preparedByRoute(him.customer.id);
    await openStatement(page, statementId);
    const once = await sendAndTakeLink(page);
    const phone = await customersPhone(browser, once);
    const secrets = [him.customer.legalName, him.policyNumber, him.digits];
    try {
      const door = phone.getByTestId('customer-page');
      await expect(door).toBeVisible({ timeout: 30_000 });
      for (const secret of secrets)
        await expect(door).not.toContainText(secret);
      await giveDigits(phone, wrongFor(him.digits));
      await expect(phone.getByTestId('customer-page-refusal')).toBeVisible();
      await shoot(phone, 'customer-page-wrong-digits');
      for (const secret of secrets)
        await expect(door).not.toContainText(secret);
      await giveDigits(phone, him.digits);
      await expect(phone.getByTestId('statement-sheet')).toBeVisible({
        timeout: 40_000,
      });
      await expect(door).toContainText(ar('m17CpKeepIt').split('{الوقت}')[0]);
      // Decision 251: the same link opens again, by the same four digits, and says nothing before them.
      // From an empty page, as from his e-mail again: the same address in an open tab loads nothing.
      await phone.goto('about:blank');
      await phone.goto(once);
      await expect(phone.getByTestId('customer-page-digits')).toBeVisible({
        timeout: 30_000,
      });
      for (const secret of secrets)
        await expect(door).not.toContainText(secret);
      await giveDigits(phone, him.digits);
      await expect(phone.getByTestId('statement-sheet')).toBeVisible({
        timeout: 40_000,
      });
      // A newer link closes this one: what it says then names nobody.
      await send('finance', `/customer-statements/${statementId}/send`, {
        evenIfArrived: true,
      });
      await phone.goto('about:blank');
      await phone.goto(once);
      await expect(phone.getByTestId('customer-page-closed')).toBeVisible({
        timeout: 30_000,
      });
      await shoot(phone, 'customer-page-closed');
      for (const secret of secrets)
        await expect(door).not.toContainText(secret);
    } finally {
      await phone.context().close();
    }

    await openStatement(page, await preparedByRoute(him.customer.id));
    const guessed = await customersPhone(browser, await sendAndTakeLink(page));
    try {
      for (let i = 0; i < 5; i += 1) {
        await giveDigits(guessed, wrongFor(him.digits));
        await expect(
          guessed
            .getByTestId('customer-page-refusal')
            .or(guessed.getByTestId('customer-page-closed'))
            .first(),
        ).toBeVisible({ timeout: 20_000 });
        if (await guessed.getByTestId('customer-page-closed').isVisible())
          break;
        await expect(
          guessed.getByTestId('customer-page-continue'),
        ).toBeEnabled();
      }
      await expect(guessed.getByTestId('customer-page-closed')).toBeVisible();
    } finally {
      await guessed.context().close();
    }
  });

  test('item 6 — his page is used with the keyboard alone, grows to twice its size without running past the window, and has its large type', async ({
    page,
    browser,
  }) => {
    const him = await aPayingCustomer();
    await signInLive(page, 'finance');
    await openStatement(page, await preparedByRoute(him.customer.id));
    const phone = await customersPhone(browser, await sendAndTakeLink(page));
    try {
      const digits = phone.getByTestId('customer-page-digits');
      await expect(digits).toBeVisible({ timeout: 30_000 });
      for (let i = 0; i < 12; i += 1) {
        if (await digits.evaluate((el) => el === document.activeElement)) break;
        await phone.keyboard.press('Tab');
      }
      await expect(digits).toBeFocused();
      await phone.keyboard.type(him.digits);
      await phone.keyboard.press('Enter');
      const sheet = phone.getByTestId('statement-sheet');
      await expect(sheet).toBeVisible({ timeout: 40_000 });
      const headings = await anchoredTexts(sheet.locator('h1, h2, h3'));
      expect(headings[0]).toContain('كشف حساب');
      const large = phone.getByTestId('statement-large');
      await large.focus();
      await phone.keyboard.press('Enter');
      await expect(sheet).toHaveAttribute('data-statement', 'large');
      await expect(large).toHaveAttribute('aria-pressed', 'true');
      await shoot(phone, 'customer-page-large-type');
      // Twice the size, in the window he has.
      await phone.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      expect(
        await phone.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      ).toBeLessThanOrEqual(1);
      const saved = phone.waitForEvent('download');
      await phone.getByTestId('statement-save-large').click();
      const file = readFileSync(await (await saved).path()).toString('latin1');
      expect(/\/MarkInfo\s*<<[^>]*\/Marked true/u.test(file)).toBe(true);
      expect(/\/Lang\s*\(ar/u.test(file)).toBe(true);
    } finally {
      await phone.context().close();
    }
  });

  test('item 7 — one screen in the office: who was sent what, when, how and by whom; what failed; and what may have arrived asks before it is sent again', async ({
    page,
  }) => {
    const him: StatementCustomer = await aCustomer(`هالة النجار ${stamp()}`);
    await signInLive(page, 'finance');
    const id = await preparedByRoute(him.id);
    await openStatement(page, id);
    await sendAndTakeLink(page);
    await throughTheRail(page, '/customer-messages');
    const list = page.locator('[data-pipeline="customer-messages"]');
    await expect(list.locator('tbody tr').first()).toBeVisible({
      timeout: 30_000,
    });
    await shoot(page, 'customer-messages');
    await page.getByTestId('messages-search').fill(him.legalName);
    const row = list.locator('tbody tr').first();
    await expect(row).toContainText(him.legalName, { timeout: 20_000 });
    await expect(row).toContainText('كشف حساب');
    await expect(row).toContainText('البريد الإلكتروني');
    // It did not leave, and the list says that and not that it was sent.
    await expect(row).toContainText(ar('m17StStateFailed'));
    await page.getByTestId('messages-search').fill('لا أحد بهذا الاسم');
    await expect(page.locator('main')).toContainText(/لا /u);
    await expect(list).not.toContainText(him.legalName);

    // One that was cut off while it was leaving: its own stage, and a question before another.
    await page.goto('/customer-messages?stage=MAY_HAVE_ARRIVED');
    await settleLive(page);
    const cut = list.locator('tbody tr').first();
    await expect(cut).toContainText(ar('m17StStateMayHaveArrived'));
    await shoot(page, 'customer-messages-may-have-arrived');
    await cut.locator('a').first().click();
    await expect(page.getByTestId('statement-may-have-arrived')).toBeVisible({
      timeout: 30_000,
    });
    await page.getByTestId('statement-send-open').click();
    await expect(
      page.getByTestId('statement-send-again-question'),
    ).toBeVisible();
    await expect(page.getByTestId('statement-send')).toHaveText(
      ar('m17MsgSendAgain'),
    );
    await shoot(page, 'send-again-question');
    // ⛔ Asked, and not answered: the row stays for whoever walks it.
    await page.keyboard.press('Escape');
  });

  test('item 8 — every other paper he receives is downloaded from its own screen: tagged, in Arabic, with its title, and saved under its own name', async ({
    page,
  }) => {
    const him = await aPayingCustomer();
    const taken = async (press: () => Promise<void>, name: string) => {
      const saved = page.waitForEvent('download');
      await press();
      const file = await saved;
      expect(file.suggestedFilename()).toBe(`${name}.pdf`);
      const pdf = readFileSync(await file.path()).toString('latin1');
      expect({
        tagged: /\/MarkInfo\s*<<[^>]*\/Marked true/u.test(pdf),
        arabic: /\/Lang\s*\(ar/u.test(pdf),
        title: pdf.includes('/DisplayDocTitle true'),
        heading: /\/S\s*\/H1\b/u.test(pdf),
      }).toEqual({ tagged: true, arabic: true, title: true, heading: true });
    };
    const button = (key: TranslationKey) => async () => {
      await page
        .getByRole('button', { name: ar(key), exact: true })
        .first()
        .click();
    };

    await signInLive(page, 'placement');
    await page.goto(`/rfqs/${him.journey.rfqId}?tab=comparison`);
    await settleLive(page);
    const comparison = page.locator('[role="tab"][data-tab="comparison"]');
    if (await comparison.isVisible()) await comparison.click();
    await taken(button('comparisonDownloadButton'), 'مقارنة عروض الأسعار');
    await page.goto(
      `/opportunities/${him.journey.opportunityId}?pane=recommendation`,
    );
    await settleLive(page);
    await taken(button('recDownloadReportButton'), 'تقرير التوصية');
    await page.locator('[role="tab"][data-tab="policy"]').click();
    await taken(
      button('policyDownloadScheduleButton'),
      `ملخص الوثيقة ${him.policyNumber}`,
    );
    await taken(
      button('policyDownloadCertificate'),
      `شهادة تأمين ${him.policyNumber}`,
    );

    await signInLive(page, 'finance');
    await page.goto(`/invoices/${him.invoiceId}`);
    await settleLive(page);
    const { invoiceNumber } = await read<{
      invoiceNumber: { year: number; sequence: number };
    }>('finance', `/invoices/${him.invoiceId}`);
    await taken(
      () => page.getByTestId('invoice-download').click(),
      `فاتورة عام ${String(invoiceNumber.year)}-${String(invoiceNumber.sequence)}`,
    );

    const { id } = await send<{ id: string }>('manager', '/complaints', {
      customerId: him.customer.id,
      issue: `تأخّر وصول نسخة الوثيقة، الشكوى ${stamp()}.`,
      channel: 'PHONE',
    });
    const { register } = (
      await read<{ id: string; register: { serial: string } }[]>(
        'manager',
        '/complaints',
      )
    ).find((c) => c.id === id)!;
    await signInLive(page, 'manager');
    await throughTheRail(page, '/complaints');
    await page.locator(`[data-open-complaint-actions="${id}"]`).click();
    await taken(
      button('complaintsDownloadAckButton'),
      `إشعار استلام شكوى ${register.serial.replace('/', '-')}`,
    );
  });

  test('without the codes: no entry in the menu, the screens name what is missing, and the api refuses', async ({
    page,
  }) => {
    const him = await aPayingCustomer();
    await signInLive(page, 'claims');
    const rail = page.locator('[data-app-rail]');
    for (const path of ['/customer-statements', '/customer-messages']) {
      await expectAbsentWithin(rail, (at) => at.locator(`a[href="${path}"]`));
      await page.goto(path);
      await expect(page.locator('main')).toContainText('صلاحية', {
        timeout: 30_000,
      });
    }
    await shoot(page, 'customer-messages-refused');
    for (const [method, url, data] of [
      ['get', '/customer-statements', undefined],
      ['get', '/customer-messages?stage=ALL', undefined],
      [
        'post',
        '/customer-statements',
        { customerId: him.customer.id, from: officeDay(-9), to: officeDay() },
      ],
      ['put', '/customer-statements/schedule', { every: 'MONTHLY' }],
    ] as const) {
      const res = await answerOf(['claims'], method, url, data);
      expect([res.status, res.code], url).toEqual([
        403,
        'PERMISSION_IS_NOT_HELD',
      ]);
    }
  });
});

/** The api asked by nobody at all. */
async function phoneless(path: string): Promise<number> {
  return (await fetch(`${LIVE_API_URL}${path}`)).status;
}
