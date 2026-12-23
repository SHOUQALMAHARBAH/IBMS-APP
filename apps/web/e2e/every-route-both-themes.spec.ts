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

/* The ordered viewport — decision 199: light theme, 1400x900, Arabic. The paint sweep never
   needed a fixed size; the four geometry gates do, because «taller than a screen and a half» and
   «narrower than 120px» are both claims about a SCREEN. */
const WIDTH = 1400;
const HEIGHT = 900;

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

/* ═══════════════════════════════════════════════════════════════════════════════════════════════
 * THE FOUR EYE-GATES — OWNER DECISION 199, MESSAGE 72 ITEM 17 — MEASURED ON THIS SAME WALK.
 *
 * ## 🔴 WHY THEY LIVE HERE AND NOT IN THEIR OWN FILE
 *
 * They had one: `e2e/eye-gates.spec.ts`, which COPIED this file's harness — the same filesystem
 * route list, the same all-roles reader, the same catch-all, the same shell anchor with the same
 * reload-and-retry. And CI then failed BOTH of them, on a branch whose only change was one line of
 * markdown: `every-route-both-themes` dark and `eye-gates` dark both failed their non-vacuity
 * floor naming routes whose shell had not rendered, with the light pair flaky beside them.
 *
 * ⚠️ THE CAUSE IS THE ONE THIS FILE'S OWN HEADER ALREADY ARGUES, one level out. It records that
 * its two THEME tests had to be made serial because «running them together buys nothing and
 * doubles the load the sweep itself creates» — and a second FILE walking the same 111 routes in
 * the same two themes is that same mistake across files, which `fullyParallel: true` guarantees
 * will race. 222 route renders became 444 on two vCPUs.
 *
 * ⟶ ONE WALK, FIVE MEASUREMENTS. The navigation, the anchor and the reader are expensive; what
 * each measurement does afterwards is cheap. ⛔ Not a wider timeout, for the reason stated above:
 * that treats a number as the problem when the cause is a sweep competing with a copy of itself.
 *
 * ## ⚠️ WHAT THE FOUR CAN AND CANNOT SEE
 *
 * The fixtures are EMPTY, so the scroll gate is conservative in the honest direction: a page
 * already over a screen and a half with NO rows is certainly over with rows. ⛔ It cannot report a
 * page that only becomes long once data arrives — which is why `check:form-first-viewport`, which
 * reads the source and does not care whether a row exists, stays and is not replaced by this.
 *
 * ⛔ AND NONE OF THEM LOOKS AT THE PICTURE. A screen can pass all four and still be wrong; the
 * coordinator reads the screenshots, which is decision 199. These four only remove the four
 * failures that are measurable.
 * ═══════════════════════════════════════════════════════════════════════════════════════════════ */

/** One finding from one route in one theme. */
interface Finding {
  route: string;
  gate: 'form-first' | 'long-scroll' | 'crushed' | 'duplicate-heading';
  detail: string;
}

/**
 * THE THREE MEASUREMENTS, taken together in one pass so a route is navigated once.
 *
 * ⚠️ ALL THREE READ GEOMETRY, which is the whole point: `check:form-first-viewport` reads LINE
 * NUMBERS and its own declaration for `/employees/[id]` records what that costs — «a tabbed record
 * keeps every pane in one source file, so the training form still precedes its table by LINE while
 * a reader sees neither until they open that tab». A rendered measurement has no such blind spot,
 * and in exchange it cannot see a pane nobody opened. The two are complements.
 */
async function measure(page: Page, viewportHeight: number) {
  return page.evaluate((vh) => {
    const out: { gate: string; detail: string }[] = [];
    const main = document.querySelector('main');
    if (!main) return out;

    /*
     * 🔴 A VISUALLY-HIDDEN CONTROL IS NOT A CRUSHED ONE, AND THE FIRST RUN PROVED IT.
     *
     * `/settings/customer-import` reported «input[input] is 1px wide» — and that input is hidden
     * ON PURPOSE: `<input type="file">` renders the BROWSER'S own button with the BROWSER'S own
     * English words («Choose File», «No file chosen») and no stylesheet can reach them, so the
     * native control is clipped and a `Button` drives it. It is the one control on that screen a
     * reader can only be given in Arabic this way.
     *
     * ⚠️ Reporting it would have pushed a screen toward showing English to an Arabic reader in
     * order to satisfy a width floor — the gate arguing against the product. This repository has
     * recorded the same clipped-element trap once already, where `Stepper`'s state label is in a
     * `VISUALLY_HIDDEN` span and a `toBeVisible()` was asserting a clipped element.
     *
     * ⟶ Detected by the PATTERN rather than by the file: a 1px box with `overflow: hidden`, or a
     * `clip`/`clip-path` that collapses it. ⛔ Not by naming the route, which would leave the next
     * hidden control to be discovered the same way.
     */
    const clipped = (el: Element): boolean => {
      const cs = getComputedStyle(el);
      if (cs.clipPath === 'inset(50%)') return true;
      if (cs.clip !== 'auto' && cs.clip.replace(/\s|px/g, '') === 'rect(0,0,0,0)') return true;
      const r = el.getBoundingClientRect();
      return r.width <= 1 && r.height <= 1 && cs.overflow === 'hidden';
    };

    const visible = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return false;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') return false;
      return !clipped(el);
    };

    /*
     * ── GATE 1 — NO CREATE FORM ABOVE THE DATA IT SITS ON ────────────────────────────────────
     *
     * Owner decision 195 ruling 2: «the data comes first and the form opens in a SidePanel behind
     * a named button». Measured by TOP EDGE rather than by source line.
     *
     * ⛔ A FORM INSIDE A DIALOG IS EXCLUDED, AND THAT IS NOT A LOOPHOLE — it IS the fix. `SidePanel`
     * renders `role="dialog"`, so a create form that has moved into the panel is a form in a
     * dialog, and flagging it would refuse the thing the ruling asks for.
     *
     * ⚠️ AND A FILTER FORM IS NOT A CREATE FORM, which is the distinction
     * `check:form-first-viewport` had to make too: a lookup row above a table is the template's own
     * shape. Told apart by having a SUBMIT of its own and more than two fields — a filter row
     * submits a search, a create form asks for a record.
     */
    /*
     * 🔴 A WIZARD IS NOT A LIST WITH A FORM ON TOP OF IT, which the first run also found.
     *
     * `/settings/customer-import` reported «an 8-field form at y=221, above the data at y=658».
     * The form is STEP TWO OF AN IMPORT — the act the screen exists for — and the table below it
     * is the history of past runs. Decision 195 ruling 2 says the data comes first on a screen
     * whose subject is the data; it does not say an import wizard must put its own log above the
     * import.
     *
     * ⚠️ `check:form-first-viewport` already draws this line in its own words — «a create-only
     * screen (an import wizard, a single form) … there is no data it is sitting on top of» — and
     * missed this one only because here there IS a table further down.
     *
     * ⟶ Detected by the STEP CHAIN rather than by the route: a screen that draws a `Stepper`
     * (`[data-node]`) is walking a reader through an act, and its current step is what they came
     * for. ⛔ Not a declaration, which would leave the next wizard to be argued about again.
     */
    const isWizard = main.querySelector('[data-node]') !== null;
    const dataBlock = isWizard
      ? null
      : main.querySelector('table, [data-pipeline-table], [role="tabpanel"]');
    if (dataBlock && visible(dataBlock)) {
      const dataTop = dataBlock.getBoundingClientRect().top;
      for (const form of Array.from(main.querySelectorAll('form'))) {
        if (!visible(form)) continue;
        if (form.closest('[role="dialog"]')) continue;
        const fields = form.querySelectorAll(
          'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), select, textarea',
        );
        if (fields.length <= 2) continue;
        const top = form.getBoundingClientRect().top;
        if (top < dataTop) {
          out.push({
            gate: 'form-first',
            detail: `a ${fields.length}-field form renders at y=${Math.round(top)}, above the data at y=${Math.round(dataTop)}`,
          });
          break;
        }
      }
    }

    /*
     * ── GATE 2 — NO PAGE LONGER THAN A SCREEN AND A HALF ─────────────────────────────────────
     *
     * Her walk, repeatedly: «بدي اضل انززززززززل لتحت». Decision 195 ruling 2 sets the bound —
     * «no page is longer than a screen and a half» — and names the answer: a long page becomes
     * tabs.
     *
     * ⛔ SO A SCREEN WITH TABS IS EXEMPT, because the tab strip IS the remedy. What is measured
     * then is the OPEN PANE, which is what a reader actually sees — a `SettingsPage` with six
     * panes is six short screens, not one long one.
     */
    const hasTabs = main.querySelector('[role="tab"], [role="tablist"]') !== null;
    const measured = hasTabs
      ? (main.querySelector('[role="tabpanel"]') ?? main)
      : main;
    const height = (measured as HTMLElement).scrollHeight;
    if (height > vh * 1.5) {
      out.push({
        gate: 'long-scroll',
        detail: `${hasTabs ? 'the open pane' : 'the page'} is ${height}px against a ${vh}px viewport (${(height / vh).toFixed(1)} screens)`,
      });
    }

    /*
     * ── GATE 2b — NO TWO COLUMNS WITH THE SAME HEADING ───────────────────────────────────────
     *
     * 🔴 THREE INSTANCES IN THIS MESSAGE, every one found by LOOKING at a screenshot and none by
     * a test: `/information-assets` drew «النوع» as a column AND as a stage badge saying the same
     * word on every row; `/vendors` had the badge removed in item 14 and the LABEL left, so the
     * header kept both columns; and message 70 records `/knowledge-base` shipping two adjacent
     * columns both headed «العنوان».
     *
     * ⚠️ NOTHING ELSE CAN SEE IT. Each heading is a real dictionary key in a real column, and a
     * reader cannot tell which column is which — which is precisely «الجدول تاعها بخزي» and
     * precisely what no source-reading gate measures.
     *
     * ⛔ Scoped to ONE table's own header row, because two different tables on one screen may
     * legitimately share a heading — «الاسم» over a register and over a sub-list is two subjects,
     * not two copies.
     */
    for (const table of Array.from(main.querySelectorAll('table'))) {
      if (!visible(table)) continue;
      const heads = Array.from(table.querySelectorAll('thead th'))
        .map((th) => (th.textContent ?? '').trim())
        .filter((t) => t.length > 0);
      const seen = new Set<string>();
      for (const h of heads) {
        if (seen.has(h)) {
          out.push({
            gate: 'duplicate-heading',
            detail: `two columns of one table are both headed «${h}»`,
          });
          break;
        }
        seen.add(h);
      }
    }

    /*
     * ── GATE 3 — NO CRUSHED CONTROL, AND NONE OVERLAPPING ────────────────────────────────────
     *
     * Her walk: «عمود الحالة الازرار الي فيه ملزقة في بعض». Two separate failures with one
     * symptom — a control too narrow to use, and two controls painted on top of each other.
     *
     * ⛔ CHECKBOXES AND RADIOS ARE EXCLUDED BY TYPE, not by size: a tick box is SUPPOSED to be
     * small, and a floor that flagged one would be measuring the wrong thing on every form in the
     * product. ⚠️ So is a `color` and a `range`, for the same reason.
     *
     * ⚠️ AND SO IS `[aria-hidden="true"]`, ADDED 22 DECEMBER — the narrowest exclusion that is
     * still a RULE rather than a declaration. This floor asks «can a reader use this control»,
     * and a control removed from the accessibility tree is one no reader is offered at all: the
     * question does not apply to it, so a width is not an answer about it.
     *
     * 🔴 IT WAS FOUND BY THIS GATE CATCHING WALK PATTERN ن٧'s OWN WORK. `DateBox` keeps the
     * browser's calendar on a 2rem picker-only input that is `aria-hidden`, out of the tab order
     * and at zero opacity — and the gate read six of them as crushed controls, alongside four
     * REAL findings it was right about (the date boxes had lost 2.25rem to a button in the flow).
     * ⛔ The four were FIXED, which is what this budget's own message demands; only the six that
     * are not controls were excluded.
     *
     * ⚠️ `visible()` WAS DELIBERATELY NOT WIDENED. Teaching it that `opacity: 0` means invisible
     * would have been one line and would have changed FIVE other gates in this file at once —
     * the «a gate goes blind by passing» class this repository keeps paying for. The exclusion
     * belongs to the gate whose question it answers.
     */
    const MIN = 120;
    const controls = Array.from(
      main.querySelectorAll(
        'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="range"]):not([aria-hidden="true"]), select:not([aria-hidden="true"]), textarea:not([aria-hidden="true"])',
      ),
    ).filter(visible);

    for (const el of controls) {
      const r = el.getBoundingClientRect();
      if (r.width < MIN) {
        const name = el.getAttribute('name') ?? el.getAttribute('id') ?? el.tagName.toLowerCase();
        out.push({
          gate: 'crushed',
          detail: `${el.tagName.toLowerCase()}[${name}] is ${Math.round(r.width)}px wide, under ${MIN}px`,
        });
      }
    }

    /*
     * OVERLAP — two controls whose painted boxes intersect by more than a hairline.
     *
     * ⚠️ THE TOLERANCE IS NOT COSMETIC. Adjacent controls legitimately share a 1px border and
     * sub-pixel layout puts rectangles a fraction over one another constantly; a zero tolerance
     * would report every form in the product. 4px is «a reader can see these sitting on each
     * other».
     */
    const boxes = controls.map((el) => ({ el, r: el.getBoundingClientRect() }));
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i].r;
        const b = boxes[j].r;
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapX > 4 && overlapY > 4) {
          out.push({
            gate: 'crushed',
            detail: `two controls overlap by ${Math.round(overlapX)}x${Math.round(overlapY)}px (${boxes[i].el.tagName.toLowerCase()} / ${boxes[j].el.tagName.toLowerCase()})`,
          });
          return out;
        }
      }
    }

    return out;
  }, viewportHeight);
}

/**
 * DECLARED, WITH THE REASON — the `check:form-first-viewport` construction.
 *
 * ⛔ A SCREEN LEAVES THIS LIST BY BEING FIXED, never by being re-declared, and ⛔ nothing may be
 * added without a reason that is about the SCREEN rather than about the gate. A stale entry fails
 * too, so the figure falls in the commit that earns it.
 */
const DECLARED: Record<string, string> = {};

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
    test.use({ colorScheme: theme, viewport: { width: WIDTH, height: HEIGHT } });

    test(`${theme}: no UA grey, no form first, no long scroll, no crushed control, no duplicate heading`, async ({ page }) => {
      /*
       * ⚠️ ONE PAGE FOR ALL OF THEM, deliberately: a page per route is 111 launches, and the thing
       * being measured — computed paint — does not leak between navigations.
       */
      await signIn(page);

      const offenders: string[] = [];
      const unmounted: string[] = [];
      /* The four eye-gates' findings, taken on the SAME navigation — see the block above. */
      const findings: Finding[] = [];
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
          /*
           * 🔴 THE POINTER IS MOVED AWAY FIRST, AND A MEASUREMENT TAKEN MID-TRANSITION IS NOT A
           * MEASUREMENT — found 22 December, twice, with two DIFFERENT answers.
           *
           * `/declared-acts → button.ws-btn-secondary` was reported at `rgb(247, 248, 251)` on
           * one run and `rgb(252, 253, 254)` on the next. Neither is a token, and that is the
           * tell: both lie BETWEEN `--surface-card` (#fff) and `--surface-hover` (#f7f9fc). The
           * button was under the mouse, and `.ws-btn-secondary:hover` swaps `--btn-fill` across
           * a `var(--transition-base)` of 180ms — so the sweep sampled a frame of the fade.
           *
           * ⛔ THE GATE WAS NOT WEAKENED TO ABSORB IT. A hover colour IS a token colour once the
           * transition finishes; what was wrong was reading it before it did. ⟶ Move the pointer
           * off any control and let the transition run out, then sample.
           *
           * ⚠️ `0, 0` is the viewport corner, which no control occupies on any of the 111 routes.
           */
          await page.mouse.move(0, 0);
          await page.waitForTimeout(250);

          const found = await offTokenControls(page);
          for (const f of found) offenders.push(`${route} → ${f}`);

          /*
           * ⚠️ THE ENTRANCE IS WAITED FOR ONLY HERE, not before the paint read: `.ws-rise` holds
           * a block at `opacity: 0` for its own delay, and a block that has not arrived has no
           * BOX — so the geometry gates would measure zero height while the paint gate, which
           * reads computed colour, does not care.
           */
          await page.waitForTimeout(1200);
          for (const f of await measure(page, HEIGHT)) {
            findings.push({ route, gate: f.gate as Finding['gate'], detail: f.detail });
          }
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

      const undeclared = findings.filter((f) => !(`${f.route} ${f.gate}` in DECLARED));
      expect(
        undeclared.map((f) => `${f.route} [${f.gate}] ${f.detail}`),
        'owner decision 199 item 17 — budget ZERO. A screen leaves this list by being FIXED: ' +
          'move the create form into the SidePanel (195/2), split the long page into tabs, give ' +
          'the control room, or stop heading two columns with one word. ⛔ Do not declare it away.',
      ).toEqual([]);

      const stale = Object.keys(DECLARED).filter(
        (k) => !findings.some((f) => `${f.route} ${f.gate}` === k),
      );
      expect(
        stale,
        'declared but no longer violating — remove the declaration in the commit that fixed it',
      ).toEqual([]);
    });
  });
}
