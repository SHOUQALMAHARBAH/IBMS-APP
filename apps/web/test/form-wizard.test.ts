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
