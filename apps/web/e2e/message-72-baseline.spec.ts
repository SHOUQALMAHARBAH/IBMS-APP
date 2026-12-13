import { test } from '@playwright/test';

import { shot, shotAuth } from './support/shot';

/*
 * THE BASELINE — what the owner opened on 13 December.
 *
 * ## WHY A "BEFORE" SET IS PART OF THE EVIDENCE AND NOT A NICETY
 *
 * Decision 199 makes a picture the proof. A picture of the FIXED screen proves what was built; it
 * does not prove that anything was wrong, and this message exists because two previous messages
 * reported figures nobody could check against what the screen looked like. So the pair is the
 * evidence: this file captures `main` at message 71's merge, and the per-item files capture the
 * same route afterwards.
 *
 * ⚠️ IT IS CAPTURED AGAINST THE BUILD THAT WAS ALREADY ON DISK, DELIBERATELY. `.next/BUILD_ID`
 * read `jD_kyIIMcWREZXTKiS8Tx`, written 2026-12-12 20:41 — the merge of message 71, which is the
 * state she walked. Rebuilding first would have captured my own branch and called it the baseline.
 *
 * ## 🔴 IT REFUSES TO RUN UNLESS ASKED, AND A COMMENT WAS NOT ENOUGH
 *
 * Every test here OVERWRITES its `baseline-*.png`. Run it once, against the build the owner
 * walked, and never again -- re-running it after a fix silently replaces the record of the
 * complaint with a picture of the fix, and then the pair that decision 199 rests on is two
 * photographs of the same thing.
 *
 * ⚠️ THE FIRST VERSION SAID THAT IN A COMMENT AND NINETEEN BASELINES WERE OVERWRITTEN ANYWAY --
 * not by anybody ignoring it, but by `npx playwright test` with no arguments, which is the sweep
 * this message runs after every change. A rule that the test runner cannot read is not a rule.
 * ⟶ `MESSAGE_72_BASELINE=1` is now required, so the default suite SKIPS this file and the record
 * is safe from the one command most likely to destroy it.
 *
 * The per-item captures live in `message-72-items.spec.ts`, which is the file to add to.
 *
 * ## ⛔ IT ASSERTS NOTHING
 *
 * Every test here is a `goto` and a `screenshot`. An assertion would fail the moment an item is
 * fixed, and then the baseline — the one record of what the complaint was about — would be the
 * thing standing in the way of fixing it. The pictures are read by a person.
 *
 * ## ⚠️ AND THE READER IS THE OFFICE ADMINISTRATOR, IN ARABIC
 *
 * Because that is who the coordinator walked as. Several of these screens look different, and
 * better, to a role that holds more codes — `/customers` is the clearest case (item 13) — so a
 * capture as a manager would quietly answer a question nobody asked.
 */

const ADMIN = ['OFFICE_ADMINISTRATOR'];

/** Route · picture name. The twenty the walk names, plus the frame. */
const SCREENS: ReadonlyArray<readonly [string, string]> = [
  ['/', 'home'],
  ['/settings/security', 'settings-security'],
  ['/settings/users', 'settings-users'],
  ['/settings/roles', 'settings-roles'],
  ['/settings/duty-segregation', 'settings-duty-segregation'],
  ['/consent-text', 'consent-text'],
  ['/settings/customer-import', 'settings-customer-import'],
  ['/settings/insurance-lines', 'settings-insurance-lines'],
  ['/settings/org-units', 'settings-org-units'],
  ['/audit-trail', 'audit-trail'],
  ['/customers', 'customers'],
  ['/vendors', 'vendors'],
  ['/insurers', 'insurers'],
  ['/incidents', 'incidents'],
  ['/bcp-dr-plans', 'bcp-dr-plans'],
  ['/information-assets', 'information-assets'],
  ['/access-recertification', 'access-recertification'],
];

const CAPTURE = process.env.MESSAGE_72_BASELINE === '1';

(CAPTURE ? test.describe : test.describe.skip)('message 72 baseline', () => {
  for (const [route, name] of SCREENS) {
    test(`baseline ${name}`, async ({ page }) => {
      await shotAuth(page, ADMIN);
      await page.goto(route);
      /*
       * ⚠️ `domcontentloaded` AND THEN A SETTLE, rather than `networkidle`.
       *
       * These screens fire several reads and some of them 403 for this role on purpose, so
       * `networkidle` is reached by a screen that has given up as readily as by one that loaded —
       * and on the empty screens this message is about, it is reached instantly over nothing. The
       * settle is what gets the skeletons replaced by whatever the screen really shows, which is
       * the thing being photographed.
       */
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(2500);
      await shot(page, `baseline-${name}`);
    });
  }

  test('baseline login', async ({ page }) => {
    // ⛔ No `shotAuth` route mocking that matters here, but the VIEWPORT and the light theme do —
    // and the sign-in screen is the one item 1 is about, so it is captured at the ordered size
    // like every other.
    await shotAuth(page, ADMIN);
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(3000);
    await shot(page, 'baseline-login');
  });

  test('baseline rail collapsed', async ({ page }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(2000);

    /*
     * Item 2's subject. The control is found by its own test hook rather than by its label,
     * because the label is Arabic here and `/regulatory-compliance` already recorded what a
     * label-taking helper costs in an Arabic run: «element(s) not found», which reads exactly
     * like a missing control.
     *
     * ⚠️ AND IT WAITS RATHER THAN COUNTING. `eslint` refuses `count()` here by name, for the
     * reason this repository has already paid for: it does not auto-wait, so before render it
     * answers 0 — a plausible answer, which is what makes it dangerous. If the toggle is not
     * there this test FAILS, which is the right outcome: item 2's control going missing is a
     * finding, not a reason to photograph the screen without it.
     */
    const toggle = page.locator('[data-rail-toggle]');
    await toggle.waitFor({ state: 'visible' });
    await toggle.click();
    await page.waitForTimeout(800);
    await shot(page, 'baseline-rail-collapsed');
  });
});
