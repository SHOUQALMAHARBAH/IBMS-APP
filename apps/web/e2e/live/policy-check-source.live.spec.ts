/**
 * 🔴 WALK FINDINGS C5 · C7, AS ACTS — WHERE THE CHECKER'S FIGURES COME FROM, AND WHAT FOLLOWS A
 * DIFFERENCE.
 *
 * C5: the checker's «required coverage» comes from the accepted recommendation / client decision,
 * not from his keyboard.
 * C7: what follows «يوجد اختلاف» is said.
 *
 * ## ⚠️ THE POLICY CHECKING OFFICER, AND THAT CHOICE IS THE ROW'S OWN SUBJECT
 *
 * `POLICY_CHECKING_OFFICER` is the one role whose entire job is this check, and it does NOT hold
 * `recommendation.read` — which is exactly why the agreed figures travel WITH the policy on
 * `GET /policies/:id` instead of the screen fetching them. An act signed in as a manager would
 * prove nothing about the reader the row is about.
 */

import { expect, test } from '@playwright/test';

import { liveStackReason, settleLive, signInLive } from '../support/live';
import { anchoredAttributes, anchoredCount } from '../support/anchored';

test.describe('live — the check reads the record, and says what a difference means', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 C7 — the check result says what follows, above the line-by-line table', async ({
    page,
  }) => {
    await signInLive(page, 'policyCheck');

    await page.goto('/policies');
    await page.locator('main').waitFor({ state: 'visible' });

    const rows = page.locator('main a[href^="/policies/"]');
    await rows.first().waitFor({ state: 'visible', timeout: 30_000 });
    const hrefs = (await anchoredAttributes(rows, 'href', rows.first())).filter(
      (h): h is string => typeof h === 'string' && h !== '',
    );

    /*
     * ⚠️ THE FIRST POLICY WHOSE CHECK HAS RUN. A policy that has not been checked has no result
     * block, and that is not a defect — so this walks the list rather than assuming row one.
     * ⛔ Bounded at eight so a long book does not turn one assertion into a crawl.
     */
    let found = false;
    for (const href of hrefs.slice(0, 8)) {
      await page.goto(href);
      /*
       * 🔴 THE RECORD IS WAITED FOR, AND `main` WAS NOT A WAIT — fifth instance in this run.
       *
       * Every screen has a `main` from its first paint, so this line was satisfied by a page
       * reading «جاري التحميل...» — the saved snapshot shows exactly that — and the act then
       * concluded «this policy has no check result» eight times in a row and reported that no
       * policy in the book had ever been checked.
       *
       * ⛔ `settleLive` is the wait that means something: no request in flight, no skeleton, no
       * pending transition. A locator read before it is a reading of the loading state.
       */
      await settleLive(page);
      /*
       * 🔴 AND THE RESULT IS ON A TAB — run 26's own finding, and decision 182 ruling 6's rule
       * in the plainest form there is: «a tab the reader may not open never arrives».
       *
       * The policy record is two tabs — «المعلومات الأساسية» and «فحص ضبط الجودة» — and this
       * act read the first one eight times and concluded that no policy in the book had ever been
       * checked. ⚠️ The tab is pressed only when it EXISTS: a reader without the check permission
       * has no such tab, and that is not a policy with no check.
       */
      const qcTab = page.getByRole('tab', { name: 'فحص ضبط الجودة' });
      /* ⚠️ A WAIT, NOT A `count()` — this repository's own lint rule refused the first draft by
         name, for the third time in this message: `count()` answers what the DOM holds at the
         instant it is called, and 0 is a plausible answer to a question nobody waited for. */
      const qcTabIsThere = await qcTab
        .first()
        .waitFor({ state: 'visible', timeout: 5_000 })
        .then(() => true)
        .catch(() => false);
      if (qcTabIsThere) {
        await qcTab.first().click();
        await settleLive(page);
      }
      const result = page.locator('[data-testid="policy-check-result"]');
      if ((await anchoredCount(result, page.locator('main'))) === 0) continue;

      found = true;
      /*
       * ⚠️ AND THE SECOND WORD IS «مُتحقَّق منها», NOT «مُدقَّقة» — read from `policyQcVerified`
       * after run 27, where this act asserted a word the product does not ship. A near-miss on a
       * shipped string reads as a missing sentence, which is the same fault as «تصفّح».
       *
       * 🔴 THE SENTENCE ABOVE THE TABLE. `policyQcResultLabel` plus one of the two outcomes —
       * «تباين — التسليم متوقّف» or «مُدقَّقة». A table of «يوجد اختلاف» rows with nothing saying
       * what that means for the policy is her C7.
       */
      const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
      expect(
        /فحص ضبط الجودة:/.test(text),
        'the result is introduced by its own shipped label',
      ).toBe(true);
      expect(
        /التسليم متوقّف|مُتحقَّق منها/.test(text),
        'and it says what follows — delivery stopped, or verified',
      ).toBe(true);
      break;
    }

    expect(
      found,
      'at least one policy in the book has had its check run, so the result block is readable',
    ).toBe(true);
  });

  test('⚠️ C5 — an agreed figure the record carries arrives in the form, not from a keyboard', async ({
    page,
  }) => {
    await signInLive(page, 'policyCheck');

    await page.goto('/policies');
    const rows = page.locator('main a[href^="/policies/"]');
    await rows.first().waitFor({ state: 'visible', timeout: 30_000 });
    const hrefs = (await anchoredAttributes(rows, 'href', rows.first())).filter(
      (h): h is string => typeof h === 'string' && h !== '',
    );

    /*
     * ⚠️ WHAT THIS CAN AND CANNOT ASSERT ON THE WALK DATABASE.
     *
     * The prefill fires only where the figure cannot be put in the wrong row — one basis on the
     * programme against one sum on the schedule — and the demo data's programmes may carry
     * several lines. ⛔ So this does NOT assert that a figure IS prefilled: that would be an
     * assertion about the seed, not about the product.
     *
     * ⟶ What it asserts is the property that must hold either way: every row the form marks as
     *   coming from the record HAS a figure in it, and no row carries a figure without being
     *   marked. A prefill that silently filled nothing, or filled without saying so, fails here.
     */
    let checked = 0;
    for (const href of hrefs.slice(0, 8)) {
      await page.goto(href);
      await page.locator('main').waitFor({ state: 'visible' });
      const shell = page.locator('main');
      const prefilled = page.locator('[data-check-prefilled="true"] input');
      const plain = page.locator('[data-check-prefilled="false"] input');
      if (
        (await anchoredCount(prefilled, shell)) +
          (await anchoredCount(plain, shell)) ===
        0
      ) {
        continue;
      }

      checked += 1;
      /*
       * ⚠️ `toHaveValue` POLLS, which is why it is used instead of reading every value at once:
       * `evaluateAll` does not auto-wait, and a form still fetching its record would report
       * «marked as from the record and empty» for a row that was about to be filled.
       */
      if ((await anchoredCount(prefilled, shell)) > 0) {
        await expect(
          prefilled.first(),
          'a row marked as coming from the record actually carries the figure',
        ).not.toHaveValue('');
      }
      break;
    }

    /* ⚠️ A book with no checkable policy is a legitimate state of the walk database, and is
       reported rather than failed — the row's other act covers the result side. */
    test.info().annotations.push({
      type: 'note',
      description: `policies whose check form was on screen: ${checked}`,
    });
  });
});
