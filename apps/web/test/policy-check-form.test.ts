import { describe, expect, it } from 'vitest';
import {
  buildPolicyCheckForm,
  checkResultRows,
  policyCheckBlockedReason,
  toRequestedCoverage,
  type PolicyCheckForm,
} from '../lib/policy/policy-check-form';

/**
 * THE POLICY QUALITY CHECK'S FORM — message 60 §1.
 *
 * These are PURE functions over the policy payload, so every rule the screen depends on is proved
 * here rather than only in a browser. That is deliberate and it is the message-57 §29 lesson
 * pointed the useful way: the clauses that used to live inline inside a React component were
 * reachable only through Playwright, and the two that mattered most — which rows exist, and what is
 * posted — are exactly the two a screenshot cannot check.
 */

/** The real shape on the owner's database: ARABIC keys (owner decision 158 table ي). */
const SCHEDULE = {
  limits: { 'لكل حادث': '63484.000', 'الإجمالي السنوي': '126968.000' },
  sumsInsured: { الإجمالي: '63484.000' },
};

describe('buildPolicyCheckForm — the rows ARE the keys the check compares', () => {
  it('derives one limits row per issued key, and one sums row, with NO value prefilled from the issued side', () => {
    const form = buildPolicyCheckForm(SCHEDULE, null);

    expect(form.limits.map((r) => r.key)).toEqual([
      'الإجمالي السنوي',
      'لكل حادث',
    ]);
    expect(form.sumsInsured.map((r) => r.key)).toEqual(['الإجمالي']);

    /*
     * THE LOAD-BEARING ASSERTION OF THIS WHOLE SECTION. The issued side supplies the row SET and
     * must never supply the VALUES: a form that shows what the policy says while asking what was
     * agreed is a four-eyes control anybody satisfies by copying the cell beside them. If this ever
     * passes with the issued figures in it, Process 20 has stopped being a check.
     */
    expect(form.limits.map((r) => r.value)).toEqual(['', '']);
    expect(form.sumsInsured.map((r) => r.value)).toEqual(['']);
    expect(form.limits.every((r) => !r.prefilled)).toBe(true);
  });

  it('starts namedPerils and extensions EMPTY — there is no source to prefill them from, and the issued list would make the check pass by construction', () => {
    const form = buildPolicyCheckForm(SCHEDULE, null);
    expect(form.namedPerils).toEqual([]);
    expect(form.extensions).toEqual([]);
  });

  it('prefills a limits value from the accepted quotation, and marks it as prefilled', () => {
    const form = buildPolicyCheckForm(SCHEDULE, {
      limits: { 'لكل حادث': '63484.000' },
    });
    const row = form.limits.find((r) => r.key === 'لكل حادث');
    expect(row).toEqual({ key: 'لكل حادث', value: '63484.000', prefilled: true });
    // The key the quotation says nothing about still gets a row, and stays empty.
    expect(form.limits.find((r) => r.key === 'الإجمالي السنوي')).toEqual({
      key: 'الإجمالي السنوي',
      value: '',
      prefilled: false,
    });
  });

  it('UNIONS the quoted keys with the issued ones, so an agreed limit the policy omits still gets a row', () => {
    // `diffMap` on the server unions both sides' keys. A quoted item missing from the policy is a
    // real finding — cover that was agreed and not written — and it cannot be reported from a form
    // that has no row for it.
    const form = buildPolicyCheckForm(SCHEDULE, {
      limits: { 'حد المسؤولية': '500000.000' },
    });
    expect(form.limits.map((r) => r.key)).toEqual([
      'الإجمالي السنوي',
      'حد المسؤولية',
      'لكل حادث',
    ]);
  });

  it('survives a policy with no open schedule, and a quotation whose limits are not an object', () => {
    expect(buildPolicyCheckForm(null, null)).toEqual({
      limits: [],
      sumsInsured: [],
      namedPerils: [],
      extensions: [],
    });
    // `Quotation.limits` is `Json?` — a row may hold null, an array or a scalar.
    for (const limits of [null, undefined, [], 'x', 7] as unknown[]) {
      expect(buildPolicyCheckForm(SCHEDULE, { limits }).limits.map((r) => r.value)).toEqual([
        '',
        '',
      ]);
    }
  });

  it('coerces a numeric quoted figure to a string, because the input is a text box', () => {
    const form = buildPolicyCheckForm(SCHEDULE, { limits: { 'لكل حادث': 63484 } });
    expect(form.limits.find((r) => r.key === 'لكل حادث')?.value).toBe('63484');
  });
});

describe('policyCheckBlockedReason — the SERVER’s own rules, read off assertCoverageFigures', () => {
  const filled: PolicyCheckForm = {
    limits: [{ key: 'لكل حادث', value: '1.000', prefilled: false }],
    sumsInsured: [{ key: 'الإجمالي', value: '2.000', prefilled: false }],
    namedPerils: [],
    extensions: [],
  };

  it('is null once every row carries a figure and both figure groups have one', () => {
    expect(policyCheckBlockedReason(filled)).toBeNull();
  });

  it('blocks a BLANK row — which the old form let through, and which produced a phantom discrepancy', () => {
    expect(
      policyCheckBlockedReason({
        ...filled,
        limits: [...filled.limits, { key: 'الإجمالي السنوي', value: '', prefilled: false }],
      }),
    ).toBe('blank-row');
    // Whitespace is blank. A space is not a figure.
    expect(
      policyCheckBlockedReason({
        ...filled,
        sumsInsured: [{ key: 'الإجمالي', value: '   ', prefilled: false }],
      }),
    ).toBe('blank-row');
    // And a blank PERIL row too — one empty add-row must not be submittable.
    expect(
      policyCheckBlockedReason({ ...filled, namedPerils: [{ value: '' }] }),
    ).toBe('blank-row');
  });

  it('blocks an EMPTY limits or sums group, because the server answers 422 for one', () => {
    // `assertCoverageFigures` throws `must have at least one entry`. The old form sent `{}` with
    // the button ENABLED whenever the textarea held valid-but-empty JSON, and got back a 422.
    expect(policyCheckBlockedReason({ ...filled, limits: [] })).toBe('no-limit');
    expect(policyCheckBlockedReason({ ...filled, sumsInsured: [] })).toBe('no-sum-insured');
  });

  it('reports blank-row BEFORE an empty group, because that is the state the officer is actually in', () => {
    // Both wrong at once: naming the emptiness would tell somebody to add an item they can see is
    // already on the screen.
    expect(
      policyCheckBlockedReason({
        limits: [{ key: 'لكل حادث', value: '', prefilled: false }],
        sumsInsured: [],
        namedPerils: [],
        extensions: [],
      }),
    ).toBe('blank-row');
  });
});

describe('toRequestedCoverage — what is posted', () => {
  it('posts the stored keys with the officer’s figures, trimmed', () => {
    expect(
      toRequestedCoverage({
        limits: [{ key: 'لكل حادث', value: ' 63484.000 ', prefilled: false }],
        sumsInsured: [{ key: 'الإجمالي', value: '63484.000', prefilled: true }],
        namedPerils: [{ value: ' حريق ' }, { value: 'سرقة' }],
        extensions: [],
      }),
    ).toEqual({
      limits: { 'لكل حادث': '63484.000' },
      sumsInsured: { الإجمالي: '63484.000' },
      namedPerils: ['حريق', 'سرقة'],
      extensions: [],
    });
  });

  it('OMITS a blank row rather than sending an empty string, which the server would compare and report as a difference', () => {
    expect(
      toRequestedCoverage({
        limits: [
          { key: 'لكل حادث', value: '1.000', prefilled: false },
          { key: 'الإجمالي السنوي', value: '', prefilled: false },
        ],
        sumsInsured: [],
        namedPerils: [{ value: '' }],
        extensions: [],
      }),
    ).toEqual({
      limits: { 'لكل حادث': '1.000' },
      sumsInsured: {},
      namedPerils: [],
      extensions: [],
    });
  });

  it('NEVER parses a separator — a value containing an Arabic or an ASCII comma stays ONE item', () => {
    /*
     * The old form split on `','` only, so «حريق، سرقة» written with the Arabic comma U+060C
     * arrived as ONE peril literally named "حريق، سرقة" — the owner's own reported defect. Both
     * commas now survive as text, because nothing splits anything: there is one input per item.
     */
    const posted = toRequestedCoverage({
      limits: [{ key: 'ك', value: '1', prefilled: false }],
      sumsInsured: [{ key: 'ج', value: '1', prefilled: false }],
      namedPerils: [{ value: 'حريق، سرقة' }, { value: 'fire, flood' }],
      extensions: [],
    });
    expect(posted.namedPerils).toEqual(['حريق، سرقة', 'fire, flood']);
  });
});

describe('checkResultRows — the server’s verdict, reshaped and never re-derived', () => {
  /** The checklist exactly as it is stored on `POL-OFFICE-A-1795724252765-407` on the dev database. */
  const LIVE_CHECKLIST = {
    limits: [
      { key: 'liability', match: false, issued: null, requested: '500000' },
      { key: 'الإجمالي السنوي', match: false, issued: '126968.000', requested: null },
      { key: 'لكل حادث', match: false, issued: '63484.000', requested: null },
    ],
    sumsInsured: [
      { key: 'total', match: false, issued: null, requested: '515486.000' },
      { key: 'الإجمالي', match: false, issued: '63484.000', requested: null },
    ],
    namedPerils: {
      extra: [],
      match: false,
      issued: [],
      missing: ['حريق', 'سرقة'],
      requested: ['حريق', 'سرقة'],
    },
    extensions: { extra: [], match: true, issued: [], missing: [], requested: [] },
  };

  it('flattens the real stored checklist to one row per item, keeping the server’s own match verdict', () => {
    const rows = checkResultRows(LIVE_CHECKLIST);
    expect(rows).toHaveLength(7);
    expect(rows.filter((r) => r.group === 'limits')).toHaveLength(3);
    expect(rows.filter((r) => r.group === 'sumsInsured')).toHaveLength(2);
    expect(rows.filter((r) => r.group === 'namedPerils')).toHaveLength(2);
    // `extensions` matched with nothing on either side, so it contributes no row.
    expect(rows.filter((r) => r.group === 'extensions')).toHaveLength(0);

    expect(rows[0]).toEqual({
      group: 'limits',
      item: 'liability',
      requested: '500000',
      issued: null,
      match: false,
    });
  });

  it('shows a matching row as matching, with both figures', () => {
    const rows = checkResultRows({
      ...LIVE_CHECKLIST,
      limits: [{ key: 'لكل حادث', match: true, issued: '63484.000', requested: '63484.000' }],
    });
    expect(rows[0]).toEqual({
      group: 'limits',
      item: 'لكل حادث',
      requested: '63484.000',
      issued: '63484.000',
      match: true,
    });
  });

  it('turns a list dimension into one row per DISTINCT item, saying which side carries it', () => {
    const rows = checkResultRows({
      limits: [],
      sumsInsured: [],
      namedPerils: {
        requested: ['حريق'],
        issued: ['سرقة', 'حريق'],
        missing: [],
        extra: ['سرقة'],
        match: false,
      },
      extensions: { requested: [], issued: [], missing: [], extra: [], match: true },
    });
    expect(rows).toEqual([
      // Agreed AND issued — a match.
      { group: 'namedPerils', item: 'حريق', requested: 'حريق', issued: 'حريق', match: true },
      // On the policy and NOT agreed — cover nobody asked for, which is `extra`.
      { group: 'namedPerils', item: 'سرقة', requested: null, issued: 'سرقة', match: false },
    ]);
  });

  it('does not duplicate a list item that differs only by case or spacing, because the server does not either', () => {
    // `normalizeDescriptor` on the server folds case and collapses whitespace, so `Fire` and `fire`
    // are ONE item there. Two rows here would report a difference the record does not contain.
    const rows = checkResultRows({
      limits: [],
      sumsInsured: [],
      namedPerils: {
        requested: ['Fire'],
        issued: ['fire'],
        missing: [],
        extra: [],
        match: true,
      },
      extensions: { requested: [], issued: [], missing: [], extra: [], match: true },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].match).toBe(true);
  });

  it('returns no rows for a payload that is not a checklist, rather than throwing on a screen', () => {
    // `PolicyChecking.checklistResult` is `Json?` and a row may predate any shape this code knows.
    for (const value of [null, undefined, {}, [], 'x', 7, { limits: 'no' }] as unknown[]) {
      expect(checkResultRows(value)).toEqual([]);
    }
  });
});

describe('walk finding C5 — the agreed Sum Insured fills its own row, and only its own', () => {
  const schedule = (sumsInsured: Record<string, string>) =>
    ({ limits: {}, sumsInsured }) as unknown as Parameters<
      typeof buildPolicyCheckForm
    >[0];

  it('🔴 fills the row when the programme states ONE basis and the schedule carries ONE sum', () => {
    const form = buildPolicyCheckForm(schedule({ 'الإجمالي': '0.000' }), {
      limits: null,
      sumsInsuredBasis: ['5000000.000'],
    });
    expect(form.sumsInsured).toEqual([
      { key: 'الإجمالي', value: '5000000.000', prefilled: true },
    ]);
  });

  it('⛔ fills NOTHING when the schedule carries two sums — a figure in the wrong row is the defect this module exists to remove', () => {
    /*
     * ⚠️ THE DIRECTION THAT MATTERS. A programme carries a basis per LINE and a schedule carries
     * sums under its own KEYS, with no mapping between them; picking the likeliest key produced
     * 8 phantom mismatches on 4 of 4 policies, a `DISCREPANCY`, and a professional-indemnity
     * event logged against the broker. So two sums and one basis must prefill neither.
     */
    const form = buildPolicyCheckForm(
      schedule({ 'الإجمالي': '0.000', 'لكل حادث': '0.000' }),
      { limits: null, sumsInsuredBasis: ['5000000.000'] },
    );
    expect(form.sumsInsured.every((r) => r.value === '')).toBe(true);
    expect(form.sumsInsured.every((r) => r.prefilled === false)).toBe(true);
  });

  it('⛔ fills nothing when the programme states two bases against one sum', () => {
    const form = buildPolicyCheckForm(schedule({ 'الإجمالي': '0.000' }), {
      limits: null,
      sumsInsuredBasis: ['5000000.000', '250000.000'],
    });
    expect(form.sumsInsured[0]).toEqual({
      key: 'الإجمالي',
      value: '',
      prefilled: false,
    });
  });

  it('⚠️ keeps working for a caller that sends no basis at all', () => {
    /* Every call site that predates this row passes `{ limits }` and must keep behaving. */
    const form = buildPolicyCheckForm(schedule({ 'الإجمالي': '0.000' }), {
      limits: null,
    });
    expect(form.sumsInsured[0].prefilled).toBe(false);
  });
});
