import type { CoverageChecklist, PolicySchedule, RequestedCoverageInput } from './policy-api';

/**
 * THE POLICY QUALITY CHECK'S FORM, AS DATA — message 60 §1.
 *
 * Process 20 compares the coverage the client AGREED to against the coverage the insurer ISSUED.
 * The officer supplies the agreed half; the issued half is already in the system as the open
 * `PolicySchedule`. This module decides which rows that form has and what it posts, as pure
 * functions, so every rule below is provable in a unit test rather than only through a browser.
 *
 * ## Why this exists at all: the form used to make the check impossible to pass
 *
 * It took four free-text boxes — two of them raw JSON, two comma-separated lists — and shipped
 * these defaults:
 *
 *     limits      {"buildings": "5000000.000"}
 *     sumsInsured {"total": "5000000.000"}
 *     namedPerils fire, flood, theft
 *
 * Measured against the real rows on the owner's own database
 * (`scripts/measurements/policy-check-form-population.ts`): every coverage key an issued schedule
 * actually carries is ARABIC — `لكل حادث`, `الإجمالي السنوي`, `الإجمالي` (owner decision 158
 * table ي) — and `namedPerils` / `extensions` are EMPTY on 62 of 62 schedules. So those defaults
 * met nothing. Run against the four checkable policies on dev they produced **8 mismatches each,
 * on 4 of 4**, every one of them a KEY-NAME artefact: `diffCoverage` unions the keys of both sides,
 * so `buildings` and `لكل حادث` became two rows that each reported the other side as absent, and
 * the FIGURES were never compared at all.
 *
 * That is not cosmetic. A discrepancy drives the policy to `DISCREPANCY`, files a
 * `ProfessionalIndemnityRiskEvent` against the broker, and blocks Delivery structurally — the
 * `WORKFLOW_TRANSITIONS.Policy` map has no `DISCREPANCY -> DELIVERED` edge. It had already happened:
 * `POL-OFFICE-A-1795724252765-407` sits at `DISCREPANCY` with a PI event logged and a stored
 * checklist whose six mismatches are six key-name artefacts and not one real figure difference.
 *
 * ⟶ So the rows are the keys the check compares, derived from the data, and a key name can no
 * longer be mistyped. That is the whole fix; the structured table is how it reaches a reader.
 *
 * ## The two halves, and why only one is prefilled
 *
 * The ISSUED side supplies the ROW SET — which items this policy has, so the officer knows what
 * needs a figure. It must NOT supply the VALUES: a form that shows what the policy says while
 * asking what was agreed is a four-eyes control anybody can satisfy by copying the cell next to
 * them, and Process 20 exists precisely because the issuing officer's transcription needs an
 * independent second reading.
 *
 * The ACCEPTED QUOTATION supplies values, because it IS the authoritative record of what was
 * agreed — prefilling from it automates a transcription rather than answering the question.
 * ⚠️ It can only ever fill `limits`: `Quotation` carries that one column of the four, and
 * `sumsInsured` / `namedPerils` / `extensions` occur on `PolicySchedule` and on NO other model in
 * the database. Measured on dev, it fills nothing even there — `limits` is NULL on 225 of 225
 * quotations — but the capture DTO accepts it, so a real office that records quoted limits gets
 * the prefill and the demo data does not. The measurement script reports both facts on every run.
 *
 * ## namedPerils / extensions start EMPTY, and that is deliberate
 *
 * There is no authoritative source to prefill them from — the quotation has no such column — and
 * prefilling them from the ISSUED list is the copy-the-next-cell defect in its purest form: the
 * check would pass by construction. So they are add-only, one input per item. A peril the policy
 * carries and the officer does not list comes back as `extra` (the insurer wrote cover nobody
 * agreed), and one listed but absent as `missing`. Both are real findings; neither can be produced
 * by a separator the officer did not know about.
 */

/** One `limits` / `sumsInsured` item: the stored key, and the agreed figure the officer supplies. */
export interface CoverageFieldRow {
  /** The item's name exactly as stored — Arabic in the demo data, an office's own word elsewhere.
   *  Never typed here, which is what makes a key-name mismatch unreachable. */
  key: string;
  /** What the client agreed this figure to be. Empty until the officer fills it. */
  value: string;
  /** True when the accepted quotation supplied the value. Display only — it does not change what
   *  is posted, because a prefilled figure the officer leaves alone is still their assertion. */
  prefilled: boolean;
}

/** One `namedPerils` / `extensions` item the officer asserts was agreed. */
export interface CoverageListRow {
  value: string;
}

export interface PolicyCheckForm {
  limits: CoverageFieldRow[];
  sumsInsured: CoverageFieldRow[];
  namedPerils: CoverageListRow[];
  extensions: CoverageListRow[];
}

/**
 * The agreed coverage a quotation can carry. One field, because one field is all `Quotation` has.
 *
 * `unknown` rather than `Record<string, unknown>`: the column is `Json?` and a row may hold an
 * array, a scalar or null from before any shape this code knows. It is narrowed once, here, instead
 * of being asserted at the call site — the shape `checkResultRows` takes with the stored checklist
 * for the same reason.
 *
 * ⛔ AND THE OTHER THREE DIMENSIONS ARE NOT ADDED HERE — OWNER DECISION 175, 29 November 2026.
 *
 * The check compares four dimensions and this interface offers one, so three quarters of the
 * prefill has no source anywhere: `sumsInsured`, `namedPerils` and `extensions` are columns on
 * `PolicySchedule` and on NO other model in the database. The officer types the agreed side of
 * those three by hand, which is what she does today.
 *
 * ⟶ Her ruling is that the fix belongs to MODULE 6 and not here: «مديول العروض احسن بس سجله مع
 * مديوله عشان ما تنسى». Widening this interface without widening `Quotation` would declare a field
 * the server cannot send — which is the exact defect decision 174 ruling 3 removed from
 * `/policies/[id]` in this same batch, where a page declared a `recommendation` no route returns.
 * ⛔ So it stays at one field until `Quotation` carries the other three, and ruling 2 adds that the
 * perils and extensions become PICK-LISTS whose words the owner ratifies before they are built.
 *
 * Recorded with its module at `docs/modules/module-06-request-for-quotes.md` § «قراراتٌ مسجَّلةٌ
 * لهذا المديول», so the next session finds it from the module rather than from this comment.
 */
export interface AcceptedCoverage {
  limits: unknown;
  /**
   * 🔴 WALK FINDING C5 — the agreed Sum Insured, one per line of the accepted programme.
   *
   * ⚠️ The paragraph above said «it stays at one field until `Quotation` carries the other
   * three», and that was a search for a column NAMED `sumsInsured`. The figure is
   * `InsuranceProgramLine.sumInsuredBasis` — the designed Sum Insured on the programme the
   * client's accepted recommendation points at. A true measurement, a wrong conclusion.
   *
   * ⚠️ OPTIONAL, because every caller that predates this row passes an object without it and a
   * check run against an old payload must keep working.
   */
  sumsInsuredBasis?: string[];
  /**
   * 🔴 MODULE 6 ITEM 8 (owner decision 175) — `Quotation` CARRIES THE OTHER THREE NOW, which is
   * the condition the paragraph above set. What the accepted quotation PICKED, in the words of
   * the lists it was picked from. Optional on the wire: a fixture, or a policy whose quotation
   * predates the module, carries none.
   */
  quoted?: {
    sumsInsured?: { name: string; amount: string }[];
    namedPerils?: string[];
    extensions?: string[];
  } | null;
}

function scalarToString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function objectKeys(value: unknown): string[] {
  const object = asObject(value);
  return object ? Object.keys(object) : [];
}

/**
 * The rows the check compares, in the order `diffCoverage` itself reports them.
 *
 * `limits` is the UNION of the issued keys and the quoted keys, sorted — the same union
 * `diffMap` builds on the server, so an item the quotation promised and the policy omits still gets
 * a row and can still be asserted. `sumsInsured` is the issued keys alone, there being no quoted
 * source for them.
 */
export function buildPolicyCheckForm(
  schedule: Pick<PolicySchedule, 'limits' | 'sumsInsured'> | null,
  accepted: AcceptedCoverage | null,
): PolicyCheckForm {
  const quoted = asObject(accepted?.limits);
  const issuedLimits = objectKeys(schedule?.limits);
  const limitKeys = [
    ...new Set([...issuedLimits, ...(quoted ? Object.keys(quoted) : [])]),
  ].sort();

  return {
    limits: limitKeys.map((key) => {
      const value = quoted ? scalarToString(quoted[key]) : null;
      return { key, value: value ?? '', prefilled: value !== null };
    }),
    /*
     * 🔴 WALK FINDING C5 — THE AGREED SUM INSURED FILLS THE ROW, AND ONLY WHERE IT CANNOT BE
     * THE WRONG ROW.
     *
     * ⛔ ONE FIGURE AND ONE ROW, OR NOTHING. A programme carries a basis per LINE and a schedule
     * carries sums under its own KEYS («الإجمالي», «الإجمالي السنوي» —
     * measured), and there is no mapping between the two. Filling a key by picking the
     * likeliest one is the key-name artefact this whole module exists to remove: it produced
     * 8 phantom mismatches on 4 of 4 policies and a `DISCREPANCY` with a professional-indemnity
     * event logged against the broker.
     *
     * ⟶ So the prefill fires only when the programme states exactly ONE basis and the schedule
     *   carries exactly ONE sum: then the figure belongs to that row and to no other, and no
     *   choice is being made. In every other case the officer supplies it, exactly as before.
     *
     * ⚠️ AND `prefilled` IS TRUE WHERE IT FIRES, which is what the screen reads to show that a
     * figure came from the record rather than from a keyboard — her sentence's own point.
     */
    sumsInsured: (() => {
      const keys = objectKeys(schedule?.sumsInsured).sort();
      const bases = accepted?.sumsInsuredBasis ?? [];
      const unambiguous = keys.length === 1 && bases.length === 1;
      /*
       * 🔴 MODULE 6 — THE QUOTATION'S OWN SUMS, UNDER THE SAME RULE: ONLY WHERE IT CANNOT BE THE
       * WRONG ROW. A quoted sum fills a row when its NAME IS that row's key exactly, or when
       * the quotation states one sum and the schedule carries one. ⛔ Never by likeness.
       */
      const quotedSums = accepted?.quoted?.sumsInsured ?? [];
      const single =
        keys.length === 1 && quotedSums.length === 1 ? quotedSums[0].amount : null;
      return keys.map((key) => {
        const byName = quotedSums.find((sum) => sum.name === key)?.amount ?? null;
        const fromQuotation = byName ?? single;
        if (fromQuotation !== null) {
          return { key, value: fromQuotation, prefilled: true };
        }
        return {
          key,
          value: unambiguous ? bases[0] : '',
          prefilled: unambiguous,
        };
      });
    })(),
    // Add-only — see the module docblock. An empty list here is the correct starting state and not
    // a missing prefill.
    /*
     * 🔴 MODULE 6 ITEM 8 — AND NOW THERE IS A SOURCE. The paragraph above was true while the
     * quotation carried neither list; it carries both now, picked from the line's own lists, and
     * the ACCEPTED QUOTATION is «the authoritative record of what was agreed» by this module's
     * own reasoning. ⛔ Still never from the ISSUED list. A policy whose quotation picked
     * nothing starts empty exactly as before.
     */
    namedPerils: (accepted?.quoted?.namedPerils ?? []).map((value) => ({ value })),
    extensions: (accepted?.quoted?.extensions ?? []).map((value) => ({ value })),
  };
}

/**
 * Why the check cannot run yet, or null when it can.
 *
 * Every reason below is the SERVER's own rule, read off `assertCoverageFigures`: it refuses a
 * `limits` or `sumsInsured` object with zero entries, and refuses a value that is not a string or a
 * finite number. The old form asked only whether two textareas parsed as JSON, so `{}` passed the
 * button and came back a 422 — and a blank row passed it and came back a phantom discrepancy.
 *
 * `blank-row` is listed before the two empties on purpose: a blank row is the state an officer is
 * actually in halfway through, and naming the emptiness instead would tell them to add an item they
 * can see is already there.
 */
export type PolicyCheckBlockedReason =
  | 'blank-row'
  | 'no-limit'
  | 'no-sum-insured';

export function policyCheckBlockedReason(
  form: PolicyCheckForm,
): PolicyCheckBlockedReason | null {
  const blank = (value: string): boolean => value.trim().length === 0;
  const anyBlank =
    form.limits.some((row) => blank(row.value)) ||
    form.sumsInsured.some((row) => blank(row.value)) ||
    form.namedPerils.some((row) => blank(row.value)) ||
    form.extensions.some((row) => blank(row.value));
  if (anyBlank) return 'blank-row';
  if (form.limits.length === 0) return 'no-limit';
  if (form.sumsInsured.length === 0) return 'no-sum-insured';
  return null;
}

/**
 * What the form posts.
 *
 * Blank rows are OMITTED rather than sent as `''`: an empty string is a value, and the server would
 * compare it against the issued figure and report a difference that nobody asserted. Omitting is
 * also the honest reading of a removed row — an item the officer has said was not part of the agreed
 * cover — which is what the remove control means. Unreachable through the screen while
 * {@link policyCheckBlockedReason} returns `blank-row`, and correct if it ever is reached.
 */
export function toRequestedCoverage(form: PolicyCheckForm): RequestedCoverageInput {
  const filled = (rows: CoverageFieldRow[]): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const row of rows) {
      if (row.value.trim().length > 0) out[row.key] = row.value.trim();
    }
    return out;
  };
  const list = (rows: CoverageListRow[]): string[] =>
    rows.map((row) => row.value.trim()).filter((value) => value.length > 0);

  return {
    limits: filled(form.limits),
    sumsInsured: filled(form.sumsInsured),
    namedPerils: list(form.namedPerils),
    extensions: list(form.extensions),
  };
}

/** One line of the result, whichever of the four dimensions it came from. */
export interface CheckResultRow {
  /** Which group this line belongs to — the screen heads each group with its own shipped label. */
  group: 'limits' | 'sumsInsured' | 'namedPerils' | 'extensions';
  /** The item, as stored. For a peril or an extension the item IS its own text. */
  item: string;
  /** What the agreed coverage said, or null where it said nothing about this item. */
  requested: string | null;
  /** What the issued policy says, or null where it carries no such item. */
  issued: string | null;
  match: boolean;
}

function isChecklist(value: unknown): value is CoverageChecklist {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Partial<CoverageChecklist>;
  return (
    Array.isArray(candidate.limits) &&
    Array.isArray(candidate.sumsInsured) &&
    typeof candidate.namedPerils === 'object' &&
    candidate.namedPerils !== null &&
    typeof candidate.extensions === 'object' &&
    candidate.extensions !== null
  );
}

/**
 * The server's stored checklist, flattened to one row per item — the line-by-line result.
 *
 * ⛔ NOTHING IS RE-DERIVED HERE. `match` is the server's own verdict, read off the row; this
 * function reshapes and does not decide. `diffCoverage` compares money at fils precision and
 * descriptors case- and whitespace-insensitively, and a screen that re-ran that comparison in
 * JavaScript would eventually disagree with the record a regulator reads.
 *
 * A list dimension becomes one row per DISTINCT item across both sides, each saying whether that
 * item is on the agreed side, the issued side, or both — so `missing` and `extra` are visible as
 * the asymmetry they are, under the same two column headings as the figures, instead of needing two
 * words of their own.
 *
 * Returns `[]` for a payload that is not a checklist — `PolicyChecking.checklistResult` is
 * `Json?` on a row that may predate any shape this code knows, so the reader is narrowed rather
 * than trusted.
 */
export function checkResultRows(checklist: unknown): CheckResultRow[] {
  if (!isChecklist(checklist)) return [];
  const rows: CheckResultRow[] = [];

  for (const group of ['limits', 'sumsInsured'] as const) {
    for (const field of checklist[group]) {
      rows.push({
        group,
        item: field.key,
        requested: field.requested,
        issued: field.issued,
        match: field.match,
      });
    }
  }

  for (const group of ['namedPerils', 'extensions'] as const) {
    const comparison = checklist[group];
    const requested = comparison.requested ?? [];
    const issued = comparison.issued ?? [];
    const normalise = (value: string): string => value.trim().replace(/\s+/g, ' ').toLowerCase();
    const issuedKeys = new Set(issued.map(normalise));
    const requestedKeys = new Set(requested.map(normalise));
    for (const item of [...requested, ...issued.filter((i) => !requestedKeys.has(normalise(i)))]) {
      const onIssued = issuedKeys.has(normalise(item));
      const onRequested = requestedKeys.has(normalise(item));
      rows.push({
        group,
        item,
        requested: onRequested ? item : null,
        issued: onIssued ? item : null,
        match: onRequested && onIssued,
      });
    }
  }

  return rows;
}
