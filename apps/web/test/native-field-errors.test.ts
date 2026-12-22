import { describe, expect, it } from 'vitest';

import { nativeFieldErrors } from '../lib/i18n/field-error';
import { translate, type TranslationKey } from '../lib/i18n/translations';

/**
 * THE BROWSER'S «Please fill out this field» IS REPLACED BY HER OWN SENTENCE — decision 172 #3.
 *
 * Her row 3 names the bubble explicitly: *«خانة إجبارية فاضية (ومكان «Please fill out this
 * field»)»* → **«{الخانة} مطلوبة.»**, and her walk of 10 December reports the English still
 * showing.
 *
 * ## WHY THIS IS A UNIT TEST AND NOT ONLY AN e2e
 *
 * The e2e proves the bubble is gone and a sentence appears. It cannot cheaply prove the sentence
 * is the RATIFIED one for each of six different failures — and that is the half that matters,
 * because an engineer-written near-miss looks exactly like success on screen. ⟶ Here the expected
 * strings are LOOKED UP from the dictionary rather than written out, so this cannot pass against
 * a sentence somebody retyped.
 */

type Params = Record<string, string | number>;

/**
 * The product's OWN renderer, bound to Arabic.
 *
 * ⚠️ NOT A HAND-ROLLED SUBSTITUTION. The first version of this helper split on `{token}` itself,
 * which would have made the test agree with its own idea of how a token is filled rather than
 * with `translate`'s. The one thing this file must not do is pass while the real render path
 * leaves «{العدد}» showing on screen — which is a defect `field-error.ts`'s own header records
 * having shipped once.
 */
function t(key: TranslationKey, params?: Params): string {
  return translate('AR', key, params);
}

const LABELS = { customerName: 'اسم العميل', email: 'البريد الإلكتروني', note: 'الملاحظة' };

/**
 * A form built from real DOM so the browser's own `ValidityState` is what is read.
 *
 * ⚠️ NOT A HAND-BUILT FAKE VALIDITY OBJECT. The whole claim of `nativeFieldErrors` is that it
 * translates what the BROWSER decided; a stubbed `validity` would be this test asserting its own
 * assumptions about constraint validation, which is the thing most likely to be wrong.
 */
function formWith(html: string): HTMLFormElement {
  const form = document.createElement('form');
  form.innerHTML = html;
  document.body.append(form);
  return form;
}

describe('the browser half of decision 172 speaks her Arabic', () => {
  it('an empty required field gets «أدخل {الخانة}.» with the reader label in it', () => {
    const form = formWith('<input name="customerName" required value="">');
    const errors = nativeFieldErrors(form, t, LABELS);

    expect(errors).toEqual({ customerName: t('errRequired', { 'الخانة': 'اسم العميل' }) });
    // And it really is her sentence rather than a lookup of a key that happens to exist.
    expect(errors.customerName).toContain('اسم العميل');
    /* 🔴 «أدخل» SINCE 22 DECEMBER 2026 — walk pattern ن٨. «{الخانة} مطلوبة.» is an adjective
       agreeing with its subject, and `{الخانة}` is every field name in the product: «رمز المكتب
       مطلوبة» was read ten times on one form. An imperative agrees with nothing. */
    expect(errors.customerName).toContain('أدخل');
    /* ⛔ AND THE OLD WORDING IS GONE, not merely unasserted — a test that only checked the new
       word would pass on a string carrying both. */
    expect(errors.customerName).not.toContain('مطلوبة');
    // ⛔ The thing this whole change exists to remove.
    expect(errors.customerName).not.toContain('Please fill out');
  });

  it('a valid form yields nothing at all', () => {
    const form = formWith('<input name="customerName" required value="شركة الوفاء">');
    expect(nativeFieldErrors(form, t, LABELS)).toEqual({});
  });

  it('a malformed e-mail takes the e-mail sentence, not the required one', () => {
    const form = formWith('<input name="email" type="email" value="not-an-email">');
    const errors = nativeFieldErrors(form, t, LABELS);
    expect(errors).toEqual({ email: t('errEmail') });
  });

  /*
   * 🔴 THE ORDER CASE, AND IT IS THE ONE A NAIVE VERSION GETS WRONG. An empty `required` control
   * that also carries `minlength` fails BOTH `valueMissing` and `tooShort`. «الملاحظة ١٠ أحرف على
   * الأقل.» under an empty box answers a question the reader has not reached — they have typed
   * nothing yet.
   */
  it('an empty field that also has a minimum length still says REQUIRED first', () => {
    const form = formWith('<input name="note" required minlength="10" value="">');
    const errors = nativeFieldErrors(form, t, LABELS);
    expect(errors).toEqual({ note: t('errRequired', { 'الخانة': 'الملاحظة' }) });
  });

  /*
   * 🔴 `minlength` DOES NOT APPLY TO A VALUE THE PAGE SET — MEASURED, AND IT CHANGED THIS TEST
   * RATHER THAN THE CODE.
   *
   * This case first asserted that `<input minlength="10" value="قصير">` reports `tooShort`, and it
   * came back with NO errors at all. That is the browser being right: per the HTML standard,
   * `tooShort` applies only once the control's *dirty value flag* is set — i.e. after a person has
   * typed in it. A short value assigned programmatically is VALID and will submit.
   *
   * ⟶ So `minLength` in `nativeFieldErrors` is reachable only after real typing, which no unit
   *   test can stage without driving the control. The figure-bearing path is proven below with
   *   `min` on a number instead, which applies immediately — and the behaviour is recorded here
   *   so the next reader does not "fix" the code to satisfy a wrong expectation.
   */
  it('a too-short value the PAGE set is valid, because tooShort needs a dirty value', () => {
    const form = formWith('<input name="note" minlength="10" value="قصير">');
    expect(nativeFieldErrors(form, t, LABELS)).toEqual({});
  });

  it('a value under the minimum takes the minimum sentence WITH its figure', () => {
    const form = formWith('<input name="note" type="number" min="10" value="4">');
    const errors = nativeFieldErrors(form, t, LABELS);
    expect(errors).toEqual({ note: t('errBelowMinimum', { 'الخانة': 'الملاحظة', 'الأدنى': '10' }) });
    // The figure really reached the sentence — a missing param renders «{الأدنى}» at a broker.
    expect(errors.note).toContain('10');
    expect(errors.note).not.toContain('{');
  });

  /*
   * ⛔ NO COLUMN NAME EVER REACHES THE SCREEN. A field absent from `labels` must fall to the
   * generic refusal rather than printing `requestedPremium` at an Arabic reader — `field-error.ts`
   * refuses even a humanised version, and this is that rule holding on the browser path too.
   */
  /**
   * 🔴 WALK FINDING O10 — «حدث خطأ ما» IS NEVER A FIELD'S MESSAGE.
   *
   * This test asserted the GENERIC refusal here, and the coordinator then submitted the provider's
   * 76-field registration form empty and read «حدث خطأ ما — حاول مرة أخرى» **ten times**, under
   * ten different boxes, as if ten unrelated things had failed.
   *
   * ⛔ The half of the old reasoning that was RIGHT is kept and still asserted: no column name,
   * and no humanised English version of one. What was wrong is the alternative — «something went
   * wrong» is not what happened; the reader left a box empty, and the product knows exactly that.
   */
  it('⛔ a field with no reader label gets an INSTRUCTION, not the generic refusal', () => {
    const form = formWith('<input name="requestedPremium" required value="">');
    const errors = nativeFieldErrors(form, t, LABELS);
    expect(errors.requestedPremium).toBe(t('errRequiredUnnamed'));
    /* ⛔ NOT THE CATCH-ALL — the whole of O10. */
    expect(errors.requestedPremium).not.toContain('حدث خطأ ما');
    /* ⛔ AND STILL NOT THE COLUMN NAME. */
    expect(errors.requestedPremium).not.toContain('requestedPremium');
  });

  it('⚠️ and a field the screen DOES label keeps its own name — the fix must not make forms vaguer', () => {
    const form = formWith('<input name="customerName" required value="">');
    const errors = nativeFieldErrors(form, t, LABELS);
    expect(errors.customerName).toBe(t('errRequired', { 'الخانة': 'اسم العميل' }));
  });

  it('a disabled or unnamed control is never reported', () => {
    const form = formWith(
      '<input name="customerName" required value="" disabled><input required value="">',
    );
    expect(nativeFieldErrors(form, t, LABELS)).toEqual({});
  });

  it('every failing field is reported, not just the first', () => {
    const form = formWith(
      '<input name="customerName" required value=""><input name="note" required value="">',
    );
    expect(Object.keys(nativeFieldErrors(form, t, LABELS)).sort()).toEqual(['customerName', 'note']);
  });

  /*
   * NON-VACUITY. Every assertion above compares against `t(...)`, so a `t` that returned the same
   * string for every key — or a dictionary lookup that silently yielded the key name — would make
   * them all pass together. These two sentences must actually differ and must actually be Arabic.
   */
  it('the sentences it is checked against are real and distinct', () => {
    const required = t('errRequired', { 'الخانة': 'اسم العميل' });
    const email = t('errEmail');
    expect(required).not.toBe(email);
    expect(required.length).toBeGreaterThan(5);
    expect(/[؀-ۿ]/.test(required)).toBe(true);
    expect(/[؀-ۿ]/.test(email)).toBe(true);
  });
});

