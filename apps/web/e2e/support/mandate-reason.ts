import { expect, type Locator, type Page } from '@playwright/test';

/**
 * MODULE 4 — six acts ask for a written reason when no mandate covers them, and most demo customers
 * have none. An act about something else writes one and goes on; it asserts nothing about mandates
 * (`module-4-mandates.live.spec.ts` does).
 *
 * The question is asked of the api after the form is filled, so the page is left to finish first.
 */
export async function giveMandateReason(
  page: Page,
  scope: Page | Locator = page,
): Promise<void> {
  // The question goes out when the form knows what it is about, which may be this very moment.
  await page.waitForTimeout(150);
  await expect(scope.locator('[data-mandate-standing="asking"]')).toHaveCount(
    0,
  );
  const box = scope.getByTestId('mandate-reason').first();
  if (await box.isVisible())
    await box.fill('العميل طلب المتابعة هاتفياً، والتفويض قيد التوقيع.');
}
