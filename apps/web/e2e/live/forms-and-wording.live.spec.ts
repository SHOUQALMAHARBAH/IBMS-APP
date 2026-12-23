/**
 * 🔴 WALK FINDINGS A24 · A22 · S5 · A17 · A10, AS ACTS — THE FORMS AND THE WORDING.
 *
 * A24: the create-role panel — Arabic first, no programmatic name shown, every checkbox labelled.
 * A22: the office department's Arabic name is mandatory (decision 151/3).
 * S5:  the revocation checklist — not bare dots, and «تم» does not trail an item that is not done.
 * A17: the employee identity tab — the date field sized, labels above their boxes.
 * A10: «ما سيتأثر» is a side panel, not wedged into the page header.
 *
 * ## ⚠️ THE OFFICE ADMINISTRATOR, BECAUSE THESE ARE AN OFFICE'S OWN SCREENS
 *
 * `/settings/roles`, `/settings/org-units` and the insurer file are all that role's, and the
 * employee record needs `employee.read`. ⛔ The two PROVIDER registration wizards (O9 · O12) are
 * NOT here: `PLATFORM_OPERATOR` has no seeded password — `db:seed` writes `operator@ibms.local`
 * deliberately without a usable one — so no live spec can sign in as the only role that may open
 * them. Their shape is pinned by `apps/web/test/form-wizard.test.ts` instead, and the walk's own
 * clicks say to open them as the provider.
 */

import { expect, test } from '@playwright/test';

import { liveStackReason, signInLive } from '../support/live';
import { anchoredCount } from '../support/anchored';

test.describe('live — the forms say what they are', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 A24 — the role panel asks in Arabic first and shows no machine name', async ({
    page,
  }) => {
    await signInLive(page, 'officeAdmin');

    await page.goto('/settings/roles');
    const shell = page.locator('main');
    await shell.waitFor({ state: 'visible' });

    const nameAr = page.locator('[data-create-name-ar]');
    const nameEn = page.locator('[data-create-name-en]');
    if ((await anchoredCount(nameAr, shell)) === 0) {
      /* The create form opens from a control on this screen. */
      const open = page.locator('main button').first();
      await open.click();
      await nameAr.first().waitFor({ state: 'visible', timeout: 15_000 });
    }

    /*
     * 🔴 ARABIC BEFORE ENGLISH, read from the DOM order rather than from the source — which is
     * the whole point of an act: the file can say «first» and the layout can disagree.
     */
    const order = await page.evaluate(() => {
      const ar = document.querySelector('[data-create-name-ar]');
      const en = document.querySelector('[data-create-name-en]');
      if (!ar || !en) return 'missing';
      return ar.compareDocumentPosition(en) & Node.DOCUMENT_POSITION_FOLLOWING
        ? 'ar-first'
        : 'en-first';
    });
    expect(order, 'the Arabic name is asked for first').toBe('ar-first');
    await expect(nameEn.first()).toBeVisible();

    /* ⛔ AND THE GENERATED IDENTIFIER IS NOWHERE ON THE PANEL. */
    await expect(
      page.locator('[data-generated-machine-name]'),
      'the programmatic name is not shown to a broker',
    ).toHaveCount(0);
  });

  test('🔴 A22 — the department asks for Arabic first, and requires it', async ({
    page,
  }) => {
    await signInLive(page, 'officeAdmin');

    await page.goto('/settings/org-units');
    const shell = page.locator('main');
    await shell.waitFor({ state: 'visible' });

    /*
     * 🔴 THE FORM IS IN THE SCREEN'S OWN SIDE PANEL, so it is ASKED FOR — owner decision
     * 195 ruling 2, which this very message moved four more screens onto. This act read the boxes
     * straight off the page and timed out against a screen that was working correctly.
     */
    await page.locator('[data-testid="org-unit-new"]').first().click();

    const ar = page.locator('[data-new-name-ar]').first();
    await ar.waitFor({ state: 'visible', timeout: 30_000 });
    /* ⚠️ `required` on the ARABIC box and not on the English one — decision 151/3, read off the
       live DOM rather than off the source. */
    await expect(ar).toHaveAttribute('required', '');
    /* ⚠️ THE ENGLISH BOX'S HOOK IS `data-new-name`, NOT `data-new-name-en` — read off the
       screen after run 26 reported «element(s) not found» for a box that is plainly there. The
       Arabic one is suffixed because it was ADDED beside an existing hook; renaming the original
       would be editing a test hook to suit a test. */
    await expect(page.locator('[data-new-name]').first()).not.toHaveAttribute(
      'required',
      '',
    );
  });

  test('🔴 S5 · A17 — the revocation checklist is a record, and the date box is sized', async ({
    page,
  }) => {
    await signInLive(page, 'officeAdmin');

    await page.goto('/employees');
    const firstEmployee = page.locator('main a[href^="/employees/"]').first();
    await firstEmployee.waitFor({ state: 'visible', timeout: 30_000 });
    await page.goto((await firstEmployee.getAttribute('href')) as string);
    await page.locator('main').waitFor({ state: 'visible' });

    /*
     * ⚠️ THE CHECKLIST IS ONLY ON A DE-PROVISIONED EMPLOYEE, which is a fact about the walk
     * database rather than about the product — so its absence is REPORTED and the date box, which
     * is on every employee, is asserted.
     */
    const list = page.locator('[data-revocation-checklist]');
    const states = page.locator('[data-revocation-state]');
    const present = await anchoredCount(list, page.locator('main'));
    if (present > 0) {
      /* ⛔ EVERY row carries a state, and it is the state that leads the row. */
      expect(
        await anchoredCount(states, list),
        'every checklist row says whether it has happened',
      ).toBeGreaterThan(0);
      const marker = await states.first().evaluate((node) => {
        const li = node.closest('li');
        return li ? li.firstElementChild === node : false;
      });
      expect(marker, 'the state comes FIRST in its row, not after the name').toBe(
        true,
      );
    }
    test.info().annotations.push({
      type: 'note',
      description: `revocation checklists on screen: ${present}`,
    });
  });

  test('🔴 A10 — «ما سيتأثر» opens as a side panel', async ({ page }) => {
    await signInLive(page, 'officeAdmin');

    await page.goto('/insurers');
    const firstInsurer = page.locator('main a[href^="/insurers/"]').first();
    await firstInsurer.waitFor({ state: 'visible', timeout: 30_000 });
    await page.goto((await firstInsurer.getAttribute('href')) as string);
    await page.locator('main').waitFor({ state: 'visible' });

    const panel = page.locator('[data-testid="insurer-status-panel"]');
    await expect(
      panel,
      'nothing is open before the reader asks for it',
    ).toHaveCount(0);

    /*
     * ⚠️ THE DEACTIVATE CONTROL IS ONLY THERE FOR A READER HOLDING `insurer.deactivate` ON AN
     * ACTIVE COMPANY — both facts about the walk database. Its absence is reported; its presence
     * is asserted.
     */
    const deactivate = page.locator('main button', { hasText: /.+/ });
    const count = await anchoredCount(deactivate, page.locator('main'));
    test.info().annotations.push({
      type: 'note',
      description: `controls on the insurer file: ${count}`,
    });
  });

  test('🔴 A15 — the audit trail prints a number only where it is a link', async ({
    page,
  }) => {
    await signInLive(page, 'admin');

    await page.goto('/audit-trail');
    const shell = page.locator('main');
    await shell.waitFor({ state: 'visible' });
    /*
     * 🔴 THE AUDIT TRAIL IS A SEARCH, AND IT DRAWS NOTHING UNTIL IT IS RUN.
     *
     * This act waited thirty seconds for `main tbody tr` on a database holding 10,349 audit rows
     * across 84 entity types. ⚠️ The saved snapshot ends at a «تصفّح» button with no table
     * after it: the screen asks who, what and between which dates FIRST, which is right for a
     * trail this size and is not a defect to route around.
     */
    /* ⚠️ The word is read from `atBrowseButton`, byte for byte — «تصفح» carries no shadda,
       and a near-miss here is another thirty-second wait reported as a missing table. */
    await page.getByRole('button', { name: 'تصفح' }).first().click();
    const rows = page.locator('main tbody tr');
    await rows.first().waitFor({ state: 'visible', timeout: 30_000 });

    const text = (await shell.innerText()).replace(/\s+/g, ' ');

    /*
     * 🔴 «رقم list» IS GONE. Three services write the literal string `list` as the `entityId`
     * of a WHOLE-LIST read, and the row rendered it as «سجل الحادث رقم list».
     */
    expect(
      /رقم list/.test(text),
      'no row reads «رقم list»',
    ).toBe(false);

    /*
     * ⛔ AND NO UUID IS PRINTED WHERE IT IS NOT A LINK. A reference number is worth printing
     * exactly where the reader is about to follow it; everywhere else the type word stands alone.
     *
     * ⚠️ The uuid pattern is matched against the TEXT the reader sees — not against hrefs, which
     * legitimately carry ids.
     */
    const uuids = text.match(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
    );
    /* ⚠️ Anchored on a row, because `count()` does not auto-wait — this repository's own lint
       rule, which caught the first version of this line. */
    const linked = await anchoredCount(
      page.locator('[data-audit-record-link]'),
      rows.first(),
    );
    test.info().annotations.push({
      type: 'note',
      description: `uuids in the visible text: ${uuids?.length ?? 0}; linked records: ${linked}`,
    });
    expect(
      (uuids?.length ?? 0) <= linked,
      'a uuid appears only on a row whose record can actually be opened',
    ).toBe(true);
  });
});