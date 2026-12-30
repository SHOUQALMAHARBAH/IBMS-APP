import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ARTICLE_IS_THE_NAME,
  LEGAL_VALUE_NAME_AR,
  OFFICE_OWNED_LEGAL_VALUE_CODES,
  legalValueNameAr,
} from './legal-value-names.config';

/**
 * WHAT A LEGAL VALUE IS CALLED, AND WHICH CODES BELONG TO WHOM — OWNER DECISIONS 123 · 135 · 173.
 *
 * Three properties, and each guards a different way the map could become a lie:
 *
 *   1. every Arabic name in it is a SPAN OF A RATIFIED PAPER, re-sliced from the paper on disk —
 *      so a reworded decision fails the build rather than leaving the screen out of step;
 *   2. the office/instrument split AGREES WITH THE CATALOGUE, which is its one home and which the
 *      api cannot import;
 *   3. every code is in exactly ONE of the two lists — named, or declared as article-identified —
 *      so a new figure cannot ship without somebody deciding which it is.
 */

const ROOT = join(__dirname, '..', '..', '..', '..', '..');
const DECISION_123 = join(
  ROOT,
  'docs',
  'decision-123-office-supplies-value-system-attributes-it.md',
);
const CATALOGUE = join(
  ROOT,
  'packages',
  'db',
  'prisma',
  'seed-data',
  'legal-values.ts',
);

function read(path: string): string {
  return readFileSync(path, 'utf8');
}

/**
 * THE NAMES THE ENGINEER WROTE, DECLARED BY CODE — owner decision 138, message 73 row 16.
 *
 * 🔴 EVERY OTHER NAME IN THE MAP IS A SPAN OF DECISION 123's PAPER, sliced and checked against it.
 * This one cannot be: her paper is a reading of CBJ Instructions No. 9 of 2026, and
 * `SERVICE_DEADLINE_DURATIONS` is on the office's list for the opposite reason — **no article
 * states it** (decision 137), so there is nothing in that paper to slice.
 *
 * ⛔ So it is DECLARED rather than the check being loosened, which is the shape
 * `PERMISSION_NAMES_AWAITING_RATIFICATION` already uses for exactly this distinction: a loosened
 * check stops telling her words from ours, and that difference is the whole point of the file.
 *
 * ⚠️ Every code here has a row in `docs/arabic-written-by-engineer.md` (decision 180 ruling 4).
 */
const ENGINEER_WRITTEN_NAMES: readonly string[] = [
  'SERVICE_DEADLINE_DURATIONS',
  /*
   * 🔴 THE NINE THE OWNER ASKED FOR ON 22 DECEMBER 2026 — walk finding O4, «The table gains an
   * Arabic name column for every row». Each is the ENGINEER's Arabic, written under her own
   * instruction and registered in `docs/arabic-written-by-engineer.md` §٥١ — ⛔ none is sliced
   * from decision 123's paper, which names none of them, and the both-directions check below is
   * what proves that rather than taking it on trust.
   */
  'CAPITAL_MIN_JOD_BAND_1',
  'CAPITAL_MAX_BRANCHES_BAND_1',
  'CAPITAL_MIN_JOD_BAND_2',
  'CAPITAL_MAX_BRANCHES_BAND_2',
  'CAPITAL_MIN_JOD_BAND_3',
  'MIN_CAPITAL_JOD_ABOVE_FIVE_PHYSICAL_BRANCHES',
  'RENEWAL_APPLICATION_DUE_DAYS_BEFORE_EXPIRY',
  'ARTICLE_14C_SUSPENSION_LIMIT_YEARS',
  'MIN_INSURERS_PER_REQUEST',
  // Module 19 part 0 item 4 — the fourteen working days of the Insurance Contracts Law.
  'INSURANCE_APPLICATION_DEEMED_ACCEPTANCE_WORKING_DAYS',
  // MODULE 10 item 10 — the six vehicle-claim reference figures; registered in §٦٠.
  'MOTOR_CLAIM_INSPECTION_WORKING_DAYS',
  'MOTOR_CLAIM_MISSING_PAPERS_NOTICE_WORKING_DAYS',
  'MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS',
  'MOTOR_CLAIM_PAYMENT_WORKING_DAYS_UP_TO_THRESHOLD',
  'MOTOR_CLAIM_PAYMENT_WORKING_DAYS_ABOVE_THRESHOLD',
  'MOTOR_CLAIM_PAYMENT_THRESHOLD_JOD',
  // MODULE 13 item 6 — art. 22/ي's six months; registered in §٦٣.
  'LICENSE_END_CONTRACT_SERVICE_MAX_MONTHS',
  // MODULE 12 — art. 15/ل's hours, art. 18's four months, the renewal notice's days and
  // art. 21/أ/10's year; registered in §٦٧.
  'ANNUAL_TRAINING_HOURS_MIN',
  'FINAL_ACCOUNTS_DUE_MONTHS_AFTER_YEAR_END',
  'INSURER_RENEWAL_NOTICE_MIN_DAYS',
  'LICENSED_LINE_IDLE_MONTHS',
  'MIN_INSURERS_PER_YEAR',
  // MODULE 16 — the staff figures of arts. 6, 7, 9/ج and 22/ج; registered in §٦٨.
  'VACANCY_CBJ_NOTICE_MAX_DAYS',
  'VACANCY_FILL_MAX_DAYS',
  'VACANCY_EXTENSION_MAX_DAYS',
  'FITNESS_MANAGER_TECHNICAL_YEARS_DEGREE',
  'FITNESS_MANAGER_DEPUTY_YEARS_DEGREE',
  'FITNESS_MANAGER_TECHNICAL_YEARS_POSTGRADUATE',
  'FITNESS_MANAGER_TECHNICAL_YEARS_SECONDARY',
  'FITNESS_MANAGER_DEPUTY_YEARS_SECONDARY',
  'FITNESS_PRACTITIONER_TECHNICAL_YEARS_DEGREE',
  'FITNESS_PRACTITIONER_TECHNICAL_YEARS_POSTGRADUATE',
  'FITNESS_PRACTITIONER_TECHNICAL_YEARS_SECONDARY',
  'FITNESS_INTERRUPTION_YEARS',
  'FITNESS_RETRAINING_HOURS_MIN',
  'EXAM_RETAKES_MAX',
  'EXAM_RETAKE_WINDOW_MONTHS',
  'EXAM_REAPPLY_WAIT_MONTHS',
  'EXAM_REAPPLY_COURSE_HOURS_MIN',
  // MODULE 18 — art. 15/د/2's three years and art. 29/ج's two periods; registered in §٧١.
  'GROUP_MEDICAL_RENEWAL_EXEMPTION_MAX_YEARS',
  'RENEWAL_INTENT_NOTICE_TO_CUSTOMER',
  'RENEWAL_REQUEST_MIN_DAYS_BEFORE_END',
  'RENEWAL_DEEMED_ACCEPTANCE_CALENDAR_DAYS',
  // Module 15 item 9 — the AML instructions' five figures; registered in §٦٥.
  'AML_CDD_TRIGGER_CASES_COUNT',
  'AML_SIMPLIFIED_CDD_LIFE_ANNUAL_PREMIUM_MAX_JOD',
  'AML_SIMPLIFIED_CDD_LIFE_SINGLE_PREMIUM_MAX_JOD',
  'AML_SIMPLIFIED_CDD_GENERAL_PREMIUM_MAX_JOD',
  'AML_RISK_RATING_REVIEW_MAX_YEARS',
  // MODULE 11 item 10 — the two breach clocks; registered in §٧٠.
  'BREACH_NOTICE_PEOPLE_HOURS',
  'BREACH_NOTICE_UNIT_HOURS',
];

describe('legal-value names — hers, or the article', () => {
  it('finds both source files at all — a slicer that reads nothing reports everything as absent', () => {
    /*
     * 🔴 THE NON-VACUITY FLOOR, AND THIS REPOSITORY HAS PAID FOR ITS ABSENCE BY NAME. Message 65
     * §2: a token diff anchored at `^` with no `re.M` matched nothing, both sides came back EMPTY,
     * and it duly reported 114 missing tokens. *A diff is only a diff when both sides were read.*
     *
     * Every assertion below is of the form «this string is in that file», so a path that silently
     * read an empty string would fail them all loudly — but a path that read the WRONG file would
     * not, which is why the plausibility floors are on content rather than on length alone.
     */
    const paper = read(DECISION_123);
    const catalogue = read(CATALOGUE);
    expect(paper.length).toBeGreaterThan(2000);
    expect(paper).toContain('القرار ١٢٣');
    expect(catalogue.length).toBeGreaterThan(2000);
    expect(catalogue).toContain('OFFICE_SUPPLIED_LEGAL_VALUES');
  });

  it('every Arabic name is a span of a ratified paper, sliced not retyped', () => {
    const paper = read(DECISION_123);
    /*
     * ⚠️ THE PAPER IS READ WITH ITS MARKDOWN STRIPPED, because her sentence wraps the three office
     * names inside a bolded line and carries the article reference after each. Comparing against
     * the raw file would make «أسسُ احتسابِ العمولةِ وسقوفُها» absent from a file it is plainly in
     * — the third-side-of-the-comparison defect `decision-index-fit.py` records about its own
     * anchors, where a declared span carrying inner bold could never be found in a stripped body.
     */
    const plain = paper.replace(/[*`]/g, '');
    for (const [code, name] of Object.entries(LEGAL_VALUE_NAME_AR)) {
      if (ENGINEER_WRITTEN_NAMES.includes(code)) continue;
      expect(
        plain.includes(name),
        `${code}'s Arabic name is not in decision 123's paper — it was composed rather than ` +
          `sliced, or her paper was reworded: ${name}`,
      ).toBe(true);
    }
    // And the map is not empty, or the loop above proved nothing.
    expect(Object.keys(LEGAL_VALUE_NAME_AR).length).toBeGreaterThanOrEqual(7);

    /*
     * ⚠️ AND THE DECLARED EXCEPTIONS ARE CHECKED IN BOTH DIRECTIONS, or the skip above becomes a
     * way to opt any name out of her paper. Each must really be in the map, and each must really
     * be absent from her paper — a declared name that turns out to BE hers is a stale declaration
     * claiming the engineer wrote something she ratified.
     */
    for (const code of ENGINEER_WRITTEN_NAMES) {
      const name = LEGAL_VALUE_NAME_AR[code];
      expect(
        name,
        `${code} is declared engineer-written and is not in the map`,
      ).toBeDefined();
      expect(
        plain.includes(name),
        `${code}'s name IS in decision 123's paper — remove it from ENGINEER_WRITTEN_NAMES ` +
          "and let the check above hold it, because a name of hers is not the engineer's",
      ).toBe(false);
    }
  });

  it('⛔ and «رأسُ المال» is NOT used, because one name over five codes is five facts under one label', () => {
    /*
     * Decision 123's reading table names م(٤/أ) «رأسُ المال», and five of our codes come from that
     * one article — three floors and two branch ceilings. Using it per code would put five
     * different figures under one heading on a screen whose entire job is to let an operator pick
     * the row they mean, which is decision 153 ruling 1's defect with the multiplicity reversed.
     *
     * ⟶ ASSERTED IN THE NEGATIVE, deliberately: this is the one judgement in the file that a
     *   future reader is most likely to «fix» by adding the obvious name.
     */
    const capitalCodes = [
      'CAPITAL_MIN_JOD_BAND_1',
      'CAPITAL_MAX_BRANCHES_BAND_1',
      'CAPITAL_MIN_JOD_BAND_2',
      'CAPITAL_MAX_BRANCHES_BAND_2',
      'CAPITAL_MIN_JOD_BAND_3',
    ];
    /*
     * 🔴 INVERTED ON 22 DECEMBER 2026 BY THE OWNER'S OWN INSTRUCTION — walk finding O4, «The
     * table gains an Arabic name column for every row». ⛔ The assertion is KEPT and turned
     * round rather than deleted, because the thing it was protecting still has to hold: what
     * was forbidden was SHARING م(٤/أ)'s single name across five rows, and what is required now
     * is that each row says WHICH figure it is. ⟶ Each is named, and the five names DIFFER.
     */
    const capitalNames = capitalCodes.map((code) => LEGAL_VALUE_NAME_AR[code]);
    for (const [index, code] of capitalCodes.entries()) {
      expect(
        capitalNames[index],
        `${code} has no Arabic name — walk finding O4 requires one on every row`,
      ).toBeTruthy();
      expect(ARTICLE_IS_THE_NAME).not.toContain(code);
    }
    expect(
      new Set(capitalNames).size,
      'two capital-band codes share one Arabic name — which is the defect the original note ' +
        'against naming them described: five figures under one label, on a screen whose job is ' +
        'to let an operator pick the row they mean',
    ).toBe(capitalCodes.length);
  });

  it('every code is in exactly one list — named, or article-identified', () => {
    /*
     * BOTH DIRECTIONS. A code in neither is a figure somebody shipped without deciding how it is
     * identified, which would silently fall back to the article and look fine; a code in both is
     * two answers to one question.
     */
    const named = new Set(Object.keys(LEGAL_VALUE_NAME_AR));
    for (const code of ARTICLE_IS_THE_NAME) {
      expect(
        named.has(code),
        `${code} is BOTH named and declared article-identified — two answers to one question`,
      ).toBe(false);
    }

    /*
     * AND THE UNION COVERS EVERY PROVIDER CODE THE CATALOGUE DECLARES. This is the assertion that
     * makes the pair exhaustive rather than merely consistent: a fourteenth instrument figure
     * added to the catalogue fails here until somebody decides whether she has named it.
     */
    const catalogue = read(CATALOGUE);
    const codes = [...catalogue.matchAll(/code:\s*"([A-Z][A-Z0-9_]*)"/g)].map(
      (m) => m[1],
    );
    expect(codes.length).toBeGreaterThanOrEqual(16);
    const covered = new Set([...named, ...ARTICLE_IS_THE_NAME]);
    const uncovered = codes.filter((c) => !covered.has(c));
    expect(
      uncovered,
      'a legal-value code the catalogue declares is in neither list — decide whether the owner ' +
        'has named it (LEGAL_VALUE_NAME_AR) or it is identified by its article (ARTICLE_IS_THE_NAME)',
    ).toEqual([]);
  });

  it('🔴 the office/instrument split agrees with the catalogue, which is its one home', () => {
    /*
     * `legal-value.repository.ts`'s header states the constraint this test exists for: *«that is
     * the catalogue's knowledge, and `packages/db` cannot be imported from here»*. So the api
     * mirrors the set and this reads the catalogue as TEXT — the `email-gap-code.test.ts` and
     * `domain-refusal-codes.test.ts` pattern.
     *
     * ⚠️ BOTH DIRECTIONS. A code the api thinks is the office's and the catalogue thinks is the
     * instrument's would make `POST /legal-values/instrument` refuse a figure the provider is
     * entitled to enter. The reverse would let the provider enter a figure every office expects
     * to declare for itself, which makes `pickOneOwner` refuse every read of that code.
     */
    const catalogue = read(CATALOGUE);
    /*
     * Each catalogue entry is `{ code: "X", owner: "OFFICE" | "PROVIDER", ... }` with the owner
     * two lines after the code. Matched as a PAIR rather than by two independent searches, because
     * counting `owner: "OFFICE"` occurrences would agree on the number and say nothing about which
     * codes they belong to.
     */
    const pairs = [
      ...catalogue.matchAll(
        /code:\s*"([A-Z][A-Z0-9_]*)",\s*\n\s*owner:\s*"(OFFICE|PROVIDER)"/g,
      ),
    ].map((m) => ({ code: m[1], owner: m[2] }));
    expect(
      pairs.length,
      'the catalogue matcher found no code/owner pairs — it has stopped matching, not the ' +
        'catalogue stopped declaring them',
    ).toBeGreaterThanOrEqual(16);

    const officeInCatalogue = pairs
      .filter((p) => p.owner === 'OFFICE')
      .map((p) => p.code)
      .sort();
    /*
     * ⚠️ 3 → 4 ON 2026-12-14 — owner decision 138's `SERVICE_DEADLINE_DURATIONS`. The first entry
     * on the office's list that no instrument DEFERS: the other three name the article that hands
     * them to a Central Bank decision, and a service deadline is the office's because no article
     * states it at all.
     */
    expect(officeInCatalogue.length).toBe(4);
    expect([...OFFICE_OWNED_LEGAL_VALUE_CODES].sort()).toEqual(
      officeInCatalogue,
    );
  });

  it('⛔ falls back to the ARTICLE and never to the code or the English name', () => {
    /*
     * A code on a broker's screen is the defect decision 182's own rule names («Never show an
     * internal id or a permission code»), and Latin text in an Arabic column is decision 160
     * ruling 2's. The article is what the instrument itself calls the figure.
     *
     * ⚠️ THE CODE IS A HYPOTHETICAL ONE SINCE 22 DECEMBER 2026, and that is the point. This test
     * used `MIN_INSURERS_PER_REQUEST`, which walk finding O4 has since NAMED — so the assertion
     * passed for a reason that stopped being true, and a test pinned to a code somebody may name
     * tomorrow is a test about the naming rather than about the FALLBACK. ⟶ A code the catalogue
     * does not declare exercises the default path and cannot be named out from under it.
     */
    expect(legalValueNameAr('A_FIGURE_NOBODY_HAS_NAMED', 'المادة ١٥/د')).toBe(
      'المادة ١٥/د',
    );
    // A named code ignores the article and takes her words.
    expect(legalValueNameAr('FORMER_AGENT_BAR_DAYS', 'art. 22/m')).toBe(
      'حظرُ وكيلِ التأمينِ السابق',
    );
    /*
     * AND THE LAST RESORT IS THE CODE, which is reachable only for an OFFICE row citing nothing
     * but its own reference. A poor answer beats a blank cell on a screen an operator acts from —
     * the same call `permissionNameAr`'s final fallback makes, and for the same reason.
     */
    expect(legalValueNameAr('SOMETHING_NOBODY_DECLARED', null)).toBe(
      'SOMETHING_NOBODY_DECLARED',
    );
  });
});
