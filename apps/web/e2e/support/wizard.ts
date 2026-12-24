import { expect, type Locator, type Page } from '@playwright/test';

/**
 * 🔴 THE TWO PROVIDER REGISTRATION FORMS ARE WIZARDS — ROW 31 (O9 · O12), MESSAGE 77.
 *
 * ## Why this exists
 *
 * `FormWizard` keeps every step MOUNTED and `hidden`, deliberately: an unmounted step's required
 * fields stop being required, and a form that silently drops its own validation is worse than one
 * that asks twice. ⚠️ So a field on a later step EXISTS and is not VISIBLE — and `fill`,
 * `selectOption` and `click` all wait for visibility, which is why 34 fixture tests across the two
 * provider specs timed out at once.
 *
 * ⛔ AND THE SPECS ARE NOT REWRITTEN TO POKE HIDDEN FIELDS. A test that filled a field the reader
 * cannot see would pass on a form nobody can complete, which is the shape this whole message is
 * about. ⟶ This walks the wizard the way the reader does.
 *
 * ## 🔴 AND IT READS THE WIZARD'S OWN INDICES RATHER THAN PRESSING «NEXT» HOPEFULLY
 *
 * The first version pressed «next» while the target was invisible and stopped when the steps ran
 * out. That walks FORWARD ONLY — so a step whose content was still arriving when the helper looked
 * at it got passed, and the helper finished beyond it reporting «hidden» about a field that was on
 * screen two steps back. Measured in CI on `status-derived-note`.
 *
 * ⟶ `FormWizard` publishes both halves of the answer: `data-wizard-at` on the container and
 *   `data-wizard-step={index}` on each step. So the target's own step index is READ, the current
 *   one is READ, and the helper presses in whichever direction closes the gap.
 */
export async function reveal(page: Page, target: Locator): Promise<void> {
  const container = page.locator('[data-wizard-at]').first();
  /* ⚠️ Attached, not visible: every step is mounted, so this is the honest wait — and it also
     proves the wizard rendered at all rather than the test measuring an empty page. */
  await target.first().waitFor({ state: 'attached', timeout: 15_000 });
  await container.waitFor({ state: 'attached', timeout: 15_000 });

  const wanted = await target.first().evaluate((el) => {
    const step = el.closest('[data-wizard-step]');
    return step === null ? null : Number(step.getAttribute('data-wizard-step'));
  });

  if (wanted === null) {
    /* Not inside a wizard step at all — then it is simply on the page, and the caller's own
       assertion is the right judge. */
    return;
  }

  for (let guard = 0; guard < 12; guard += 1) {
    const at = Number(await container.getAttribute('data-wizard-at'));
    if (at === wanted) return;
    const control = at < wanted ? '[data-wizard-next]' : '[data-wizard-back]';
    const button = page.locator(control).first();
    if (!(await button.isVisible())) break;
    await button.click();
  }

  await expect(
    target.first(),
    `the wizard would not move to step ${String(wanted)}`,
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
