import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';

/**
 * 🔴 ACT e2e — WALK FINDING A8. «تبويب «نماذج الشركة» ← «+ نموذج جديد» ← «حفظ»: الصفحة كلها تنهار.»
 *
 * Owner decision 206 clause 4, and the message's own words for this row: *«act e2e as
 * `demo.officeAdmin`: add a form with two fields, save, see it listed, add a new version»*.
 *
 * ## ⚠️ WHY THE OLD SPEC COULD NOT HAVE CAUGHT THIS
 *
 * The crash is `Cannot read properties of undefined (reading 'source')` at
 * `InsurerFormTemplatesPane.tsx:380`, and it needs the api to answer `GET .../resolved` with an
 * EMPTY BODY — which is what NestJS writes when a handler returns `null`. A `page.route` fixture
 * answers with whatever payload the spec author wrote, and nobody writes «no body at all». ⟶ The
 * fixture suite was green throughout; only a live request has the shape that breaks it.
 */

test.describe('live — the office administrator maps an insurer form', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test.describe.configure({ mode: 'serial' });

  test('⛔ choosing a line does not take the page down, and the form saves and is listed', async ({
    page,
  }) => {
    /*
     * ⚠️ THE PAGE'S OWN ERRORS ARE COLLECTED. The defect is a React render throw, and React's
     * default is to unmount the tree — so «the panel is not visible» would be the symptom and a
     * reader of the failure would go looking for a permission. The console message names the
     * line.
     */
    const crashes: string[] = [];
    page.on('pageerror', (err) => crashes.push(err.message));

    await signInLive(page, 'officeAdmin');

    await page.goto('/insurers');
    await settleLive(page);
    /* A company the demo seeder writes WITH its lines. The first card is not one: a company another
       act registered stands there, and it has no line to choose. */
    const firstInsurer = page
      .locator('a[href^="/insurers/"]')
      .filter({ hasText: 'بترا للتكافل' })
      .first();
    await expect(firstInsurer).toBeVisible();
    await firstInsurer.click();
    await settleLive(page);

    /* ⚠️ KEYED ON `data-tab`, WHICH IS LANGUAGE-FREE — this spec runs in Arabic, and a
       label-taking locator fails with «element not found», which reads like a missing tab
       rather than like a helper looking for the wrong word. */
    await page.locator('[data-record-tabs] [data-tab="forms"]').click();
    const pane = page.locator('[data-testid="insurer-form-templates"]');
    await expect(pane).toBeVisible();

    await page.locator('[data-testid="insurer-forms-add"]').click();
    const panel = page.locator('[data-testid="insurer-forms-panel"]');
    await expect(panel).toBeVisible();

    /*
     * 🔴 THE LINE IS CHOSEN, WHICH IS WHERE THE PAGE USED TO GO DOWN. The pane asks the server
     * which mapping a submission would be written against; for a line with no mapping the answer
     * is `null`, the body is empty, and the old client turned that into `undefined`.
     */
    const line = page.locator('[data-testid="insurer-forms-line"]');
    await line.selectOption({ index: 1 });

    /* ⛔ THE RESOLVED SENTENCE IS ASSERTED, not merely «no crash». «Nothing threw» also holds for
       a pane that rendered nothing at all. */
    await expect(page.locator('[data-testid="insurer-forms-resolved"]')).toBeVisible({
      timeout: 15_000,
    });
    expect(crashes, `the page threw: ${crashes.join(' | ')}`).toEqual([]);

    /* ⚠️ THE ADMINISTRATOR TYPES A NAME, NOT A KEY — the row's other half. There is no
       «مفتاح الحقل» box to fill, and this spec would fail to find one if it came back. */
    await expect(page.locator('[data-testid="insurer-forms-key-0"]')).toHaveCount(0);

    await page.locator('[data-testid="insurer-forms-label-ar-0"]').fill('مبلغ التأمين');
    await page.locator('[data-testid="insurer-forms-add-field"]').click();
    await page.locator('[data-testid="insurer-forms-label-ar-1"]').fill('تاريخ بدء التغطية');
    await page.locator('[data-testid="insurer-forms-type-1"]').selectOption('DATE');

    await page.locator('[data-testid="insurer-forms-save"]').click();

    /* ⛔ THE RESULT A PERSON WOULD SEE: the panel closes and the new version is in the list. */
    await expect(panel).toBeHidden({ timeout: 20_000 });
    await expect(pane.getByText('مبلغ التأمين').first()).toBeVisible({ timeout: 20_000 }).catch(
      async () => {
        /* The names live inside the version's own detail panel, so open the newest card. */
        await pane.locator('[data-testid^="insurer-form-"]').first().click();
        await expect(pane.getByText('مبلغ التأمين').first()).toBeVisible();
      },
    );
    expect(crashes, `the page threw: ${crashes.join(' | ')}`).toEqual([]);
  });
});
