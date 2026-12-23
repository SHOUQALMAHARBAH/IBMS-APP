import { expect, type Locator, type Page } from '@playwright/test';

/**
 * 🔴 THE TWO PROVIDER REGISTRATION FORMS ARE WIZARDS — ROW 31 (O9 · O12), MESSAGE 77.
 *
 * ## Why this exists
 *
 * `FormWizard` keeps every step MOUNTED and `hidden`, deliberately: an unmounted step's required
 * fields stop being required, and a form that silently drops its own validation is worse than one
 * that asks twice. ⚠️ So a field on a later step EXISTS and is not VISIBLE — and Playwright's
 * `fill`, `selectOption` and `click` all wait for visibility, which is why 34 fixture tests across
 * the two provider specs timed out at once.
 *
 * ⛔ AND THE SPECS ARE NOT REWRITTEN TO POKE HIDDEN FIELDS. A test that filled a field the reader
 * cannot see would pass on a form nobody can complete, which is the shape this whole message is
 * about. ⟶ This walks the wizard the way the reader does.
 *
 * ## What it promises
 *
 * After `reveal`, the target is on screen or the test fails with the wizard's own state named —
 * never a silent pass. ⚠️ It presses «next» at most once per step, so a field that appears on no
 * step is still a failure rather than a loop.
 */
export async function reveal(page: Page, target: Locator): Promise<void> {
  const next = page.locator('[data-wizard-next]');
  const stepNodes = page.locator('[data-wizard-step]');
  /* ⚠️ The first step is on screen before any of this runs, so waiting for it is both the wait
     and the proof that the wizard rendered at all. */
  await stepNodes.first().waitFor({ state: 'attached' });
  const steps = await stepNodes.count();

  for (let i = 0; i < Math.max(steps, 1); i += 1) {
    if (await target.isVisible()) return;
    if (!(await next.isVisible())) break;
    await next.click();
  }

  await expect(
    target,
    'the wizard has no step that shows this field — pressed «next» through every step',
  ).toBeVisible();
}

/** `reveal` then fill — the shape most call sites need. */
export async function revealAndFill(
  page: Page,
  target: Locator,
  value: string,
): Promise<void> {
  await reveal(page, target);
  await target.fill(value);
}

/** `reveal` then choose — as `revealAndFill`, for a `<select>`. */
export async function revealAndSelect(
  page: Page,
  target: Locator,
  value: string,
): Promise<void> {
  await reveal(page, target);
  await target.selectOption(value);
}
