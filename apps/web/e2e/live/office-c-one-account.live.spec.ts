import { expect, test } from '@playwright/test';
import {
  LIVE_ORG_SLUG_C,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { anchoredCount } from '../support/anchored';
import { DESTINATION_GROUPS, HOME } from '../../components/app/destinations';

/**
 * 🔴 ACT e2e — OWNER DECISION 220: ONE ACCOUNT REACHES EVERY SCREEN.
 *
 * Her reason is the whole of the message: «بدل ما ادخل ع ال 9 حسابات بدخل ع حساب واحد و حساب
 * الوفيس ادمن». A walk today needs nine sign-ins; office C is the office where it needs one.
 *
 * ## WHAT THIS PROVES, AND WHAT IT DELIBERATELY DOES NOT
 *
 * ✅ Every destination in the product's own nav list opens for `demo.manager@office-c…` — no
 *    refusal, no crash, and no empty screen WITHOUT its own sentence.
 * ✅ The office is DECLARED on the combined mode, read from the screen rather than the column.
 * ✅ And a two-person act is performed ALONE — a KYC approval — which asks for the reason the
 *    combined mode requires and then shows that reason ON the record.
 *
 * ⚠️ HER MESSAGE NAMES THREE SUCH ACTS AND THIS FILE DRIVES ONE, WHICH IS SAID RATHER THAN
 * IMPLIED. KYC approval is the one with a QUEUE a walk can reach in two clicks; the recommendation
 * approval needs a pipeline paused at `REVIEWED` and the complaint closure one at the right state,
 * and a live act that has to build its own prerequisite is an act that reports a seeding failure
 * as a product defect. ⟶ Both are in `docs/message-79-walk.md` as rows the coordinator walks, and
 * the MECHANISM they share — one person, a reason, a record — is what the act below proves.
 *
 * ⛔ IT PROVES NOTHING ABOUT WHAT A ROLE SEES. Decision 220 ruling 4 reserves that to offices A
 * and B — «ما يراه كل دور، والفصل بين شخصين، لا يُجرَّبان إلا منها» — and this account holds
 * everything by construction, so an assertion about a hidden control would be meaningless here.
 *
 * ⚠️ AND THE LIST IS THE PRODUCT'S OWN. `DESTINATION_GROUPS` is what the rail renders, so a
 * screen added without a nav entry is outside this walk — which is a true statement about the
 * NAV rather than a hole in it, and `check:route-coverage` is what owns the other question.
 */

/** Every destination the rail can render, plus the home board. */
const EVERY_DESTINATION = [
  HOME,
  ...DESTINATION_GROUPS.flatMap((group) => group.items),
];

test.describe('live — owner decision 220: one account walks every screen', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ the nav list this walk covers is not empty, and names the screens', () => {
    /*
     * 🔴 NON-VACUITY FIRST, AND MESSAGE 78 ITEM 8 IS WHY: fourteen invented locators TYPECHECKED
     * and every test would have skipped on its own `count() === 0` guard and reported GREEN. A
     * walk over an empty list is the same failure with no locator at all.
     */
    expect(
      EVERY_DESTINATION.length,
      'the nav list is empty, so the walk below visits nothing and passes.',
    ).toBeGreaterThan(50);
    expect(EVERY_DESTINATION.map((d) => d.href)).toContain('/customers');
  });

  test('🔴 every nav destination opens for the one account, with no refusal and no crash', async ({
    page,
  }) => {
    test.setTimeout(20 * 60_000);
    /*
     * ⚠️ OFFICE C, SAID OUT LOUD — `LIVE_ORG_SLUG_B`'s own note requires it. This account holds
     * every code a brokerage office may hold, which is the property under test; office A's
     * manager holds one role's worth and would refuse most of this list, correctly.
     */
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });

    const refused: string[] = [];
    const crashed: string[] = [];
    const silentlyEmpty: string[] = [];

    for (const destination of EVERY_DESTINATION) {
      await page.goto(destination.href);
      await settleLive(page);

      /*
       * 🔴 THE REFUSAL IS THE PRODUCT'S OWN SENTENCE, AND `check:live-locator-exists` IS WHY.
       *
       * The first draft read `[data-permission-denied]` — an attribute that appears NOWHERE under
       * `app/` or `components/`, which the gate refused by name. ⚠️ That is message 78 item 8's
       * class exactly: a locator naming nothing TYPECHECKS, and the test would have found zero
       * refusals on every screen and reported green.
       *
       * ⟶ So the needle is the one fragment every refusal on every screen shares —
       *   `permissionRefusal`'s «ليست لديك صلاحية», composed by `permissionRefusal()` and
       *   `permissionRefusalAnyOf()` from `common.ts`. ⛔ Not the whole sentence: the act's name
       *   and the code differ per screen, and pinning those would make this walk a dictionary
       *   test.
       */
      /*
       * ⚠️ `main` IS THE ANCHOR, and `anchoredCount`'s own refusal says why a bare `count()` is
       * not allowed here: it does not auto-wait, so before the render it answers 0 — which is a
       * plausible answer and exactly the «no refusal on any screen» this walk would then report.
       * Message 78 item 9 caught six of these in the very spec that warns about them.
       */
      const shell = page.locator('main').first();
      await expect(shell).toBeVisible({ timeout: 30_000 });

      if (
        (await anchoredCount(
          page.getByText('ليست لديك صلاحية', { exact: false }),
          shell,
        )) > 0
      ) {
        refused.push(destination.href);
      }
      /* Next.js renders its own error boundary; a screen that threw has no `main` content. */
      if (
        (await anchoredCount(page.getByText('Application error'), shell)) > 0
      ) {
        crashed.push(destination.href);
      }

      /*
       * 🔴 AN EMPTY SCREEN WITH NO SENTENCE IS THE THIRD FAILURE, and her message names it:
       * «no empty screen without its sentence». ⚠️ An empty screen WITH one is correct and
       * common — a register nothing has happened in yet — so what is counted is the absence of
       * any of the four states' own text, not the absence of rows.
       */
      const text = ((await shell.textContent()) ?? '').trim();
      if (text.length < 40) silentlyEmpty.push(destination.href);
    }

    expect(
      refused,
      'the account decision 220 asks to hold every brokerage code was refused these screens. ' +
        'Either a code is PLATFORM- or INSURANCE_COMPANY-scoped and the screen should not be in ' +
        "a brokerage office's nav at all, or the derived grant missed it.",
    ).toEqual([]);
    expect(crashed, 'these screens threw for the one account').toEqual([]);
    expect(
      silentlyEmpty,
      'these screens rendered almost nothing — neither rows nor a sentence saying why. An empty ' +
        'screen that says nothing is indistinguishable from a broken one, which is the whole of ' +
        'walk pattern ن١.',
    ).toEqual([]);
  });

  test('🔴 the office is declared on the combined mode, and the screen says so', async ({
    page,
  }) => {
    await signInLive(page, 'officeAdmin', { orgSlug: LIVE_ORG_SLUG_C });
    await page.goto('/settings/duty-segregation');
    await settleLive(page);

    /*
     * ⛔ THE DECLARATION IS READ FROM THE SCREEN, not from the database. A column write would
     * satisfy a Prisma assertion and leave no audit row — which is the unrecoverable direction
     * `DutySegregationModeService` names — so what is asserted is what a reader sees.
     *
     * ⚠️ `duty-mode-current` is the screen's OWN hook; the first draft invented
     * `[data-duty-segregation-mode]` and `check:live-locator-exists` refused it by name.
     */
    const current = page.getByTestId('duty-mode-current');
    await expect(current).toBeVisible({ timeout: 20_000 });
    /* The office's own word for the mode, from the dictionary rather than from this file. */
    await expect(current).toContainText('مدمج');

    /* ⛔ AND IT WAS DECLARED BY SOMEBODY, which is what separates a declaration from a default:
       the screen prints «أعلنها {who} في {when}» and never «لم تُعلَن بعد». */
    await expect(page.getByText('لم يُعلَن هذا الوضع صراحةً')).toHaveCount(0);
  });

  test('🔴 one person approves a KYC file alone — the reason is asked for, and it lands ON the record', async ({
    page,
  }) => {
    test.setTimeout(5 * 60_000);
    /*
     * 🔴 THE ACT DECISION 220 EXISTS FOR. In offices A and B this is refused —
     * `SECOND_PERSON_REQUIRED`, the eighteenth maker/checker pair — and a walk needs two accounts
     * to get past it. Office C declared merged duties, so the SAME person may do both halves, and
     * the price of that is a written reason kept on the record for anybody reading it afterwards.
     *
     * ⛔ THE REASON IS NOT OPTIONAL AND THAT IS THE POINT: `maker-checker.util.ts` records the act
     * as a `CombinedDutyAct` row and a DATABASE TRIGGER refuses one whose office is not COMBINED.
     */
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    await page.goto('/customers/kyc-queue');
    await settleLive(page);

    /*
     * ⚠️ A FILE WAITING FOR APPROVAL IS SEEDED — her message asks for «a KYC file waiting for
     * approval» by name — so an empty queue here is a SEEDING fault and says so, rather than
     * skipping and reporting green. That distinction is message 78 item 8's: «a `test.skip` on a
     * missing locator and one on an empty database are the same line of code».
     */
    const approve = page.locator('[data-testid^="kyc-approve-"]').first();
    await expect(
      approve,
      'office C has no KYC file waiting for approval, so the one act this office exists to prove ' +
        'cannot run. Decision 220 ruling 1 asks for data in every screen and the engineer message ' +
        'names this state explicitly — read the top-up’s output before reading this as a product ' +
        'defect.',
    ).toBeVisible({ timeout: 30_000 });

    await approve.click();

    /*
     * ⛔ THE REASON BOX IS THERE BECAUSE THE OFFICE IS COMBINED. In a segregated office this
     * control does not render at all — the act is simply refused — so its presence is itself the
     * declaration taking effect on a screen.
     */
    const reason = page.locator('[data-testid^="combined-duty-reason-"]').first();
    await expect(reason).toBeVisible({ timeout: 20_000 });
    await reason.fill('مكتب تجربة بموظف واحد: سجّلتُ الملف واعتمدتُه، والسبب مسجَّل هنا.');

    await page.getByTestId('kyc-approve-confirm').click();

    /*
     * 🔴 AND IT LANDS ON THE RECORD, which is the half a reader checks. `CombinedDutyOnRecord`
     * prints the pair and the reason beside the file; an act permitted and NOT shown would be the
     * combined mode without its accountability.
     */
    const onRecord = page
      .locator('[data-testid^="combined-duty-kyc-"]')
      .first();
    await expect(onRecord).toBeVisible({ timeout: 30_000 });
    await expect(onRecord).toContainText('مكتب تجربة بموظف واحد');
    await expect(onRecord).toHaveAttribute('data-combined-duty-pair', /.+/);
  });
});
