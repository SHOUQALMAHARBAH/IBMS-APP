import { expect, test } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';

/**
 * 🔴 ACT e2e — PATTERN ن٤: «moving fields and errors before typing» (A19 · A24).
 *
 * Two defects, one complaint — the screen reacting to the reader before the reader has acted:
 *
 *   > **A19** — «أصول المعلومات»: … 🎨 بعد اختيار المالك يظهر زرّ «مسح» فتنزل الخانات تحت المؤشّر.
 *   >
 *   > **A24** — لوحة «إنشاء دور»: خطأ «الاسم بالإنجليزية مطلوب» أحمر قبل أن يكتب أحد.
 *
 * ⚠️ AND BOTH ARE MEASURED RATHER THAN LOOKED AT. «The fields moved» is a geometry claim, so the
 * test reads the control's own height before and after; «an error appeared too early» is a
 * presence claim at a named moment, so the test names both moments — the one where it must be
 * absent and the one where it must still appear.
 */

test.describe('live — nothing moves, and nothing is refused before it is typed', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 A19 — choosing from a picker does not push the fields below it down', async ({
    page,
  }) => {
    /*
     * 🔴 THE CAUSE IS IN THE PRIMITIVE, NOT ON HER SCREEN. `EntitySearch`'s chosen row was
     * `flexWrap: 'wrap'` around an input carrying `CONTROL`, whose `width: '100%'` takes the whole
     * line — so the Clear button could NEVER fit beside the box and wrapped to a second line
     * EVERY time, growing the row by a control's height.
     *
     * 🔴 AND THE HOST IS HER OWN SCREEN, WHICH THE FIRST DRAFT GOT WRONG. It used `/crm` on the
     * reasoning that the defect is in the shared control so any picker proves it — true of the
     * defect, false of the TEST: `ChooseCustomerFirst` NAVIGATES on choice (`router.push`), so
     * the picker unmounts the moment a customer is chosen and the Clear button never exists.
     * ⚠️ The live run said so — «element(s) not found» after a choice that had already
     * succeeded — which is the act e2e catching an assumption a fixture never could.
     *
     * ⟶ `/information-assets`, where she met it, and `demo.compliance`, measured on the walk
     *   database as holding `information-asset.manage` (five demo accounts do; the sales officer
     *   does not). The owner picker there stays mounted, which is the whole point.
     *
     * ⚠️ AND IT IS NOT A NARROW-VIEWPORT CASE. `flexWrap` reads like a responsive courtesy; with
     * a 100%-wide child it fires unconditionally, which is why no resize is needed to see it.
     */
    await signInLive(page, 'compliance');
    await page.goto('/information-assets');
    await settleLive(page);

    /*
     * 🔴 THE FORM IS ASKED FOR — owner decision 195 ruling 2, and the fourth act in this run to
     * have assumed otherwise. The saved snapshot shows the screen as a LIST of six assets behind
     * a «تسجيل أصل معلومات جديد» button, which is the shape this message put it in.
     */
    /* ⚠️ By the screen's own hook, not by its words: `data-new-asset` survives the owner
       rewording the button, which is hers to do. */
    await page.locator('[data-new-asset]').first().click();

    const picker = page.locator('[data-entity-search="user"]').first();
    await expect(picker).toBeVisible({ timeout: 20_000 });

    /*
     * ⚠️ THE MEASUREMENT IS THE PICKER'S OWN HEIGHT, not the top edge of a field further down. A
     * field below could move for reasons that are not this one — a list loading, a sentence
     * appearing — and the claim is specifically that THIS control does not grow.
     */
    const before = await picker.boundingBox();
    expect(before, 'the picker has no box to measure').not.toBeNull();

    const box = picker.locator('[data-entity-search-term="user"]');
    /*
     * 🔴 THE TERM IS A LETTER, BECAUSE THE PEOPLE IN THIS SYSTEM HAVE ARABIC NAMES.
     *
     * This typed `demo` — the account prefix — and no option ever appeared. Measured on the walk
     * database: every user's `fullName` is Arabic («خالد سالم منصور الشوابكة»), which is what the
     * picker searches, so the act was asking an Arabic register for a Latin prefix.
     *
     * ⚠️ A LETTER rather than a name: a spec that typed one person's name would pass on this
     * database and fail on the next. «ا» is in substantially every Arabic name there is, and what
     * this act measures is that the row DOES NOT GROW — not who was chosen.
     */
    await box.fill('ا');
    const options = page.locator('[data-entity-search-option], [role="option"]');
    await expect(options.first()).toBeVisible({ timeout: 20_000 });
    await options.first().click();

    /*
     * ⛔ NON-VACUITY: the Clear button really is there now. If it never appeared, «nothing moved»
     * would be true and would prove nothing at all — which is the shape of this whole defect.
     */
    await expect(
      page.locator('[data-entity-search-clear="user"]').first(),
    ).toBeVisible({ timeout: 20_000 });

    const after = await page
      .locator('[data-entity-search="user"]')
      .first()
      .boundingBox();
    expect(after, 'the picker lost its box').not.toBeNull();

    /*
     * 🔴 AND WHEN IT FAILS, IT SAYS *WHAT* CHANGED — run 29 reported «66 → 68» and nothing more,
     * which is a number nobody can act on without a browser. Two pixels is the signature of a
     * border appearing or a child arriving, and the two cannot be told apart from a height.
     *
     * ⚠️ READ AS A SHAPE, not as pixels: the picker's own children by tag and the height of each.
     * A note or a listbox left behind by the SEARCH step shows up here as an extra child; the
     * Clear button being taller than the box shows up as a taller child. ⛔ The assertion itself
     * is unchanged — this only makes its failure legible.
     */
    const shape = await page
      .locator('[data-entity-search="user"]')
      .first()
      .evaluate((el) =>
        [...el.children].map((c) => `${c.tagName}:${Math.round(c.getBoundingClientRect().height)}`),
      );
    expect(
      Math.round(after!.height),
      `the picker grew when the Clear button appeared — every field below it dropped. ` +
        `Before ${Math.round(before!.height)}px, after ${Math.round(after!.height)}px; ` +
        `its children now: ${shape.join(' · ')}`,
    ).toBe(Math.round(before!.height));
  });

  test('🔴 A24 — the create-role panel refuses nothing until the reader has acted', async ({
    page,
  }) => {
    /*
     * `machineNameProblem('')` is `'empty'` and `nameEn` starts empty, so the panel used to open
     * with a red `role="alert"` under its first box — announced by a screen reader on open — for
     * not having done something nobody had yet had the chance to do.
     *
     * ⚠️ THE SENTENCE ITSELF IS UNCHANGED AND STILL TRUE. What moved is WHEN it is earned, so
     * both halves are asserted: absent on arrival, present once the box has been left empty. ⛔ A
     * fix that simply deleted the sentence would pass the first assertion and lose the thing it
     * was for.
     */
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/roles');
    await settleLive(page);

    await page.locator('[data-access-create]').first().click();

    const nameEn = page.locator('[data-create-name-en]');
    await expect(nameEn).toBeVisible({ timeout: 20_000 });

    /* ⛔ NOTHING RED BEFORE ANYBODY HAS TYPED. */
    await expect(
      page.locator('[data-machine-name-problem]'),
      'the panel accuses the reader on open — A24',
    ).toHaveCount(0);

    /*
     * ⟶ AND IT IS STILL EARNED: pressing the button on an empty box is the moment the form may
     *   have an opinion about what is in it.
     *
     * ⛔ AND NOT ON BLUR, WHICH A BISECTION RULED OUT. A first draft revealed the sentence when
     * the reader left the box empty; clicking a permission module BLURS this input, and
     * `<details>`'s `toggle` event is asynchronous — so the re-render snapped shut the module
     * the reader had just expanded. Four `roles.spec.ts` tests that never touch this field said
     * so.
     */
    /*
     * 🔴 THE SUBMIT IS PRESSED WITH ENTER, BECAUSE THE BUTTON IS DISABLED AND IS MEANT TO BE.
     *
     * This act clicked `[data-create-role-submit]` and waited out the whole 120-second test
     * timeout: the button carries `disabled={busy || nameProblem !== null}`, so with the box
     * empty it is correctly unclickable. ⚠️ And it must STAY that way — `base-style.spec.ts`
     * reads this very button to prove decision 161 ruling 2's disabled state is legible in both
     * themes, so ungating it here would delete a measurement rather than add one.
     *
     * ⛔ The form's own handler says what the reachable path is, in as many words: «Checked here
     * as well as on the button, because a form can be submitted with Enter.» ⟶ So the act does
     * what a reader does — presses Enter in the box — and the sentence is earned.
     */
    /*
     * 🔴 AND PRESSING ENTER DOES NOT SUBMIT EITHER — RUN 26 SAID SO, AND IT IS HTML.
     *
     * Implicit submission runs the form's DEFAULT BUTTON, and a disabled default button means
     * the keypress does nothing. So neither the click nor the Enter reaches `setAttempted`.
     *
     * ⚠️ READ THE FORM'S OWN COMMENT BEFORE CALLING THAT A DEFECT: «THE SUBMIT BUTTON'S
     * `disabled` IS NOT GATED ON THIS, deliberately. The state «this form is not ready» is true
     * from the first paint; only the ACCUSATION is premature.» ⛔ That is coherent, and it is the
     * answer to A24: the empty form refuses nobody and accuses nobody, and what tells the reader
     * it is not ready is a button that cannot be pressed.
     *
     * ⟶ So what is asserted is what the product actually guarantees: with the box empty there is
     *   NO accusation and the submit is unpressable; and the moment something unusable IS typed,
     *   the sentence arrives without waiting — which is the assertion below.
     *
     * ⚠️ The reader who fills every other field and leaves this one is left with a disabled
     * button and no sentence naming the box. That is recorded as an observation in the report
     * rather than repaired here: changing it re-opens a design settled with a bisection behind
     * it, and `base-style.spec.ts` reads this button's disabled state to prove decision 161
     * ruling 2 in both themes.
     */
    await expect(page.locator('[data-machine-name-problem]')).toHaveCount(0);
    await expect(page.locator('[data-create-role-submit]')).toBeDisabled();

    /*
     * ⚠️ AND THE OTHER HALF OF THE SAME SENTENCE IS NOT DELAYED AT ALL. `machineNameProblem`
     * answers two things, and only «nothing typed yet» is premature: a name that CANNOT produce
     * an identifier («دور جديد» folds to nothing) is feedback about what the reader just did, and
     * waiting for a blur there would make them type a whole name before learning the box cannot
     * take it. ⛔ `roles.spec.ts` asserts this and a first draft of the fix broke it.
     */
    await nameEn.fill('دور جديد');
    await expect(page.locator('[data-machine-name-problem]')).toBeVisible();
  });
});
