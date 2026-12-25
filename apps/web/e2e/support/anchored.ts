import { expect, type Locator } from '@playwright/test';

/**
 * ANCHORED READS — the only way this suite is allowed to read how many elements match.
 *
 * ## The defect this exists to make unwritable
 *
 * `locator.count()`, `evaluateAll()` and `allInnerTexts()` are the three reads in Playwright that do
 * NOT auto-wait. They answer instantly, about the DOM as it is at that instant. Called straight after
 * `goto()`, they measure "React has not hydrated yet" and return zero — and zero is a plausible
 * answer, so nothing fails.
 *
 * That is why this is worth a module rather than a code-review habit: it produced FOUR separate wrong
 * readings in a single session, in four different files, each one written by someone who knew about
 * the trap. Two of them failed for the wrong reason, which is survivable because someone investigates.
 * The other two would have PASSED for the wrong reason — an absence assertion satisfied by a blank
 * page cannot tell "the control is correctly withheld" from "the screen never rendered". That is the
 * same class as an exclusion filter that cannot tell "correctly excluded" from "never returned".
 *
 * ## What an anchor is
 *
 * Something that must be present, asserted with an auto-waiting matcher BEFORE the instant read. It
 * converts "the DOM is empty" from an answer into a failure. An action (`click`, `fill`, `check`)
 * anchors just as well, because actionability cannot be satisfied before render.
 *
 * ## Why these are functions and not advice
 *
 * The four sites each already carried a comment explaining the trap, written after being bitten by
 * it. A pattern you can still write by hand is a pattern that comes back — so the raw reads are now
 * an eslint failure inside every e2e spec file (see `eslint.config.mjs`), and this module is the
 * exemption. The companion guard is `test/e2e-anchored-reads.test.ts`, which fails when an absence
 * assertion has no anchor before it.
 */

/**
 * How many elements match, read only once the page has demonstrably rendered.
 *
 * The anchor defaults to the first match, which is the right anchor whenever the expected count is
 * one or more: if not even one is there, the count would be a measurement of nothing. For an expected
 * count of zero use {@link expectNone} — it takes an anchor that is NOT the set under test, because
 * an empty set cannot vouch for itself.
 */
export async function anchoredCount(
  target: Locator,
  anchor: Locator = target.first(),
): Promise<number> {
  await expect(
    anchor,
    'anchoredCount: nothing to anchor on, so a count here would measure an unrendered page. If the expected count is zero, use expectNone(target, anchor) with an anchor outside the set.',
  ).toBeVisible();
  return target.count();
}

/** One attribute across every match — the enumeration shape, with the same anchor discipline. */
export async function anchoredAttributes(
  target: Locator,
  attribute: string,
  anchor: Locator = target.first(),
): Promise<(string | null)[]> {
  await expect(
    anchor,
    `anchoredAttributes(${attribute}): nothing to anchor on, so this would enumerate an unrendered page.`,
  ).toBeVisible();
  return target.evaluateAll(
    (els, name: string) => els.map((el) => el.getAttribute(name)),
    attribute,
  );
}

/**
 * Any read over every match, anchored — the general form of the three above.
 *
 * 🔴 WHY THIS EXISTS RATHER THAN A FOURTH NAMED HELPER. Message 73 row 5 needed each rail link's
 * own SVG geometry, to prove that no two destinations in the collapsed rail draw the same glyph.
 * No existing helper answers that, and `.evaluateAll(` is refused by eslint and by
 * `e2e-anchored-reads.test.ts` for the reason this whole file exists: it does not auto-wait, so
 * before render it answers `[]` — and `[]` is what a clean sweep looks like.
 *
 * ⟶ So the escape is here, where the anchor is enforced, rather than one more exemption at a call
 *   site. ⛔ Adding this file to the guard's allow-list a second time is how the guard stops being
 *   one: `anchored.ts` is the single exemption precisely because every read in it waits first.
 */
export async function anchoredEvaluateAll<R>(
  target: Locator,
  fn: (elements: SVGElement[] | HTMLElement[]) => R,
  anchor: Locator = target.first(),
): Promise<R> {
  await expect(
    anchor,
    'anchoredEvaluateAll: nothing to anchor on, so this would read an unrendered page.',
  ).toBeVisible();
  return target.evaluateAll(fn);
}

/**
 * Rendered text of every match, in DOM order.
 *
 * `innerText` and not `textContent`: it reports what is on the screen, so a heading uppercased in CSS
 * comes back uppercased. Callers that compare against source strings lower-case it themselves.
 */
export async function anchoredTexts(
  target: Locator,
  anchor: Locator = target.first(),
): Promise<string[]> {
  await expect(
    anchor,
    'anchoredTexts: nothing to anchor on, so this would read an unrendered page.',
  ).toBeVisible();
  return target.allInnerTexts();
}

/**
 * 🔴 THE SAME, BUT READING THE **DOM** RATHER THAN THE RENDERING — for text that is present and
 * not displayed.
 *
 * ## WHY THIS EXISTS, AND IT IS A REAL CASE RATHER THAN A LOOPHOLE
 *
 * `allInnerTexts` returns what is RENDERED. A `<details>` that is closed is `display: none`, so
 * every cell of the table inside it comes back as an empty string — and `ChartFrame` puts every
 * chart's table in exactly such a `<details>`, deliberately: it is the chart's TEXT ALTERNATIVE,
 * read by a screen reader whether or not a sighted reader has opened it.
 *
 * ⚠️ MEASURED: `executive-board.live.spec.ts` read twelve rows of a trend table with
 * `allInnerTexts`, got twelve empty strings, and reported «every month reports the same claims
 * figure — the demo data is still flat». The data was fine; the reader was wrong.
 *
 * ⛔ AND IT IS STILL ANCHORED. The anchor is what stops this becoming the defect the whole file
 * exists to prevent: `textContent` on an unrendered page answers `[]` just as happily.
 *
 * ⚠️ USE `anchoredTexts` UNLESS THE TEXT IS DELIBERATELY HIDDEN. What a sighted reader sees is
 * the usual question, and this one cannot tell «hidden on purpose» from «hidden by a defect».
 */
export async function anchoredTextContents(
  target: Locator,
  anchor: Locator,
): Promise<string[]> {
  await expect(
    anchor,
    'anchoredTextContents: nothing to anchor on, so this would read an unrendered page.',
  ).toBeVisible();
  return (await target.allTextContents()).map((s) => s.trim());
}

/**
 * Nothing matches — and the page it does not match on is really there.
 *
 * The anchor has no default and must be something OTHER than the set under test. This is the whole
 * point: `toHaveCount(0)` is satisfied by a blank page, so an unanchored absence assertion is
 * indistinguishable from a screen that failed to load.
 */
export async function expectNone(
  target: Locator,
  anchor: Locator,
): Promise<void> {
  await expect(
    anchor,
    'expectNone: the anchor must be visible, otherwise the absence below is satisfied by a blank page and proves nothing.',
  ).toBeVisible();

  /*
   * THE SECOND WAY AN ABSENCE ASSERTION LIES, and this helper CANNOT close it.
   *
   * An anchor proves that SOMETHING rendered. It cannot prove that the read which would produce the
   * absent element has finished. When a screen loads two things in sequence — the office's own rows,
   * then the shared ones — an anchor from the FIRST read is visible while the second is still in
   * flight, and `toHaveCount(0)` SUCCEEDS ON ITS FIRST POLL rather than waiting. "Not yet" and
   * "never" become the same answer, and which one a run gets depends on machine load: measured
   * 2026-09-28, a planted regression died under the full spec and PASSED when its own test ran
   * alone, on the identical build.
   *
   * ## `waitForLoadState('networkidle')` DOES NOT FIX IT. Tried, and disproved by a test.
   *
   * It looks like the obvious barrier and it is a SNAPSHOT. The second request is issued only after
   * the first resolves and the component re-renders, so at the instant this helper would ask, the
   * page genuinely IS idle — idleness is precisely the state BETWEEN the two reads. Adding the wait
   * changed nothing: `e2e/anchored-helper.spec.ts` holds the reproduction, with the second read
   * delayed so the window is entered on every run rather than under load.
   *
   * ## So the fix is not here
   *
   * What the assertion would need is "has everything that could produce this element run yet", and
   * nothing at the DOM boundary can answer that. It is answered by the CALLER choosing an anchor
   * from the same read as the absent thing — which is a rule about call sites, enforced by
   * `test/e2e-anchored-reads.test.ts`, not something this function can check. The four sites that
   * had the wrong shape are fixed; the guard refuses new ones.
   */
  await expect(target).toHaveCount(0);
}

/**
 * A SCOPED ABSENCE ASSERTION, with the page-wide root made UNWRITABLE rather than discouraged.
 *
 * ## WHY A HELPER AND NOT A RULE
 *
 * The rule — "do not assert an absence page-wide" — has existed and failed four times, the fourth
 * one commit after it was written down. The last occurrence: a role-name absence loop on the RFQ
 * not-found notice matched "Compliance" in the NAV SIDEBAR and failed on a correct tree.
 *
 * `scope` is a `Locator`, never a `Page`. Playwright's `Page` is not a `Locator`, so passing
 * `page` is a COMPILE error rather than a review comment — which is the only form that cannot be
 * forgotten under time pressure.
 *
 * ## IT FIXES ONE OF TWO FAILURE MODES, AND CLOSES THE OTHER BY CONSTRUCTION
 *
 * Scoping fixes WRONG ELEMENT. It does NOT fix NOT-YET-RENDERED: `toHaveCount(0)` passes on its
 * FIRST poll, which is why `expectNone` above takes an anchor and why `navbar.spec.ts` asserted a
 * vacuous absence for 107 commits. So this asserts the SCOPE IS VISIBLE first — the scope is the
 * anchor, from the same render as the thing being denied, and it cannot be omitted because it is
 * the same argument.
 *
 * ## WHAT IT DELIBERATELY DOES NOT COVER
 *
 *  * A string-level `expect(text).not.toContain(x)` on one element's own text. There is no locator
 *    to scope and the scope is already implicit in `scope.textContent()`.
 *  * The NAV absence case, which must NOT be scoped to `main` — the assertion is about the sidebar.
 *    Use `expectNone(target, anchor)` by HREF; `test/e2e-anchored-reads.test.ts` guards it.
 *  * A genuinely page-level absence ("this dialog is nowhere on the page"), which is real and rare.
 *
 * `scripts/measurements/page-wide-absence-assertions.py --check` ratchets the remaining
 * page-wide TEXT class, which is the one that can match an unrelated element.
 */
export async function expectAbsentWithin(
  scope: Locator,
  build: (scope: Locator) => Locator,
): Promise<void> {
  // The anchor, and it is not optional: a scope that has not rendered makes any absence inside it
  // trivially true.
  await expect(scope).toBeVisible();
  await expect(build(scope)).toHaveCount(0);
}

/**
 * EVERY VISIBLE PIECE OF THE SHELL IS INSIDE THE WINDOW — decision 229, picture 3.
 *
 * `documentElement.scrollWidth - innerWidth` read 0 on a page whose picture was 514px wide at
 * 390: the top bar's last items were off the inline-end edge, and in a right-to-left document
 * that measurement did not report them. So the pieces are measured themselves — each child of
 * the top bar, of its trailing group and of the rail — and one that starts before the window or
 * ends after it is named.
 */
export async function shellPiecesOutsideWindow(
  page: import('@playwright/test').Page,
): Promise<string[]> {
  await page.locator('[data-app-navbar]').waitFor({ state: 'visible' });
  return page.evaluate(() => {
    const width = window.innerWidth;
    const out: string[] = [];
    const pieces = document.querySelectorAll(
      '[data-app-navbar] > *, [data-app-navbar] [data-navbar-trailing] > *, [data-app-rail] > *',
    );
    pieces.forEach((el) => {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return;
      if (box.left < -1 || box.right > width + 1) {
        out.push(
          `${el.tagName.toLowerCase()} «${(el.textContent ?? '').trim().slice(0, 30)}» ` +
            `${Math.round(box.left)}..${Math.round(box.right)} of ${width}`,
        );
      }
    });
    return out;
  });
}
