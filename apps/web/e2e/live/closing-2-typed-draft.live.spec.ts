import { expect, test, type Page } from '@playwright/test';
import { LIVE_API_URL, liveStackReason, signInLive } from '../support/live';
import { shoot as shootInto } from '../support/module-7-live';
import { throughTheRail } from '../support/module-16-live';

/**
 * THE CLOSING STAGE, SECOND PART, ط١٥ (owner decision 253) — what an employee typed survives a session that ended: his
 * alone, on his computer alone, for a day. ⛔ No request is intercepted: the session is really ended at the server.
 */
const STAMP = String(Date.now()).slice(-9);
const NAME = `سناء المسودة ${STAMP}`;
const shoot = (page: Page, name: string) =>
  shootInto(page, `draft-${name}`, 'C2');

const newLead = (page: Page) =>
  page.getByRole('button', { name: 'عميل محتمل جديد' }).first().click();
const name = (page: Page) => page.locator('#lead-full-name');
const kept = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('ibms.draft.'))
      .map((k) => localStorage.getItem(k) ?? ''),
  );

test.describe('live — what was typed survives a session that ended', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  /** He types, his session is ended at the server, and his press on «save» finds it over. */
  async function hisSessionEnds(page: Page) {
    await signInLive(page, 'sales');
    await throughTheRail(page, '/leads');
    await newLead(page);
    await name(page).fill(NAME);
    await expect.poll(() => kept(page)).toHaveLength(1);
    expect((await kept(page)).join(''), 'it is kept encrypted').not.toContain(
      NAME,
    );
    const api = page.context().request;
    const his = await api.post(`${LIVE_API_URL}/auth/refresh`);
    const { accessToken } = (await his.json()) as { accessToken: string };
    const ended = await api.post(`${LIVE_API_URL}/auth/logout`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(ended.ok()).toBe(true);
    await page.locator('[role="dialog"] button[type="submit"]').first().click();
    await expect(page).toHaveURL(/\/login/);
  }

  test('🔴 he signs in again and finds what he wrote in the form he wrote it in; saving it takes it away', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await hisSessionEnds(page);
    await signInLive(page, 'sales');
    const left = page.locator('[data-pending-drafts]');
    await expect(left).toContainText('انتهت جلستك وأنت تكتب في');
    await shoot(page, 'waiting');
    await left.locator('[data-draft-go]').click();
    await expect(page).toHaveURL(/\/leads/);
    await newLead(page);
    await shoot(page, 'offered');
    await page.locator('[data-draft-restore]').click();
    await expect(name(page)).toHaveValue(NAME);
    await page.locator('[data-draft-offer]').waitFor({ state: 'detached' });
    await page.keyboard.press('Escape');
    await expect.poll(() => kept(page)).toHaveLength(0);
  });

  test('⛔ and a colleague who signs in on the same computer sees nothing of it', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await hisSessionEnds(page);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/leads');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[data-pending-drafts]')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(NAME);
  });
});
