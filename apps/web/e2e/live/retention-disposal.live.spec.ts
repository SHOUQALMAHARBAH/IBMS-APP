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
});
