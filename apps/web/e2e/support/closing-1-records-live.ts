import { expect, type Page } from '@playwright/test';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import {
  ensureEnrolled,
  type LiveActor,
  nextUnspentCode,
  passwordFor,
} from './live';
import { shoot as shootInto } from './module-7-live';

// CLOSING STAGE 1 — what the live acts of incidents, requests, consents, notices and risks share.

/** Nine digits: these words reach lists and free texts, where a base-36 stamp can spell a word. */
export const STAMP = String(Date.now()).slice(-9);

export const ar = (key: TranslationKey) => translate('AR', key);

export const shoot = (page: Page, name: string) =>
  shootInto(page, name, 'closing-1');

/** What a `datetime-local` box takes, in this page's own time zone. */
export const hoursAgo = (page: Page, hours: number) =>
  page.evaluate((h) => {
    const at = new Date(Date.now() - h * 3_600_000);
    return new Date(at.getTime() - at.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
  }, hours);

/** The password again, where the last one has grown old; then the same act goes on by itself. */
export async function sayWhoHeIs(page: Page, actor: LiveActor): Promise<void> {
  const asked = page.locator('[data-identity="step-up"]');
  await asked.waitFor({ timeout: 8_000 }).catch(() => undefined);
  if (!(await asked.isVisible())) return;
  await asked.locator('[name="password"]').fill(await passwordFor(actor));
  const code = asked.locator('[name="code"]');
  if (await code.isVisible())
    await code.fill(await nextUnspentCode(actor, await ensureEnrolled(actor)));
  await asked.locator('button[type="submit"]').click();
  await expect(asked).toBeHidden({ timeout: 30_000 });
}

/** Presses a button that asks the api for a PDF, and waits for the file. */
export async function pdfComesDown(
  page: Page,
  testId: string,
  path: RegExp,
): Promise<void> {
  const answered = page.waitForResponse(
    (r) =>
      path.test(new URL(r.url()).pathname) && r.request().method() === 'GET',
  );
  await page.getByTestId(testId).click();
  const file = await answered;
  expect(file.status()).toBe(200);
  expect(file.headers()['content-type']).toContain('pdf');
}
