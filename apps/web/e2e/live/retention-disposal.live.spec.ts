import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';

/**
 * 🔴 ACT e2e — WALK FINDING M16. The engineer's English note on a branch manager's screen.
 *
 * What the coordinator read in the FIRST ROW of the retention schedule, as `demo.manager`:
 *
 *   > `AuditLogEntry`
 *   > DRAFT, UNCONFIRMED — no specific figure is cited anywhere in ibms-brain/meta… 120 months
 *   > (10 years) is the longer-side candidate… not a figure any article supports…
 *
 * ## ⚠️ WHY THIS SPEC READS THE SCREEN AND NOT THE SEED FILE
 *
 * `check:seeded-english-prose` already holds the seed file, and it would pass over an office whose
 * ROWS still carry the old note — the seed is idempotent by presence and left existing rows
 * untouched until this message added a narrow correction. ⟶ Only a live screen on a database that
 * was seeded BEFORE the fix can show whether the correction actually reaches an office. That is
 * exactly the owner's situation.
 */

test.describe('live — the retention schedule is readable by a manager', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ no engineer note and no unsourced figure — the categories are named in Arabic', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await page.goto('/retention-disposal');
    await settleLive(page);

    const body = page.locator('main');

    /* ⛔ THE NOTE ITSELF, BY ITS OWN FIRST WORDS. A page-wide absence can match an element the
       test is not about, so this is scoped to `main` and keyed on the exact opening the
       coordinator read — not on «DRAFT», which legitimately appears elsewhere in this product. */
    await expect(body).not.toContainText('DRAFT, UNCONFIRMED');
    await expect(body).not.toContainText('no specific figure is cited');
    await expect(body).not.toContainText('longer-side candidate');

    /* 🔴 AND THE CATEGORY IS NAMED — «Category names in Arabic» (message 77 row 3). The stored
       value stays `AuditLogEntry`, which is what `floorForCategory` is keyed on, so the
       assertion is on the ATTRIBUTE carrying the key and the TEXT carrying the name. */
    const audit = page.locator('[data-retention-category="AuditLogEntry"]').first();
    await expect(audit).toBeVisible({ timeout: 20_000 });
    await expect(audit).toHaveText('قيد في سجلّ التدقيق');

    /* ⚠️ AND «١٢٠» IS NOT ON THE SCREEN FOR THAT ROW. The owner's rule: no unsourced figure
       stands. ⛔ Asserted as an absence from the row rather than from the page — 120 is a
       legitimate figure elsewhere in the schedule (the Commercial Law floor is 120 months, and
       the Arabic says so in words). */
    const auditRow = page.locator('tr', { has: audit });
    await expect(auditRow).not.toContainText('120');
    await expect(auditRow).toContainText('لم تُحدَّد');
  });

  /**
   * 🔴 THE SAME SCREEN'S STATUTORY FLOOR CITATION — MET ON THE WAY, 22 DECEMBER.
   *
   * Row 3 fixed the nine `legalBasis` sentences and the category names, and the floor CITATION was
   * still three English sentences in the cell beside them: `STATUTORY_RETENTION_FLOORS` carries
   * `instrument`, `article` and `operativeText` in English and `/retention-disposal` renders
   * `${instrument}, ${article}` into `rdFloorApplies` for every category whose period is unset —
   * which, after row 3 unset eight of the nine, is eight rows rather than the none anybody noticed.
   *
   * ⛔ THE ARABIC WAS NOT WRITTEN FOR THIS, which decision 180 ruling 3 does not authorise for
   * legal text. It was ALREADY SHIPPED, in row 3's own `legalBasis` sentences: «قانون مكافحة غسل
   * الأموال وتمويل الإرهاب رقم ٢٠ لسنة ٢٠٢١، المادة ١٧/أ» and «قانون التجارة رقم ١٢ لسنة ١٩٦٦،
   * المادة ١٩». ⟶ The floor record carries those exact words, so the screen has ONE spelling of
   * each instrument rather than an English one beside an Arabic one.
   */
  test('⛔ no statutory floor is cited in English — the instrument is named in Arabic', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await page.goto('/retention-disposal');
    await settleLive(page);

    const body = page.locator('main');

    /*
     * ⛔ THE INSTRUMENT NAMES, BY THEIR OWN WORDS. Keyed on distinctive fragments rather than on
     * «Law» or on a Latin-letter regex: this screen legitimately carries record-category KEYS in
     * Latin on its own data attributes, and a letter-class assertion would match those and say
     * nothing about the sentence a reader meets.
     */
    await expect(body).not.toContainText('Anti-Money Laundering');
    await expect(body).not.toContainText('Commercial Law No. 12');
    await expect(body).not.toContainText('art. 17/a');
    await expect(body).not.toContainText('art. 19');
    await expect(body).not.toContainText('must be kept for');

    /* ⚠️ AND THE ARABIC IS PRESENT, so this is not a screen that simply stopped citing anything.
       A pair of absences would pass on a cell that had been emptied. */
    await expect(body).toContainText('قانون مكافحة غسل الأموال');
    await expect(body).toContainText('المادة ١٧/أ');
  });
});
