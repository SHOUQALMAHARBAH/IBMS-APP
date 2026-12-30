import { expect, test } from '@playwright/test';
import {
  LIVE_ORG_SLUG_C,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import {
  anchoredAttributes,
  anchoredCount,
  expectAbsentWithin,
} from '../support/anchored';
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
 * ✅ And her other two: the recommendation approved alone, and the complaint closed alone.
 *
 * 🔴 THE RECOMMENDATION APPROVAL NEEDED A STATE NO OFFICE HAD. `approvalRequired` is snapshotted
 * at draft from the opportunity's `targetPremiumThreshold`, and no seeded opportunity in office A
 * or B has ever carried one — so that route has never been reachable from seeded data at all.
 * ⟶ Office C sets a threshold on its FIRST chain, which is why exactly one of its recommendations
 * waits here. ⛔ Offices A and B are unchanged (decision 220 ruling 4).
 *
 * ⛔ IT PROVES NOTHING ABOUT WHAT A ROLE SEES. Decision 220 ruling 4 reserves that to offices A
 * and B — «ما يراه كل دور، والفصل بين شخصين، لا يُجرَّبان إلا منها» — and this account holds
 * everything by construction, so an assertion about a hidden control would be meaningless here.
 *
 * 🔴 AND THE LIST IS THE RAIL'S OWN RENDER, NOT THE CATALOGUE — AND THE FIRST LIVE RUN IS WHY.
 *
 * The first draft walked every entry in `DESTINATION_GROUPS`, and the run reported FIVE refusals:
 * `/provider-offices`, `/provider-legal-values`, `/provider-register-office`,
 * `/provider-register-insurer` and `/company-gate`. ⚠️ Every one of those refusals is the PRODUCT
 * BEING RIGHT: four are the platform operator's screens (PLATFORM-scoped codes, which
 * `PLATFORM_SCOPED_CODE_CANNOT_BE_GRANTED` refuses to any office) and one is an insurance
 * company's portal — so a brokerage office may not hold their codes however many it holds, and
 * `canReach` already keeps all five OUT of this reader's rail.
 *
 * ⟶ So the walk reads the hrefs the RAIL ACTUALLY RENDERS, which is «every menu item» in her own
 *   words, and the five above become an ASSERTED ABSENCE instead of a false finding — decision 182
 *   ruling 1: «ما لا يملكه لا يظهر أبداً، لا رمادي ولا مقفول».
 *
 * ⚠️ A COLLAPSED GROUP STILL HAS ITS LINKS IN THE DOM — the rail closes a group with `inert` and a
 * height, not by unmounting it — so reading `a[href]` reaches every item without pressing eleven
 * group headers.
 */

/** The five screens this account may NOT use, each with the reason it may not. */
const NOT_THIS_OFFICE_S = [
  /* The platform operator's own four — PLATFORM-scoped codes. */
  '/provider-offices',
  '/provider-legal-values',
  '/provider-register-office',
  '/provider-register-insurer',
  /* An insurance company's portal — INSURANCE_COMPANY-scoped codes. */
  '/company-gate',
] as const;

test.describe('live — owner decision 220: one account walks every screen', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('⛔ the five screens this office may not use are in no nav entry at all', () => {
    /*
     * 🔴 THE CATALOGUE HALF OF THE CLAIM, checkable with no browser: each of the five is in the
     * product's nav list for SOME organization, and each names either a PLATFORM-scoped code or
     * an insurance company's. ⚠️ Non-vacuous: if one of them ever leaves the nav entirely this
     * fails, rather than silently asserting nothing.
     */
    const byHref = new Map(
      [HOME, ...DESTINATION_GROUPS.flatMap((g) => g.items)].map((d) => [
        d.href,
        d,
      ]),
    );
    for (const href of NOT_THIS_OFFICE_S) {
      const destination = byHref.get(href);
      expect(
        destination,
        `${href} is in no nav group any more, so the absence asserted in the walk below is an ` +
          'absence of nothing.',
      ).toBeDefined();
    }
    expect(byHref.has('/customers')).toBe(true);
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

    /*
     * 🔴 WHAT THE RAIL ACTUALLY OFFERS THIS READER. ⛔ Not `DESTINATION_GROUPS` — see the header:
     * the catalogue carries the platform operator's and an insurance company's screens too, and
     * a brokerage office may not hold their codes however many it holds.
     */
    const rail = page.locator('[data-nav-scroll]');
    await expect(rail).toBeVisible({ timeout: 30_000 });
    /*
     * ⚠️ `anchoredAttributes`, NOT `evaluateAll` — the lint rule refused the first form by name,
     * for `count()`'s own reason: it does not auto-wait, so before the render it enumerates an
     * empty page and the walk below visits nothing while reporting green. The anchor is the rail's
     * first link, awaited visible inside the helper.
     */
    const links = rail.locator('a[href]');
    const offered = [
      ...new Set(
        (await anchoredAttributes(links, 'href', links.first()))
          .map((href) => href ?? '')
          .filter((href) => href.startsWith('/')),
      ),
    ];

    /* ⚠️ NON-VACUITY, message 78 item 8's own lesson: a walk over an empty list passes. */
    expect(
      offered.length,
      'the rail offered this account no destinations at all, so the walk below visits nothing.',
    ).toBeGreaterThan(40);

    /* ⛔ AND THE FIVE IT MAY NOT USE ARE NOT THERE — «ما لا يملكه لا يظهر أبداً» (decision 182/1). */
    for (const href of NOT_THIS_OFFICE_S) {
      expect(
        offered,
        `${href} is offered to a brokerage office's account. Its codes are PLATFORM- or ` +
          'INSURANCE_COMPANY-scoped, which the api refuses to any office, so a rail entry for it ' +
          'is a door that cannot open.',
      ).not.toContain(href);
    }

    const refused: string[] = [];
    const crashed: string[] = [];
    const silentlyEmpty: string[] = [];

    for (const href of [...offered, HOME.href]) {
      await page.goto(href);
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
        refused.push(href);
      }
      /* Next.js renders its own error boundary; a screen that threw has no `main` content. */
      if (
        (await anchoredCount(page.getByText('Application error'), shell)) > 0
      ) {
        crashed.push(href);
      }

      /*
       * 🔴 AN EMPTY SCREEN WITH NO SENTENCE IS THE THIRD FAILURE, and her message names it:
       * «no empty screen without its sentence». ⚠️ An empty screen WITH one is correct and
       * common — a register nothing has happened in yet — so what is counted is the absence of
       * any of the four states' own text, not the absence of rows.
       */
      const text = ((await shell.textContent()) ?? '').trim();
      if (text.length < 40) silentlyEmpty.push(href);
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

    /*
     * ⛔ AND IT WAS DECLARED BY SOMEBODY, which is what separates a declaration from a default:
     * the screen prints «أعلنها {who} في {when}» and never «لم يُعلَن هذا الوضع صراحةً».
     *
     * ⚠️ SCOPED, AND CI's `check:absence` IS WHY — it refused a 42nd page-wide `getByText`
     * absence against a budget of 41, by name. A page-wide absence can match an element the test
     * is not about, and `expectAbsentWithin` takes a Locator so the compiler refuses a page-wide
     * root; it also asserts the scope VISIBLE first, because scoping fixes the wrong-element
     * failure and NOT the not-yet-rendered one.
     */
    await expectAbsentWithin(page.locator('main').first(), (scope) =>
      scope.getByText('لم يُعلَن هذا الوضع صراحةً'),
    );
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
    /* A person's file, not a company's: a company with no recorded owner is refused until somebody
       writes why, which is another act (`module-12-leftovers`, item 10). */
    const approve = page
      .locator('[data-pipeline="kyc-queue"] tbody tr')
      .filter({ has: page.getByText('فرد', { exact: true }) })
      .locator('[data-testid^="kyc-approve-"]')
      .first();
    await expect(
      approve,
      'office C has no KYC file waiting for approval, so the one act this office exists to prove ' +
        'cannot run. Decision 220 ruling 1 asks for data in every screen and the engineer message ' +
        'names this state explicitly — read the top-up’s output before reading this as a product ' +
        'defect.',
    ).toBeVisible({ timeout: 30_000 });

    /*
     * 🔴 THE REASON COMES FIRST, AND THE FIRST LIVE RUN IS WHY. The act clicked «اعتماد» and typed
     * the reason afterwards, and the button was `aria-disabled="true"` for the whole five minutes:
     * `KycQueue` disables it while `combinedDutyTooShort(dutyReason)` holds, and says so through
     * `disabledReason`. ⚠️ THAT IS WALK 2 ROW 14 WORKING — the control was inert and SAID why —
     * and the test was the thing in the wrong order.
     *
     * ⛔ THE REASON BOX IS THERE BECAUSE THE OFFICE IS COMBINED. In a segregated office it does not
     * render at all and the act is simply refused, so its presence is the declaration taking
     * effect on a screen.
     */
    /* One row from here on: `.first()` of two different hooks can be two different files. */
    const fileId = ((await approve.getAttribute('data-testid')) ?? '').replace(
      'kyc-approve-',
      '',
    );
    const reason = page.getByTestId(`combined-duty-reason-${fileId}`);
    await expect(
      reason,
      'the combined-duty reason box is not on this row, so either the office is not COMBINED or ' +
        'this file was created by somebody else — and in the second case the act would be an ' +
        'ordinary two-person approval, which proves nothing about decision 220.',
    ).toBeVisible({ timeout: 20_000 });

    /*
     * 🔴 A HOLD ASKS FOR ITS OWN SENTENCE, AND IT IS A DIFFERENT ONE. Where the sanctions lists
     * have never been loaded (a machine that cannot reach OFAC or the UN) every file is held for
     * review, and the officer says why he accepts it; the combined-duty reason says why one person
     * did both halves. ⛔ The duty reason ALONE must not open the button — asserted, so the hold is
     * proved and not merely satisfied. A BLOCKED file is never forced: the act fails and says so.
     */
    const held = page.getByTestId(`kyc-hold-${fileId}`);
    const clear = page.getByTestId(`kyc-no-hold-${fileId}`);
    await expect(held.or(clear)).toBeVisible({ timeout: 20_000 });
    await reason.fill(
      'مكتب تجربة بموظف واحد: سجّلتُ الملف واعتمدتُه، والسبب مسجَّل هنا.',
    );
    const isHeld = await held.isVisible();
    if (isHeld) {
      await expect(held).toHaveAttribute('data-hold-level', 'REVIEW_REQUIRED');
    }

    /*
     * ⚠️ AND NOW IT IS PRESSABLE — asserted rather than assumed, so a button still inert for a
     * DIFFERENT reason (a hold awaiting its own sentence, a screening not resolved) fails here
     * naming that, instead of timing out on a click five minutes later.
     */
    await expect(approve).toBeEnabled({ timeout: 20_000 });
    await approve.click();

    if (isHeld) {
      /*
       * Module 12 leftovers — the hold's acceptance is a SIDE PANEL now. ⛔ The duty reason
       * ALONE must not approve: the panel's button pressed over an empty box is refused in
       * words and the panel stays, so the hold is proved and not merely satisfied.
       */
      const panel = page.getByTestId('kyc-hold-accept-panel');
      await panel.getByTestId('kyc-hold-accept-submit').click();
      await expect(panel.getByRole('alert').first()).toBeVisible();
      await panel
        .getByTestId(`kyc-hold-reason-${fileId}`)
        .fill(
          'قوائم العقوبات غير محمّلة على جهاز التجربة، وراجعتُ الملف يدوياً.',
        );
      await panel.getByTestId('kyc-hold-accept-submit').click();
    } else {
      /* The hook is on the DIALOG, so the button inside it is what is pressed. */
      await page
        .getByTestId('kyc-approve-confirm')
        .getByRole('button', { name: 'اعتماد' })
        .click();
    }
    /* An approved file leaves «بدها شغل», which the queue opens on, so the filter is lifted to read
       the record the way a person would. */
    await expect(page.getByTestId(`kyc-approve-${fileId}`)).toHaveCount(0, {
      timeout: 30_000,
    });
    await page.locator('[data-kyc-needs-work-filter]').uncheck();

    /*
     * 🔴 AND IT LANDS ON THE RECORD, which is the half a reader checks. `CombinedDutyOnRecord`
     * prints the pair and the reason beside the file; an act permitted and NOT shown would be the
     * combined mode without its accountability.
     */
    const onRecord = page.getByTestId(`combined-duty-kyc-${fileId}`);
    await expect(onRecord).toBeVisible({ timeout: 30_000 });
    await expect(onRecord).toContainText('مكتب تجربة بموظف واحد');
    await expect(onRecord).toHaveAttribute('data-combined-duty-pair', /.+/);
  });

  test('🔴 row 4 — one person approves a recommendation alone, with its reason on the record', async ({
    page,
  }) => {
    test.setTimeout(5 * 60_000);
    /*
     * 🔴 THE ACT NO OFFICE COULD PERFORM FROM SEEDED DATA UNTIL NOW — see the header. The approval
     * exists because this recommendation is ABOVE the client's target premium, which the screen's
     * own comment calls «the case a second reader most wants explained»; office C has one person,
     * so the explanation is the combined-duty reason.
     */
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });

    /*
     * ⚠️ THE OPPORTUNITY IS FOUND THROUGH THE PRODUCT, not from a seeded id: the act is «open the
     * list and work», which is what a walk does. The recommendation lives on the opportunity's own
     * file, so the list is where it starts.
     */
    await page.goto('/opportunities');
    await settleLive(page);
    /* ⚠️ `Pipeline`'s OWN row hook — the first draft invented `[data-opportunity-row]` and
       `check:live-locator-exists` refused it, which is the third time in this file. */
    const anyRow = page.locator('[data-pipeline-row]');
    await expect(
      anyRow.first(),
      'office C has no opportunity at all, so no recommendation can be waiting. Read the top-up’s ' +
        'part 0 output before reading this as a product defect.',
    ).toBeVisible({ timeout: 30_000 });

    /*
     * ⛔ EVERY OPPORTUNITY IS OPENED UNTIL THE WAITING ONE IS FOUND, rather than guessing which.
     * The threshold is on ONE chain by design, so three of four carry no approval control — and a
     * test that opened the first and failed would be reporting the seed's shape as a defect.
     */
    const hrefs = (
      await anchoredAttributes(
        page.locator('[data-pipeline] a[href^="/opportunities/"]'),
        'href',
        anyRow.first(),
      )
    ).filter((href): href is string => typeof href === 'string');
    expect(
      hrefs.length,
      'the opportunities list offered no links to open, so this act has nothing to walk.',
    ).toBeGreaterThan(0);

    let approved = false;
    for (const href of hrefs) {
      await page.goto(href);
      await settleLive(page);

      /*
       * 🔴 THE RECOMMENDATION IS BEHIND ITS OWN PANE, AND THE FIRST RUN MISSED IT. The act read
       * the opportunity's landing pane — which is `rfqs` — and found no approve control on any of
       * the four, reporting «no opportunity carried a recommendation awaiting approval» while the
       * database held exactly one. ⚠️ A tab nobody clicked is a screen nobody saw: the same shape
       * as a locator that names nothing, one layer up.
       *
       * ⛔ AND A MISSING TAB IS NOT A FAILURE HERE: an early-stage opportunity draws fewer panes
       * on purpose (the screen's own note: «a reader would have met four tabs opening onto
       * nothing»), so an opportunity with no recommendation pane is simply not the one.
       */
      /*
       * 🔴 THE ANCHOR IS THE FILE'S OWN HEADING, NEVER `main` — THIS IS WHY ROW 4 FAILED TWICE.
       * `main` is on the page from first paint, so the count ran against a file that had not
       * arrived; and after the click the pane still read «جارٍ التحميل…» when its button was
       * counted (`networkidle` is already satisfied after a client-side tab change). The product
       * was right both times: the waiting recommendation was in the database and on its screen.
       */
      const heading = page.locator('main').getByRole('heading', { level: 1 });
      const tab = page.locator('[data-tab="recommendation"]');
      if ((await anchoredCount(tab, heading)) === 0) {
        continue;
      }
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByTestId('recommendation-loading')).toHaveCount(0, {
        timeout: 30_000,
      });

      const approve = page
        .locator('[data-testid^="recommendation-approve-"]')
        .first();
      if ((await anchoredCount(approve, heading)) === 0) {
        continue;
      }

      /* ⚠️ THE REASON FIRST — the KYC act's own lesson: the button is inert until it is typed. */
      const reason = page
        .locator('[data-testid^="combined-duty-reason-"]')
        .first();
      await expect(reason).toBeVisible({ timeout: 20_000 });
      await reason.fill(
        'مكتب تجربة بموظف واحد: أنا من كتب التنسيب وأنا من اعتمده، والقسط فوق سقف العميل.',
      );
      await expect(approve).toBeEnabled({ timeout: 20_000 });
      await approve.click();

      /* 🔴 AND IT LANDS ON THE RECORD — the half a reader checks. */
      const onRecord = page
        .locator('[data-testid^="combined-duty-recommendation-"]')
        .first();
      await expect(onRecord).toBeVisible({ timeout: 30_000 });
      await expect(onRecord).toContainText('مكتب تجربة بموظف واحد');
      approved = true;
      break;
    }

    expect(
      approved,
      'no opportunity in office C carried a recommendation awaiting approval. The top-up sets a ' +
        'target premium threshold on the office’s FIRST chain for exactly this — if that step ' +
        'failed, its own error is in the run’s output.',
    ).toBe(true);
  });

  test('🔴 row 5 — one person closes a complaint alone, with its reason on the record', async ({
    page,
  }) => {
    test.setTimeout(5 * 60_000);
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    await page.goto('/complaints');
    await settleLive(page);

    /*
     * ⚠️ THE CLOSE CONTROL CARRIES ITS OWN HOOK because walk finding M13 put the act inside a
     * `SidePanel` whose dismiss button is also «إغلاق» — the screen's own comment records it. So
     * this reaches `data-close-complaint`, never the word.
     */
    const row = page.locator('[data-pipeline-row]').first();
    await expect(
      row,
      'office C has no complaint at all, so this act has nothing to close.',
    ).toBeVisible({ timeout: 30_000 });

    /*
     * The act is behind the row's own panel (walk finding M13), so the row is opened first —
     * through the screen's own `data-open-complaint-actions`, never an invented hook.
     *
     * ⚠️ AND EVERY ROW IS TRIED, not the first: a complaint may only be CLOSED from `RESOLVED`,
     * and the office's other complaints sit at `LOGGED` by design. Opening the first and failing
     * would report the seed's order as a defect.
     */
    const triggers = page.locator('[data-open-complaint-actions]');
    const howMany = await anchoredCount(triggers, row);
    expect(
      howMany,
      'no complaint row offers its actions at all, so this reader cannot act on one.',
    ).toBeGreaterThan(0);

    let close = page.locator('[data-close-complaint]').first();
    let found = false;
    for (let i = 0; i < howMany; i += 1) {
      await triggers.nth(i).click();
      await settleLive(page);
      close = page.locator('[data-close-complaint]').first();
      if ((await anchoredCount(close, page.locator('main').first())) > 0) {
        found = true;
        break;
      }
      /* Not this one — shut its panel and try the next. */
      await page.keyboard.press('Escape');
      await settleLive(page);
    }
    expect(
      found,
      'no complaint in office C offers the close act — either none is at `RESOLVED` or this reader ' +
        'cannot close one, and the second would be a defect in a role that holds every code. The ' +
        'top-up moves one complaint to `RESOLVED` in part 0 for exactly this.',
    ).toBe(true);

    /* ⚠️ THE REASON FIRST, as everywhere else in this file. */
    const reason = page
      .locator('[data-testid^="combined-duty-reason-"]')
      .first();
    await expect(reason).toBeVisible({ timeout: 20_000 });
    await reason.fill(
      'مكتب تجربة بموظف واحد: عالجتُ الشكوى وأغلقتُها، والسبب مسجَّل على السجل.',
    );
    await expect(close).toBeEnabled({ timeout: 20_000 });
    await close.click();

    const onRecord = page
      .locator('[data-testid^="combined-duty-complaint-"]')
      .first();
    await expect(onRecord).toBeVisible({ timeout: 30_000 });
    await expect(onRecord).toContainText('مكتب تجربة بموظف واحد');
  });
});
