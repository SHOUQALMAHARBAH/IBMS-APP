import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredAttributes, anchoredCount } from '../support/anchored';

/**
 * 🔴 ACT e2e — WALK FINDINGS S3, S4, C1, M1 and L1. The home screen's dead controls.
 *
 * The owner's rule in message 77, which is what these assert against:
 *
 *   > every home item and every «ابدأ جديد» opens the exact record or a list filtered to exactly
 *   > the counted rows, or it is not shown.
 *
 * ## ⚠️ WHY A LIVE SPEC AND NOT A FIXTURE ONE
 *
 * Two of the three defects are about WHAT THE DATABASE CONTAINS. S4 counted
 * `system@ibms.internal` — a row `db:seed` writes so `AuditLogEntry.userId` has something to
 * point at — and no fixture would have invented it. C1's two near-identical items only collide
 * for a reader whose own work IS the whole book, which depends on the grants that role actually
 * holds in the seeded grid.
 */

test.describe('live — every home item goes somewhere, or is not a control', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test.describe.configure({ mode: 'serial' });

  test('⛔ S4 — the internal service account is not offered as a provisioning job', async ({
    page,
  }) => {
    await signInLive(page, 'admin');
    await page.goto('/');
    await settleLive(page);

    /*
     * ⛔ THE ASSERTION IS ON THE ROW, NOT ON THE WHOLE PAGE. «حسابات بلا دور» may legitimately
     * appear for a real unprovisioned account, and a page-wide absence would then fail for the
     * right reason at the wrong time. What must never be true is that the row counts the system
     * account — so the test asserts the ROW IS GONE on a database where it is the only candidate.
     */
    const row = page.locator('[data-queue-row="user_without_role"]');
    await expect(row).toHaveCount(0);

    /* ⚠️ AND THE SYSTEM ACCOUNT'S NAME IS NOT ON THE HOME SCREEN AT ALL — it was the row's
       subject, in English, on an Arabic screen. */
    await expect(page.locator('main')).not.toContainText('IBMS System');
  });

  test('⛔ S3 — the legal-value notice is not a control that goes nowhere', async ({ page }) => {
    await signInLive(page, 'admin');
    await page.goto('/');
    await settleLive(page);

    const row = page.locator('[data-queue-row="bell-legal_value_changed"]');
    /* ⚠️ ANCHORED on the work board rather than on the row: the row's ABSENCE is a legitimate
       answer here (the office may have acknowledged every change), so the anchor has to be
       something that is always there — otherwise «no row» and «no page» look identical. */
    /*
     * 🔴 AND THE ANCHOR IS AWAITED BEFORE IT IS COUNTED AGAINST — WHICH IT WAS NOT, and the full
     * live suite caught it: this test passes in 4.3s on its own and failed at 28.1s in a full run
     * with «anchoredCount: nothing to anchor on». ⟶ Under load the home board had not rendered
     * when the count ran, and `anchoredCount`'s refusal is the helper being RIGHT — it exists to
     * stop a zero being read off an unrendered page. ⛔ The budget was not raised: what was
     * missing is a wait for the thing the count is anchored on.
     */
    const board = page.locator('[data-home-work]');
    await expect(board).toBeVisible({ timeout: 20_000 });
    if ((await anchoredCount(row, board)) === 0) {
      /* The office has acknowledged every instrument change, which is a legitimate state. The
         assertion below has nothing to stand on, and saying so beats passing silently. */
      test.skip(true, 'no unacknowledged instrument change on this database');
    }

    /* ⛔ IT IS NOT AN ANCHOR. The defect was `href: '/'` — pressable, and pointing at the page
       the reader is already on. */
    await expect(row).toHaveJSProperty('tagName', 'DIV');
    /* ⚠️ AND IT CARRIES NO ACT LABEL. «راجِع القيمة» beside a block that cannot be pressed is
       the same lie one layer up. */
    await expect(page.locator('[data-queue-act="bell-legal_value_changed"]')).toHaveCount(0);
  });

  test('⛔ C1 — the policy checker is not shown the same fact twice', async ({ page }) => {
    await signInLive(page, 'policyCheck');
    await page.goto('/');
    await settleLive(page);

    /*
     * The WORK row stays; the bell's book-wide line for the same policies goes. ⚠️ Asserted as
     * «at most one of the pair», not «the work row exists»: on a database with nothing awaiting
     * check neither is shown, and that is correct too.
     */
    /* ⚠️ BOTH ANCHORED ON THE WORK BOARD, for the reason the previous test carries: zero of each
       is a legitimate state on a database with nothing awaiting check, so the anchor must be the
       board and not the rows. */
    const board = page.locator('[data-home-work]');
    const work = await anchoredCount(
      page.locator('[data-queue-row="policy_awaiting_check"]'),
      board,
    );
    const bell = await anchoredCount(
      page.locator('[data-queue-row="bell-policy_awaiting_check"]'),
      board,
    );
    expect(
      work + bell,
      'both the work row and the bell line for policies awaiting check are on screen — ' +
        'walk finding C1, «بندان شبه متطابقان»',
    ).toBeLessThanOrEqual(1);
  });

  test('⚠️ M1 · L1 — every «ابدأ جديد» is a button, and none of them lands on a refusal', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await page.goto('/');
    await settleLive(page);

    const actions = page.locator('[data-home-create-action]');
    const count = await anchoredCount(actions, actions.first());
    expect(count, 'this reader was offered nothing to start').toBeGreaterThan(0);

    for (let i = 0; i < count; i += 1) {
      /* ⛔ A BUTTON, not bare text — «نصّ عارٍ لا أزرار», read by two roles independently. */
      await expect(actions.nth(i)).toHaveJSProperty('tagName', 'BUTTON');
    }

    /*
     * 🔴 AND EACH ONE OPENS THE ACT. Pressed one at a time, returning home between, because the
     * destinations differ: a panel on the list it lands on, or a create route.
     */
    const kinds = (
      await anchoredAttributes(actions, 'data-home-create-action')
    ).map((k) => k ?? '');
    for (const kind of kinds) {
      await page.goto('/');
      await settleLive(page);
      await page.locator(`[data-home-create-action="${kind}"]`).click();
      await settleLive(page);
      /* ⛔ NEVER A REFUSAL — walk finding P2's shape, asserted for every kind rather than for the
         one the coordinator happened to press. */
      await expect(
        page.locator('[data-permission-refusal]'),
        `«ابدأ جديد: ${kind}» landed on a permission refusal`,
      ).toHaveCount(0);
      /* ⚠️ AND NOT BACK ON HOME, which is what «ابدأ جديد: مطالبة» used to do. */
      await expect(page).not.toHaveURL(/\/$/);
    }
  });
});
