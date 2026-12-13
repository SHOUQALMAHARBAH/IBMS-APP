import { expect, type Page } from '@playwright/test';

/**
 * Open one `/settings/security` pane.
 *
 * ## WHY A HELPER AND NOT A CLICK AT EACH SITE
 *
 * Owner decision 199 ruling 4 made this screen's three office-wide blocks into tabs, because they
 * had been rendering BELOW whichever tab was open — so a strip saying «المصادقة متعدّدة العوامل»
 * sat above the encryption-key inventory and the disclosure register, and the strip governed a
 * quarter of its own screen. Ten tests across three spec files reached those blocks by landing on
 * the route, and they have to open a pane now, exactly as a reader does.
 *
 * ⚠️ KEYED ON `data-tab`, WHICH IS LANGUAGE-FREE. `office-security-config.spec.ts` runs one of its
 * cases in ARABIC, and `/regulatory-compliance` already recorded what a label-taking helper costs
 * there: it fails with «element(s) not found», which reads exactly like a missing tab rather than
 * like a helper looking for the wrong word. The same reason `opportunity-pane.ts` is keyed this
 * way.
 *
 * ⛔ AND IT ASSERTS THE PANE OPENED rather than clicking and hoping. A helper that quietly does
 * nothing leaves every later assertion reading an unopened pane and reporting its absence as a
 * product defect — which is the failure this file exists to make impossible, not to cause.
 */
export type SecurityPane =
  'mfa' | 'password' | 'devices' | 'session' | 'config' | 'keys' | 'coi';

export async function openSecurityPane(
  page: Page,
  pane: SecurityPane,
): Promise<void> {
  const tab = page.locator(`[data-settings-tabs] [data-tab="${pane}"]`);
  await tab.waitFor({ state: 'visible' });
  await tab.click();
  // The pane's own hook, so "the tab highlighted" cannot pass for "the pane rendered".
  await expect(page.locator(`[data-testid="security-${pane}"]`)).toBeVisible();
}
