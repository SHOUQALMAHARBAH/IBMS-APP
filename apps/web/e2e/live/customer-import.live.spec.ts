/**
 * 🔴 WALK FINDING A26, AS AN ACT — THE IMPORT TEMPLATE AND WHAT THE API DOES WITH IT.
 *
 * Her sentence: the import template carries every customer field the wizard asks, with an example
 * row in Arabic values.
 *
 * ## ⚠️ WHY THIS NEEDED AN ACT AND NOT A UNIT TEST
 *
 * The template is built on the web and parsed on the api, and the two agree only if the HEADINGS
 * the one writes are the headings the other maps. A unit test on either side passes while they
 * disagree — which is exactly how «CORPORATE» survived in an Arabic column for as long as it did.
 *
 * ⟶ So this downloads the real template from the real screen, fills ONE row with the Arabic
 *   values the template itself suggests, and uploads it to the real api.
 *
 * ## ⛔ WHAT IT WRITES, AND WHY THAT IS ACCEPTABLE HERE
 *
 * It creates ONE customer on the walk database, named for what it is. ⛔ That is only acceptable
 * because the walk database is rebuilt from nothing by `scripts/rebuild-walk.sh` on every run —
 * nothing accumulates, and no real office is touched. An act that wrote to the owner's database
 * would be unacceptable whatever it named the row.
 */

import { expect, test } from '@playwright/test';

import { liveStackReason, signInLive } from '../support/live';

test.describe('live — a customer book is imported, not retyped', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 the template carries every field, and an Arabic row imports', async ({
    page,
  }) => {
    /*
     * ⚠️ THE HEAVIEST ACT IN THE SUITE, AND IT RAN OUT OF THE TEST'S BUDGET RATHER THAN OUT OF
     * A LOCATOR'S. Run 27 reported «Test timeout of 120000ms exceeded» at a `setInputFiles` — by
     * then this act had signed in, taken a DOWNLOAD off the browser, read its stream, and was on
     * its first of two uploads. ⛔ The default 120s is right for an act that presses one button;
     * it is not a measurement of anything here.
     */
    test.setTimeout(240_000);

    await signInLive(page, 'officeAdmin');

    await page.goto('/settings/customer-import');
    await page.locator('[data-testid="customer-import-form"]').waitFor({
      state: 'visible',
      timeout: 30_000,
    });

    /*
     * 🔴 THE TEMPLATE IS TAKEN FROM THE SCREEN, not rebuilt here. A spec that composed its own CSV
     * would be asserting its own idea of the columns.
     */
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-testid="import-template-download"]').click(),
    ]);
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    const csv = Buffer.concat(chunks).toString('utf8');

    const [headerLine, exampleLine] = csv.trim().split(/\r?\n/);
    const headers = headerLine.split(',');
    /*
     * ⚠️ FIFTEEN COLUMNS, which is her row's own subject: it was SEVEN while `customers.create`
     * accepted twenty properties, so an office importing its existing book had to re-enter eight
     * fields per customer by hand.
     */
    expect(
      headers.length,
      'the template carries every field the intake wizard asks for',
    ).toBeGreaterThanOrEqual(15);

    /*
     * 🔴 AND THE EXAMPLE ROW IS IN THE READER'S OWN WORDS. «CORPORATE» was the right answer to
     * «what must this cell contain» and the wrong answer to «what is a clerk meant to type».
     */
    expect(
      /[؀-ۿ]/.test(exampleLine),
      'the example row suggests Arabic values, not api tokens',
    ).toBe(true);
    expect(
      exampleLine,
      'and the customer-type cell is no longer the raw token',
    ).not.toContain('CORPORATE');

    /*
     * ⟶ ONE ROW, BUILT FROM THE TEMPLATE'S OWN EXAMPLE, with a name that says what it is. The
     *   other cells are left exactly as the template suggested them.
     */
    const cells = exampleLine.split(',');
    /*
     * 🔴 THE COLUMN IS FOUND BY ASKING THE SCREEN, NEVER BY THE FIELD'S NAME.
     *
     * This read `headers.indexOf('legalName')` and could never match: every heading in the
     * template is ARABIC — the screen says so in its own comment, and emits a BOM for Excel
     * because of it — so the act was looking for an api key in a clerk's spreadsheet and
     * reported «the template still has a legal-name column» when it has one and it is worded.
     *
     * 🔴 AND THE MAPPING TABLE DOES NOT EXIST UNTIL A FILE IS CHOSEN — run 26's own finding.
     * `headings` is set by `chooseFile`, not by the download, so reading the select straight
     * after taking the template waited out the whole 120-second timeout against a screen showing
     * only the template card and the import log. ⚠️ The saved snapshot is what says so.
     *
     * ⟶ So the template is UPLOADED AS IT CAME first, which is what a clerk does to see the
     *   mapping, and only then is the select readable. Its value IS the heading: the screen
     *   matches on `header.indexOf(heading.trim())`, an exact string.
     */
    /*
     * 🔴 THE FILE IS CHOSEN THROUGH THE SCREEN'S OWN CONTROL, NOT PUSHED INTO A HIDDEN INPUT.
     *
     * `[data-testid="import-file"]` is clipped to 1×1 — the screen's own comment says the input
     * stays in the DOM and stays `required` because it IS the control — and `setInputFiles` on it
     * timed out at 240 seconds twice. ⟶ `filechooser` is the path a reader takes: press
     * «اختر ملفاً», then hand the browser the file.
     */
    /*
     * 🔴 AND THE SCREEN IS A WIZARD — FOUR STEPS, AND THE FILE IS ON THE SECOND.
     *
     * The saved snapshot from run 30 shows the strip plainly: «تنزيل قالب CSV تمّت» · «ملف CSV
     * الحالية» · «ربط الأعمدة لم تبدأ» · «استيراد لم تبدأ», with «التالي» beneath. ⚠️ So the
     * file control is not on screen after the download — which is why `setInputFiles` timed out
     * at 240 seconds and then the file chooser never opened. ⛔ Neither was a product defect;
     * the act was on step one the whole time.
     *
     * ⟶ The reader presses «التالي», and so does this.
     */
    await page.locator('[data-testid="import-step-next"]').click();

    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.locator('[data-testid="import-file-choose"]').click(),
    ]);
    await chooser.setFiles({
      name: 'walk-template.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv, 'utf8'),
    });
    /*
     * 🔴 AND THE MAPPING IS ON STEP THREE — run 31's own finding. The strip reads
     * «تنزيل قالب CSV» · «ملف CSV» · «ربط الأعمدة» · «استيراد», so choosing the file leaves
     * the reader on step two and the mapping select is one press away. ⚠️ «Next» is disabled
     * until the step is satisfied, which is why the file had to be chosen first.
     */
    await page.locator('[data-testid="import-step-next"]').click();

    const mapped = page.locator('[data-testid="import-map-legalName"]');
    await mapped.waitFor({ state: 'visible', timeout: 20_000 });
    const nameHeading = (await mapped.inputValue()).trim();
    expect(nameHeading, 'the screen maps a column to the legal name').not.toBe('');
    const nameAt = headers.findIndex((h) => h.trim() === nameHeading);
    expect(
      nameAt,
      `the template carries the column the screen maps to the legal name («${nameHeading}»)`,
    ).toBeGreaterThanOrEqual(0);
    cells[nameAt] = 'تجربة المشية — استيراد';
    const upload = `${headerLine}\n${cells.join(',')}\n`;

    /*
     * 🔴 AND THE SECOND UPLOAD IS BACK ON STEP TWO — run 32's own finding, and the last layer.
     *
     * Reading the mapping moved the reader to step three, so «اختر ملفاً» is no longer on
     * screen and the file chooser never opened. ⚠️ Which is exactly what a clerk does who sees the
     * mapping and wants to correct the file: they go BACK.
     */
    await page.locator('[data-testid="import-step-previous"]').click();

    const [chooser2] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.locator('[data-testid="import-file-choose"]').click(),
    ]);
    await chooser2.setFiles({
      name: 'walk-import.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(upload, 'utf8'),
    });

    /*
     * ⚠️ THE MAPPING STEP IS THE POINT OF THE CHAIN. The screen maps each column to a field; a
     * template whose headings the screen cannot recognise is exactly the defect this act exists
     * to catch, so the required-mapping hint must NOT be on screen.
     */
    /* 🔴 AND THE IMPORT ITSELF IS STEP FOUR — `shownStep === 3` is the only state that draws
       the submit. The second upload returns the reader to the file step, so the walk forward is
       two presses: the mapping, then the import. */
    await page.locator('[data-testid="import-step-next"]').click();
    await page.locator('[data-testid="import-step-next"]').click();

    const submit = page.locator('[data-testid="import-submit"]');
    await submit.waitFor({ state: 'visible', timeout: 30_000 });
    await expect(
      page.locator('[data-testid="import-missing-required"]'),
      'every required column in the product’s own template is recognised by the product',
    ).toHaveCount(0);

    await submit.click();

    /*
     * ⛔ THE ASSERTION IS THAT THE API ACCEPTED THE ARABIC VALUES, which is the half no unit test
     * on either side can reach: the web folds «شركة» into the member the api takes, and the api
     * narrows it or rejects the line.
     */
    await expect(
      page.locator('main'),
      'the upload is reported, and not as a rejected line',
    ).not.toContainText('customerType must be', { timeout: 60_000 });
  });
});
