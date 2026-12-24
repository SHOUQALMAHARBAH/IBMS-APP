import { expect, type Locator, type Page } from '@playwright/test';
import { anchoredCount } from './anchored';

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
 *   one is READ, and the helper goes straight to it.
 *
 * ## 🔴 AND A ROLE LOCATOR CANNOT SEE A HIDDEN STEP AT ALL — WHICH COST THIRTEEN TESTS
 *
 * `hidden` removes a subtree from the ACCESSIBILITY TREE, not just from the screen. So
 * `getByRole('group', { name: 'Licence' })` resolves to NOTHING while that step is inactive —
 * `state: 'attached'` does not help, because for a role query there is no node to attach to. ⚠️
 * Measured in CI: thirteen tests across the two provider specs timed out at the `attached` wait,
 * reporting that a fieldset the form definitely draws does not exist.
 *
 * ⟶ So there are two paths and the helper knows which it is on. A DOM-addressable target reads
 *   its own index. A role-addressable one cannot, so each step is MADE CURRENT in turn and the
 *   target is looked for there — ⛔ bounded by the step count the wizard itself publishes, never
 *   «press next until something appears».
 */
export async function reveal(page: Page, target: Locator): Promise<void> {
  const container = page.locator('[data-wizard-at]').first();
  await container.waitFor({ state: 'attached', timeout: 15_000 });

  /* ⚠️ A SHORT WAIT, because this one is allowed to fail: a role locator on an inactive step
     never attaches, and that is the second path rather than an error. */
  const addressable = await target
    .first()
    .waitFor({ state: 'attached', timeout: 2_000 })
    .then(() => true)
    .catch(() => false);

  if (addressable) {
    const wanted = await target.first().evaluate((el) => {
      const step = el.closest('[data-wizard-step]');
      return step === null ? null : Number(step.getAttribute('data-wizard-step'));
    });
    if (wanted === null) {
      /* Not inside a wizard step at all — then it is simply on the page, and the caller's own
         assertion is the right judge. */
      return;
    }
    await goToStep(page, container, wanted);
    await expect(
      target.first(),
      `the wizard would not move to step ${String(wanted)}`,
    ).toBeVisible();
    return;
  }

  const steps = await anchoredCount(container.locator('[data-wizard-step]'), container);
  for (let index = 0; index < steps; index += 1) {
    await goToStep(page, container, index);
    if (await target.first().isVisible()) return;
  }

  await expect(
    target.first(),
    `no step of this wizard holds the target (${String(steps)} searched)`,
  ).toBeVisible();
}

/**
 * Make one step current. ⛔ By pressing the step itself rather than walking «next» — decision 195
 * ruling 2 made every stage pressable, and one press cannot overshoot the way a walk can.
 */
async function goToStep(page: Page, container: Locator, index: number): Promise<void> {
  if (Number(await container.getAttribute('data-wizard-at')) === index) return;
  await page.locator(`[data-testid="wizard-step-${String(index)}"]`).first().click();
  await expect(container).toHaveAttribute('data-wizard-at', String(index), { timeout: 5_000 });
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
