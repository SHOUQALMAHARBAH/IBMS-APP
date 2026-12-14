import { expect, test } from '@playwright/test';

import { shot, shotAuth, shotUser } from './support/shot';
import { openSecurityPane } from './support/security-tab';
import { anchoredCount, expectNone } from './support/anchored';

/*
 * ONE PICTURE PER ITEM — owner decision 199.
 *
 * `check:message-72` refuses a `done` row whose screenshot is not on disk at 1400x900, and these
 * are where those files come from. Each test pairs with a `baseline-*.png` taken against the
 * build the owner walked, so the two can be read side by side.
 *
 * ⚠️ THESE DO ASSERT, unlike the baseline file. The baseline is a record of a complaint and must
 * not break when the complaint is answered; an item picture is a claim that something was built,
 * so the assertion is what stops a green row resting on a photograph of a broken screen. ⛔ The
 * assertion is NOT a substitute for the picture — it is the half a machine can check, and the
 * owner reads the other half.
 */

/**
 * 🔴 THE READS EVERY SCREEN IN THIS PRODUCT MAKES, WHATEVER SCREEN IT IS — message 73 §0.
 *
 * `shot()` refuses to write a picture while a load-failure sentence is on the page, and on its
 * first run it named FOUR of this file's captures (items 2, 3, 6 and 8). Every one of those tests
 * passed its own assertions — the rail really does hold every destination, the panel's fields
 * really are full width — and every one of their pictures had «تعذّر الاتصال بالنظام» across it,
 * because the shell asks for things the test was not about.
 *
 * ⚠️ THE NOTIFICATION READ IS ON EVERY SCREEN, not on any one of them: `NotificationBell` lives in
 * the chrome. So a per-screen fixture could never have been complete, and this is the shell's own
 * set rather than a list that grows per test.
 *
 * ⛔ AND IT ROUTES ONLY WHAT THE SHELL READS. A catch-all answering every unrouted call would be
 * worse than the banner: message 72 item 18 recorded a capture that passed 13/13 while
 * photographing Next's error boundary, because a bare `[]` reached a reader expecting
 * `Paginated<T>` and the render threw. A fixture that does not match the contract is a defect the
 * harness invented.
 */
async function mockShellReads(page: import('@playwright/test').Page) {
  await page.route('**/home', (route) =>
    route.fulfill({
      status: 200,
      json: { work: [], figures: [], create: [], bookWide: [] },
    }),
  );
  await page.route('**/notifications', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('**/auth/session/heartbeat', (route) =>
    route.fulfill({ status: 200, json: { ok: true } }),
  );
}

const ADMIN = ['OFFICE_ADMINISTRATOR'];

test.describe('item 7 — a tab shows its own section and nothing else', () => {
  /*
   * ## WHAT THIS PICTURE HAS TO SHOW
   *
   * `baseline-settings-security.png` is the complaint: the strip says «المصادقة متعدّدة العوامل»,
   * that tab's whole content is one line, and below it come three more sections with their own
   * headings — «إعدادات الأمان», «مفاتيح تشفير البيانات», «الإفصاح عن تضارب المصالح» — plus a
   * full-width sign-out. The owner's own sentence for it is «صفحة الامان صارت ع كبر الشاشة».
   *
   * So the pair of claims is: the active pane is the ONLY thing under the strip, and the pane is
   * a form column rather than the width of the screen.
   */
  test('the active pane is the only section under the strip', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/settings/security');
    await page.waitForLoadState('domcontentloaded');

    const strip = page.locator('[data-settings-tabs]');
    await strip.waitFor({ state: 'visible' });
    await expect(page.getByTestId('security-mfa')).toBeVisible();

    /*
     * THE THREE THAT USED TO SIT BELOW, ASSERTED ABSENT BY THEIR OWN HOOKS.
     *
     * ⚠️ Anchored on the MFA pane being visible above, which is what makes this a finding rather
     * than a description of a blank page: a bare `toHaveCount(0)` is satisfied by a screen that
     * failed to render, and that is the shape `check:absence` exists to refuse.
     */
    const pane = page.getByTestId('security-mfa');
    await expectNone(page.getByTestId('security-config'), pane);
    await expectNone(page.getByTestId('security-keys'), pane);
    await expectNone(page.getByTestId('security-coi'), pane);

    await shot(page, 'item-07-settings-security');
  });

  test('the form pane is a readable column, not the width of the screen', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/settings/security');
    await page.waitForLoadState('domcontentloaded');

    const pane = page.getByTestId('security-mfa');
    await expect(pane).toBeVisible();

    /*
     * ⚠️ A BOUND, NOT AN EQUALITY. `36rem` is the declared measure, and asserting the exact pixel
     * value would pin the root font size and break the day anybody retunes it — the opposite of
     * what a design system is for. What the owner complained about is a form laid out at screen
     * width, so what is asserted is that it is not: comfortably under the ~1170px of content this
     * viewport offers, and still wide enough to be a form rather than a crushed column.
     */
    const box = await pane.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThan(700);
    expect(box!.width).toBeGreaterThan(300);
  });

  test('every office-wide tab opens its own pane and no other', async ({
    page,
  }) => {
    /*
     * The other direction, and the one that stops this item being satisfied by deleting the three
     * blocks: each is still REACHABLE, and opening one closes the last.
     */
    await shotAuth(page, ADMIN);
    await page.goto('/settings/security');
    await page.waitForLoadState('domcontentloaded');

    /*
     * ⚠️ EACH ABSENCE IS ANCHORED ON THE PANE THAT IS OPEN AT THAT MOMENT, not on the one opened
     * later. My first version anchored both on `security-coi` and the first failed by name —
     * correctly: at that point the keys pane is open and the CoI pane does not exist, so the
     * helper refused rather than let an absence be satisfied by a page that had not rendered.
     * The guard caught a wrong anchor, which is the thing it is for.
     */
    await openSecurityPane(page, 'keys');
    await expectNone(page.getByTestId('security-mfa'), page.getByTestId('security-keys'));

    await openSecurityPane(page, 'coi');
    await expectNone(page.getByTestId('security-keys'), page.getByTestId('security-coi'));

    await shot(page, 'item-07-settings-security-coi-pane');
  });
});

test.describe('item 1 — the sign-in screen is Login.dc.html', () => {
  /*
   * ## WHAT THE BOARD SPECIFIES, AND WHAT WAS THERE
   *
   * `docs/design-system/templates/Login.dc.html`: the WHOLE PAGE split into two halves, a large
   * mark centred in the dark half whose ring draws itself, the product's name and tagline along
   * that half's bottom edge, and a 380px form under «أهلاً بعودتك» / «سجّل دخولك إلى مكتبك.».
   *
   * `docs/message-72-shots/baseline-login.png`: a 58rem CARD floating in the middle of a grey
   * page, with the two halves inside it, a 46px mark in the top corner, grey filled fields, and
   * capability prose where the board puts the name.
   */
  test('the page is two full-height halves, not a card on a page', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');

    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText('أهلاً بعودتك');

    /*
     * THE "NOT A CARD" CLAIM, MEASURED RATHER THAN EYEBALLED.
     *
     * ⚠️ A card is a box with a page showing around it, so what distinguishes the two is whether
     * the halves REACH THE EDGES. The brand half must run the full height of the viewport and the
     * two together the full width — which the 58rem centred card could not do at 1400px, and
     * which no amount of restyling the card's inside would have achieved.
     */
    const brand = page
      .locator('[data-auth-orbits]')
      .locator('xpath=ancestor::section[1]');
    const box = await brand.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(880);
    expect(box!.y).toBeLessThanOrEqual(1);

    await shot(page, 'item-01-login');
  });

  test('the dark half carries the mark, the orbits and the board’s own two lines', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');

    // The board's motion, which `BrandMark[data-animate]` already provided and message 70 hung
    // on the wrong composition.
    await expect(
      page.locator('.waseet-mark[data-animate="true"]'),
    ).toBeVisible();
    await expect(page.locator('[data-auth-orbits] .ws-orbit')).toHaveCount(1);
    await expect(
      page.locator('[data-auth-orbits] .ws-orbit-outer'),
    ).toHaveCount(1);

    /*
     * ⚠️ READ FROM THE DOM RATHER THAN FROM A SCREEN-READER QUERY. The whole dark half is
     * `aria-hidden` — as the board has it, because it is decorative plus a restatement of the
     * name the form half already carries — so `getByText` would not find these, and that absence
     * is correct rather than a defect.
     */
    const panel = page.locator('section[aria-hidden="true"]').first();
    await expect(panel).toContainText('وسيط 360');
    await expect(panel).toContainText(
      'إدارة مكتب الوساطة، من العميل الأول حتى التسوية',
    );
  });

  test('the form column is the board’s measure, and its own line is under the heading', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');

    await expect(page.getByText('سجّل دخولك إلى مكتبك.')).toBeVisible();

    /*
     * ⛔ AND THE PITCH IS ASSERTED ABSENT, which is what stops this item being satisfied by a
     * board-shaped page that still carries the prose the board does not have. Anchored on the
     * heading above, so a page that failed to render cannot pass it.
     */
    /* ⚠️ ANCHORED ON THE SUBHEADING ABOVE, which the comment already said — my first conversion
       anchored it on `nav`, and `/login` is OUTSIDE the shell and has none, so the helper refused
       by name. The guard caught the anchor, not the claim. */
    await expectNone(
      page.getByText('تحوّل رقميّ، بامتثال كامل'),
      page.getByText('سجّل دخولك إلى مكتبك.'),
    );

    const form = page.locator('form').first();
    const box = await form.boundingBox();
    expect(box).not.toBeNull();
    // The board's 380px, with room for the border box; a bound, never an equality.
    expect(box!.width).toBeLessThanOrEqual(400);
    expect(box!.width).toBeGreaterThan(280);
  });
});

test.describe('items 2 and 3 — the rail', () => {
  /*
   * `docs/message-72-shots/baseline-rail-collapsed.png`: the collapsed rail is the home icon, an
   * empty search box, and nothing else. Sixty destinations, one icon — a reader who collapses the
   * rail cannot navigate at all, which is worse than having no collapse control. Invisible to
   * every gate here, because the links are all still in the DOM with their hrefs.
   */
  test('collapsed, every destination is an icon in one column', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await mockShellReads(page);
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1200);

    const links = page.locator('[data-nav-scroll] a');
    /*
     * ⚠️ `anchoredCount`, NOT `evaluateAll`. Both eslint and `test/e2e-anchored-reads.test.ts`
     * refuse the raw form by name, for the reason this test depends on: a non-waiting read
     * called before render answers 0, and 0 is a plausible answer -- which would make the
     * comparison below assert that a collapsed rail has as many links as an unrendered one.
     */
    const openCount = await anchoredCount(links);

    const toggle = page.locator('[data-rail-toggle]');
    await toggle.waitFor({ state: 'visible' });
    await toggle.click();
    await page.waitForTimeout(600);

    /*
     * ⚠️ THE SAME DESTINATIONS, NOT MERELY «more than one». A collapsed rail that showed SOME
     * icons would pass a count check and still hide whatever it dropped, which is the defect
     * being fixed. ⛔ And not more either: the grouped markup is not rendered alongside the flat
     * column, or every href would be in the DOM twice.
     */
    await expect(links).toHaveCount(openCount);

    // One click navigates, with no group to open first.
    const first = links.nth(1);
    await expect(first).toHaveAttribute('title', /.+/);
    await expect(first).toHaveAttribute('aria-label', /.+/);

    await shot(page, 'item-02-rail-collapsed');
  });

  test('open, the list reaches the collapse control', async ({ page }) => {
    await shotAuth(page, ADMIN);
    await mockShellReads(page);
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1200);

    const toggles = page.locator('[data-nav-group-toggle]');
    await toggles.first().waitFor({ state: 'visible' });
    const groups = await anchoredCount(toggles);
    for (let i = 0; i < groups; i += 1) await toggles.nth(i).click();
    await page.waitForTimeout(500);

    /*
     * ⚠️ MEASURED AGAINST THE VIEWPORT, which is what item 3 is about. The scroll box must run
     * from the search down to the foot rather than being a band at the top — «the links sit in a
     * scroll box about a quarter of the screen high».
     */
    const geometry = await page.evaluate(() => {
      const box = document.querySelector('[data-nav-scroll]') as HTMLElement;
      const foot = document.querySelector('[data-rail-foot]') as HTMLElement;
      return {
        boxHeight: box.clientHeight,
        viewport: window.innerHeight,
        gapToFoot:
          foot.getBoundingClientRect().top - box.getBoundingClientRect().bottom,
      };
    });
    expect(geometry.boxHeight / geometry.viewport).toBeGreaterThan(0.6);
    // No dead band between the list and the pinned foot.
    expect(geometry.gapToFoot).toBeLessThan(24);

    /*
     * ⚠️ BACK TO THE TOP BEFORE THE PICTURE. Clicking the last group's toggle scrolls it into
     * view, so the capture came back a few pixels down with the first group's label clipped under
     * the search box -- a picture of the TEST's last click rather than of what a reader finds.
     */
    await page
      .locator('[data-nav-scroll]')
      .evaluate((el) => el.scrollTo({ top: 0 }));
    await page.waitForTimeout(200);

    await shot(page, 'item-03-rail-open');
  });
});

test.describe('items 4 and 5 — the home screen', () => {
  /*
   * ⚠️ `/home` IS MOCKED HERE, which the baseline deliberately did not do. `baseline-home.png`
   * shows a load error because nothing routed it — true of the harness, not of the product — so
   * these captures supply the payload the api really sends and photograph the SCREEN.
   */
  const HOME_PAYLOAD = {
    work: [
      {
        kind: 'user_without_role',
        count: 3,
        href: '/settings/users',
        severity: 'action',
      },
      {
        kind: 'employee_awaiting_deprovisioning',
        count: 2,
        href: '/employees',
        severity: 'warning',
        elapsed: 31,
        limit: 24,
      },
      {
        kind: 'incident_awaiting_containment',
        count: 1,
        href: '/incidents',
        severity: 'warning',
        elapsed: 2,
        limit: 4,
      },
    ],
    figures: [],
    create: [],
    bookWide: [],
  };

  test('«مرحبا، كيفك يا هندسة» is the platform operator’s alone', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.route('**/home', (route) =>
      route.fulfill({ status: 200, json: HOME_PAYLOAD }),
    );
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    /*
     * 🔴 RE-POINTED 14 DECEMBER. This read `toHaveText('مرحباً')` — the generic greeting message 72
     * shipped — and the owner's answer was that the NAME should come back: *«كانت تظهر اسم
     * المستخدم الي معو الحساب… بتمنى انو رجعها زي ما كانت»*. ⟶ So the office reader is greeted by
     * name, and the operator's sentence must still be absent.
     *
     * ⚠️ AND `toHaveText` IS EXACT, which is what makes this half of the pair worth having: it
     * refuses «مرحباً» alone as firmly as it refuses her sentence.
     */
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      `مرحباً، ${shotUser(ADMIN).fullName}`,
    );
    /*
     * ⛔ Anchored on the greeting above, so a page that failed to render cannot satisfy this
     * absence — the shape `check:absence` exists to refuse.
     */
    await expectNone(page.getByText('كيفك يا هندسة'), page.locator('main'));

    await shot(page, 'item-04-home-greeting');
  });

  test('…and the platform operator still gets it', async ({ page }) => {
    /*
     * ⛔ THE OTHER DIRECTION, AND WITHOUT IT ITEM 4 IS SATISFIED BY DELETING HER SENTENCE.
     * «مرحبا، كيفك يا هندسة» is the owner's own words, written on the operator account during her
     * walk; ruling 3 narrows who sees it, it does not retire it.
     *
     * ⚠️ `organizationType: 'PROVIDER'` is what makes this reader the operator — a fact about
     * which ORGANISATION they belong to, not a permission, because no code means «you run this
     * platform».
     */
    await shotAuth(page, ADMIN);
    await page.route('**/auth/me', (route) =>
      route.fulfill({
        status: 200,
        json: { ...shotUser(ADMIN), organizationType: 'PROVIDER' },
      }),
    );
    await page.route('**/home', (route) =>
      route.fulfill({ status: 200, json: HOME_PAYLOAD }),
    );
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'مرحبا، كيفك يا هندسة',
    );
  });

  test('the office administrator’s work queue is not empty', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.route('**/home', (route) =>
      route.fulfill({ status: 200, json: HOME_PAYLOAD }),
    );
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    /*
     * The three sources decision 199 ruling 2 item 5 asked for. Measured before building: this
     * role's 48 codes gated NONE of the nine that existed, so the queue was empty by
     * construction.
     */
    await expect(page.locator('[data-queue-row]')).toHaveCount(3);
    // «how long it has waited» — the bar, on the two rows whose clocks are real.
    await expect(page.locator('[data-queue-bar]')).toHaveCount(2);

    await shot(page, 'item-05-home-work-queue');
  });

  test('«ابدأ جديد» is above the work queue, not below the figures', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.route('**/home', (route) =>
      route.fulfill({
        status: 200,
        json: { ...HOME_PAYLOAD, create: ['lead', 'customer'] },
      }),
    );
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    const create = page.locator('[data-home-create]');
    const work = page.locator('[data-home-work]');
    await expect(create).toBeVisible();
    await expect(work).toBeVisible();

    /*
     * ⚠️ GEOMETRY, NOT DOM ORDER. Source order is what the old gates read and it is exactly what
     * could not see a screen laid out differently from how it is written.
     */
    const [c, w] = await Promise.all([
      create.boundingBox(),
      work.boundingBox(),
    ]);
    expect(c).not.toBeNull();
    expect(w).not.toBeNull();
    expect(c!.y).toBeLessThan(w!.y);
  });
});

test.describe('item 6 — side panels', () => {
  /*
   * The owner's own description of `/information-assets`: «four one-character-wide boxes on one
   * line». `formGrid` is a TWELVE-column grid and `SidePanel` is about 400px, so a row of four
   * `formCell(3)` fields was four quarters of 400px.
   */
  test('a create form in a panel is one column of full-width fields', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await mockShellReads(page);
    /*
     * ⚠️ THE API ORIGIN IN FULL, NOT `**`. `page.route` intercepts the DOCUMENT NAVIGATION too, so
     * `'**\/information-assets'` matched `http://localhost:3000/information-assets` — the page
     * itself — and answered it with `[]`. The screen then rendered nothing at all and the opener
     * «was not found», which reads exactly like a missing control.
     */
    await page.route('http://localhost:4000/information-assets', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/information-assets');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1200);

    const opener = page.locator('[data-new-asset]');
    await opener.waitFor({ state: 'visible' });
    await opener.click();

    const panel = page.locator('[role="dialog"]').first();
    await expect(panel).toBeVisible();

    /*
     * ⚠️ MEASURED, NOT INSPECTED. The claim is about WIDTH, so the assertion reads boxes: every
     * visible control in the panel is at least 200px wide, which a quarter of a 400px panel
     * cannot be. ⛔ A source check for `--form-columns` would pass against a declaration that
     * nothing resolves — which is the whole class of defect this message is about.
     */
    const fields = panel.locator(
      'input:visible, select:visible, textarea:visible',
    );
    const fieldCount = await anchoredCount(fields, panel);
    expect(
      fieldCount,
      'the panel rendered no fields to measure',
    ).toBeGreaterThan(2);

    /*
     * ⚠️ MEASURED ONE BY ONE THROUGH A WAITING READ. `evaluateAll` is refused here by both eslint
     * and `test/e2e-anchored-reads.test.ts`, for the reason that matters to a WIDTH assertion: it
     * does not auto-wait, so a run that reads before layout settles measures boxes that are not
     * the ones a reader sees.
     */
    for (let i = 0; i < fieldCount; i += 1) {
      const box = await fields.nth(i).boundingBox();
      expect(box, `field ${i} has no box`).not.toBeNull();
      /*
       * A quarter of a 400px panel cannot be 200px, which is what «four one-character-wide boxes
       * on one line» was. ⛔ A source check for `--form-columns` would pass against a declaration
       * nothing resolves — the whole class of defect this message is about.
       */
      expect(box!.width, `field ${i} is crushed`).toBeGreaterThan(200);
    }

    await shot(page, 'item-06-side-panel-form');
  });

  test('the panel sits under the top bar, and Escape closes it', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await mockShellReads(page);
    /*
     * ⚠️ THE API ORIGIN IN FULL, NOT `**`. `page.route` intercepts the DOCUMENT NAVIGATION too, so
     * `'**\/information-assets'` matched `http://localhost:3000/information-assets` — the page
     * itself — and answered it with `[]`. The screen then rendered nothing at all and the opener
     * «was not found», which reads exactly like a missing control.
     */
    await page.route('http://localhost:4000/information-assets', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/information-assets');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1200);

    const opener = page.locator('[data-new-asset]');
    await opener.waitFor({ state: 'visible' });
    await opener.click();

    const panel = page.locator('[role="dialog"]').first();
    await expect(panel).toBeVisible();

    /* It must not cover the top bar — the office name, the theme and language controls, the
     * bell and the profile menu all live there, on a surface a reader wants to leave. */
    const [panelBox, barBox] = await Promise.all([
      panel.boundingBox(),
      /*
       * ⚠️ THE BAR BY THE ELEMENT THAT CARRIES THE OFFICE NAME, not `header`. My first version
       * read `header` and matched the PAGE header inside the content column — 162px down — so a
       * panel correctly docked at 56px failed against a bar that was not the bar.
       */
      page
        .locator('nav')
        .filter({ has: page.locator('[data-organization-name]') })
        .first()
        .boundingBox(),
    ]);
    expect(panelBox).not.toBeNull();
    expect(barBox).not.toBeNull();
    expect(panelBox!.y).toBeGreaterThanOrEqual(barBox!.y + barBox!.height - 1);

    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  });
});

test.describe('item 8 — users, roles and duty segregation', () => {
  /*
   * ⚠️ THE ADMIN READS ARE MOCKED so the picture shows the TABLE, which is what item 8 is about.
   * Without them the screen draws its load refusal — true of the harness, not of the product, and
   * a photograph of a refusal proves nothing about where a form sits.
   */
  const ROLES = [
    {
      id: 'r1',
      name: 'OFFICE_ADMINISTRATOR',
      nameAr: 'مدير المكتب',
      nameEn: 'Office Administrator',
      status: 'ACTIVE',
      isSystem: true,
    },
    {
      id: 'r2',
      name: 'CLAIMS_OFFICER',
      nameAr: 'موظف المطالبات',
      nameEn: 'Claims Officer',
      status: 'ACTIVE',
      isSystem: true,
    },
  ];
  const USERS = [
    {
      id: 'u1',
      fullName: 'رامي ناصر',
      email: 'rami@ibms.test',
      isActive: true,
      employeeId: null,
      roles: [
        {
          id: 'r1',
          name: 'OFFICE_ADMINISTRATOR',
          nameAr: 'مدير المكتب',
          nameEn: 'Office Administrator',
        },
      ],
    },
    {
      id: 'u2',
      fullName: 'سارة خالد',
      email: 'sara@ibms.test',
      isActive: true,
      employeeId: null,
      roles: [],
    },
  ];

  async function mockAdminReads(page: import('@playwright/test').Page) {
    await page.route('**/admin/users**', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({
            status: 200,
            json: { users: USERS, total: USERS.length },
          })
        : route.fallback(),
    );
    await page.route('**/admin/departments', (route) =>
      route.fulfill({
        status: 200,
        json: [{ id: 'd1', name: 'Ops', nameAr: 'العمليات' }],
      }),
    );
    await page.route('**/admin/branches', (route) =>
      route.fulfill({
        status: 200,
        json: [{ id: 'b1', name: 'Main', nameAr: 'الرئيسي' }],
      }),
    );
    await page.route('**/employees', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.route('**/rbac/roles', (route) =>
      route.fulfill({ status: 200, json: ROLES }),
    );
  }

  /*
   * `docs/message-72-shots/baseline-settings-users.png`: six create fields filling the viewport,
   * the table's skeletons below the fold. «Users tab: opens on the TABLE.»
   */
  test('the users tab opens on the table, with the form behind a named control', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await mockAdminReads(page);
    await page.goto('/settings/users');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    /*
     * ⚠️ GEOMETRY AGAIN: the claim is «opens on the table», so what is asserted is that no create
     * field is on screen at load — not that the form is further down the source.
     */
    await expect(page.locator('[data-access-create="users"]')).toBeVisible();
    await expect(page.locator('[data-testid="user-create-panel"]')).toHaveCount(
      0,
    );

    await shot(page, 'item-08-settings-users');
  });

  test('…and the create control opens it in a panel', async ({ page }) => {
    await shotAuth(page, ADMIN);
    await mockAdminReads(page);
    await page.goto('/settings/users');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    await page.locator('[data-access-create="users"]').click();
    const panel = page.locator('[data-testid="user-create-panel"]');
    await expect(panel).toBeVisible();

    await shot(page, 'item-08-settings-users-panel');
  });

  test('a row is one line with one «إدارة» action, and its acts live in its panel', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await mockAdminReads(page);
    await page.goto('/settings/users');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    /*
     * «Today each row is three lines tall with a select and two buttons.» That was literal: a
     * select of every grantable role, a grant button, a disable button and a revoke chip per
     * role already held. ⛔ The acts are not removed — they MOVED — so this asserts both halves.
     */
    await expect(page.locator('tbody [data-grant-select]')).toHaveCount(0);
    await page.locator('[data-manage-user="u1"]').click();
    const panel = page.locator('[data-testid="user-manage-panel"]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-grant-select]')).toHaveCount(1);

    await shot(page, 'item-08-settings-users-row-panel');
  });

  test('the roles tab opens on the list, and duty segregation says «الوضع الحالي» once', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await mockShellReads(page);
    await mockAdminReads(page);
    await page.route('**/rbac/permissions', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    /*
     * ⚠️ THE OTHER TWO TABS' READS, because `/settings/roles` is a `SettingsPage` and its strip is
     * rendered by the page whichever tab is open — so the duty-segregation readiness read and the
     * insurance-line list both go out on arrival, and either failing puts a banner over the
     * picture this row is filed under.
     */
    /*
     * ⚠️ AN ARRAY, WHICH `role-admin-api.ts` DECLARES — `apiGet<DutySegregationReadiness[]>`. My
     * first fixture here sent `{ mode, rows, generatedAt }`, an OBJECT, and the render threw: the
     * capture came back as «This page couldn’t load», which is message 72 item 18's own recorded
     * class («a fixture that does not match the contract is the defect the harness invented»).
     * ⟶ Caught by the new refusal rather than photographed, which is the whole point of it.
     */
    await page.route('**/rbac/duty-segregation-readiness', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    /*
     * ⚠️ THE DUTY TAB'S OWN THREE READS. `DutySegregationScreen` asks for the office's mode, its
     * DPO designation and its settings — none of which is `rbac/*`, which is why routing the
     * readiness alone still left TWO banners on the picture.
     */
    await page.route('**/duty-segregation/mode', (route) =>
      route.fulfill({
        status: 200,
        json: { mode: 'STRICT', updatedAt: null, updatedByUserId: null },
      }),
    );
    await page.route('**/duty-segregation/dpo-designation', (route) =>
      route.fulfill({
        status: 200,
        json: { designatedUserId: null, designatedUserName: null, updatedAt: null },
      }),
    );
    await page.route('http://localhost:4000/office-settings', (route) =>
      route.fulfill({ status: 200, json: {} }),
    );
    await page.route('http://localhost:4000/insurance-lines', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/settings/roles');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    await expect(page.locator('[data-access-create="roles"]')).toBeVisible();
    await expect(page.locator('[data-testid="role-create-panel"]')).toHaveCount(
      0,
    );
    await shot(page, 'item-08-settings-roles');

    /*
     * «الوضع الحالي» was the state display AND the form's legend — the same four words twice in
     * one viewport with two different meanings (153/1). ⛔ The legend names the ACT now, from
     * this form's own shipped submit label, so no Arabic was written.
     */
    /*
     * ⚠️ THE MODE READ IS MOCKED, or `view` stays null and the state section never renders —
     * which would make the «say it once» assertion read ZERO and pass for the wrong reason on a
     * screen that says it twice.
     */
    await page.route('**/duty-segregation/mode', (route) =>
      route.fulfill({
        status: 200,
        json: {
          mode: 'SEGREGATED',
          declaredAt: '2026-12-01T09:00:00.000Z',
          declaredByName: 'رامي ناصر',
          reason: null,
        },
      }),
    );
    /*
     * 🔴 THE REAL SHAPE, NOT `null`. This read `json: null`, and `DpoAssignmentSection` then put
     * «تعذّر الاتصال بالنظام» in the middle of the picture this row is filed under — on a screen
     * that is otherwise correct. The capture's own refusal is what found it; the assertions above
     * passed either way, because they are about «الوضع الحالي» and the banner is two sections
     * lower. ⟶ `DpoDesignationView`'s nine fields, with nobody designated, which is the state a
     * fresh office is in.
     */
    await page.route('**/duty-segregation/dpo-designation', (route) =>
      route.fulfill({
        status: 200,
        json: {
          dataProtectionOfficerName: null,
          generalManagerName: null,
          combinedWithManager: false,
          declarationRequired: false,
          acknowledgedAt: null,
          acknowledgedByUserId: null,
          acknowledgedByName: null,
          noticeShown: null,
          reason: null,
        },
      }),
    );
    await page.goto('/settings/duty-segregation');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1200);
    await expect(page.getByText('الوضع الحالي', { exact: true })).toHaveCount(
      1,
    );

    await shot(page, 'item-08-settings-duty');
  });
});

test.describe('item 9 — /consent-text opens for the holder of consent-text.publish', () => {
  /*
   * `baseline-consent-text.png` is the refusal: the page gated its READ on `consent.manage`, and
   * decision 196 granted `consent-text.publish` to the office administrator — a role that does
   * NOT hold `consent.manage`. So the one reader who can publish the office's consent text met
   * «ليست لديك صلاحية…» on the screen that publishes it.
   */
  test('the administrator reads the screen and gets the editor', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    /*
     * ⚠️ THE API ORIGIN, NOT A BARE GLOB. A double-star glob also matches the PAGE navigation —
     * the document request for `/consent-text` — so the first version answered the HTML request
     * with JSON and the screen never rendered at all. The failure named a missing `<h1>`, two
     * layers away from the cause.
     */
    await page.route('http://localhost:4000/consent-text', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({
            status: 200,
            json: {
              /*
               * ⚠️ THE REAL `ConsentTextVersionView` SHAPE, read off `lib/pdpl/consent-text-api.ts`.
               * My first fixture invented `bodyAr`/`version`/`publishedByName`, the page threw, and
               * the error boundary replaced the shell — which the screenshot caught and the
               * assertions did not.
               */
              inForce: {
                id: 'ct-1',
                versionNumber: 1,
                purposeAr:
                  'نصّ تجريبي — يكتب كل مكتب نصّه الخاص، ويحلّ محلّ هذا النصّ.',
                purposeEn: null,
                dataCategoriesAr: 'نصّ تجريبي — فئات البيانات.',
                dataCategoriesEn: null,
                sharingPartiesAr: 'نصّ تجريبي — الجهات.',
                sharingPartiesEn: null,
                publishedAt: '2026-12-10T09:00:00.000Z',
                publishedByNameShown: 'رامي ناصر',
              },
              series: [],
            },
          })
        : route.fallback(),
    );
    await page.goto('/consent-text');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    /*
     * ⛔ THE REFUSAL IS ASSERTED ABSENT, anchored on the screen's own heading — a bare absence
     * would be satisfied by a page that failed to render, which is what `check:absence` refuses.
     */
    /*
     * 🔴 THE SCREEN'S OWN HEADING BY TEXT, NOT «any `<h1>`» — and this is the finding the
     * screenshot caught. My first version asserted `getByRole('heading', { level: 1 })` and a
     * zero count for the refusal, and it PASSED over «This page couldn't load»: that error page
     * IS an `<h1>`, and an Arabic string is trivially absent from it. A green test over a broken
     * screen is the exact defect decision 199 exists to end, produced by the test I wrote to
     * prove the opposite.
     *
     * ⚠️ The cause was the fixture, not the product: the view is `{ inForce, series }` and I
     * mocked `versions`, so the page threw and the error boundary replaced the shell.
     */
    await expect(
      page.getByRole('heading', { level: 1, name: 'نصّ الموافقة' }),
    ).toBeVisible();
    await expectNone(page.getByText('ليست لديك صلاحية'), page.locator('main'));
    // The seeded sample text really is on screen, which is the second half of item 9.
    /*
     * ⚠️ THE PURPOSE SENTENCE, NOT THE BARE MARK. «نصّ تجريبي» opens all THREE sample fields —
     * purpose, data categories, sharing parties — so matching it resolved to three elements and
     * Playwright refused in strict mode. ⛔ Not `.first()`, which is an index into identically
     * prefixed text and the shape this repository has recorded pointing at the wrong one.
     */
    await expect(
      page.getByText(
        'نصّ تجريبي — يكتب كل مكتب نصّه الخاص، ويحلّ محلّ هذا النصّ.',
      ),
    ).toBeVisible();

    await shot(page, 'item-09-consent-text');
  });
});

test.describe('item 10 — /settings/customer-import is a stepped screen', () => {
  test('four steps, an Arabic file control, and a mapping TABLE', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.route(
      'http://localhost:4000/imports/customers/batches**',
      (route) => route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/settings/customer-import');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    await expect(page.locator('[data-import-steps]')).toBeVisible();

    /*
     * 🔴 ONE STEP AT A TIME SINCE MESSAGE 73 ROW 4, so each of this test's three claims is now
     * asserted on the step that holds it. §0c: *«The stepper is drawn and all four sections are
     * open underneath in one long page.»* ⟶ The chain was right and the page under it was the
     * long page it had always been, which is why pressing a step is now part of reaching a
     * control — exactly as it is for a reader.
     */
    await page.getByTestId('import-step-file').click();

    /*
     * ⛔ THE BROWSER'S OWN ENGLISH IS ASSERTED ABSENT, anchored on the Arabic control that
     * replaced it. «Choose File» and «No file chosen» are drawn by the browser inside
     * `<input type="file">` and no stylesheet can reach them — which is why the native control is
     * clipped out of view and a `Button` opens it.
     */
    await expect(page.getByTestId('import-file-choose')).toBeVisible();
    await expectNone(page.getByText('No file chosen'), page.locator('main'));

    await page.getByTestId('import-step-mapping').click();

    // The mapping is a table of «our field · their column», not eight labels laid out by nothing.
    await expect(
      page.getByRole('columnheader', { name: 'الحقل عندنا' }),
    ).toBeVisible();
    /*
     * ⚠️ BY ROLE, NOT BY TEXT. «العمود في ملفك» is the column HEADING and it is also inside the
     * mapping hint above the table, so a text locator resolved to two elements. A column header
     * is what this claim is about.
     */
    await expect(
      page.getByRole('columnheader', { name: 'العمود في ملفك' }),
    ).toBeVisible();

    await shot(page, 'item-10-customer-import');
  });
});

test.describe('item 11 — /settings/insurance-lines', () => {
  test('Arabic first, no code column, and the standard note said once', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.route('http://localhost:4000/insurance-lines**', (route) =>
      route.fulfill({
        status: 200,
        json: [
          {
            id: 'l1',
            code: 'MOTOR_TPL_COMPULSORY',
            nameEn: 'Motor third-party liability',
            nameAr: 'المسؤولية المدنية للمركبات',
            category: 'GENERAL',
            isStandard: true,
          },
          {
            id: 'l2',
            code: null,
            nameEn: 'Office add-on cover',
            nameAr: 'تغطية إضافية للمكتب',
            category: 'GENERAL',
            isStandard: false,
          },
        ],
      }),
    );
    await page.goto('/settings/insurance-lines');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    // ⛔ The machine code is gone, anchored on the row that used to carry it.
    const std = page.locator('[data-pipeline-row="l1"]');
    await expect(std).toBeVisible();
    await expect(std).not.toContainText('MOTOR_TPL_COMPULSORY');

    // The note, once — not once per standard row.
    await expect(page.getByTestId('line-admin-standard-note')).toHaveCount(1);

    await shot(page, 'item-11-insurance-lines');
  });
});

test.describe('item 12 — /audit-trail', () => {
  const COMPLIANCE = ['COMPLIANCE_OFFICER'];

  test('the entity field is a two-step chooser, and no native date input is left', async ({
    page,
  }) => {
    await shotAuth(page, COMPLIANCE);
    await page.route('http://localhost:4000/audit-trail**', (route) =>
      route.fulfill({
        status: 200,
        /* ⚠️ ALL FOUR FIELDS: `Paginated<T>` requires `page` and `pageSize` too, and my first
           fixtures omitted them -- which is how a NaN paging bar («عرض ليس رقما-ليس رقما») got
           into item 13's screenshot. A fixture that does not match the contract is the
           recorded «the spec carried the defect faithfully» class. */
        json: { items: [], total: 0, page: 0, pageSize: 25 },
      }),
    );
    /*
     * ⚠️ REGISTERED AFTER THE GLOB ABOVE, WHICH IS THE WHOLE POINT: `page.route` MATCHES IN
     * REVERSE REGISTRATION ORDER, so `/audit-trail**` would otherwise swallow this and answer the
     * type list with a PAGED ENVELOPE. The recorded trap, twice in message 71.
     */
    await page.route('http://localhost:4000/audit-trail/entity-types', (route) =>
      route.fulfill({ status: 200, json: ['Policy', 'Customer', 'DisposalBatch'] }),
    );
    await page.goto('/audit-trail');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    /*
     * ⛔ THE CHOOSER APPEARS ONLY ONCE A TYPE IS CHOSEN, which is the «empty picker is a control
     * that cannot be used» rule — so its absence here is asserted first, anchored on the type
     * field that drives it.
     */
    await expect(page.getByLabel('نوع الكيان')).toBeVisible();
    await expect(page.locator('[data-audit-choose-customer]')).toHaveCount(0);

    await page.getByLabel('نوع الكيان').selectOption('Policy');
    await expect(page.locator('[data-audit-choose-customer]')).toBeVisible();

    /*
     * 🔴 INVERTED 14 DECEMBER, AND THIS ASSERTION WAS THE DEFECT.
     *
     * It read `await expect(page.getByLabel('معرّف الكيان')).toBeVisible()` under the heading «AND
     * THE IDENTIFIER BOX IS STILL THERE», and it was true of what message 72 built: the chooser
     * filled the box rather than replacing it, because three of the eighteen types had a picker
     * and the box was the only way to the other fifteen. ⟶ Message 72 then built
     * `GET /audit-trail/record-choices` for all eighteen, and the box stopped being a way through
     * and stayed as the thing the owner's walk names: «ولسا بده معرفات».
     *
     * ⛔ So the box must be ABSENT. Anchored on the chooser from the same render, so this cannot
     * pass against a page that failed to hydrate.
     */
    await expectNone(
      page.getByLabel('معرّف الكيان'),
      page.locator('[data-audit-choose-customer]'),
    );

    /*
     * Item 12's other half: every date control on this screen is the design system's, which means
     * it ECHOES what it understood. ⚠️ The claim is not a COUNT of date inputs — my first version
     * asserted three because the source has three occurrences, and the third is inside a comment.
     * What matters is that setting a date produces the echo, which a bare `<input type="date">`
     * does not.
     */
    const dates = page.locator('input[type="date"]');
    const dateCount = await anchoredCount(dates);
    expect(dateCount).toBeGreaterThan(0);
    await dates.first().fill('2026-03-04');
    await expect(page.locator('[data-date-echo]').first()).toBeVisible();

    await shot(page, 'item-12-audit-trail');
  });
});

test.describe('item 13 — /customers is not a dead end for the administrator', () => {
  /*
   * 🔴 THE MEASUREMENT REVERSED MY FIRST ANSWER, which is the finding worth keeping.
   *
   * Her two options are «this role reads all customers» or «the screen is not in this role's
   * navigation». Measured: `customer.all-owners.read` is what unfilters the list, and of the
   * three roles holding `customer.read` without it only the SALES officer can create a customer
   * — so I took option two and removed the destination. That was WRONG:
   * `legacy-import.service.ts` stamps `ownerUserId: actorUserId`, so an administrator who imports
   * a back-book OWNS every row of it, and `home-launcher.spec.ts` already recorded that argument
   * beside the destination I was deleting.
   *
   * ⛔ And option one is refused for its own reason: decision 170 ruling 1 is about a screen's
   * GATE, and `customer.read` already opens this one. Widening the SCOPE code would hand a sales
   * officer the whole office's book.
   *
   * ⟶ So what is fixed is the dead end she actually met.
   */
  test('the empty own-book says where this reader’s customers come from', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.route('http://localhost:4000/customers**', (route) =>
      route.fulfill({
        status: 200,
        /* ⚠️ ALL FOUR FIELDS: `Paginated<T>` requires `page` and `pageSize` too, and my first
           fixtures omitted them -- which is how a NaN paging bar («عرض ليس رقما-ليس رقما») got
           into item 13's screenshot. A fixture that does not match the contract is the
           recorded «the spec carried the defect faithfully» class. */
        json: { items: [], total: 0, page: 0, pageSize: 25 },
      }),
    );
    await page.goto('/customers');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    await expect(
      page.getByText(
        'لا يوجد عملاء مسندون إليك. العملاء الذين تستوردهم من «استيراد العملاء» يُسنَدون إليك.',
      ),
    ).toBeVisible();

    await shot(page, 'item-13-customers-empty');
  });

  test('…and a reader who cannot import still gets the bare fact', async ({
    page,
  }) => {
    /*
     * ⛔ THE OTHER DIRECTION. The added clause is a FACT about how this reader comes to own rows,
     * so it must not be shown to somebody for whom it is false: a sales officer holds no
     * `customer.bulk-import`, and telling them to import would be advice they cannot take.
     */
    await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
    await page.route('http://localhost:4000/customers**', (route) =>
      route.fulfill({
        status: 200,
        /* ⚠️ ALL FOUR FIELDS: `Paginated<T>` requires `page` and `pageSize` too, and my first
           fixtures omitted them -- which is how a NaN paging bar («عرض ليس رقما-ليس رقما») got
           into item 13's screenshot. A fixture that does not match the contract is the
           recorded «the spec carried the defect faithfully» class. */
        json: { items: [], total: 0, page: 0, pageSize: 25 },
      }),
    );
    await page.goto('/customers');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    await expect(page.getByText('لا يوجد عملاء مسندون إليك')).toBeVisible();
    await expectNone(page.getByText('استيراد العملاء»'), page.locator('main'));
  });
});

test.describe('item 14 — the five small ones', () => {
  test('vendors: the search button does not fill its track, and «النوع» is said once', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.route('http://localhost:4000/vendors**', (route) =>
      route.fulfill({
        status: 200,
        json: [
          {
            id: 'v1',
            name: 'القمّة للوازم المكتبية',
            vendorType: 'other',
            riskTier: null,
            isActive: true,
          },
        ],
      }),
    );
    await page.goto('/vendors');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    /*
     * «the search button is half the screen wide» — `FilterBar` is a grid, so a child fills its
     * column unless told not to. ⚠️ A BOUND, not an equality: what is wrong is a button the width
     * of a table, and a design system that retunes its button padding must not fail this.
     */
    const search = page.getByRole('button', { name: 'بحث' });
    const box = await search.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThan(220);

    /*
     * ⛔ «النوع» ONCE. It was the column heading AND every row's stage badge, so a register of
     * twelve vendors printed the heading twelve times beside the column already headed with it.
     */
    /*
     * ⚠️ SCOPED TO THE TABLE. «النوع» is also the create panel's own field label, which is a
     * different control on a different surface and legitimately carries the word — my first
     * version counted the page and found two.
     */
    /*
     * ⚠️ THE CLAIM IS ABOUT THE ROWS, NOT A PAGE-WIDE COUNT. «النوع» is a column heading here, a
     * field label in the create panel, and a heading again in the row panel — all legitimate, and
     * my first two versions counted them and failed on a correct screen. What item 14 names is
     * the SECOND column: «the «النوع» column appears twice and the second prints the word «النوع»
     * on every row».
     */
    /*
     * ⛔ AND NO ROW REPEATS IT, which is the actual claim: the word was the column heading AND
     * every row's stage badge, so a register of twelve vendors printed the heading twelve times
     * beside the column already headed with it. Anchored on the row being there at all.
     */
    const row = page.locator('[data-pipeline-row="v1"]');
    await expect(row).toBeVisible();
    await expect(row.getByText('النوع', { exact: true })).toHaveCount(0);

    await shot(page, 'item-14-vendors');
  });

  test('insurers: the search, the filter and the submit share one baseline', async ({
    page,
  }) => {
    await shotAuth(page, ADMIN);
    await page.route('http://localhost:4000/insurers**', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/insurers');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    /*
     * «search box, button and filter on three different baselines» — the recorded flex-row defect.
     * `FilterBar` is a grid with `align-items: end`, so the three BOTTOM edges agree. ⚠️ Measured
     * with a one-pixel tolerance rather than exact equality: sub-pixel layout is the browser's
     * business and this claim is about three controls sitting on a line.
     */
    const bottoms = await Promise.all(
      /*
       * ⚠️ SCOPED TO THE FILTER BAR. My first version read `getByLabel('بحث')` page-wide and
       * matched the RAIL's own search box 91px away — a locator that leaves the surface under
       * test measures the shell instead.
       */
      [
        page.locator('[data-filter-bar] input').first(),
        page.locator('[data-status-filter]'),
        page.locator('[data-filter-bar] button[type="submit"]'),
      ].map(async (l) => {
        const b = await l.boundingBox();
        expect(b).not.toBeNull();
        return Math.round(b!.y + b!.height);
      }),
    );
    expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThanOrEqual(1);

    await shot(page, 'item-14-insurers');
  });

  test('incidents: the intro is one sentence, not the chain written out', async ({
    page,
  }) => {
    await shotAuth(page, ['COMPLIANCE_OFFICER']);
    await page.route('http://localhost:4000/incidents**', (route) =>
      route.fulfill({ status: 200, json: [] }),
    );
    await page.goto('/incidents');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    await expect(
      page.getByText(
        'سجل حوادث أمن المعلومات وحماية البيانات. كل حادثة تُتابَع عبر المراحل أدناه حتى الإغلاق.',
      ),
    ).toBeVisible();
    /* ⛔ The arrow chain is gone, anchored on the sentence that replaced it. */
    await expectNone(page.getByText('← جرى احتواؤه'), page.locator('main'));

    await shot(page, 'item-14-incidents');
  });
});
