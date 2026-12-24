import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 🔴 WALK FINDINGS O9 · O12 — THE TWO PROPERTIES THAT MAKE A WIZARD OVER ONE FORM SAFE.
 *
 * `FormWizard` splits a single `<form>` into steps. Two things about it are load-bearing and both
 * are invisible from the outside, which is why they are pinned here rather than left to a reading:
 *
 *   1. the inactive steps are HIDDEN, not unmounted;
 *   2. a failed submit REVEALS the step holding the first invalid control.
 *
 * ⚠️ Read from the SOURCE, which is this repository's own convention for a property a rendered
 * test cannot see — `form-prevents-native-submit.test.ts` is the same shape and for the same
 * reason: the defect is a missing line, not a wrong output.
 */

const WIZARD = join(__dirname, '..', 'components', 'ui', 'FormWizard.tsx');
const OFFICE = join(
  __dirname,
  '..',
  'app',
  '(app)',
  'provider-register-office',
  'page.tsx',
);
const INSURER = join(
  __dirname,
  '..',
  'app',
  '(app)',
  'provider-register-insurer',
  'page.tsx',
);

describe('a wizard over one form', () => {
  it('🔴 hides the inactive steps rather than unmounting them', () => {
    /*
     * `Form` validates with `checkValidity()` over the whole form. A step that is not in the DOM
     * has no controls in it, so an unmounted step's REQUIRED field would pass validation and
     * arrive empty — moving the refusal from the screen to the server, which is where this
     * repository keeps finding it.
     */
    const src = readFileSync(WIZARD, 'utf8');
    expect(src).toMatch(/hidden=\{index !== clamped\}/);
    expect(src).not.toMatch(/index === clamped \? step\.content : null/);
  });

  it('🔴 reveals the step holding the first invalid control', () => {
    /*
     * ⚠️ AND A HIDDEN INVALID FIELD IS WORSE THAN A VISIBLE ONE: `Form` focuses the first invalid
     * control, and on a wizard that control can be two steps back — so the reader is told a box
     * is wrong and cannot see it.
     *
     * ⛔ The listener CAPTURES, because `invalid` does not bubble. A non-capturing listener here
     * would be a line that looks right and never fires.
     */
    const src = readFileSync(WIZARD, 'utf8');
    expect(src).toMatch(/addEventListener\('invalid', onInvalid, true\)/);
    expect(src).toMatch(/removeEventListener\('invalid', onInvalid, true\)/);
  });

  it('🔴 and «first» is a GUARD — every invalid control fires, so the last one would win', () => {
    /*
     * 🔴 THE LIVE ACT FOUND THIS AND THIS FILE DID NOT. The test above asserts the listener
     * CAPTURES, which was the whole of what was pinned — and the handler ran for EVERY failing
     * control, so an empty office form submitted from step 7 revealed step 7 while `Form` focused
     * a box on step 0. The paragraph in the component said «first» throughout, and nothing
     * submitted a form with two empty boxes on two different steps until an act e2e did.
     *
     * ⚠️ A source read cannot prove «first wins» on its own, which is why the real proof is the
     * act e2e on `/provider-register-office`. What it CAN prove is that the guard has not been
     * deleted — worth pinning, because without it everything still renders and only a reader on a
     * seven-step form ever notices.
     */
    const src = readFileSync(WIZARD, 'utf8');
    expect(src).toMatch(/if \(revealed\.current\) return;/);
    expect(src).toMatch(/revealed\.current = true;/);
    /* ⛔ Cleared in a MICROTASK, not on a timer: every `invalid` of one `checkValidity()` fires
       synchronously before a microtask runs, so this is exactly «per submit». */
    expect(src).toMatch(/queueMicrotask\(\(\) => \{\s*revealed\.current = false;/);
  });

  it('⛔ renders the caller’s submit on the last step only', () => {
    /* A submit button beside «next» invites a reader to send a form they are halfway through. */
    const src = readFileSync(WIZARD, 'utf8');
    expect(src).toMatch(/clamped < last \? \(/);
  });

  it('⚠️ and both provider registration forms wear it', () => {
    /*
     * The row is about those two screens, and a primitive nobody mounts is a primitive that
     * proves nothing. ⛔ Each still has exactly ONE `<Form`, so the sections were MOVED rather
     * than split into several forms — which would have split the single POST with them.
     */
    for (const page of [OFFICE, INSURER]) {
      const src = readFileSync(page, 'utf8');
      expect(src).toContain('<FormWizard');
      /*
       * ⚠️ THE ELEMENT, ON ITS OWN LINE. `/<Form\b/` also matched `useState<FormState>` — a type
       * argument, not a form — and reported two where there is one. A matcher that counts a
       * generic as an element is the comment-quoting class wearing another coat.
       */
      expect(src.match(/^\s*<Form$/gm) ?? []).toHaveLength(1);
    }
  });

  it('🔴 and both of them RENDER the refusal they capture, which neither did', () => {
    /*
     * 🔴 MEASURED, AND ONLY TWO FIXTURE TESTS SAW IT. Both screens capture every refusal the api
     * sends — a duplicate establishment number, an art. 3/a breach, a company already in the
     * directory — and the element that printed it was gone from both. ⚠️ The office page's own
     * `catch` comment said «it sets the banner … so the line above the form and the lines under
     * the fields cannot disagree about one refusal», and there was no line above the form.
     *
     * ⛔ AND THE TESTS THAT SAW IT HAD NOT RUN SINCE `8ab73d4a`: the a11y step runs first in CI and
     * a failure there SKIPS the e2e step, so «2 failed» meant two files and 45 unseen tests. A
     * refused registration looked to the reader like a button that does nothing.
     */
    for (const [page, state] of [
      [OFFICE, 'errors.banner'],
      [INSURER, 'submitError'],
    ] as const) {
      const src = readFileSync(page, 'utf8');
      expect(src, `${page} sets ${state}`).toContain(state);
      /* The testid is the one both specs already name, so the pin and the act agree. */
      expect(src, `${page} renders it`).toMatch(
        /data-testid="submit-error"/,
      );
    }
  });

  it('⚠️ and the step names are the forms’ own shipped legend words', () => {
    /*
     * ⛔ No word is written for the wizard — decision 180 ruling 1 gives the engineer refusals
     * and errors, not labels. Each step's label is the `t('…')` call its `<legend>` already made.
     */
    for (const page of [OFFICE, INSURER]) {
      const src = readFileSync(page, 'utf8');
      const steps = src.match(/label: t\('[a-zA-Z0-9]+Section[a-zA-Z0-9]*'\)/g) ?? [];
      expect(steps.length).toBeGreaterThan(0);
    }
  });
});
