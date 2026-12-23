import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readdirSync, statSync } from 'node:fs';

/**
 * 🔴 A `Form` PREVENTS THE BROWSER'S OWN SUBMIT, FOR EVERY SUBMIT — NOT ONLY THE INVALID ONE.
 *
 * ## What happened
 *
 * `components/ui/Form.tsx` called `event.preventDefault()` inside the `!checkValidity()` branch
 * only. So a VALID submit fell through to `onValidSubmit` and the browser then submitted the form
 * NATIVELY — a full page navigation to the current URL with every named field in the query string.
 * Measured in a browser on `/settings/insurance-lines`:
 *
 *     NAVIGATED: http://localhost:3000/settings/insurance-lines?nameEn=Motor+comprehensive&nameAr=…
 *
 * ⚠️ AND THE REQUEST STILL FIRED, which is why nothing caught it for a whole message. The handler
 * runs, the POST goes out, and then the page reloads — so the record IS written while the reader
 * watches the screen blank and come back empty with their own typing in the address bar.
 *
 * ⚠️ WORSE, IT MADE TWO KINDS OF TEST PASS FOR THE WRONG REASON: a test asserting the request body
 * passes, because the request happened; and a test asserting «the create panel closed» passes
 * *because the page navigated*. `/sla-policies`' own «sends the policy» test is exactly that shape.
 *
 * ## ⛔ Why the duty is the primitive's and not the caller's
 *
 * Measured by reading every caller: **three shipped screens** — `/information-assets`,
 * `/knowledge-base` and `/vendors` — write their inline rename as
 * `onValidSubmit={() => void saveEdit(editing.id)}`, a handler that takes no event and therefore
 * CANNOT prevent anything. A rule that depends on twenty-two callers remembering an argument is a
 * rule that is already broken.
 *
 * ## What this test holds
 *
 * Two independent claims, because either alone can rot:
 *
 *   1. `Form` prevents the default BEFORE it branches on validity — read off the source, since the
 *      alternative is a browser.
 *   2. No caller is relied on to do it, stated as a count rather than a hope: every
 *      `onValidSubmit` in the tree is allowed to ignore its event.
 */

const WEB = join(__dirname, '..');
const FORM = join(WEB, 'components', 'ui', 'Form.tsx');

/** Strip comments, keeping newlines so a reported line number still means something. */
function code(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '));
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.next') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (full.endsWith('.tsx')) out.push(full);
  }
  return out;
}

describe('a Form never lets the browser submit the document', () => {
  it('prevents the default BEFORE it branches on validity', () => {
    const src = code(readFileSync(FORM, 'utf8'));

    const prevent = src.indexOf('event.preventDefault()');
    const branch = src.indexOf('!form.checkValidity()');

    /*
     * NON-VACUITY FIRST. Both assertions below compare indexes, and `-1 < -1` is false but
     * `-1 < 5` is TRUE — so a renamed method would make the ordering assertion pass while
     * measuring nothing at all.
     */
    expect(prevent, 'Form must call event.preventDefault()').toBeGreaterThan(
      -1,
    );
    expect(
      branch,
      'Form must still branch on form.checkValidity()',
    ).toBeGreaterThan(-1);

    expect(
      prevent,
      'event.preventDefault() must come BEFORE the validity branch: a valid submit that reaches ' +
        'the browser navigates the page with every field in the query string',
    ).toBeLessThan(branch);
  });

  it('⛔ and it is the only `preventDefault` the submit path needs — every caller may ignore its event', () => {
    /*
     * The second claim, and the one that keeps the fix where it belongs. A later change that moved
     * the call back into the invalid branch «because the callers do it» would be wrong about the
     * callers, and this names them.
     */
    const callers = walk(join(WEB, 'app'))
      .concat(walk(join(WEB, 'components')))
      .filter((f) => f !== FORM)
      .map((f) => ({ file: f, src: code(readFileSync(f, 'utf8')) }))
      .filter((c) => c.src.includes('onValidSubmit'));

    expect(
      callers.length,
      'no `Form` callers were found, so this measurement is vacuous',
    ).toBeGreaterThan(15);

    /*
     * ⚠️ A HANDLER TAKING NO EVENT IS THE SHAPE THAT PROVES THE POINT, so it is asserted to EXIST
     * rather than to be absent: while any caller writes `onValidSubmit={() => …}`, the primitive
     * is the only place the prevention can live.
     */
    const eventless = callers.filter((c) =>
      /onValidSubmit=\{\(\)\s*=>/.test(c.src),
    );
    expect(
      eventless.length,
      'at least one caller passes an eventless handler — that is why Form must prevent',
    ).toBeGreaterThan(0);
  });

  it('the fix is recorded where the next reader will look', () => {
    /*
     * ⚠️ NOT DECORATION. The whole reason this defect survived a message is that its symptom —
     * a reload that nevertheless saved — reads as a server problem. The measured URL is in the
     * source so nobody has to rediscover it in a browser.
     */
    const src = readFileSync(FORM, 'utf8');
    expect(src).toContain('NATIVELY');
    expect(src).toContain('nameEn=Motor+comprehensive');
  });
});

describe('🔴 AND A PRE-HYDRATION SUBMIT CANNOT PUT A PASSWORD IN THE URL', () => {
  /*
   * The fix above is `event.preventDefault()`, and it is in a REACT handler — so it protects
   * nothing until React has hydrated. Before that a `<form>` is plain HTML, and a form with no
   * `method` is a GET: every named control is serialised into the address bar.
   *
   * ⚠️ MEASURED, 23 December, on the live sign-in. The page was found at
   * `/login?email=…&password=…` — so a reader who types their password and presses Enter
   * before the bundle finishes loading writes it into their browser history, the proxy's access
   * log, and the `Referer` of the next request. Four live runs read that navigation as «the
   * one-time-code box never appeared».
   *
   * ⛔ `method="post"` does not stop the navigation — nothing in HTML can — and it does not
   * have to: it stops the VALUES travelling in a place that is written down.
   */
  it('the primitive declares `method="post"`', () => {
    const src = readFileSync(FORM, 'utf8');
    expect(src).toMatch(/<form[\s\S]{0,200}method="post"/);
  });

  it('⚠️ and the reason is recorded where the next reader will meet it', () => {
    /* A one-word attribute with no reason beside it is the first thing a tidy-up removes. */
    const src = readFileSync(FORM, 'utf8');
    expect(src).toContain('password=');
    expect(src).toContain('HYDRAT');
  });
});

describe('🔴 AND THE FORM IS INERT UNTIL ITS HANDLER EXISTS', () => {
  /*
   * `method="post"` stopped the password reaching the address bar and did not stop the press.
   * MEASURED, 23 December: the pre-hydration submit then POSTs to a page with no POST handler,
   * Next.js answers 500, the browser renders it, and the form and everything typed into it are
   * gone. The live sign-in reported exactly that — «500 Internal Server Error» in the browser
   * console, four presses in a row, a page that never hydrated.
   *
   * ⚠️ BOTH SYMPTOMS ARE ONE DEFECT: a control that looks ready and is not. The honest state
   * before hydration is NOT READY.
   */
  it('renders a disabled fieldset until the client has mounted', () => {
    const src = readFileSync(FORM, 'utf8');
    expect(src).toMatch(/<fieldset[\s\S]{0,120}disabled=\{!interactive\}/);
  });

  it('⚠️ and the fieldset is `display: contents`, so no form is re-laid out', () => {
    /*
     * A fieldset that affected the grid would move every form in the product.
     *
     * ⚠️ READ FROM THE STYLES MODULE, NOT FROM `Form.tsx`. The declaration moved there because
     * `check:inline-styles` counts a style object written at a site and was right to — so this
     * assertion follows the value rather than pinning the line it used to sit on.
     */
    const src = readFileSync(FORM, 'utf8');
    expect(src).toContain('formInteractiveFieldsetStyle');
    const styles = readFileSync(
      join(__dirname, '..', 'components', 'ui', 'design-system.styles.ts'),
      'utf8',
    );
    expect(styles).toMatch(/formInteractiveFieldsetStyle[\s\S]{0,160}display: 'contents'/);
  });

  it('⚠️ and `interactive` starts false, which is what makes the server render honest', () => {
    /*
     * 🔴 THE MECHANISM CHANGED AND THE CLAIM DID NOT. The first version read
     * `useEffect(() => setInteractive(true), [])`, and CI's `react-hooks/set-state-in-effect`
     * refused it by name — correctly: that is a cascading render on every form in the product,
     * and `npx eslint` over the files I had touched passed while the project's own lint failed.
     *
     * ⟶ `useSyncExternalStore`, whose `getServerSnapshot` IS «what must the server render». So
     *   what is asserted is still that the server renders NOT-interactive; only the line that
     *   says so moved. `DateField` records the identical first draft.
     */
    const src = readFileSync(FORM, 'utf8');
    expect(src).toMatch(/useSyncExternalStore\(/);
    expect(src).toMatch(
      /getIsInteractiveOnTheServer\(\): boolean \{[\s\S]{0,40}return false;/,
    );
    expect(src).toContain('500');

    /*
     * 🔴 AND THE STORE MUST NOTIFY ONCE, WHICH IS THE HALF THE FIRST VERSION MISSED.
     *
     * `useSyncExternalStore` re-reads its snapshot when the STORE says so, so a `subscribe` that
     * never calls back leaves the value at the hydration-time answer — `false` — and the
     * fieldset stays disabled for ever. ⚠️ It shipped that way and CI's fixture suite said so in
     * the plainest terms available: `locator.fill: Test timeout` thirty times, `selectOption`
     * six, across specs that have nothing to do with hydration.
     *
     * ⛔ So what is asserted is the NOTIFICATION, not the shape of the hook: a future rewrite may
     * use any mechanism it likes, and it must still tell React to look again.
     */
    expect(
      src,
      'the hydration store must notify React once, or the fieldset never re-enables',
    ).toMatch(/queueMicrotask\(onChange\)|onChange\(\)/);
  });
});
