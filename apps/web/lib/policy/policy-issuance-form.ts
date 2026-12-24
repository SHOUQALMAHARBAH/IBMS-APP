import type { RequestedCoverageInput } from './policy-api';

/**
 * 🔴 THE POLICY ISSUANCE FORM, AS DATA — WALK 2 ROW 34, 24 DECEMBER 2026.
 *
 * The coordinator issued a real policy from the placement officer's account and read this:
 *
 *   > «**إصدار الوثيقة معبّأ سلفاً ببيانات وهمية:** «الحدود (JSON)» `buildings 5000000` ·
 *   >  «المبالغ المؤمَّن عليها (JSON)» `total 5000000` · «الأخطار» `fire, flood, theft`. من ينسى
 *   >  تعديلها يُصدر وثيقة بحدود لم يتّفق عليها أحد. **وقد حُفظت كذلك على وثيقتي.**»
 *
 * And from the checking officer's account, one screen later:
 *
 *   > «(إثبات) الأخطار الوهمية `fire · flood · theft` المعبّأة سلفاً عند الإصدار أنتجت **ثلاثة
 *   >  اختلافات كاذبة** في الفحص، وأسماء البنود تظهر `buildings` · `total`»
 *
 * ## ⚠️ THE SAME THREE DEFAULTS, ONE FORM LATER — AND THE OTHER FORM WAS FIXED IN MESSAGE 60
 *
 * `policy-check-form.ts`'s header is about these exact literals on the CHECKING form, measured
 * against the owner's own database: every coverage key an issued schedule carries is Arabic, and
 * `buildings` / `total` met nothing, so the check produced key-name artefacts instead of comparing
 * figures. That form became a table of rows derived from the data and the defaults went.
 *
 * ⛔ THE ISSUANCE FORM KEPT THEM, and it is the form that WRITES the keys. So message 60 removed
 * the symptom from the reader who COMPARES and left the cause with the reader who RECORDS: the
 * three literals went onto a real policy (`POL-A-2026-WALK2`), and the check then reported three
 * differences that were nobody's mistake.
 *
 * ## WHAT THIS MODULE IS
 *
 * The rows the issuance form has and the body it posts, as pure functions — the same shape and for
 * the same reason as `policy-check-form.ts`: every rule below is then provable in a unit test
 * rather than only through a browser.
 *
 * ## ⛔ IT STARTS EMPTY, AND THAT IS THE WHOLE REPAIR
 *
 * There is nothing to prefill FROM. The accepted quotation carries `limits` and nothing else
 * (measured: NULL on 225 of 225 on dev), and `sumsInsured` / `namedPerils` / `extensions` exist on
 * `PolicySchedule` and on no other model — so at issuance there is no authoritative source for any
 * of the four. ⟶ A default here is not a convenience; it is an assertion about an insurer's
 * document, made by this repository, that a reader who scrolls past it will sign.
 *
 * ⚠️ AND THE NAME IS TYPED HERE, WHICH IS THE ONE PLACE IT MAY BE. The checking form derives its
 * keys from the issued schedule precisely so a key cannot be mistyped against it; this form is
 * where that schedule is created, so the officer transcribes the insurer's own item names. ⟶ That
 * is why a row carries a `name` at all, and why `policy-check-form.ts`'s `CoverageFieldRow` — whose
 * `key` is deliberately never typed — is a different type rather than a shared one.
 */

/** One `limits` / `sumsInsured` item as the issuing officer transcribes it from the document. */
export interface IssuanceFigureRow {
  /** The item's name, in the insurer's own words. Arabic in every schedule measured on dev. */
  name: string;
  /** The figure against it. A money string — never a JS number (`money-decimal-jod`). */
  value: string;
}

/** One `namedPerils` / `extensions` item. */
export interface IssuanceListRow {
  value: string;
}

export interface PolicyIssuanceForm {
  limits: IssuanceFigureRow[];
  sumsInsured: IssuanceFigureRow[];
  namedPerils: IssuanceListRow[];
  extensions: IssuanceListRow[];
}

export type IssuanceFigureGroup = 'limits' | 'sumsInsured';
export type IssuanceListGroup = 'namedPerils' | 'extensions';

/**
 * The form a reader is handed.
 *
 * ⚠️ ONE BLANK ROW IN EACH FIGURE GROUP AND NONE IN THE LISTS. `assertCoverageFigures` refuses an
 * empty `limits` or `sumsInsured` — both are mandatory — so a reader must fill one of each, and a
 * group whose only control is an «إضافة» button reads as optional. ⛔ The lists ARE optional
 * (`@IsOptional()` on both), and a blank row in them would be a box asking for a peril that the
 * schedule does not require.
 */
export function emptyIssuanceForm(): PolicyIssuanceForm {
  return {
    limits: [{ name: '', value: '' }],
    sumsInsured: [{ name: '', value: '' }],
    namedPerils: [],
    extensions: [],
  };
}

/** A row the reader has not filled at all — dropped rather than refused. */
function isBlank(row: IssuanceFigureRow): boolean {
  return row.name.trim() === '' && row.value.trim() === '';
}

/**
 * Why the form cannot be submitted, as a translation key, or `null`.
 *
 * ⛔ EVERY REASON IS A SHIPPED SENTENCE. The two that can occur here are already in the dictionary
 * for the same facts: `policyQcBlockedBlankRow` («أدخل التغطية المطلوبة») is the checking form's
 * own «there is a row with nothing in it», and `policyMustHaveLimits` does not exist — so a group
 * with no filled row reports the blank-row sentence too, which is true of it: a mandatory group
 * holding one empty row IS a blank row.
 */
export function issuanceBlockedReason(
  form: PolicyIssuanceForm,
): 'blankRow' | 'duplicateName' | null {
  for (const group of ['limits', 'sumsInsured'] as const) {
    const rows = form[group].filter((row) => !isBlank(row));
    if (rows.length === 0) return 'blankRow';
    /*
     * ⚠️ HALF-FILLED IS BLOCKED, NOT DROPPED. A name with no figure is an item the insurer issued
     * whose limit nobody recorded, and a figure with no name is a number the check cannot compare
     * to anything — both reach the server as a schedule that LOOKS complete.
     */
    if (rows.some((row) => row.name.trim() === '' || row.value.trim() === '')) {
      return 'blankRow';
    }
    /*
     * 🔴 TWO ROWS WITH ONE NAME SILENTLY BECOME ONE. The payload is an object keyed by name, so the
     * second write wins and the first figure is gone — with nothing on screen to say so. ⛔ It
     * cannot be resolved by the form (which of the two did the reader mean?), so it is refused.
     */
    const names = rows.map((row) => row.name.trim());
    if (new Set(names).size !== names.length) return 'duplicateName';
  }
  /*
   * ⚠️ A BLANK LIST ROW IS DROPPED RATHER THAN REFUSED, which is the opposite of the figure groups
   * and for a stated reason: a peril the reader added a box for and then left empty is a peril they
   * decided against, and nothing downstream needs it. An empty NAME in a mandatory figure group is
   * not that — it is a mandatory item with no value.
   */
  return null;
}

/** The `schedule` body `POST /policies/:id/issuance` takes. */
export function issuanceSchedulePayload(
  form: PolicyIssuanceForm,
): RequestedCoverageInput {
  const figures = (group: IssuanceFigureGroup): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const row of form[group]) {
      if (isBlank(row)) continue;
      out[row.name.trim()] = row.value.trim();
    }
    return out;
  };
  const list = (group: IssuanceListGroup): string[] =>
    form[group].map((row) => row.value.trim()).filter((v) => v.length > 0);

  return {
    limits: figures('limits'),
    sumsInsured: figures('sumsInsured'),
    namedPerils: list('namedPerils'),
    extensions: list('extensions'),
  };
}
