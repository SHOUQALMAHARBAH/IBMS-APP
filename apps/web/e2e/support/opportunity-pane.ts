import { expect, type Page } from '@playwright/test';

/**
 * Open one of `/opportunities/[id]`'s eight panes — owner decision 197 ruling 1, message 71 #4.
 *
 * ## WHY EVERY SPEC THAT DRIVES THAT SCREEN NEEDS THIS
 *
 * The screen was eight `<h2>` sections stacked in one column («بتفتحلك شاشة فيها كثير اقسام و
 * بتضلك تنزل لتحت»). They are panes now, so seven of the eight are NOT RENDERED at any moment —
 * which is the whole point, and it means a test that used to scroll to a section must now open it,
 * exactly as a reader does.
 *
 * ## ⚠️ KEYED ON `data-tab`, NOT ON THE TAB'S LABEL
 *
 * `Tabs` publishes `data-tab={tab.key}`, and the key is language-free. A helper taking the English
 * heading would fail in an Arabic run with «element(s) not found», which reads exactly like a
 * missing tab — the recorded `/regulatory-compliance` lesson, where two tests ran in Arabic and a
 * label-taking helper cost a debugging round. Three of this file's callers run in Arabic.
 *
 * ## ⚠️ AND IT ASSERTS THE PANE OPENED, rather than clicking and hoping
 *
 * A click that silently did nothing would leave every later assertion reading an unopened pane and
 * failing for a reason that has nothing to do with its subject — which is what the dead
 * `CountedTabs` strip did for a whole message. ⛔ And it THROWS rather than skipping when the tab
 * is absent: a helper that quietly does nothing is the shape this repository has recorded paying
 * for.
 */
export type OpportunityPane =
  | 'rfqs'
  | 'recommendation'
  | 'decision'
  | 'policy'
  | 'endorsements'
  | 'finance'
  | 'commission'
  | 'claims';

export async function openOpportunityPane(
  page: Page,
  pane: OpportunityPane,
): Promise<void> {
  const tab = page.locator(`[data-tab="${pane}"]`);
  await expect(
    tab,
    `the «${pane}» tab is not on /opportunities/[id]. Either the record failed to load (the ` +
      'strip renders only once there IS an opportunity, so a fixture short of a field crashes the ' +
      'page and takes the strip with it) or PANE_KEYS no longer carries this key.',
  ).toBeVisible();
  await tab.click();
  await expect(
    page.getByTestId(`opportunity-pane-${pane}`),
    `the «${pane}» tab was pressed and its pane did not open.`,
  ).toBeVisible();
}
