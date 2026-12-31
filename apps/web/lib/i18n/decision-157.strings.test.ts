import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { lookupOptional, type TranslationKey } from './translations';
import {
  HOLD_CONDITIONS,
  HOLD_IDENTITY_NOT_RECORDED_KEY,
  HOLD_SENTENCE_KEY,
} from '../module15/wording';

/**
 * 🔴 OWNER DECISION 157 + THE REST OF DECISION 153 §٢ — EVERY STRING RE-SLICED FROM HER PAPERS.
 *
 * ## What this pins
 *
 * Message 51 §1 turned ~37 hard-coded English fragments on the demo path into dictionary keys.
 * Every Arabic value came out of one of two tables:
 *
 *   - `docs/decision-153-answer-sheet-3.md` §٢ — four-cell rows, `| # | الموضع | يُطبَع اليوم | النص |`
 *   - `docs/decision-157-answer-sheet-4.md` tables أ / ب / ج / د
 *
 * ## ⛔ NOTHING HERE IS RETYPED
 *
 * The expected strings are read out of her papers AT TEST TIME. A test holding its own copy of
 * her Arabic is a second home for it, free to agree with a dictionary that drifted the same way
 * — which is how a hand-spelled anchor drifted by one shadda on 2026-11-17 and reported zero
 * occurrences of a span plainly in the file.
 *
 * ## 🔴 AND THE ROW NUMBER ALONE IS NOT ENOUGH IN DECISION 157
 *
 * `decision-153.strings.test.ts` filters by CELL COUNT, because §١'s rulings table also carries a
 * row numbered ٣. That is not sufficient here: decision 157 carries a row numbered ٧ in table أ
 * (the policy checking line) AND a row numbered ٧ in table ج (the asset count), both four cells
 * wide. A whole-file search would pick whichever came first and pin the dictionary to the wrong
 * sentence while reporting a clean slice. So every lookup is SCOPED TO ITS SECTION as well.
 *
 * ## The one thing that is transformed rather than compared
 *
 * She writes a value slot as `{...}` with an Arabic word in it — «القسط المطلوب: {المبلغ}» — and
 * says so in both papers: «`{…}` موضع قيمة يضعها النظام». A slot NAME is engineering, not ratified
 * words, so it is mapped to the Latin param `translate()` substitutes. That mapping is applied
 * here and carries a NON-VACUITY FLOOR below, so it can never quietly become the identity
 * function and start asserting the un-mapped text.
 */

const REPO = join(__dirname, '..', '..', '..', '..');
const P153 = join(REPO, 'docs', 'decision-153-answer-sheet-3.md');
const P157 = join(REPO, 'docs', 'decision-157-answer-sheet-4.md');

/** Section headings, by their first character — her tables أ / ب / ج / د. */
const SEC_A = '### أ';
const SEC_B = '### ب';
const SEC_J = '### ج';
const SEC_D = '### د';
/** Decision 153 §٢ — «## ٢ — النصوص المصادَق عليها». */
const SEC_153 = '## ٢';

/** The body of one section of a paper, heading included, up to the next heading. */
function section(paper: string, heading: string): string {
  const body = readFileSync(paper, 'utf8');
  const at = body.indexOf(heading);
  expect(
    at,
    `${paper} must contain the heading ${heading} exactly once`,
  ).toBeGreaterThanOrEqual(0);
  expect(body.indexOf(heading, at + 1), `${heading} is not unique`).toBe(-1);
  const ends = [body.indexOf('\n### ', at + 1), body.indexOf('\n## ', at + 1)]
    .filter((x) => x > 0)
    .sort((a, b) => a - b);
  return ends.length > 0 ? body.slice(at, ends[0]) : body.slice(at);
}

/** One row of one table, by its id, with the cell count checked. */
function row(
  paper: string,
  heading: string,
  cells: number,
  id: string,
): string[] {
  const found = [...section(paper, heading).matchAll(/^\|([^\n]*)\|\s*$/gm)]
    .map((m) => m[1].split('|').map((c) => c.trim()))
    .filter((c) => c.length === cells && c[0] === id);
  expect(
    found,
    `${paper} ${heading} must carry exactly one ${cells}-cell row with id ${id} — ` +
      'if it does not, the comparison below is reading the wrong table and would pass ' +
      'against anything',
  ).toHaveLength(1);
  return found[0];
}

/**
 * Her slot names, mapped to the params `translate()` substitutes.
 *
 * Longest first: «{اسم الحالة}» must be tried before «{الحالة}», or the first would be left
 * holding a stray «اسم ». A wrong entry here cannot make a test pass — the mapped text simply
 * stops matching the dictionary and the comparison goes red.
 */
const SLOTS: readonly (readonly [string, string])[] = [
  ['{اسم الحالة}', '{status}'],
  ['{اسم الموظف}', '{name}'],
  ['{المبلغ}', '{amount}'],
  ['{التاريخ}', '{date}'],
  ['{العدد}', '{count}'],
  ['{الحالة}', '{status}'],
  ['{الاسم}', '{name}'],
  ['{اسمها}', '{name}'],
];

let slotsApplied = 0;

function withLatinSlots(text: string): string {
  let out = text;
  for (const [ar, latin] of SLOTS) {
    if (out.includes(ar)) slotsApplied += 1;
    out = out.split(ar).join(latin);
  }
  // No Arabic may survive inside a slot: that would mean her paper used a name this map does
  // not know, and the comparison below would fail with a confusing diff instead of here.
  for (const m of out.matchAll(/\{[^}]*\}/g)) {
    expect(
      /[؀-ۿ]/.test(m[0]),
      `an unmapped Arabic value slot survived: ${m[0]} in ${text}`,
    ).toBe(false);
  }
  return out;
}

/** key -> the cell its Arabic must equal, byte for byte. */
const FROM_153: readonly (readonly [TranslationKey, string])[] = [
  ['policySectionRequestedPremium', '٤'],
  ['policySectionInception', '٥'],
  ['policySectionScheduleOngoing', '٦'],
  ['policySectionReceiptAcknowledged', '٨'],
  ['endorsementCommissionReversalLabel', '٩-ب'],
  ['iprogdSumInsuredAtQuotation', '١٢'],
  ['claimDocRequiredMark', '١٣'],
  ['endorsementBasisProRata', '١٤-أ'],
  ['endorsementBasisShortPeriod', '١٤-ب'],
  ['naListUpdatedLabel', '١٥'],
  ['customerCrmIntro', '١٨'],
  ['usrSelect', '٢٠-أ'],
  ['usrSelect2', '٢٠-أ'],
  ['rcLineChoosePlaceholder', '٢٠-ب'],
];

const FROM_157_A: readonly (readonly [TranslationKey, string])[] = [
  ['policySectionCheckedBy', '٧'],
  ['rfqOpportunityStatusRefusal', '١٦'],
];

// Rows ٢-٩ and ٦-ب were the words of the settle form that decision 225 replaced (module 9): an insurer
// pays a settlement of many policies now, so that form and its two sentences are gone.
const FROM_157_B: readonly (readonly [TranslationKey, string])[] = [
  ['policySectionIssuedPremium', '٢-١'],
  ['policySectionExpiry', '٢-٢'],
  ['policySectionScheduleEffective', '٢-٣'],
  ['policySectionNamedPerils', '٢-٤'],
  ['policySectionExtensions', '٢-٥'],
  ['policySectionDeliveryRecipient', '٢-٦'],
  ['claimCardSettledMark', '٢-٧'],
  ['polCommOverrideApproved', '٢-٨'],
  ['naNewProfileSelectPlaceholder', '٢-١٠'],
  ['naReviewMarkReviewedButton', '٢-١١'],
  ['crateStatusClosed', '٢-١٣'],
];

const FROM_157_J: readonly (readonly [TranslationKey, string])[] = [
  ['policySectionPremiumVariance', '٣'],
  ['claimCardBrokerProcessed', '٥-أ'],
  ['claimCardSecondApproved', '٥-ب'],
  ['claimCardAwaitingSecondApprover', '٥-ج'],
  ['polCommOverridePendingApproval', '٦-أ'],
  ['iprogdAssetCountLabel', '٧'],
  ['iprogdNeedsAssessmentLabel', '٨'],
  ['naReviewReturnForChangesButton', '٩-أ'],
  ['naFormSaveDraftButton', '٩-ب'],
  ['naFormSaveQuestionnaireButton', '٩-ج'],
  ['acrCycleStartedMessage', '١٠'],
];

describe('owner decision 153 §٢ — the rows message 51 built', () => {
  it.each(FROM_153)('%s carries her text, byte for byte', (key, id) => {
    expect(lookupOptional('AR', key)).toBe(
      withLatinSlots(row(P153, SEC_153, 4, id)[3]),
    );
  });

  /*
   * NON-VACUITY for the slice itself: row ٧'s «يُطبَع اليوم» column must still describe the
   * defect — the internal id. If her table were re-numbered, this fails rather than silently
   * pinning some other row's text.
   */
  it('row ٧ is still the one about the id that was printed', () => {
    expect(row(P153, SEC_153, 4, '٧')[2]).toContain('Checked by');
  });

  it('row ١٨ removes the parenthetical rather than rewording the sentence', () => {
    const was = row(P153, SEC_153, 4, '١٨')[2];
    const now = row(P153, SEC_153, 4, '١٨')[3];
    expect(was).toContain('(');
    expect(now).not.toContain('(');
  });
});

describe('owner decision 157 — tables أ, ب and ج', () => {
  it.each(FROM_157_A)(
    '%s carries her amended text, byte for byte',
    (key, id) => {
      expect(lookupOptional('AR', key)).toBe(
        withLatinSlots(row(P157, SEC_A, 4, id)[3]),
      );
    },
  );

  it.each(FROM_157_B)('%s carries her text, byte for byte', (key, id) => {
    expect(lookupOptional('AR', key)).toBe(
      withLatinSlots(row(P157, SEC_B, 5, id)[3]),
    );
  });

  it.each(FROM_157_J)('%s carries her text, byte for byte', (key, id) => {
    expect(lookupOptional('AR', key)).toBe(
      withLatinSlots(row(P157, SEC_J, 4, id)[3]),
    );
  });

  /*
   * 🔴 THE REASON EVERY LOOKUP IS SCOPED TO A SECTION.
   *
   * Row ٧ exists in table أ (the policy checking line) and in table ج (the asset count), both
   * four cells wide. Cell-count filtering alone — which is what decision 153's test needs — would
   * pick whichever came first in the file and pin BOTH keys to it. This asserts they are
   * genuinely different rows, so the scoping cannot be quietly removed.
   */
  it('row ٧ means two different things in table أ and table ج', () => {
    const a = row(P157, SEC_A, 4, '٧')[3];
    const j = row(P157, SEC_J, 4, '٧')[3];
    expect(a).not.toBe(j);
    expect(lookupOptional('AR', 'policySectionCheckedBy')).toBe(
      withLatinSlots(a),
    );
    expect(lookupOptional('AR', 'iprogdAssetCountLabel')).toBe(
      withLatinSlots(j),
    );
  });

  /*
   * 🔴 RULING 1's WHOLE POINT. Decision 153 row ١٦ named the placement stage and the server
   * refuses in every status but two, so the sentence was false six ways. The amended one carries
   * a SLOT; the superseded one does not. Asserting the slot is what makes «the status names
   * itself» checkable rather than hoped for.
   */
  it('the RFQ refusal names the stage instead of asserting one', () => {
    const superseded = row(P157, SEC_A, 4, '١٦')[2];
    const amended = row(P157, SEC_A, 4, '١٦')[3];
    expect(superseded).not.toContain('{');
    expect(amended).toContain('{');
    expect(lookupOptional('AR', 'rfqOpportunityStatusRefusal')).toContain(
      '{status}',
    );
  });
});

/**
 * The count phrase DECISION 180 RULING 5 ratified, sliced from its own row.
 *
 * ⚠️ Identified by containing «عملية» rather than by position: that row quotes TWO spans, the
 * other being «وضع علامة أُرسل» (١٦٧/١١'s button). Decision 169's lesson — a row's span list grows
 * and an index silently re-points at the wrong one.
 */
/**
 * Decision 180 ruling 5's span — «سبع عشرة عملية» — SLICED from its own row.
 *
 * ⚠️ A READER RATHER THAN A LITERAL, because this is a NOT-PRESENT pin now: a retyped span would
 * go stale in silence, matching nothing and passing while proving nothing.
 */
function decision180Phrase(): string {
  const body = readFileSync(
    join(REPO, 'docs', 'decision-180-engineer-writes-arabic-big-batches.md'),
    'utf8',
  );
  const rows = body.split('\n').filter((line) => line.startsWith('| ٥ |'));
  expect(rows, 'decision 180 must carry exactly one ruling 5 row').toHaveLength(
    1,
  );
  const spans = [...rows[0].matchAll(/«([^»]*)»/g)].map((m) => m[1]);
  expect(spans.length, 'ruling 5 quotes no span any more').toBeGreaterThan(0);
  const counts = spans.filter((x) => x.includes('عملية'));
  expect(counts, 'ruling 5 must quote exactly one count phrase').toHaveLength(
    1,
  );
  return counts[0];
}

/**
 * The count phrase that SHIPS, sliced from the file recording the owner's latest word.
 *
 * 🔴 THE SOURCE MOVED A THIRD TIME, 2026-12-06 — AND IT IS NO LONGER A DECISION PAPER. Decision
 * 193 ruling 1 added the EIGHTEENTH maker/checker pair, so decision 180 ruling 5's «سبع عشرة
 * عملية» became history like 157's two before it. Her new word could NOT be written into
 * `docs/decision-193-before-msg-68.md`: `check:decision-index` pins that paper's own
 * `## القرار بجملة` byte for byte, so editing a document already copied verbatim fails that gate
 * BY NAME and falsifies a file whose whole claim is transcription.
 *
 * ⟶ `docs/owner-words-message-68.md`, which records the question beside the answer.
 */
function ownersLastCountPhrase(): string {
  const body = readFileSync(
    join(REPO, 'docs', 'owner-words-message-68.md'),
    'utf8',
  );
  const rows = body
    .split('\n')
    .filter((line) => line.includes('جوابُ الإدارة') && line.includes('عملية'));
  expect(
    rows,
    'owner-words-message-68.md must carry exactly one count answer',
  ).toHaveLength(1);
  const spans = [...rows[0].matchAll(/«([^»]*)»/g)].map((m) => m[1]);
  expect(spans.length, 'her answer quotes no span any more').toBeGreaterThan(0);
  const counts = spans.filter((x) => x.includes('عملية'));
  expect(
    counts,
    'the answer line must quote exactly one count phrase',
  ).toHaveLength(1);
  return counts[0];
}

/**
 * 🔴 AND A FOURTH MOVE, 2026-12-30: decision 242/2 ordered the nineteenth drawn pair (a debt closed
 * uncollected) and gave no count word. The engineer wrote it under decisions 180 and 191 and
 * registered it; the question stands in `docs/questions-for-owner-module-08.md`.
 */
function currentCountPhrase(): string {
  const rows = readFileSync(
    join(REPO, 'docs', 'arabic-written-by-engineer.md'),
    'utf8',
  )
    .split('\n')
    .filter((line) => line.startsWith('| `dutySegIntro`'));
  expect(rows, 'the register must carry one dutySegIntro row').toHaveLength(1);
  const counts = [...rows[0].matchAll(/«([^»]*عملية[^»]*)»/g)].map((m) => m[1]);
  expect(counts, 'the row must quote exactly one count phrase').toHaveLength(1);
  return counts[0];
}

describe('owner decision 157 table د — the dual-control sentence', () => {
  /*
   * 🔴 THE COUNT MOVED AGAIN, AND THIS TEST IS CORRECTED RATHER THAN DELETED.
   *
   * Decision 157 table د moved «خمس عشرة عملية» to «ستّ عشرة عملية». OWNER DECISION 167/6 then made
   * the false-positive clearance of a sanctions match the SEVENTEENTH pair, and DECISION 180
   * RULING 5 gave the word for it: «سبع عشرة عملية». Then OWNER DECISION 193 RULING 1 added the
   * EIGHTEENTH — the needs assessment's reviewer and its approver — and she gave «ثماني عشرة
   * عملية» on 6 December 2026. So a test asserting any of the three earlier spans is PRESENT
   * would be pinning a number its own author has replaced.
   *
   * ⚠️ AND THE NOT-PRESENT ASSERTIONS COVER THREE SPANS NOW, not two. The third is SLICED from
   * decision 180 rather than retyped, for the same reason the other two are.
   *
   * ⛔ WHAT IT IS FOR SURVIVES INTACT, AND IS STRONGER NOW. Her clause «ولا تتغيّر كلمة أخرى في
   * الجملة» is the real subject, and the invariance below now reaches across BOTH changes: put
   * decision 157's ORIGINAL span back in place of whatever ships today, and the result must be
   * byte-for-byte the sentence she first ratified. That catches a reword smuggled in beside either
   * number, which asserting the presence of a span never could.
   */
  it('carries the registered count word, and not one other word moved since 157', () => {
    const r = [...section(P157, SEC_D).matchAll(/^\|([^\n]*)\|\s*$/gm)]
      .map((m) => m[1].split('|').map((c) => c.trim()))
      .filter((c) => c.length === 4 && c[0].includes('dutySegIntro'));
    expect(r, 'table د must carry exactly one dutySegIntro row').toHaveLength(
      1,
    );
    const [, , original, supersededBy180] = r[0];

    const sentence = lookupOptional('AR', 'dutySegIntro');
    expect(sentence).toBeTruthy();

    // All FOUR earlier spans are history — pinned in the NOT-PRESENT direction, because a
    // sentence that somehow carried two counts would satisfy any presence check.
    expect(sentence).not.toContain(original);
    expect(sentence).not.toContain(supersededBy180);
    expect(sentence).not.toContain(decision180Phrase());
    expect(sentence).not.toContain(ownersLastCountPhrase());

    // The phrase that DOES ship is decision 180 ruling 5's, sliced from its own row rather than
    // retyped. `duty-segregation-count.test.ts` is where that slice and the registry size are
    // held together; here it is only the anchor for the invariance below.
    const current = currentCountPhrase();
    expect(sentence).toContain(current);

    /*
     * ⚠️ ALL THREE SPANS ARE THE SAME SHAPE, so a length check proves nothing. This compares
     * content, and it reaches back to the FIRST ratified sentence rather than the previous one.
     */
    expect(
      new Set([
        original,
        supersededBy180,
        decision180Phrase(),
        ownersLastCountPhrase(),
        current,
      ]).size,
    ).toBe(5);
    expect(sentence?.split(current).join(original)).toBe(
      'خمس عشرة عملية في هذا النظام لا يمكن أن ينفّذها شخص واحد: من يسجّل الإجراء لا يمكن أن يكون من يعتمده. هذه قائمة بها، ومعها ما إذا كان مكتبك يملك شخصاً ثانياً لكل منها اليوم.',
    );
  });
});

describe('the value-slot mapping is not the identity function', () => {
  /*
   * A NON-VACUITY FLOOR. Every assertion above runs her text through `withLatinSlots`. If that
   * map were emptied — or her slot names changed — the transform would silently become the
   * identity and every comparison would start asserting the un-mapped Arabic, which would fail
   * loudly. But the reverse is the dangerous direction: a FUTURE batch that drops the mapping
   * for strings that no longer carry slots would leave this suite passing while proving less.
   */
  it('applied a slot to at least a dozen of her strings', () => {
    expect(slotsApplied).toBeGreaterThanOrEqual(12);
  });
});

describe('⛔ what decision 157 carried to module 15, and what decision 154 suspended', () => {
  /*
   * The eleven KYC hold sentences are «بعد العرض، مع مديول ١٥» (ruling 12) and the consent card
   * is suspended by decision 154. Both WERE asserted absent rather than left to discipline: a
   * later batch sweeping «the rest of the English on the demo path» would otherwise have walked
   * straight into them.
   *
   * ⚠️ WHAT CHANGED (module 15 item 11, 27 December): module 15 is NOW, so the first half of
   * that assertion is inverted. It used to say three hold keys (`kycHoldNoScreening`,
   * `kycHoldScreeningIncomplete`, `kycHoldPossibleMatch`) must NOT exist. It now says every hold
   * condition the api can send HAS an Arabic sentence — eleven of them, the tenth condition
   * having two — and that those three old names are still not minted, because the sentences
   * live under `m15Hold…` and a second home for one sentence is how two wordings drift.
   */
  it('every screening-hold condition has an Arabic sentence, eleven in all', () => {
    const keys = [
      ...HOLD_CONDITIONS.map((condition) => HOLD_SENTENCE_KEY[condition]),
      HOLD_IDENTITY_NOT_RECORDED_KEY,
    ];
    expect(HOLD_CONDITIONS.length).toBe(10);
    expect(new Set(keys).size).toBe(11);
    for (const key of keys) {
      const sentence = lookupOptional('AR', key);
      expect(sentence, `${key} has no Arabic sentence`).toBeDefined();
      expect(sentence, `${key} is not Arabic`).toMatch(/[\u0600-\u06FF]/);
      // A sentence a broker reads carries no Latin word: no condition code, no English.
      expect(
        (sentence ?? '').replace(/\{[^}]*\}/g, ''),
        `${key} carries a Latin word`,
      ).not.toMatch(/[A-Za-z]{2,}/);
    }
  });

  it('the three names the old assertion guarded were not minted beside them', () => {
    for (const key of [
      'kycHoldNoScreening',
      'kycHoldScreeningIncomplete',
      'kycHoldPossibleMatch',
    ] as const) {
      expect(
        lookupOptional('AR', key as unknown as TranslationKey),
        `${key} must not exist — the hold sentences are the m15Hold… keys`,
      ).toBeUndefined();
    }
  });

  it('the consent card keeps the text decision 154 suspended', () => {
    expect(
      lookupOptional('AR', 'consentGrantedAt' as unknown as TranslationKey),
    ).toBeUndefined();
  });
});
