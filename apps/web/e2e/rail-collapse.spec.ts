import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import { mockEmptyLeadPipeline } from './support/leads-pipeline-fixture';
import { anchoredCount } from './support/anchored';

/*
 * THE COLLAPSIBLE RAIL AND ITS ANIMATED GROUPS — owner message 65 §3, decision 183 ruling 5.
 *
 * §3's own list of what has to be true: *«The sidebar collapses and opens with its groups
 * animated (about 320 ms, ease-out), remembers its state per person, and works with the keyboard
 * and a screen reader; the top bar carries the office name (already on the wire), the user, the
 * bell and the language. Right-to-left first, and the English layout mirrors correctly.»*
 *
 * And its tests: *«collapse/expand persists across a reload · keyboard reaches every item · RTL
 * and LTR snapshots of the frame · the whole Playwright suite still passes on behaviour.»*
 *
 * ⚠️ THE FIXTURE CARRIES `roleNames` AND `organizationName`. The first is the recorded trap —
 * a fixture without it makes `user.roleNames.length` throw and the shell renders «This page
 * couldn't load», which reads as a product defect and is a stale mock. The second is this
 * batch's: the top bar renders the office name now, and a fixture without it tests a bar with a
 * hole in it rather than the bar.
 */

const ROLES = ['BRANCH_DEPARTMENT_MANAGER'];

const ME = {
  id: 'user-mgr',
  email: 'manager@ibms.test',
  fullName: 'Branch Manager',
  languagePreference: 'EN',
  roles: ROLES,
  roleNames: ROLES.map((r) => ({ ar: r, en: r })),
  permissions: permissionsForRoles(ROLES),
  mfaEnabled: true,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  department: { name: 'Claims', nameAr: 'المطالبات' },
  organizationName: { ar: 'مكتب النور للوساطة', en: 'Al Nour Brokerage' },
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function openApp(page: Page, language: 'AR' | 'EN' = 'EN'): Promise<void> {
  await page.addInitScript((lang) => {
    // ⚠️ `ibms.languagePreference` — READ off `language-context.tsx`'s own STORAGE_KEY, not
    // guessed. A wrong key is silently ignored and every «in AR» test would run in English.
    window.localStorage.setItem('ibms.languagePreference', lang as string);
  }, language);
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({ status: 200, json: { ...ME, languagePreference: language } }),
  );
  /*
   * 🔴 THE PIPELINE ENVELOPE, NOT A BARE ARRAY. This read used to answer `Lead[]` and owner
   * message 66 §3 made it a PAGED envelope — and this spec went on mocking `[]`, so `/leads` threw,
   * which unmounted the whole tree INCLUDING THE SHELL this file is about. The symptom was a
   * missing `<nav>` landmark and dead controls, not an empty table. See
   * `support/leads-pipeline-fixture.ts`.
   */
  await mockEmptyLeadPipeline(page);
  await page.goto('/leads');
  await expect(rail(page)).toBeVisible();
}

/** The rail by its own accessible name in EITHER language — the recorded locator rule. */
function rail(page: Page) {
  return page.getByRole('navigation', { name: /^(Primary|التنقّل الرئيسي)$/ });
}

function toggle(page: Page) {
  return page.locator('[data-rail-toggle]');
}

test.describe('the rail collapses and remembers it', () => {
  test('collapse and expand persist across a reload', async ({ page }) => {
    await openApp(page);

    // NON-VACUITY FIRST: it starts expanded, or «collapsed» below proves nothing.
    await expect(rail(page)).toHaveAttribute('data-rail-collapsed', 'false');

    await toggle(page).click();
    await expect(rail(page)).toHaveAttribute('data-rail-collapsed', 'true');

    /*
     * THE RELOAD IS THE WHOLE TEST. §3 says «remembers its state per person», and a boolean held
     * in `useState` passes every assertion above and loses the decision here. `localStorage` plus
     * `useSyncExternalStore` is what survives — see `nav-rail-collapsed.ts` for why neither a
     * `useState` initialiser nor a mount effect is available.
     */
    await page.reload();
    await expect(rail(page)).toHaveAttribute('data-rail-collapsed', 'true');

    // And back, so the memory is not a one-way latch.
    await toggle(page).click();
    await expect(rail(page)).toHaveAttribute('data-rail-collapsed', 'false');
    await page.reload();
    await expect(rail(page)).toHaveAttribute('data-rail-collapsed', 'false');
  });

  /*
   * 🔴 THE TEST THAT CATCHES WHAT THE OTHER ELEVEN MISSED — owner decision 195, §2 item 6.
   *
   * The owner's walk of 10 December reports the rail does not collapse at all — *«لسا السايد بار
   * الي فيه القوائم ما بينطوي مثل ما طلبت»* — and every test in this file passed throughout.
   * ⟶ **The control worked and was off the screen.** The rail was the scroller, the toggle was
   * its last child, and a Branch/Department Manager's rail is 43 links plus eleven headings, so
   * the control sat below the fold at the initial scroll position.
   *
   * ⚠️ `toBeVisible()` CANNOT SEE THIS, which is why the existing tests are no help: Playwright's
   * visibility is "has a non-empty bounding box and is not `visibility:hidden`", and an element
   * scrolled out of its container's view has both. Its own click would have SCROLLED IT INTO VIEW
   * first, so even the click-through tests passed.
   *
   * ⟶ So this measures GEOMETRY: the toggle's box against the viewport's, at the scroll position
   *   the reader arrives at. That is the only question the report is about.
   *
   * ⚠️ AND THE ROLE IS LOAD-BEARING. `ME` is a BRANCH_DEPARTMENT_MANAGER precisely because that
   * is the rail that overflows; a narrowly-permissioned fixture has a short rail and would pass
   * against the defect. The link count is asserted FIRST for that reason — without it this test
   * could go quietly vacuous the day the nav is pruned, and report a fixed control on a rail that
   * never overflowed.
   */
  test('the collapse control is on screen without scrolling the rail', async ({ page }) => {
    await openApp(page);

    /*
     * NON-VACUITY, AND IT IS COUNTED RATHER THAN MEASURED — which is the difference between a
     * floor that survives the plant and one that fires in its place.
     *
     * The first version asked whether `[data-nav-scroll]` overflows. ⚠️ That is a property of the
     * FIX, not of the defect: plant the old layout back and that element does not exist at all, so
     * the floor failed and the geometry assertion below never ran — the test would have reported
     * «the fixture role must have a rail that overflows» for a defect that is nothing of the kind.
     * ⟶ A non-vacuity floor must hold under the plant, or it fires in place of the assertion it
     *   was written to protect.
     *
     * ⟶ The precondition that actually makes this defect possible is "enough items that the foot
     *   of the rail is past the fold", and the item COUNT says that without depending on which
     *   element is the scroller.
     *
     * ⚠️ AND IT IS A CSS LOCATOR, NOT `getByRole('link')` — measured, that reads **12** here and
     * not 43. A closed group keeps its links in the DOM and marks the wrapper `inert`, which
     * takes them out of the accessibility tree, so a role query counts only the open group's. The
     * links are all still laid out and all still contribute the height this test is about, so
     * `a[href]` is the honest denominator. 30 is well under the Manager's measured 43 and well
     * over any narrow role, so a nav prune moves the figure rather than silently voiding the test.
     */
    const links = rail(page).locator('a[href]');
    // `anchoredCount`, not `.count()` — `test/e2e-anchored-reads.test.ts` refuses the bare read by
    // name, because before render it answers 0 and a floor of 30 would then fail for the wrong
    // reason. The anchor is the rail's own brand link, which is up before any group is.
    const linkCount = await anchoredCount(links, rail(page).getByRole('link').first());
    expect(linkCount, 'the fixture role must have a long rail for this to prove anything')
      .toBeGreaterThanOrEqual(30);

    /*
     * 🔴 AND THE GROUPS HAVE TO BE OPEN, WHICH IS THE SECOND THING THE FIRST VERSION GOT WRONG.
     *
     * Planted the old layout back (the rail as the scroller, the links region not a scroller),
     * rebuilt, and this test still PASSED — because a closed group's region is
     * `grid-template-rows: 0fr`, so it contributes NO height. In the default state one group is
     * open and the rail fits inside 720px either way.
     *
     * ⟶ So the defect only appears in the state the owner was actually in: a manager who has
     *   opened the groups to find their way around. Opening them is the reproduction, not setup.
     */
    const headings = rail(page).locator('[data-nav-group-toggle]');
    const groupCount = await anchoredCount(headings);
    expect(groupCount, 'the fixture role must have groups to open').toBeGreaterThanOrEqual(5);
    for (let i = 0; i < groupCount; i += 1) {
      const heading = headings.nth(i);
      if ((await heading.getAttribute('aria-expanded')) === 'false') await heading.click();
    }
    // Every group really is open, or the height this test depends on was never added.
    await expect(rail(page).locator('[data-nav-group-toggle][aria-expanded="false"]')).toHaveCount(0);

    const box = await toggle(page).boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    if (!box || !viewport) throw new Error('no box');

    // The whole control, inside the viewport, before anybody scrolls anything.
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);

    /*
     * And the words are on screen, not only in `aria-label`. A sighted reader scanning the rail
     * for «طيّ القائمة» found nothing before this, which is what the walk reports — so the
     * accessible-name test two cases down is not sufficient on its own.
     */
    await expect(toggle(page)).toContainText('Collapse the sidebar');
  });

  test('the control says what pressing it will do, in each state', async ({ page }) => {
    await openApp(page);
    // ⛔ ONE label would announce «collapse» while it expands. Two keys, two states.
    await expect(toggle(page)).toHaveAccessibleName('Collapse the sidebar');
    await toggle(page).click();
    await expect(toggle(page)).toHaveAccessibleName('Expand the sidebar');
  });

  test('a collapsed rail keeps every link NAMED, though the words are gone', async ({ page }) => {
    await openApp(page);
    const leads = rail(page).getByRole('link', { name: 'Leads' });
    await expect(leads).toBeVisible();

    await toggle(page).click();

    /*
     * 🔴 THE HALF A «hide the labels» CHANGE GETS WRONG.
     *
     * `navLabelHiddenStyle` takes the words out of the accessibility tree as well as off the
     * screen — deliberately, so an icon-only rail does not announce fifty words nobody can see.
     * The icon inside each link is already `aria-hidden`. So without the `aria-label` the rail
     * would be sixty links whose accessible name is the empty string.
     *
     * This asserts the link is still FINDABLE BY NAME after the collapse, which is the only
     * assertion that can tell those two states apart.
     */
    await expect(rail(page).getByRole('link', { name: 'Leads' })).toBeVisible();
    // And the visible text really is gone, or the assertion above is just the label showing.
    await expect(rail(page).locator('[data-nav-group-region] span').first()).toBeHidden();
  });
});

test.describe('the groups open as a disclosure', () => {
  test('the heading is a control that says whether its group is open', async ({ page }) => {
    await openApp(page);
    const group = page.locator('[data-nav-group-toggle]').first();
    const key = await group.getAttribute('data-nav-group-toggle');
    const region = page.locator(`[data-nav-group-region="${key}"]`);

    const openAtFirst = (await group.getAttribute('aria-expanded')) === 'true';
    // `aria-controls` must actually resolve, or the pattern is decoration.
    await expect(group).toHaveAttribute('aria-controls', `nav-group-${key}`);
    await expect(region).toHaveCount(1);

    await group.click();
    await expect(group).toHaveAttribute('aria-expanded', String(!openAtFirst));
    await expect(region).toHaveAttribute('data-open', String(!openAtFirst));
  });

  test('a closed group keeps its links OUT of the tab order', async ({ page }) => {
    await openApp(page);
    /*
     * ⛔ THE PRICE OF THE ANIMATION, AND THE ASSERTION THAT MAKES IT SAFE.
     *
     * `<details>` removed its content from the DOM-layout entirely when closed. A
     * `grid-template-rows: 0fr` region cannot — the child has to stay in the layout for the
     * transition to have two values to move between — so the links are still THERE while the
     * group is shut, and Tab would walk them. `inert` on the inner wrapper is what stops it.
     */
    const group = page.locator('[data-nav-group-toggle]').first();
    const key = await group.getAttribute('data-nav-group-toggle');
    if ((await group.getAttribute('aria-expanded')) === 'true') await group.click();
    await expect(group).toHaveAttribute('aria-expanded', 'false');

    const inner = page.locator(`[data-nav-group-region="${key}"] > div`);
    await expect(inner).toHaveAttribute('inert', '');
  });

  test('every group heading and every open link is reachable by keyboard', async ({ page }) => {
    await openApp(page);
    /*
     * §3's «keyboard reaches every item». Walked by TABBING rather than by asserting
     * `tabindex`, because an element can carry a correct `tabindex` and still be unreachable —
     * behind a scroll container, under a scrim, or inside an `inert` subtree.
     */
    const headings = await page.locator('[data-nav-group-toggle]').all();
    const expectedKeys = await Promise.all(
      headings.map((h) => h.getAttribute('data-nav-group-toggle')),
    );
    // Non-vacuity: this rail really has groups, or the walk below proves nothing.
    expect(expectedKeys.length).toBeGreaterThan(5);

    /*
     * ⚠️ THE BUDGET IS 240 PRESSES, AND THE FIRST VERSION'S 60 WAS NOT ENOUGH — which the test
     * caught by failing on the COLLAPSE CONTROL, not on a group. A broadly-permissioned manager's
     * rail carries 43 links plus eleven headings plus the brand, the search box and the security
     * link, and the collapse control is the LAST focusable thing in it. A walk that stops at 60
     * never reaches it and would have reported «keyboard reaches every item» having checked the
     * first third of the rail.
     */
    const reached = new Set<string>();
    let sawToggle = false;
    for (let i = 0; i < 240; i += 1) {
      await page.keyboard.press('Tab');
      const hook = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) return null;
        if (el.hasAttribute('data-rail-toggle')) return 'RAIL_TOGGLE';
        const group = el.getAttribute('data-nav-group-toggle');
        if (group) return `GROUP:${group}`;
        return el.tagName === 'A' ? `LINK:${el.getAttribute('href')}` : null;
      });
      if (hook === 'RAIL_TOGGLE') sawToggle = true;
      else if (hook) reached.add(hook);
    }

    // EVERY group heading, named individually — not «more than five of them».
    for (const key of expectedKeys) {
      expect(reached, `the «${key}» group heading is not reachable by keyboard`).toContain(
        `GROUP:${key}`,
      );
    }
    expect(sawToggle, 'the collapse control is not reachable by keyboard').toBe(true);
    // And the links inside the OPEN groups are reachable too.
    expect([...reached].filter((h) => h.startsWith('LINK:')).length).toBeGreaterThan(3);
  });
});

test.describe('the frame, in both directions', () => {
  for (const language of ['AR', 'EN'] as const) {
    test(`the top bar carries the office name in ${language}`, async ({ page }) => {
      await openApp(page, language);
      /*
       * OWNER MESSAGE 65 §3 — the office name is in the TOP BAR now, moved from the rail's brand
       * lockup. `AppNav.tsx`'s note records why: §3 names the bar, and a collapsed rail fades its
       * words out, so the office name would have vanished exactly when the rail got narrow.
       *
       * ⛔ AND IT IS IN ONE PLACE. The assertion is a COUNT of 1, not a presence — a second copy
       * in the rail would satisfy `toBeVisible` and is the one-fact-two-homes defect decision 153
       * ruling 1 removed from the opportunity card.
       */
      const name = page.locator('[data-organization-name]');
      await expect(name).toHaveCount(1);
      await expect(name).toHaveText(
        language === 'AR' ? 'مكتب النور للوساطة' : 'Al Nour Brokerage',
      );
    });

    test(`the frame mirrors correctly in ${language}`, async ({ page }) => {
      await openApp(page, language);
      /*
       * §3's «Right-to-left first, and the English layout mirrors correctly.»
       *
       * ⚠️ MEASURED FROM GEOMETRY, NOT FROM A SCREENSHOT. A pixel snapshot of the frame would
       * fail on a font hint or a scrollbar width and would not say which side the rail is on.
       * What «mirrors» MEANS is that the rail sits at the reader's START edge: the right in
       * Arabic, the left in English. That is one number and it is the one that can be wrong.
       */
      const railBox = await rail(page).boundingBox();
      const viewport = page.viewportSize();
      expect(railBox).not.toBeNull();
      expect(viewport).not.toBeNull();
      const centre = (viewport as { width: number }).width / 2;
      const railCentre = (railBox as { x: number; width: number }).x +
        (railBox as { width: number }).width / 2;
      if (language === 'AR') {
        expect(railCentre, 'the rail must sit on the RIGHT in Arabic').toBeGreaterThan(centre);
      } else {
        expect(railCentre, 'the rail must sit on the LEFT in English').toBeLessThan(centre);
      }
      // And the document really is in the direction being tested, or the check above is vacuous.
      await expect(page.locator('html')).toHaveAttribute(
        'dir',
        language === 'AR' ? 'rtl' : 'ltr',
      );
    });

    test(`the collapsed rail is narrower and stays on the same edge in ${language}`, async ({
      page,
    }) => {
      await openApp(page, language);
      const before = await rail(page).boundingBox();
      await toggle(page).click();
      await expect(rail(page)).toHaveAttribute('data-rail-collapsed', 'true');
      // The width transition is 320ms; wait for the box to settle rather than for a timer.
      await expect
        .poll(async () => (await rail(page).boundingBox())?.width ?? 0)
        .toBeLessThan((before as { width: number }).width);

      const after = await rail(page).boundingBox();
      const viewport = page.viewportSize();
      const centre = (viewport as { width: number }).width / 2;
      const railCentre = (after as { x: number; width: number }).x +
        (after as { width: number }).width / 2;
      // ⚠️ Collapsing must not move the rail to the other edge, which a physical `left`/`right`
      // in the collapsed style would do under one direction and not the other.
      if (language === 'AR') expect(railCentre).toBeGreaterThan(centre);
      else expect(railCentre).toBeLessThan(centre);
    });
  }
});
