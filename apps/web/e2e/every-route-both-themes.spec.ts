import { expect, test, type Page } from '@playwright/test';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { permissionsForRoles } from './fixtures/role-permissions';

/*
 * §8's PROOF: EVERY ROUTE, IN BOTH THEMES — owner message 70.
 *
 * ## 🔴 THE MEASUREMENT THAT MADE THIS NECESSARY
 *
 * Of the 111 routes under `app/(app)/`, 109 are visited by some spec and exactly **ONE** is
 * visited by a spec that also exercises the dark theme. So «it works in dark» rested on one
 * screen — and her walk is specific about where it did not: *«برامج التأمين الوانها في الوضع
 * الداكن مش واضحة نهائيا يعني لون الديف رمادي و اللون الخط ابيض»*.
 *
 * ## ⟶ WHAT IT ASSERTS, AND WHY THIS AND NOT axe
 *
 * Her defect has a precise signature, and it is the one a static gate cannot see: an element that
 * declares NO background renders with the USER AGENT'S OWN grey, which no theme token touches, and
 * inherits the page's near-white ink. `check:ua-default-surfaces` catches it in the one place it
 * can — a `.styles.ts` object — and its own header records the limit: *«a `.styles.ts` file cannot
 * know its own element»*. This reads the painted pixels instead.
 *
 * ⛔ NOT a full axe run per route per theme. 222 axe passes is twenty minutes of CI for a question
 * axe answers badly here: with no fixture data most screens render an error state, so an axe pass
 * would mostly measure the error state twice. `test:a11y` already runs 92 real axe assertions on
 * screens with their data mocked. What is missing is BREADTH, which is what this adds.
 *
 * ## ⚠️ THE ROUTE LIST IS READ FROM THE FILESYSTEM, NEVER TYPED
 *
 * A hand-written list of 111 routes is a list that goes stale the first time somebody adds a
 * screen — and this file's whole claim is «every route». ⟶ It walks `app/(app)/` for `page.tsx`,
 * so a new screen joins this sweep by existing.
 *
 * ⛔ AND A `[param]` ROUTE IS SKIPPED, with the reason: there is no id to put in it that would
 * resolve against a catch-all mock, and a `[id]` segment visited literally renders the
 * record-not-found state — which is a real state, but not the one this sweep is about, and it
 * would make the figure «111» a claim about 101 screens and ten error pages.
 */
const APP = join(__dirname, '..', 'app', '(app)');

function routesUnder(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (entry === 'page.tsx') {
      out.push(prefix === '' ? '/' : prefix);
      continue;
    }
    if (!statSync(full).isDirectory()) continue;
    // ⛔ A grouping folder `(x)` contributes no path segment; a `[param]` is skipped — see above.
    if (entry.startsWith('[')) continue;
    const next = entry.startsWith('(') ? prefix : `${prefix}/${entry}`;
    out.push(...routesUnder(full, next));
  }
  return out;
}

const ROUTES = routesUnder(APP).sort();

/*
 * ⚠️ ONE READER WHO HOLDS EVERYTHING, AND IT IS THE RIGHT CHOICE HERE RATHER THAN A SHORTCUT. This
 * sweep is about PAINT, not about permissions — decision 170's gating is asserted screen by screen
 * in the specs that own each one, and a reader refused a screen paints a refusal, which would make
 * this measure the refusal's colours 111 times.
 */
const ALL_ROLES = [
  'OFFICE_ADMINISTRATOR',
  'SYSTEM_SECURITY_ADMINISTRATOR',
  'COMPLIANCE_OFFICER',
  'DATA_PROTECTION_OFFICER',
  'BRANCH_DEPARTMENT_MANAGER',
  'EXECUTIVE_MANAGEMENT',
  'FINANCE_COLLECTIONS_OFFICER',
  'SALES_RELATIONSHIP_OFFICER',
  'CUSTOMER_SERVICE_OFFICER',
  'EXTERNAL_AUDITOR',
  /*
   * ⛔ NO `PLATFORM_OPERATOR`, AND IT IS A CORRECTNESS POINT RATHER THAN A TRIM. Platform staff
   * have no brokerage office — `organizationType` is `PROVIDER` for them — so a reader holding
   * platform codes INSIDE a `BROKERAGE_OFFICE` is a state this product cannot produce. My first
   * version included it and `/` threw during render («Cannot read properties of undefined (reading
   * 'length')») before any request was made, which is the home screen meeting a combination that
   * does not exist. ⟶ Inventing an impossible reader to widen a sweep makes the sweep measure
   * something nobody can see.
   */
];

const ME = {
  id: 'sweep-user',
  email: 'sweep@ibms.test',
  fullName: 'Sweep Reader',
  roles: ALL_ROLES,
  /*
   * ⚠️ `roleNames` IS NOT OPTIONAL, AND LEAVING IT OUT IS WHY `/` THREW. The home screen reads
   * `user.roleNames.length` directly, so a mock without the field raises «Cannot read properties
   * of undefined (reading 'length')» DURING RENDER — before any request — and the error boundary
   * then replaces the whole tree, SHELL INCLUDED. `home.spec.ts` carries the same warning in its
   * own words, which is where this shape is copied from rather than guessed.
   */
  roleNames: ALL_ROLES.map((r) => ({ ar: `عربي ${r}`, en: `Name of ${r}` })),
  permissions: permissionsForRoles(ALL_ROLES),
  organizationId: 'org-1',
  organizationName: { en: 'Test Office', ar: 'مكتب الاختبار' },
  organizationType: 'BROKERAGE_OFFICE',
  mfaEnabled: true,
  mustChangePassword: false,
  languagePreference: 'AR',
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function signIn(page: Page) {
  /*
   * A CATCH-ALL that answers every api read with an empty array. ⚠️ Some screens expect an
   * envelope and will render their own load-error state instead — which is FINE for this sweep and
   * is the reason it asserts paint rather than content: an error state is still a surface, and a
   * surface that shows the user agent's grey shows it in either case.
   */
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'token' } }),
  );
  await page.route('**/auth/me', (route) => route.fulfill({ status: 200, json: ME }));

  /*
   * 🔴 AND `/home` NEEDS ITS OWN SHAPE, WHICH IS THE TRAP `dark-mode.spec.ts` ALREADY RECORDS: a
   * screen handed an array where it expects an envelope THROWS, and that unmounts the tree
   * INCLUDING THE SHELL — so the symptom is a missing landmark rather than an empty screen, and
   * this sweep's own anchor reported `/` as «did not render» on a working app.
   *
   * ⟶ One envelope, every field empty. ⛔ And it is registered LAST because Playwright prefers the
   * last matching handler, which is the same reason `/auth/me` sits where it does.
   */
  await page.route('http://localhost:4000/home', (route) =>
    route.fulfill({
      status: 200,
      json: { work: [], figures: [], create: [], bookWide: [] },
    }),
  );
}

/**
 * Every control painted a colour THE DESIGN SYSTEM DOES NOT OWN — her defect's real signature.
 *
 * ## 🔴 MY FIRST TWO DETECTORS BOTH PASSED AGAINST A PLANT, AND THE SECOND FAILURE IS THE LESSON
 *
 * Version one looked for Chromium's `buttonface` grey, `rgb(239, 239, 239)`. Planting her exact
 * defect — the programme card's ground removed — did NOT trip it, because with empty fixtures that
 * card never renders: there is no row, so there is no button. Version two kept the same colour list
 * and planted the ground off EVERY control in the product, which renders on almost every screen —
 * and it passed too, because an `<input>` with no background is painted WHITE (`field`), not grey.
 * Only `<button>` gets `buttonface`.
 *
 * ⟶ So a hard-coded colour list is the wrong shape twice over: it has to know each element's UA
 * default, and it has to know it per theme. ⚠️ And «white» cannot simply be added to the list,
 * because `--surface-card` IS near-white in the light theme — the colour alone says nothing.
 *
 * ## ⟶ WHAT IT ASKS INSTEAD: IS THIS COLOUR IN ANY TOKEN?
 *
 * It reads every custom property declared on `:root`, resolves each to the colour the browser
 * actually computes IN THIS THEME, and flags a padded control whose background is outside that
 * set. A surface painting a colour no token names is a surface the design system does not own,
 * which is exactly what «لون الديف رمادي» is — and it is theme-aware for free, because the tokens
 * are re-read in each theme.
 *
 * ⛔ `transparent` IS ALLOWED, and that is not a loophole: a control inside a `Card` that inherits
 * the card's ground is correct, and the inherited ground is itself checked where it is declared.
 *
 * ## ⚠️ AND THE BOUNDARY IS STATED, BECAUSE THE FIRST PLANT FOUND IT
 *
 * This cannot see a surface that only renders WITH DATA. The fixtures here are empty by design —
 * one catch-all for 109 routes — so what this proves is the shell, the heads, the filter rows, the
 * forms and the empty and error states, on every route, in both themes. The populated surfaces are
 * `check:ua-default-surfaces`' job, which reads the SOURCE and so does not care whether a row
 * exists. ⟶ The two together cover both halves; neither covers both alone.
 *
 * ## ⚠️ AND THE DARK RUN IS THE ONE THAT CAN TELL THE DIFFERENCE, WHICH THE PLANT PROVED
 *
 * With the ground removed from every control in the product, the DARK run reported 126 offenders
 * and the LIGHT run reported none. That is correct rather than a hole: in the light theme
 * `--surface-card` resolves to the same white the user agent paints an `<input>` with, so the two
 * are indistinguishable by colour — and in dark they are nothing alike.
 *
 * ⟶ Which is also why her complaint arrived about the dark theme and not the light one. The
 * defect was in both; only one of them shows it.
 */
async function offTokenControls(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    /*
     * Resolve every `--*` custom property on `:root` to a computed colour. ⚠️ Through a probe
     * element rather than by parsing the value: a token can be `var(--other)` or an `rgba()` wash,
     * and only the browser knows what it ends up as.
     */
    const probe = document.createElement('span');
    probe.style.position = 'fixed';
    probe.style.opacity = '0';
    document.body.appendChild(probe);

    const rootStyle = getComputedStyle(document.documentElement);
    const allowed = new Set<string>(['rgba(0, 0, 0, 0)', 'transparent']);
    for (let i = 0; i < rootStyle.length; i += 1) {
      const name = rootStyle.item(i);
      if (!name.startsWith('--')) continue;
      probe.style.backgroundColor = `var(${name})`;
      const resolved = getComputedStyle(probe).backgroundColor;
      if (resolved) allowed.add(resolved);
    }
    probe.remove();

    const out: string[] = [];
    for (const el of Array.from(
      document.querySelectorAll('button, select, textarea, input'),
    )) {
      const cs = getComputedStyle(el);
      if (allowed.has(cs.backgroundColor)) continue;
      // A SURFACE rather than a bare text link: it has padding or a border of its own.
      const padded =
        parseFloat(cs.paddingTop) > 2 ||
        parseFloat(cs.paddingLeft) > 2 ||
        cs.borderTopWidth !== '0px';
      if (!padded) continue;
      const cls = String(el.className || '').split(' ')[0];
      out.push(`${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} — ${cs.backgroundColor}`);
    }
    return out;
  });
}

/*
 * 🔴 THE TWO THEME SWEEPS RUN ONE AFTER THE OTHER, AND CI ON `main` IS WHY.
 *
 * `playwright.config.ts` sets `fullyParallel: true`, so these two tests went to two workers and
 * walked 111 routes EACH, at the same time, against one `next start`. On this host that is fine;
 * on a CI runner it is 222 route renders competing for two vCPUs, and `/dashboards/compliance` —
 * eight figure tiles and seven breakdown tables, the heaviest screen in the sweep — took longer
 * than the anchor's 20 seconds to put its shell on screen. BOTH sweeps then failed their own
 * non-vacuity floor, naming that one route, through all three CI attempts.
 *
 * ⚠️ AND THE PR'S OWN RUN HAD PASSED THEM, on a byte-identical tree — which is what makes it a
 * fragility rather than a defect: the screens are right and the sweep was racing itself.
 *
 * ⟶ Serial. The two tests are the SAME walk in two themes, so running them together buys nothing
 * and doubles the load the sweep itself creates. ⛔ Not a wider anchor timeout alone: that treats
 * a number as the problem when the cause is this file competing with its own sibling.
 *
 * ⚠️ This file's header already made the same argument one level up — «a test whose duration is
 * INHERENT declares its budget», after the full suite failed it on Playwright's 30-second default.
 * The anchor is part of that duration, so it is declared too.
 */
test.describe.configure({ mode: 'serial' });

for (const theme of ['light', 'dark'] as const) {
  test.describe(`every route paints its own surfaces — ${theme}`, () => {
    /*
     * 🔴 ITS OWN TIMEOUT, DECLARED HERE RATHER THAN PASSED ON THE COMMAND LINE — and the full suite
     * is what proved that necessary. This test navigates 109 times by design, which took 54 seconds
     * alone and does not fit Playwright's 30-second DEFAULT at all once the suite's other workers
     * are competing for the host: it failed twice in a whole-suite run with
     * «page.goto: Test timeout of 30000ms exceeded», having passed three times on its own under
     * `--timeout=900000`.
     *
     * ⛔ A flag on the command line is not a fix: CI runs `npm run e2e`, nobody passes it, and a
     * test that only passes when invoked a particular way is a test that goes red for whoever runs
     * the suite normally. ⟶ A test whose duration is INHERENT declares its budget.
     */
    test.describe.configure({ timeout: 15 * 60 * 1000 });

    /*
     * ⚠️ `test.use` RATHER THAN `browser.newContext()`, AND THE FULL SUITE IS WHY. My first version
     * created and closed its own context, and in a 12.7-minute whole-suite run it died with
     * «browserContext.close: Protocol error (Target.disposeBrowserContext): Failed to find context»
     * — the context was gone before the `finally` ran. ⟶ Playwright owns the lifecycle now, which
     * removes the failure mode rather than catching it: a swallowed `close()` error is a cleanup
     * fault hidden, and this way there is no `close()` to swallow.
     *
     * ⛔ And the OS preference is what sets the theme rather than the in-app toggle, because
     * `dark-mode.spec.ts` already owns that control's own behaviour and this sweep must not depend
     * on something it is not testing.
     */
    test.use({ colorScheme: theme });

    test(`${theme}: no screen leaves the user agent's grey showing`, async ({ page }) => {
      /*
       * ⚠️ ONE PAGE FOR ALL OF THEM, deliberately: a page per route is 111 launches, and the thing
       * being measured — computed paint — does not leak between navigations.
       */
      await signIn(page);

      const offenders: string[] = [];
      const unmounted: string[] = [];
      {
        for (const route of ROUTES) {
          await page.goto(route);
          /*
           * ⚠️ THE SHELL IS THE ANCHOR, AND IT IS THE NON-VACUITY FLOOR FOR THE WHOLE SWEEP: with
           * no anchor, a route that failed to render anything would contribute zero offenders and
           * read as a pass. The rail is on every `(app)` screen by construction.
           */
          /*
           * ⚠️ WAITED FOR, NOT READ ONCE — AND MY FIRST VERSION GOT THIS WRONG IN THE LOUDEST
           * POSSIBLE WAY: `isVisible()` does not auto-wait, `goto` resolves before hydration, and
           * the rail is client-rendered after `/auth/me` returns. So 98 of 111 routes reported
           * «the shell did not render» on a working app. ⟶ The anchor is the one place in this
           * sweep that must wait, which is exactly why it is the non-vacuity floor.
           */
          /*
           * 🔴 THE ANCHOR IS TRIED TWICE, AND NO TIMEOUT VALUE COULD HAVE REPLACED THAT.
           *
           * The first version waited 20s once. On CI that failed naming `/dashboards/compliance`;
           * raised to 45s and made serial, the NEXT run failed naming `/insurer-accounting` — a
           * different route, on a passing tree. ⟶ So it is not one slow screen: it is whichever
           * route happens to be rendering while the suite's other workers have the runner's two
           * vCPUs, and **any** number can be exceeded under enough contention. A bigger budget
           * only moves which run is unlucky.
           *
           * ⚠️ WHAT THIS SWEEP IS, AND WHY THAT MATTERS HERE: 111 sequential cold navigations in
           * ONE test, whose non-vacuity floor turns a single slow render into a failure of the
           * whole walk. The floor is right — without it a route that rendered nothing would
           * contribute no offenders and read as a pass — so the fix is to stop a transient
           * counting as an absence.
           *
           * ⛔ AND THE CLAIM IS UNWEAKENED: a route that genuinely cannot mount fails the first
           * wait, the reload and the second wait, and still lands in `unmounted`. What goes away
           * is one unlucky render deciding the sweep.
           */
          const nav = page.locator('nav').first();
          const shellUp = async (): Promise<boolean> => {
            try {
              await nav.waitFor({ state: 'visible', timeout: 30_000 });
              return true;
            } catch {
              return false;
            }
          };
          if (!(await shellUp())) {
            await page.reload();
            if (!(await shellUp())) {
              unmounted.push(route);
              continue;
            }
          }
          const found = await offTokenControls(page);
          for (const f of found) offenders.push(`${route} → ${f}`);
        }
      }

      expect(
        ROUTES.length,
        'non-vacuity: the route list is read from the filesystem and must not be empty',
      ).toBeGreaterThan(90);
      expect(unmounted, 'every route must render the shell, or this sweep measured nothing').toEqual(
        [],
      );
      expect(
        offenders,
        'a control painted a colour no token names is a surface the design system does not own — «لون الديف رمادي و اللون الخط ابيض»',
      ).toEqual([]);
    });
  });
}
