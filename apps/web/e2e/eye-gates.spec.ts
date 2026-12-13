import { expect, test, type Page } from '@playwright/test';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { permissionsForRoles } from './fixtures/role-permissions';

/*
 * THE EYE-GATES — OWNER DECISION 199, MESSAGE 72 ITEMS 17 AND 19.
 *
 * ## 🔴 WHY THESE EXIST AT ALL, IN THE OWNER'S OWN FINDING
 *
 * She opened the system on 13 December and found it unacceptable, against two reports of 76/76 and
 * 17/17. Those figures were not lies and that is the whole problem: `template-adoption.py` reads a
 * page's SOURCE for four template names, `check:form-first-viewport` reads a create form's
 * position BY LINE, and `check:message-71` reads a table. **None of the three can see a form
 * sitting above its table at RENDER time, a page that scrolls for ever, or a control crushed into
 * a strip too narrow to use.**
 *
 * ⟶ So these three measure the rendered page in a browser, at the ordered viewport, in BOTH
 * themes, on every route — the same shape as `every-route-both-themes.spec.ts`, whose harness this
 * copies rather than re-invents.
 *
 * ## ⚠️ WHAT THEY CAN AND CANNOT SEE, STATED RATHER THAN IMPLIED
 *
 * The fixtures are EMPTY by design — one catch-all for every route — so every list renders its
 * empty state. That makes the scroll gate **conservative in the honest direction**: a page that is
 * already taller than a screen and a half with NO rows in it is certainly taller with rows. ⛔ It
 * cannot report a page that only becomes long once data arrives, and that boundary is why
 * `check:form-first-viewport` (which reads the source and does not care whether a row exists)
 * stays and is not replaced by this.
 *
 * ⛔ AND NONE OF THEM LOOKS AT THE PICTURE. A screen can pass all three and still be wrong; the
 * coordinator reads the screenshots, which is decision 199. These three only remove the three
 * failures that are measurable.
 */
const APP = join(__dirname, '..', 'app', '(app)');

/** Ordered viewport — decision 199: light theme, 1400x900, Arabic. */
const WIDTH = 1400;
const HEIGHT = 900;

function routesUnder(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (entry === 'page.tsx') {
      out.push(prefix === '' ? '/' : prefix);
      continue;
    }
    if (!statSync(full).isDirectory()) continue;
    /* ⛔ A grouping folder `(x)` contributes no segment; a `[param]` is skipped — there is no id
       that resolves against a catch-all mock, and a literal `[id]` renders the not-found state. */
    if (entry.startsWith('[')) continue;
    const next = entry.startsWith('(') ? prefix : `${prefix}/${entry}`;
    out.push(...routesUnder(full, next));
  }
  return out;
}

const ROUTES = routesUnder(APP).sort();

/* ⚠️ ONE READER WHO HOLDS EVERYTHING — copied from `every-route-both-themes.spec.ts`, including
   its recorded reason for excluding `PLATFORM_OPERATOR`: platform staff have no brokerage office,
   so that combination is a state the product cannot produce and `/` throws during render. */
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
];

const ME = {
  id: 'eye-user',
  email: 'eye@ibms.test',
  fullName: 'Eye Reader',
  roles: ALL_ROLES,
  /* ⚠️ `roleNames` IS NOT OPTIONAL — the home screen reads `.length` on it during render, so a
     mock without it throws before any request and the error boundary replaces the SHELL. */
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
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'token' } }),
  );
  await page.route('**/auth/me', (route) => route.fulfill({ status: 200, json: ME }));
  /* ⚠️ `/home` needs its own envelope — handed an array it THROWS, which unmounts the shell and
     makes the anchor report «did not render» on a working app. Registered LAST: Playwright
     prefers the last matching handler. */
  await page.route('http://localhost:4000/home', (route) =>
    route.fulfill({
      status: 200,
      json: { work: [], figures: [], create: [], bookWide: [] },
    }),
  );
}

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
     */
    const MIN = 120;
    const controls = Array.from(
      main.querySelectorAll(
        'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="range"]), select, textarea',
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

for (const theme of ['light', 'dark'] as const) {
  test.describe(`eye-gates — ${theme}`, () => {
    test.describe.configure({ mode: 'serial', timeout: 15 * 60 * 1000 });
    test.use({ colorScheme: theme, viewport: { width: WIDTH, height: HEIGHT } });

    test(`${theme}: no form first, no long scroll, no crushed control, no duplicate heading`, async ({ page }) => {
      await signIn(page);

      const findings: Finding[] = [];
      const unmounted: string[] = [];

      for (const route of ROUTES) {
        await page.goto(route);
        /*
         * ⚠️ THE SHELL IS THE ANCHOR AND THE NON-VACUITY FLOOR: without it a route that rendered
         * nothing would contribute no findings and read as a pass. ⚠️ And it is tried TWICE,
         * which `every-route-both-themes.spec.ts` paid for across two CI rounds — under enough
         * contention ANY timeout can be exceeded, and a transient must not count as an absence.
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
        /* The entrance animation holds blocks at `opacity: 0` for their own delay, and a block
           that has not arrived has no box — so a measurement taken too early reads zero height. */
        await page.waitForTimeout(1200);

        for (const f of await measure(page, HEIGHT)) {
          findings.push({ route, gate: f.gate as Finding['gate'], detail: f.detail });
        }
      }

      expect(
        ROUTES.length,
        'non-vacuity: the route list is read from the filesystem and must not be empty',
      ).toBeGreaterThan(90);
      expect(
        unmounted,
        'every route must render the shell, or this sweep measured nothing',
      ).toEqual([]);

      const undeclared = findings.filter((f) => !(`${f.route} ${f.gate}` in DECLARED));
      expect(
        undeclared.map((f) => `${f.route} [${f.gate}] ${f.detail}`),
        'owner decision 199 item 17 — budget ZERO. A screen leaves this list by being FIXED: ' +
          'move the create form into the SidePanel (195/2), split the long page into tabs, or give ' +
          'the control room. ⛔ Do not declare it away.',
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
