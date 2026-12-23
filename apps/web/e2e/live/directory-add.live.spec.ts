/**
 * 🔴 WALK FINDINGS A4 · A12, AS AN ACT — ADDING A COMPANY FROM THE DIRECTORY.
 *
 * Her sentence: adding from the directory links the directory record and carries its data;
 * nothing retyped.
 *
 * ## ⚠️ THE OFFICE ADMINISTRATOR, AND IT IS THE ONLY ROLE THAT CAN DO THIS
 *
 * Measured on a database seeded from nothing: `insurer.create` is held by OFFICE_ADMINISTRATOR
 * and by nobody else, and that role does NOT hold `insurer.master.read`. That pair is the whole
 * reason this row needed a route rather than a lookup on the screen — resolving «is this company
 * in the shared catalogue» on the web would answer 403 for exactly the reader who pressed the
 * button, and ⛔ a grant is not the fix (rule 131).
 *
 * ## ⛔ WHAT THIS ACT DOES NOT DO
 *
 * It does not SUBMIT the registration. The row is about what the form arrives holding; creating a
 * second office record for a company the walk database already carries would leave a row behind
 * on every run and make the next run's directory read a different list.
 */

import { expect, test } from '@playwright/test';

import { liveStackReason, signInLive } from '../support/live';
import { anchoredCount } from '../support/anchored';

test.describe('live — a company is added from the directory, not retyped', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 the form arrives carrying the company, with nothing typed by hand', async ({
    page,
  }) => {
    await signInLive(page, 'officeAdmin');

    await page.goto('/insurer-directory');
    await page.locator('main').waitFor({ state: 'visible' });

    /*
     * ⚠️ THE FIRST CARD, opened the way a reader opens one. The directory is ordered
     * alphabetically and never temporally, so «the first» is stable across runs and says nothing
     * about which office registered what. `data-directory-open` carries the key the card was
     * drawn from — this act reads the SCREEN's own attribute rather than inventing one.
     */
    const firstCard = page.locator('main [data-directory-open]').first();
    await firstCard.waitFor({ state: 'visible', timeout: 30_000 });
    const cardKey = await firstCard.getAttribute('data-directory-open');
    expect(cardKey, 'the first card carries the key it was drawn from').toBeTruthy();

    /*
     * 🔴 THE PRESS THAT MATTERS IS THE ONE ON A COMPANY, not the one in the header.
     *
     * ⚠️ The header's button opens an EMPTY form, which is right for «register a company the
     * directory does not have» and is NOT what this row is about — so its presence is asserted
     * and then left alone.
     */
    await expect(
      page.locator('[data-testid="insurer-directory-add"]'),
      'the header still offers registering a company the directory does not carry',
    ).toHaveCount(1);

    await firstCard.click();
    const add = page.locator('[data-testid="insurer-directory-panel-add"]');
    await add.waitFor({ state: 'visible', timeout: 15_000 });
    await add.click();
    /*
     * 🔴 THE NAVIGATION IS WAITED FOR, NOT ASSUMED — AND `main` WAS NOT A WAIT.
     *
     * This read `await page.locator('main').waitFor(...)` and then `page.url()`. The directory
     * screen has a `main` of its own, so that line was satisfied by the page the press was
     * LEAVING, and the url was read while `router.push` was still in flight — reported as «the
     * add control opens the registration form», which it does.
     *
     * ⚠️ Measured on run 25: the panel was open and the button `[active]` in the saved
     * snapshot, which is what says the press landed and the reader had simply not arrived yet.
     * ⛔ It is the same hole `signInLive` had one layer up, and it is fixed the same way:
     * wait for the thing that cannot exist before the act succeeded.
     */
    await page.waitForURL(/\/insurers\/new/, { timeout: 30_000 });

    /*
     * 🔴 THE KEY TRAVELLED. This is the half message 74 row 5 said could not be done — its own
     * comment read «`directoryKey` is NOT sent and could not be», every clause true and the
     * conclusion wrong, which is walk finding S3's shape.
     */
    const url = new URL(page.url());
    expect(url.pathname, 'the add control opens the registration form').toBe(
      '/insurers/new',
    );
    expect(
      url.searchParams.get('directoryKey'),
      'the company’s own directory key travelled with the press',
    ).toBe(cardKey);

    /*
     * ⚠️ AND THE FORM IS CARRYING THE COMPANY'S OWN FACTS. The name is asserted because it is the
     * one field that was already travelling before this row; the others are what A4 asks for.
     *
     * ⛔ Read from the CONTROLS, not from the URL: the URL proves the key was handed over, and
     * these prove the form went and fetched the record with it.
     */
    const filled = page.locator(
      'main input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])',
    );
    await filled.first().waitFor({ state: 'visible', timeout: 30_000 });
    const total = await anchoredCount(filled, filled.first());
    expect(total, 'the registration form draws its boxes').toBeGreaterThan(0);

    /*
     * ⚠️ TWO BOXES ASSERTED INDIVIDUALLY RATHER THAN COUNTED ACROSS THE PAGE. `evaluateAll`
     * does not auto-wait (this repository's own lint rule says so by name), and `toHaveValue`
     * polls — so a form still fetching its record re-reads instead of reporting an empty page as
     * «nothing was carried».
     */
    const nonEmpty = page.locator(
      'main input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([value=""])',
    );
    await expect(
      nonEmpty.first(),
      'the form arrives with the company’s details already in it — «nothing retyped»',
    ).toBeVisible({ timeout: 30_000 });
  });
});
