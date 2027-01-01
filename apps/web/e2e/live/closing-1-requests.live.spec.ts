import { expect, test, type Page } from '@playwright/test';
import {
  A_PDF,
  freshCustomers,
  type LiveCustomer,
} from '../support/broker-relations-live';
import { day, openTab } from '../support/claims-live';
import {
  ar,
  pdfComesDown,
  shoot,
  STAMP,
} from '../support/closing-1-records-live';
import { liveStackReason, signInLive } from '../support/live';
import { ask, read, send } from '../support/module-7-live';
import { fillDay, throughTheRail } from '../support/module-16-live';

/**
 * CLOSING STAGE 1, item 2 — a request by somebody else, from the clerk to the answer and the close, on
 * the real api (PRIV-SOP-05, PRIV-FRM-01 to 03). ⛔ No request is intercepted. Serial.
 */
const AGENT = `المحامي ${STAMP} (وهمي)`;
const LEFT = `موظف سابق ${STAMP} (وهمي)`;
const REASON = 'سجلات سنوات عديدة في أكثر من فرع.';
let customer: LiveCustomer;
let byAgent = '';

/** Logs a request from the list and gives back its id. */
async function logged(page: Page): Promise<string> {
  const answered = page.waitForResponse(
    (r) => r.url().endsWith('/dsr') && r.request().method() === 'POST',
  );
  await page.getByTestId('dsr-save').click();
  const res = await answered;
  expect(res.status(), await res.text()).toBe(201);
  await expect(page.getByTestId('dsr-form')).toBeHidden();
  return ((await res.json()) as { id: string }).id;
}

async function handle(page: Page, id: string): Promise<void> {
  await throughTheRail(page, '/dsr');
  await page.getByTestId(`dsr-open-${id}`).click();
  await expect(page.getByTestId('dsr-request-head')).toBeVisible();
}

test.describe('live — closing stage 1: the requests of data subjects', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(240_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    [customer] = await freshCustomers(1);
  });

  test('an agent asks for a customer: his name and his power of attorney are asked first, and the clerk refers it', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'sales');
    await throughTheRail(page, '/dsr');
    await page.getByTestId('dsr-new').click();
    const form = page.getByTestId('dsr-form');
    await form
      .locator('[data-entity-search-term="dataSubject"]')
      .fill(customer.legalName.trim());
    await page.locator(`[data-entity-search-option="${customer.id}"]`).click();
    await form.getByTestId('dsr-who-asks').selectOption('AGENT');
    await form
      .locator('textarea[name="requestText"]')
      .fill('يطلب نسخة من بيانات موكّله.');
    await form.getByTestId('dsr-save').click();
    await expect(form.getByTestId('dsr-asker-name')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await form.getByTestId('dsr-asker-name').fill(AGENT);
    await form.locator('input[type="file"]').setInputFiles(A_PDF);
    await expect(form).toContainText(A_PDF.name);
    await form.getByTestId('dsr-refer-now').uncheck();
    await shoot(page, 'dsr-by-agent');
    byAgent = await logged(page);
    await page.getByTestId(`dsr-refer-${byAgent}`).click();
    await expect(page.getByTestId(`dsr-refer-${byAgent}`)).toBeHidden();
  });

  test('a former employee has a request of his own', async ({ page }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/dsr');
    await page.getByTestId('dsr-new').click();
    const form = page.getByTestId('dsr-form');
    await form
      .locator('select[name="subjectIs"]')
      .selectOption('FORMER_EMPLOYEE');
    await form.getByTestId('dsr-subject-name').fill(LEFT);
    await form
      .locator('textarea[name="requestText"]')
      .fill('يطلب نسخة من ملفه الوظيفي.');
    await logged(page);
    await expect(page.locator('main')).toContainText(LEFT);
  });

  test('the officer writes how he checked the identity, extends the period with the day he was told, and keeps the legal adviser’s answer', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'dpo');
    await handle(page, byAgent);
    await page
      .getByTestId('dsr-verification-means')
      .fill('البطاقة الشخصية وأصل الوكالة');
    await page.getByTestId('dsr-verify').click();
    await page.getByTestId('dsr-start').click();
    await expect(page.getByTestId('dsr-outcome-form')).toBeVisible();

    await openTab(page, 'who');
    await expect(page.getByTestId('dsr-who')).toContainText(AGENT);
    const opened = page.waitForResponse((r) =>
      r.url().endsWith(`/dsr/${byAgent}/authority-paper`),
    );
    await page.getByTestId('dsr-authority-paper').click();
    expect((await opened).status()).toBe(200);
    await page.getByTestId('dsr-extension-reason').fill(REASON);
    await fillDay(page, 'dsr-extension-told-on', day(0));
    await page.getByTestId('dsr-extension-told-by').selectOption('EMAIL');
    await shoot(page, 'dsr-extension');
    await page.getByTestId('dsr-extension-save').click();
    await expect(page.getByTestId('dsr-extension-told')).toBeVisible();
    await page
      .getByTestId('dsr-advice-note')
      .fill('لا يمنع القانون إعطاءه نسخة من بياناته.');
    await page.getByTestId('dsr-advice-save').click();
    await expect(page.getByTestId('dsr-advice-kept')).toBeVisible();
  });

  test('the request is answered by a letter, and another person closes it only after the day he was answered is recorded', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'dpo');
    await handle(page, byAgent);
    await page.getByTestId('dsr-outcome-choice').selectOption('REFUSED');
    await page
      .getByTestId('dsr-outcome-reason')
      .fill('الوكالة المرفقة لا تشمل الاطلاع على بيانات الوثائق.');
    await page.getByTestId('dsr-outcome-save').click();
    await expect(page.locator('[data-dsr-outcome="REFUSED"]')).toBeVisible();
    // The demo has one officer. The second person is a colleague who may close requests for today only.
    const { id: userId } = await read<{ id: string }>('compliance', '/auth/me');
    await send('admin', '/temporary-permissions', {
      userId,
      permissionCodes: ['dsr.handle', 'dsr.close'],
      untilDay: day(0),
      reason: 'إغلاق طلب واحد بدل المسؤول الذي أجاب عنه',
    });
    expect(await ask('compliance', `/dsr/${byAgent}/close`, {})).toEqual({
      status: 422,
      code: 'DSR_CLOSE_NEEDS_THE_ANSWER',
    });

    await openTab(page, 'reply');
    await pdfComesDown(page, 'dsr-reply-download', /\/dsr\/[^/]+\/reply$/);
    await fillDay(page, 'dsr-answered-on', day(0));
    await page.getByTestId('dsr-answered-by').selectOption('IN_PERSON');
    await page.getByTestId('dsr-answer-save').click();
    await expect(page.getByTestId('dsr-answer-line')).toContainText(
      ar('c1pByHand'),
    );
    await shoot(page, 'dsr-answered');

    await page.context().clearCookies();
    await signInLive(page, 'compliance');
    await handle(page, byAgent);
    await openTab(page, 'reply');
    await page.getByTestId('dsr-close').click();
    await expect(page.getByTestId('dsr-closed-by')).toBeVisible();
    const kept = await read<{ status: string }>(
      'dpo',
      `/dsr/${byAgent}/handling`,
    );
    expect(kept.status).toBe('CLOSED');
  });

  test('the officer’s workspace says how long a request waits before it reaches him', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/dpo-workspace');
    await openTab(page, 'dsr');
    await expect(page.getByTestId('dpow-referral')).toContainText(
      ar('c1pDpoReferralMean'),
    );
    await shoot(page, 'dpo-workspace-referral');
  });
});
