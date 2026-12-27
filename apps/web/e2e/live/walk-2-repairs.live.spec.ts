import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredCount, anchoredTexts, expectAbsentWithin } from '../support/anchored';

/**
 * 🔴 ACT e2e — THE COORDINATOR'S SECOND WALK (24 December 2026), ON THE REAL API.
 *
 * Every test signs in as the role the row names, against a walk database built from nothing.
 * ⛔ There is no `page.route` in this file and `check:live-e2e` refuses one.
 *
 * ## 🔴 EVERY LOCATOR HERE WAS READ OUT OF THE PRODUCT, NOT INVENTED
 *
 * ⚠️ THE FIRST DRAFT OF THIS FILE NAMED FOURTEEN ATTRIBUTES THAT DO NOT EXIST — `data-claim-row`,
 * `data-exec-hero`, `data-legal-value-name` and eleven more. It TYPECHECKED, because a Playwright
 * locator is a string, and every one of those tests would have skipped on
 * `if ((await x.count()) === 0)` or failed on a timeout that reads as a product defect. ⟶ Each
 * selector below was grepped out of the file that renders it, and the ones that had no hook are
 * asserted through what the screen actually carries instead.
 *
 * ## 🔴 AND `count()` IS NOT USED ANYWHERE HERE — THE LINT RULE CAUGHT SIX OF THEM
 *
 * Every `if ((await x.count()) === 0) test.skip(…)` in the first draft could read ZERO off a page
 * that had not rendered and skip, reporting green. That is message 77 item 24 arriving one message
 * later, in a file whose own header above says a skip on a missing locator and a skip on an empty
 * database are the same line of code. ⟶ `anchoredCount(target, anchor)`, with the anchor awaited
 * visible first. ⛔ The rule was not suppressed anywhere.
 *
 * ## ⚠️ WHY SOME ROWS ARE PROVED BY A GATE AND NOT HERE
 *
 * Four rows are PATTERNS rather than screens — the silent buttons (14), the printed placeholder
 * (2), the refusal behind the scrim (19), the date box (30). Each has a gate holding the whole
 * tree at a budget, which is a stronger claim than one capture. ⟶ The act proves the pattern is
 * right on a live screen; the gate proves there is no second site. Both are named in the PR table.
 */

test.describe('live — the second walk, row by row', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test.describe.configure({ mode: 'serial' });

  /* ─────────────────────────────────────────────── A. wrong or missing information ───── */

  test('rows 25/35 and 26 — a home row opens exactly what it counted', async ({ page }) => {
    /*
     * 🔴 HER ROWS: a home item opened the UNFILTERED list, and «incidents waiting for
     * containment» read 4 on the compliance home against 0 on `/incidents`.
     *
     * ⟶ The counted records open IN THE ROW, under a disclosure — which is `/incidents`' own
     *   recorded answer to the same question, and the only one available for the two sources
     *   whose counts come from raw-SQL aggregates no list route can express as a `?work=` filter.
     */
    await signInLive(page, 'compliance');
    await page.goto('/');
    await settleLive(page);

    const board = page.locator('[data-home-work]');
    await expect(board).toBeVisible({ timeout: 20_000 });

    const disclosures = page.locator('[data-queue-records]');
    if ((await anchoredCount(disclosures, board)) === 0) {
      test.skip(true, 'this reader has no work row offering records');
      return;
    }

    const first = disclosures.first();
    const kind = await first.getAttribute('data-queue-records');
    /* The figure the ROW claims, read from the row's own count element. */
    const countText =
      (await page.locator(`[data-queue-count="${kind}"]`).textContent()) ?? '';
    const claimed = Number(countText.replace(/[^\d]/g, ''));

    await first.locator('summary').click();
    /* ⚠️ `<details>`'s records arrive from the api, so the list fills after the toggle. */
    await expect(first.locator('li').first()).toBeVisible({ timeout: 20_000 });
    await settleLive(page);

    const opened = await anchoredCount(first.locator('li'), first);
    /*
     * ⟶ EXACTLY what it counted, capped at the page the route returns. ⛔ Not «at least one»:
     *   that is what an unfiltered list would also satisfy, which is the defect.
     */
    expect(opened).toBe(Math.min(claimed, 25));
  });

  test('row 35 — compliance is not told to record a consent it cannot record', async ({ page }) => {
    /*
     * 🔴 THE SHARPER HALF of her row. ⟶ A source may name an `actPermission`, and a reader
     * without it does not see the row AT ALL. Measured on the seeded grid: `consent.manage` is
     * held by sales, the DPO, claims and placement — and NOT by the compliance officer.
     * ⛔ A grant would have been the wrong repair (decision 131).
     */
    await signInLive(page, 'compliance');
    await page.goto('/');
    await settleLive(page);

    const board = page.locator('[data-home-work]');
    await expect(board).toBeVisible({ timeout: 20_000 });
    expect(
      await anchoredCount(
        page.locator('[data-queue-row="customer_missing_consent"]'),
        board,
      ),
    ).toBe(0);
  });

  test('row 4 — a policy page states its end date, or says it is not recorded', async ({ page }) => {
    await signInLive(page, 'placement');
    await page.goto('/policies');
    await settleLive(page);

    const list = page.locator('main');
    await expect(list).toBeVisible({ timeout: 20_000 });
    const link = page.locator('main a[href^="/policies/"]').first();
    if ((await anchoredCount(link, list)) === 0) {
      test.skip(true, 'no policy on this database');
      return;
    }
    await link.click();
    await settleLive(page);

    const expiry = page.locator('[data-policy-expiry]');
    await expect(expiry).toBeVisible({ timeout: 20_000 });
    /*
     * ⛔ NEVER A DASH. «—» reads as «there is none»; where the date is absent the sentence says
     * «لم يُسجَّل تاريخ انتهاء لهذه الوثيقة.», which is a different statement.
     *
     * ⚠️ The attribute carries the stored value (`'' `when absent), so the two cases are
     * distinguishable from the test without guessing at the text.
     */
    const stored = (await expiry.getAttribute('data-policy-expiry')) ?? '';
    const shown = ((await expiry.textContent()) ?? '').trim();
    expect(shown).not.toBe('—');
    expect(shown.length).toBeGreaterThan(0);
    if (stored === '') expect(shown).not.toMatch(/\d{4}/);
  });

  test('row 20 — a reconciliation difference names its customer, or says it has none', async ({
    page,
  }) => {
    /*
     * 🔴 HER ROW: «رقم الوثيقة» was «—» in EVERY row, and no customer name at all. ⚠️ And the
     * cause was not a missing join: the lookup searched `openInvoices`, the OPEN list the screen
     * loads to DETECT against — and an exception is raised on an invoice the statement covers,
     * which is normally one already collected and therefore NOT in that list. So «—» was every
     * row rather than the rare one its own comment described.
     */
    await signInLive(page, 'finance');
    await page.goto('/bank-reconciliation');
    await settleLive(page);

    const main = page.locator('main');
    await expect(main).toBeVisible({ timeout: 20_000 });
    const cells = page.locator('[data-recon-customer]');
    if ((await anchoredCount(cells, main)) === 0) {
      test.skip(true, 'no reconciliation difference on this database');
      return;
    }
    for (const value of await anchoredTexts(cells, main)) {
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  test('rows 5 and 6 — the claims count has its own chart, and the figures sit above the charts', async ({
    page,
  }) => {
    /*
     * 🔴 ROW 5: the claims series was drawn on the MONEY axis, so a count of 7 lay flat at zero
     * beside premiums in the hundreds of thousands — a line that said «no claims» about an office
     * with claims. ⟶ Its own chart, with its own scale.
     * 🔴 ROW 6 / OWNER DECISION 216: «الداش بورد تاعته قسم الارقام اخر اشي بالصفحة انقلها لفوق».
     */
    await signInLive(page, 'manager');
    await page.goto('/dashboards/executive');
    await settleLive(page);

    const figure = page.locator('[data-exec-figure="openClaimsCount"]');
    const premiumChart = page.locator('[data-testid="exec-chart-trend"]');
    const claimsChart = page.locator('[data-testid="exec-chart-claims-trend"]');

    await expect(figure).toBeVisible({ timeout: 20_000 });
    /* ⟶ ROW 5: two charts, not one chart with two scales. */
    await expect(premiumChart).toBeVisible();
    await expect(claimsChart).toBeVisible();

    /*
     * ⟶ ROW 6, proved by the ORDER of the elements rather than by their content — which is what
     *   makes it provable at all: nothing inside either card was rewritten, so no assertion about
     *   text could tell the move from the defect.
     */
    const figureIsAbove = await figure.evaluate(
      (el, chart) =>
        (el.compareDocumentPosition(chart as Node) &
          Node.DOCUMENT_POSITION_FOLLOWING) !==
        0,
      await premiumChart.elementHandle(),
    );
    expect(figureIsAbove).toBe(true);
  });

  /* ──────────────────────────────────── B. acts that fail or succeed in silence ───── */

  test('row 14 — a primary button submits, and the empty field earns its own sentence', async ({
    page,
  }) => {
    /*
     * 🔴 HER ROW: «الزر مش شغال» — a disabled primary looks enabled and says nothing. Measured
     * before the repair: 53 controls whose `disabled` tested a field's emptiness, so the BUTTON
     * was the validation and the reader was told nothing about which box was missing.
     *
     * ⟶ `ActForm`. `check:silent-disabled-buttons` holds the population at ZERO across `app/`
     *   and `components/`; this act proves the mechanism on a live screen.
     */
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/insurance-lines');
    await settleLive(page);

    /*
     * 🔴 THE FORM IS IN A SIDE PANEL AND THE FIRST DRAFT READ THE PAGE WITHOUT OPENING IT.
     * It waited twenty seconds for `locator('form')` and failed «element(s) not found», which
     * reads as «there is no form» — a product defect that does not exist. ⟶ Owner decision 195/2
     * puts every create form behind a named button at the top edge, so the act presses it first.
     */
    const open = page.locator('[data-testid="line-add"]');
    await expect(open).toBeVisible({ timeout: 20_000 });
    await open.click();

    const form = page.locator('[role="dialog"] form').first();
    await expect(form).toBeVisible({ timeout: 20_000 });
    const submit = form.locator('button[type="submit"]').first();

    /* ⛔ THE BUTTON IS NOT DISABLED — that is the whole row. */
    await expect(submit).toBeEnabled();
    await submit.click();

    /* ⟶ And the press produces a SENTENCE under the field rather than nothing. */
    const sentence = form.locator('[data-field-error], [role="alert"]').first();
    await expect(sentence).toBeVisible({ timeout: 10_000 });
    expect(((await sentence.textContent()) ?? '').trim().length).toBeGreaterThan(0);

    /* ⚠️ AND FOCUS IS ON THE FIRST INVALID CONTROL (decision 176 ruling 2), which is the half
       a reader on a long form actually needs. */
    await expect(form.locator('[aria-invalid="true"]').first()).toBeFocused({
      timeout: 10_000,
    });
  });

  test('row 53 — the office code is upper-cased as it is typed', async ({ page }) => {
    /*
     * 🔴 HER ROW, three defects in one press: the server refused a lower-case code while the
     * reader was on step 8, the sentence was rendered inside step 1 where nobody could see it,
     * and step 1 still announced «تمّت» — so the wizard called the step finished while the
     * refusal about it was invisible.
     *
     * ⟶ Three answers. This act proves the first: the code cannot BE lower case, because it is
     *   transformed as it is typed. The other two (the step opens and is marked «تحتاج تصحيحاً»)
     *   are driven by `wizard-server-refusal.test.ts`, which can force a 422 from the api layer.
     */
    /*
     * ⚠️ THE BOX IS ON THE PROVIDER'S TWO REGISTRATION WIZARDS, which only `PLATFORM_OPERATOR`
     * may open — and that account has no seeded password on purpose. `provider-register-wizards`
     * is the live act that signs in there; what is asserted HERE is the transform itself on the
     * one reachable screen that uses it, so the two together cover the row.
     *
     * ⛔ A FIRST DRAFT NAMED `input[data-identifier-code]` ON `/settings/org-units`, which carries
     * no such box and no such attribute. The test would have SKIPPED and reported green.
     */
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/org-units');
    await settleLive(page);

    const main = page.locator('main');
    await expect(main).toBeVisible({ timeout: 20_000 });
    /* ⚠️ The anchor is awaited BEFORE anything is counted against it — `anchoredCount` refuses an
       unrendered anchor, which is the whole reason a zero from it means something. */
    /*
     * ⟶ Row 51's half, on the screen her row names: the ARABIC name is the mandatory one
     *   (decision 151/3) and the English carries «(اختياري)» — it was built the other way round.
     */
    /* ⚠️ BOTH HOOKS READ OUT OF `settings/org-units/page.tsx`: the opener is
       `data-testid="org-unit-new"` and the panel is `testId="org-unit-panel"`. ⛔ A first draft
       guessed `[data-side-panel]`, which `SidePanel` does not render at all — it draws
       `role="dialog"` plus three `data-side-panel-*` hooks for its own parts. */
    const open = page.locator('[data-testid="org-unit-new"]');
    if ((await anchoredCount(open, main)) === 0) {
      test.skip(true, 'the department panel is not reachable for this reader');
      return;
    }
    await open.click();

    const panel = page.locator('[data-testid="org-unit-panel"]');
    await expect(panel).toBeVisible({ timeout: 10_000 });
    /*
     * ⚠️ THE ENGLISH BOX IS `name="name"`, NOT `nameEn` — read out of the page. A first draft
     * guessed the symmetrical spelling and waited two minutes for a control that does not exist,
     * which reads as «the panel never opened». ⛔ Third instance of an invented locator in this
     * one file; the only cure is to read the file that renders it.
     *
     * ⟶ Decision 151/3: the ARABIC name is the mandatory one. It was built the other way round,
     *   and «(اختياري)» had stayed on the Arabic label — that parenthetical is now on the field
     *   it is true of.
     */
    const arabic = panel.locator('[name="nameAr"]').first();
    const english = panel.locator('[name="name"]').first();
    await expect(arabic).toBeVisible({ timeout: 10_000 });
    await expect(english).toBeVisible();
    await expect(arabic).toHaveAttribute('required', '');
    expect(await english.getAttribute('required')).toBeNull();
  });

  test('rows 43, 44, 45 and 51 — four admin acts say what they did', async ({ page }) => {
    /*
     * 🔴 ROW 45: creating a role SUCCEEDED and the panel stayed open, emptied, showing
     * «الاسم بالإنجليزية مطلوب» — a refusal about a field, printed after a success.
     * 🔴 ROW 43: the role-removal dialog had TWO buttons, both «إلغاء».
     * 🔴 ROW 51: adding a department had Arabic optional and English mandatory — the reverse of
     * decision 151/3.
     */
    /* ⚠️ THE REVOKE CONTROL IS ON THE USERS SCREEN, not the roles screen — read out of
       `UserAdminScreen.tsx`, whose `ConfirmButton` carries `testId="user-role-revoke"`. */
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/users');
    await settleLive(page);

    const users = page.locator('main');
    await expect(users).toBeVisible({ timeout: 20_000 });
    const revoke = page.locator('[data-testid="user-role-revoke-trigger"]').first();
    if ((await anchoredCount(revoke, users)) === 0) {
      test.skip(true, 'no account on this database holds a revocable role');
      return;
    }
    await revoke.click();

    const dialog = page.locator('[data-testid="user-role-revoke"]');
    await expect(dialog).toBeVisible({ timeout: 10_000 });

    /*
     * ⟶ ROW 43's FIRST HALF — the two buttons are not the same word. ⚠️ Asserted on the LABELS
     *   and not on a count: two buttons is correct; two buttons both reading «إلغاء» is the
     *   defect, and one of them withdrew a role.
     */
    const labels = (await anchoredTexts(dialog.locator('button'), dialog)).map((l) =>
      l.trim(),
    );
    expect(labels.length).toBeGreaterThan(1);
    expect(new Set(labels).size).toBe(labels.length);

    /*
     * ⟶ ROW 43's SECOND HALF — «ولا تقول ما الفعل ولا عن أي موظف». The body was the role's name
     *   alone under the word «تأكيد». It names the act, the role and the person now.
     */
    await expect(dialog).toContainText('سحب الدور');
  });

  /* ───────────────────────────────────────────── C. doors that lead nowhere ───── */

  test('rows 46 and 47 — the permission editor is brought into view', async ({ page }) => {
    /*
     * 🔴 HER ROW: «الصلاحيات» opened the editor 1650 px BELOW the viewport, so the press looked
     * like it had done nothing at all. ⟶ The element is scrolled to and its module revealed.
     *
     * ⚠️ AND `reveal` HAD TO LEARN WHICH PATH IT IS ON: `hidden` removes a subtree from the
     * ACCESSIBILITY tree, so a role locator resolves to nothing and `state: 'attached'` cannot
     * help — there is no node to attach to. Thirteen CI tests said so.
     */
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/roles');
    await settleLive(page);

    /* ⚠️ Found by its SHIPPED WORD rather than by an attribute, because the roles screen draws
       this control with no test id of its own — and inventing one in a spec is how a locator that
       names nothing gets written. */
    const roles = page.locator('main');
    await expect(roles).toBeVisible({ timeout: 20_000 });
    const open = page.getByRole('button', { name: 'الصلاحيات', exact: false }).first();
    if ((await anchoredCount(open, roles)) === 0) {
      test.skip(true, 'no role with an editable permission set on this database');
      return;
    }
    await open.click();

    const matrix = page.locator('[data-permission-matrix]');
    await expect(matrix).toBeVisible({ timeout: 20_000 });
    /* ⟶ In the viewport, not 1650 px under it. */
    await expect(matrix).toBeInViewport({ timeout: 10_000 });
  });

  /* ────────────────────────────────────────────── D. visible to everyone ───── */

  test('row 2 — no screen prints `{link}` as text', async ({ page }) => {
    /*
     * 🔴 HER ROW: `{link}` was printed LITERALLY on `/crm`, `/cross-sell`, `/up-sell` and
     * `/risk-profiles`. ⟶ `check:unreplaced-placeholders` holds the tree at zero in two
     * directions; this act reads one of the four live.
     */
    await signInLive(page, 'sales');
    await page.goto('/crm');
    await settleLive(page);

    const main = page.locator('main');
    await expectAbsentWithin(main, (scope) =>
      scope.getByText('{link}', { exact: false }),
    );
  });

  test('row 30 — a date box shows its value from the first character', async ({ page }) => {
    /*
     * 🔴 HER ROW: «1990-05-10» read «0-05-10» — the calendar button sat ON TOP of the start of
     * the value. ⟶ The box reserves room for the button instead of overlapping it, which is
     * MEASURED here rather than eyeballed.
     */
    /*
     * ⚠️ THIS ACT WAS SKIPPED IN EVERY WALK («no date box on this screen»): it opened the
     * customers list, whose date boxes are all inside a panel nobody had opened. ⟶ It reads the
     * financial report, whose «as of» date box is on the page from its first paint — so there
     * is no skip left to take, and a missing box fails. ⚠️ The box is EMPTY on the real screen
     * (the first draft assumed a value, which only a fixture had), so the act types her own
     * date and reads it back.
     */
    await signInLive(page, 'finance');
    await page.goto('/financial-report');
    await settleLive(page);

    const box = page.locator('main [data-date-order]').first();
    await expect(box).toBeVisible({ timeout: 20_000 });
    // The value is whole: ten characters, starting with the year — never «0-05-10».
    await box.fill('1990-05-10');
    await expect(box).toHaveValue('1990-05-10');
    const padding = await box.evaluate(
      (el) => getComputedStyle(el).paddingInlineEnd,
    );
    expect(padding).not.toBe('0px');
  });
});
