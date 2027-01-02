import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, signInLive } from '../support/live';
import { read, shoot as shootInto } from '../support/module-7-live';
import { throughTheRail } from '../support/module-16-live';

/**
 * CLOSING STAGE 1, procedure 6 — data asked for outside the office, on the real api: the employee asks on the
 * office's own form, the officer asks for more, and then decides. ⛔ No request is intercepted. Serial.
 */
const STAMP = String(Date.now()).slice(-9);
const RECIPIENT = `مخمّن خسائر ${STAMP} (وهمي)`;

const shoot = (page: Page, name: string) =>
  shootInto(page, `sharing-${name}`, 'closing-1');

interface Share {
  id: string;
  recipient: string | null;
  isApproved: boolean;
  waitsForInformation: boolean;
  channel: string;
}
const row = (page: Page) =>
  page
    .locator('[data-pipeline="data-sharing-approvals"] [data-pipeline-row]')
    .filter({ hasText: RECIPIENT })
    .first();
const mine = async () =>
  (await read<Share[]>('dpo', '/data-sharing-approvals')).find(
    ({ recipient }) => recipient === RECIPIENT,
  );

async function decide(page: Page, what: string): Promise<void> {
  await throughTheRail(page, '/data-sharing-approvals');
  await row(page).getByTestId('dsa-decide').click();
  await page.getByTestId('dsa-decision-choice').selectOption(what);
}

test.describe('live — closing stage 1: sharing approvals', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 2 — the claims officer asks with no secure channel, and says why', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'claims');
    await throughTheRail(page, '/data-sharing-approvals');
    await page.getByTestId('dsa-new').click();
    const form = page.getByTestId('dsa-form');
    await form.getByTestId('dsa-send').click();
    await expect(form).toContainText('أدخل الغرض من المشاركة');
    await form.getByTestId('answer-f002').fill(RECIPIENT);
    await form.getByTestId('answer-f003').fill('تقدير خسارة مطالبة');
    await form.getByTestId('answer-f004').fill('تقرير الحادث وحده');
    await form
      .getByTestId('answer-f005')
      .selectOption('الجهة المستقبِلة داخل الأردن');
    await form.getByTestId('answer-f007').selectOption('ضرورة تعاقدية');
    await form.getByTestId('dsa-classification').selectOption('CONFIDENTIAL');
    await form.getByTestId('dsa-no-channel').check();
    await form
      .getByTestId('dsa-no-channel-why')
      .fill('ليس عنده بريد مشفّر ولا بوابة');
    await shoot(page, 'request');
    await form.getByTestId('dsa-send').click();
    await expect(form).toBeHidden();
    expect(await mine()).toMatchObject({ isApproved: false });
  });

  test('item 2 — the officer asks for more, the employee answers on the same request', async ({
    page,
    browser,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'dpo');
    await decide(page, 'ASK');
    await page.getByTestId('dsa-note').fill('ما الحاجة إلى صور الحادث؟');
    await page.getByTestId('dsa-decision-save').click();
    await expect
      .poll(async () => (await mine())?.waitsForInformation)
      .toBe(true);

    const his = await (
      await browser.newContext({ timezoneId: 'Asia/Amman' })
    ).newPage();
    await signInLive(his, 'claims');
    await throughTheRail(his, '/data-sharing-approvals');
    await row(his).getByTestId('dsa-answer').click();
    const form = his.getByTestId('dsa-form');
    await form.getByTestId('answer-f004').fill('تقرير الحادث وحده، بلا صور');
    await form.getByTestId('dsa-send').click();
    await expect(form).toBeHidden();
    await expect
      .poll(async () => (await mine())?.waitsForInformation)
      .toBe(false);
    await his.context().close();
  });

  test('item 2 — he approves and names the safe way, and only that way is on the record', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'dpo');
    await decide(page, 'APPROVE');
    await page.getByTestId('dsa-safe-way').selectOption('ENCRYPTED_EMAIL');
    await shoot(page, 'decision');
    await page.getByTestId('dsa-decision-save').click();
    await expect.poll(async () => (await mine())?.isApproved).toBe(true);
    expect((await mine())?.channel).toBe('ENCRYPTED_EMAIL');
    await expect(page.getByTestId('dsa-secure')).toBeVisible();
    await shoot(page, 'approved');
  });
});
