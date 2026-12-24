import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInProviderLive } from '../support/live';
import { anchoredCount } from '../support/anchored';

/**
 * 🔴 ACT e2e — WALK FINDINGS O9 AND O12. The two provider registration forms, as a wizard.
 *
 * What the coordinator read on 22 December:
 *
 *   > O9  — «شاشة تسجيل مكتب: نموذج واحد طويل جداً، بتنزل وبتنزل وما بتخلص.»
 *   > O12 — «ونفس الإشي بشاشة تسجيل شركة التأمين.»
 *
 * ## 🔴 AND THE ROW'S OWN STATED BLOCKER STOPPED BEING TRUE
 *
 * Row 31 was `open` with its reason in the row: «no live act can reach these two screens», because
 * `PLATFORM_OPERATOR` is the only role that may open them and `db:seed` writes
 * `operator@ibms.local` deliberately without a usable password. ⚠️ That was measured and true
 * when it was written — and row 4 then built `signInProviderLive`, which walks the product's OWN
 * first-sign-in flow (forgot-password, the dev reset token, a real authenticator, the real
 * `/login`). ⟶ So the account is reachable without a credential of the owner's, and the row's
 * blocker is gone rather than waived.
 *
 * ⛔ AND NOTHING IS REGISTERED BY THIS SPEC. It presses «next», «back» and the submit on a form
 * whose required boxes are empty, which is the row's own click list; the submit is expected to be
 * REFUSED by the screen. A registration that actually created an office would be a different
 * claim, and this row does not make it.
 */

/** The two screens, with the number of steps each one declares. */
const FORMS = [
  { route: '/provider-register-office', steps: 8, finding: 'O9' },
  { route: '/provider-register-insurer', steps: 6, finding: 'O12' },
] as const;

async function openAsProvider(page: Page, route: string): Promise<void> {
  await signInProviderLive(page);
  await page.goto(route);
  await settleLive(page);
  await page.locator('[data-wizard-at]').first().waitFor({ state: 'visible', timeout: 20_000 });
}

test.describe('live — a provider registration form is walked, not scrolled', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test.describe.configure({ mode: 'serial' });

  for (const form of FORMS) {
    test(`⛔ ${form.finding} — ${form.route} opens on its first step, and «next» and «back» walk it`, async ({
      page,
    }) => {
      await openAsProvider(page, form.route);
      const wizard = page.locator('[data-wizard-at]').first();

      /* 🔴 THE WHOLE FINDING IN ONE ASSERTION: one step is on screen, not eight. */
      await expect(wizard).toHaveAttribute('data-wizard-at', '0');
      expect(
        await anchoredCount(page.locator('[data-wizard-step]'), wizard),
        'the step count the screen declares',
      ).toBe(form.steps);
      await expect(page.locator('[data-wizard-step="0"]')).toBeVisible();
      await expect(page.locator('[data-wizard-step="1"]')).toBeHidden();

      /*
       * ⚠️ «BACK» IS ABSENT ON THE FIRST STEP, anchored on the controls row rather than on the
       * page — a bare `toHaveCount(0)` passes on its first poll against a tree that has not
       * rendered, and this one is about a control that renders conditionally.
       */
      const controls = page.locator('[data-wizard-controls]').first();
      expect(
        await anchoredCount(page.locator('[data-wizard-back]'), controls),
        'a «back» control on the first step',
      ).toBe(0);

      const next = page.locator('[data-wizard-next]').first();
      await expect(next, 'the «next» control carries a word').not.toHaveText('');
      await next.click();
      await expect(wizard).toHaveAttribute('data-wizard-at', '1');
      await expect(page.locator('[data-wizard-step="1"]')).toBeVisible();
      await expect(page.locator('[data-wizard-step="0"]')).toBeHidden();

      const back = page.locator('[data-wizard-back]').first();
      await expect(back, 'the «back» control carries a word').not.toHaveText('');
      await back.click();
      await expect(wizard).toHaveAttribute('data-wizard-at', '0');
      await expect(page.locator('[data-wizard-step="0"]')).toBeVisible();
    });

    test(`⛔ ${form.finding} — the submit is on the last step alone, and an empty box pulls the wizard back to it`, async ({
      page,
    }) => {
      await openAsProvider(page, form.route);
      const wizard = page.locator('[data-wizard-at]').first();
      const controls = page.locator('[data-wizard-controls]').first();

      /*
       * ⚠️ NO SUBMIT BESIDE «NEXT» — a submit there invites a reader to send a form they are
       * halfway through, which is the whole reason `FormWizard` renders the caller's submit in
       * the «next» slot rather than beside it.
       */
      expect(
        await anchoredCount(controls.locator('button[type="submit"]'), controls),
        'a submit control on the first step',
      ).toBe(0);

      for (let step = 1; step < form.steps; step += 1) {
        await page.locator('[data-wizard-next]').first().click();
        await expect(wizard).toHaveAttribute('data-wizard-at', String(step));
      }

      expect(
        await anchoredCount(page.locator('[data-wizard-next]'), controls),
        'a «next» control on the last step',
      ).toBe(0);
      const submit = controls.locator('button[type="submit"]').first();
      await expect(submit, 'the submit on the last step').toBeVisible();

      /*
       * 🔴 AND THE REFUSAL ARRIVES ON THE STEP THAT HOLDS THE EMPTY BOX. `Form` focuses the first
       * invalid control, which on a wizard can be seven steps back — so the wizard listens for the
       * browser's own `invalid` event (CAPTURING, because `invalid` does not bubble) and reveals
       * the step holding it. ⚠️ Every required box on step 0 is still empty here, so this is the
       * reader who pressed «next» eight times without typing anything.
       */
      await submit.click();
      await expect(wizard, 'the wizard did not return to the step holding the empty box')
        .toHaveAttribute('data-wizard-at', '0', { timeout: 10_000 });
      await expect(page.locator('[data-wizard-step="0"]')).toBeVisible();
      /* ⛔ And nothing was sent: the reader is still on the registration screen. */
      expect(page.url(), 'the screen navigated away on a refused submit').toContain(form.route);
    });
  }
});
