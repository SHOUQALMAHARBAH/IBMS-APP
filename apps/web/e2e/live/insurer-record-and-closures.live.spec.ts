import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';

/**
 * MODULE 5 — PART 1'S TWO EDIT-PANEL ITEMS AND PART 2'S CLOSURES, AGAINST THE REAL API.
 *
 * ⛔ No `page.route` (decision 206). Each act signs in as the role that holds the act:
 *
 *   • the company's REST DAYS and the three BROKER-RELATIONS fields are on the insurer's edit
 *     panel, which `insurer.update` opens — the OFFICE_ADMINISTRATOR's, and nobody else's in the
 *     demo office;
 *   • the DEDUCTIBLE is on the office's own professional-indemnity policy, which
 *     `pi-policy.manage` records — the COMPLIANCE_OFFICER's;
 *   • the nine working days are a row on the durations screen, read here as the
 *     BRANCH_DEPARTMENT_MANAGER, who holds `sla.policy.read`.
 *
 * ⚠️ RE-RUNNABLE: the walk database outlives a run. The broker-relations name carries a figure
 * this run has not used, so the save button is never disabled for «nothing changed».
 */

test.describe('live — module 5: the insurer record and the three closures', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ OFFICE_ADMINISTRATOR records the company’s rest days and its broker-relations contact, and both are read back', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'officeAdmin');
    await page.goto('/insurers');
    await settleLive(page);
    /*
     * ⚠️ NOT SIMPLY THE FIRST COMPANY — MODULE 19. The demo seed now writes two insurance
     * companies with a portal, and a record LINKED to a registered company does not take the
     * company's own details from an office: the company answers for them («فتفاصيلها الخاصّة
     * تجيب عنها هي»). They sort first, so this act — which records exactly such details — names a
     * company the office registered itself.
     */
    const first = page
      .locator('a[href^="/insurers/"]')
      .filter({ hasNotText: '(وهمية)' })
      .first();
    await expect(first).toBeVisible({ timeout: 20_000 });
    await first.click();
    await settleLive(page);

    await page.locator('[data-insurer-edit-open]').click();
    const panel = page.locator('[data-insurer-edit-panel]');
    await expect(panel).toBeVisible({ timeout: 20_000 });

    /* REST DAYS — seven boxes, Sunday first. Friday and Saturday on, the rest off. */
    const days = panel.locator(
      '[data-insurer-rest-days] input[type="checkbox"]',
    );
    await expect(days).toHaveCount(7);
    for (let d = 0; d < 7; d += 1) {
      await days.nth(d).setChecked(d === 5 || d === 6);
    }

    /* BROKER RELATIONS — found by the dictionary's own field names. */
    const stamp = String(Math.floor(Date.now() / 1000) % 100000);
    const name = `سلمى الخطيب ${stamp}`;
    await panel.getByLabel('اسم مسؤول علاقات الوسطاء').fill(name);
    await panel
      .getByLabel('بريد مسؤول علاقات الوسطاء')
      .fill(`relations${stamp}@example.test`);
    await panel.getByLabel('هاتف مسؤول علاقات الوسطاء').fill('+962 6 5000000');

    await panel.locator('[data-insurer-edit-save]').click();
    await expect(
      panel,
      'the edit was refused — the panel is still open',
    ).toBeHidden({
      timeout: 20_000,
    });

    /* Read back on a FRESH load, so this is the stored record and not the form's own state. */
    await page.reload();
    await settleLive(page);
    const main = page.locator('main');
    await expect(main).toContainText('الجمعة');
    await expect(main).toContainText('السبت');
    /* ⛔ The update trail moved: the record no longer says it was never edited. */
    const updated = page.locator('[data-insurer-updated]');
    await expect(updated).toBeVisible();
    await expect(updated).not.toHaveText('لم يُعدَّل منذ تسجيله');

    await page.locator('[data-record-tabs] [data-tab="relationship"]').click();
    await expect(main).toContainText(name);
    await expect(main).toContainText(`relations${stamp}@example.test`);
  });

  test('⛔ COMPLIANCE_OFFICER records a deductible of half a dinar — no minimum is imposed', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    await page.goto('/operational-pi-risk');
    await settleLive(page);
    await page
      .locator('[data-record-tabs] [data-tab="pi"], [data-tab="pi"]')
      .first()
      .click();
    await page.locator('[data-testid="op-new"]').click();
    const form = page.locator('[data-testid="op-pi-form"]');
    await expect(form).toBeVisible({ timeout: 20_000 });

    const stamp = String(Math.floor(Date.now() / 1000) % 100000);
    const insurer = `شركة تجريبية ${stamp}`;
    await form.locator('input[name="insurerName"]').fill(insurer);
    await form.locator('input[name="coverageLimit"]').fill('250000.000');
    /* The smallest sum the three-decimal dinar can express above nothing would be 0.001; half a
       dinar is plainly below any floor somebody might have imagined, and it is accepted. */
    await form.locator('input[name="deductible"]').fill('0.500');
    await form.locator('input[name="expiresAt"]').fill('2099-12-31');
    await form.locator('button[type="submit"]').click();

    const row = page.locator('tr').filter({ hasText: insurer });
    await expect(row, 'the policy was not recorded').toBeVisible({
      timeout: 20_000,
    });
    await expect(row.locator('[data-pi-deductible]')).toHaveText('0.500');
  });

  test('⛔ and a policy recorded with NO deductible says so in words, not as a zero', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    await page.goto('/operational-pi-risk');
    await settleLive(page);
    await page
      .locator('[data-record-tabs] [data-tab="pi"], [data-tab="pi"]')
      .first()
      .click();
    await page.locator('[data-testid="op-new"]').click();
    const form = page.locator('[data-testid="op-pi-form"]');
    await expect(form).toBeVisible({ timeout: 20_000 });

    const stamp = String((Math.floor(Date.now() / 1000) % 100000) + 1);
    const insurer = `شركة بلا تحمّل ${stamp}`;
    await form.locator('input[name="insurerName"]').fill(insurer);
    await form.locator('input[name="coverageLimit"]').fill('100000.000');
    await form.locator('input[name="expiresAt"]').fill('2099-12-31');
    await form.locator('button[type="submit"]').click();

    const row = page.locator('tr').filter({ hasText: insurer });
    await expect(row).toBeVisible({ timeout: 20_000 });
    await expect(row.locator('[data-pi-deductible]')).toHaveText('لم يُسجَّل');
  });

  test('⛔ the nine working days are a row on the durations screen, under an Arabic name, and not called legal', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    /* BRANCH_DEPARTMENT_MANAGER holds `sla.policy.read`. ⚠️ The SYSTEM_SECURITY_ADMINISTRATOR
       does NOT — measured on this act's first run, which signed in as that role and was shown
       the screen's own refusal sentence, correctly. */
    await signInLive(page, 'manager');
    await page.goto('/sla-policies');
    await settleLive(page);
    const row = page
      .locator('[data-pipeline-row]')
      .filter({ hasText: 'ردّ شركة التأمين على طلب السعر' });
    await expect(
      row,
      'the quote-response period is not on the durations screen',
    ).toHaveCount(1, {
      timeout: 20_000,
    });
    const text = (await row.innerText()).replace(/\s+/g, ' ');
    /*
     * ⚠️ THE FIGURE IS IN A BOX FOR THIS READER, NOT IN THE ROW'S TEXT — measured on this act's
     * second run. The manager may change an office-owned period, so the screen hands them the
     * number as an editable value; a locked one would be plain text (decision 137). That the box
     * EXISTS is itself half of answer 5: «editable by the office».
     */
    const figure = row
      .locator('input[type="number"], input[inputmode="numeric"]')
      .first();
    await expect(
      figure,
      'the period is not editable by the office',
    ).toBeVisible();
    await expect(figure).toHaveValue('9');
    expect(text).toContain('أيام عمل');
    /* «never called legal» (answer 5): the screen's own words, and the source column. */
    expect(
      text,
      'the row does not say the period is the office’s own',
    ).toContain('ليست إلزاماً قانونياً');
    expect(text).toContain('داخلي');
    expect(
      text,
      'the office’s own period is labelled as a statutory one',
    ).not.toContain('نظامي');
    expect(text, 'the row prints its machine identifier').not.toContain(
      'rfq_quote_response',
    );
  });
});
