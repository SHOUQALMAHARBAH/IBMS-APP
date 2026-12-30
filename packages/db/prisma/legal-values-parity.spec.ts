import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  DEEMED_ACCEPTANCE_START_CORRECTION,
  PROVIDER_CODES_WITH_NO_RECORDED_ARTICLE,
  PROVIDER_CODES_WITH_NO_RECORDED_PAGE,
  LEGAL_VALUES,
  OFFICE_SUPPLIED_LEGAL_VALUES,
  PROVIDER_LEGAL_VALUES,
} from "./seed-data/legal-values";

/*
 * THE LEGAL-VALUE CODES ARE DECLARED TWICE, AND THEY MUST NOT DRIFT.
 *
 * `packages/db/prisma/seed-data/legal-values.ts` is the SOURCE: it carries every figure, its
 * article, the printed page it was read on, and who owns the row. `db:seed` writes the
 * provider-owned ones into `LegalValue`.
 *
 * `apps/api/src/modules/compliance-risk/legal-figures.config.ts` names the subset the LICENCE
 * rules read, as `LICENCE_LEGAL_VALUE_CODES`. It has to be a second declaration: `apps/api` cannot
 * import from `packages/db/prisma/seed-data` — `@ibms/db` exports only `.` and `./password-policy`,
 * and a relative import out of `apps/api` into `packages/` is the recorded failure that broke the
 * DOCKER BUILD once, because `turbo prune` keeps a different tree than local gates see.
 *
 * So the api names codes as STRINGS and this file is what stops a typo in either place becoming a
 * runtime refusal nobody can explain. It reads the api file as TEXT, which is the same shape
 * `permission-catalogue-parity.spec.ts` uses and for the same reason.
 *
 * ## WHAT GOES WRONG WITHOUT IT, concretely
 *
 * `licenceFiguresFrom` THROWS, naming the code, when a figure it asks for has no row — which is
 * correct behaviour (a missing legal figure must never default). A renamed code in either file
 * therefore turns every licence answer in the product into a 422 that reads like a seeding fault.
 * This file turns that into a failing unit test instead.
 */

const API_FIGURES = path.join(
  __dirname,
  "..",
  "..",
  "..",
  "apps",
  "api",
  "src",
  "modules",
  "compliance-risk",
  "legal-figures.config.ts",
);

function apiCodes(): string[] {
  const text = fs.readFileSync(API_FIGURES, "utf8");
  const block = /export const LICENCE_LEGAL_VALUE_CODES = \{([\s\S]*?)\n\} as const;/.exec(
    text,
  );
  if (!block) {
    throw new Error(
      "LICENCE_LEGAL_VALUE_CODES was not found in legal-figures.config.ts — this guard is now " +
        "BLIND. Re-point it; do not delete it.",
    );
  }
  return [...block[1].matchAll(/:\s*'([A-Z0-9_]+)'/g)].map((m) => m[1]);
}

describe("legal values — the catalogue and the api's code names agree", () => {
  it("finds the api's declaration at all (non-vacuity)", () => {
    // Without this, a renamed constant would make `apiCodes()` throw... and a later edit that
    // softened the throw to `[]` would make every assertion below vacuously true.
    expect(apiCodes().length).toBeGreaterThanOrEqual(7);
  });

  it("every code the licence rules read exists in the catalogue", () => {
    const known = new Set(LEGAL_VALUES.map((v) => v.code));
    for (const code of apiCodes()) {
      expect(known, `the api reads "${code}", which no catalogue entry defines`).toContain(
        code,
      );
    }
  });

  it("every code the licence rules read is PROVIDER-owned, so a row is actually seeded", () => {
    // An OFFICE-owned code ships with NO value (criterion 6 — dormant), so a licence rule reading
    // one would refuse on every office that has not declared it. That is a design error, not a
    // data state, and it belongs in a test rather than in a 422.
    const providerCodes = new Set(PROVIDER_LEGAL_VALUES.map((v) => v.code));
    for (const code of apiCodes()) {
      expect(
        providerCodes,
        `the licence rules read "${code}", but the catalogue marks it OFFICE-supplied — an ` +
          `office that has not declared it would get a refusal on every licence question`,
      ).toContain(code);
    }
  });
});

describe("legal values — the catalogue's own invariants", () => {
  it("has no duplicate codes", () => {
    const codes = LEGAL_VALUES.map((v) => v.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("every PROVIDER entry states a figure and cites instrument, article and printed page", () => {
    // Mirrors the two CHECK constraints, so the failure is a unit test rather than a seeding
    // crash. The printed page is not decoration: our OCR extraction of this instrument publishes
    // two wrong figures marked «موثوق», so a citation without a page cannot be checked.
    for (const v of PROVIDER_LEGAL_VALUES) {
      expect(v.value, `${v.code} has no value`).not.toBeNull();
      expect(v.instrument, `${v.code} has no instrument`).toBeTruthy();
      // MODULE 10 item 10 — six named codes carry no article: the instrument's own text is not
      // held, and each says where the figure was read. Asserted by name in the next test.
      if (!PROVIDER_CODES_WITH_NO_RECORDED_ARTICLE.includes(v.code)) {
        expect(v.article, `${v.code} has no article`).toBeTruthy();
      }
      if (PROVIDER_CODES_WITH_NO_RECORDED_PAGE.includes(v.code)) continue;
      expect(
        typeof v.printedPage,
        `${v.code} has no printed page — the page it was READ on is what makes the citation checkable`,
      ).toBe("number");
    }
  });

  it("the provider entries with no printed page are named, and each says where it was read", () => {
    /*
     * Module 19 part 0 item 4. The fourteen working days of the Insurance Contracts Law are cited
     * by Gazette issue and the page the law BEGINS on; the page of article 4 itself was not
     * recorded, and the owner's instruction is «leave it empty and say so; do not guess it».
     *
     * BOTH DIRECTIONS: a named code that has since gained its page must leave the list, and an
     * entry that lost its page without being named fails here rather than at the database's CHECK.
     */
    const pageless = PROVIDER_LEGAL_VALUES.filter((v) => v.printedPage === null).map(
      (v) => v.code,
    );
    expect([...pageless].sort()).toEqual([...PROVIDER_CODES_WITH_NO_RECORDED_PAGE].sort());
    /*
     * 1 → 7 ON 2026-12-25 (MODULE 10 ITEM 10): the six vehicle-claim figures, read from a Central
     * Bank presentation about an instrument this repository does not hold. They are ALSO the only
     * rows with no article, in both directions, and each says in Arabic that the text is not held.
     */
    const MODULE_16: Record<string, [string, string]> = {
      VACANCY_CBJ_NOTICE_MAX_DAYS: ["المادة ٢٢/ج", "14"],
      VACANCY_FILL_MAX_DAYS: ["المادة ٢٢/ج", "60"],
      VACANCY_EXTENSION_MAX_DAYS: ["المادة ٢٢/ج", "30"],
      FITNESS_MANAGER_TECHNICAL_YEARS_DEGREE: ["المادة ٦/أ/١", "7"],
      FITNESS_MANAGER_DEPUTY_YEARS_DEGREE: ["المادة ٦/أ/١", "2"],
      FITNESS_MANAGER_TECHNICAL_YEARS_POSTGRADUATE: ["المادة ٦/أ/٢", "5"],
      FITNESS_MANAGER_TECHNICAL_YEARS_SECONDARY: ["المادة ٦/أ/٣", "10"],
      FITNESS_MANAGER_DEPUTY_YEARS_SECONDARY: ["المادة ٦/أ/٣", "5"],
      FITNESS_PRACTITIONER_TECHNICAL_YEARS_DEGREE: ["المادة ٧/أ/١", "3"],
      FITNESS_PRACTITIONER_TECHNICAL_YEARS_POSTGRADUATE: ["المادة ٧/أ/٢", "1"],
      FITNESS_PRACTITIONER_TECHNICAL_YEARS_SECONDARY: ["المادة ٧/أ/٣", "6"],
      FITNESS_INTERRUPTION_YEARS: ["المادة ٦/ج و٧/ج", "2"],
      FITNESS_RETRAINING_HOURS_MIN: ["المادة ٦/ج و٧/ج", "15"],
      EXAM_RETAKES_MAX: ["المادة ٩/ج", "2"],
      EXAM_RETAKE_WINDOW_MONTHS: ["المادة ٩/ج", "6"],
      EXAM_REAPPLY_WAIT_MONTHS: ["المادة ٩/ج", "12"],
      EXAM_REAPPLY_COURSE_HOURS_MIN: ["المادة ٩/ج", "15"],
    };
    const MODULE_18: Record<string, [string, string]> = {
      RENEWAL_INTENT_NOTICE_TO_CUSTOMER: ["المادة ١٥/ن", "1"],
      GROUP_MEDICAL_RENEWAL_EXEMPTION_MAX_YEARS: ["المادة ١٥/د/٢", "3"],
    };
    const ART_29: Record<string, string> = {
      RENEWAL_REQUEST_MIN_DAYS_BEFORE_END: "30",
      RENEWAL_DEEMED_ACCEPTANCE_CALENDAR_DAYS: "15",
    };
    const AML = [
      "AML_CDD_TRIGGER_CASES_COUNT",
      "AML_SIMPLIFIED_CDD_LIFE_ANNUAL_PREMIUM_MAX_JOD",
      "AML_SIMPLIFIED_CDD_LIFE_SINGLE_PREMIUM_MAX_JOD",
      "AML_SIMPLIFIED_CDD_GENERAL_PREMIUM_MAX_JOD",
      "AML_RISK_RATING_REVIEW_MAX_YEARS",
    ];
    const MOTOR = [
      "MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS",
      "MOTOR_CLAIM_INSPECTION_WORKING_DAYS",
      "MOTOR_CLAIM_MISSING_PAPERS_NOTICE_WORKING_DAYS",
      "MOTOR_CLAIM_PAYMENT_THRESHOLD_JOD",
      "MOTOR_CLAIM_PAYMENT_WORKING_DAYS_ABOVE_THRESHOLD",
      "MOTOR_CLAIM_PAYMENT_WORKING_DAYS_UP_TO_THRESHOLD",
    ];
    // MODULE 11 item 10 — the two breach clocks: a presentation names the hours and no article.
    const BREACH: Record<string, string> = {
      BREACH_NOTICE_PEOPLE_HOURS: "24",
      BREACH_NOTICE_UNIT_HOURS: "72",
    };
    expect([...pageless].sort()).toEqual(
      [
        ...Object.keys(BREACH),
        "INSURANCE_APPLICATION_DEEMED_ACCEPTANCE_WORKING_DAYS",
        // 7 → 8 ON 2026-12-27 (MODULE 13 ITEM 6): art. 22/ي's six months. Its article IS held;
        // the printed page was not read off the page image and is left empty.
        "LICENSE_END_CONTRACT_SERVICE_MAX_MONTHS",
        // 8 → 13 (MODULE 15 ITEM 9): the AML instructions' five figures, read from a
        // transcription that records extraction lines and not Gazette pages.
        ...AML,
        ...MOTOR,
        // 13 → 18 (MODULE 12): the five figures of Instructions 9/2026 this module reads — the
        // articles are held in transcription; the printed pages were not read and are left empty.
        "ANNUAL_TRAINING_HOURS_MIN",
        "FINAL_ACCOUNTS_DUE_MONTHS_AFTER_YEAR_END",
        "INSURER_RENEWAL_NOTICE_MIN_DAYS",
        "LICENSED_LINE_IDLE_MONTHS",
        "MIN_INSURERS_PER_YEAR",
        // 18 → 35 (MODULE 16): the staff figures of the same instrument, read the same way.
        ...Object.keys(MODULE_16),
        // 37 → 41 (MODULE 18): two figures of the same instrument, and two of art. 29/ج of the
        // Insurance Contracts Law, whose Gazette issue is recorded and the article's page is not.
        ...Object.keys(MODULE_18),
        ...Object.keys(ART_29),
      ].sort(),
    );
    const articleless = PROVIDER_LEGAL_VALUES.filter((v) => !v.article).map((v) => v.code);
    expect([...articleless].sort()).toEqual([...Object.keys(BREACH), ...MOTOR]);
    expect([...PROVIDER_CODES_WITH_NO_RECORDED_ARTICLE].sort()).toEqual([
      ...Object.keys(BREACH),
      ...MOTOR,
    ]);
    for (const code of MOTOR) {
      const entry = PROVIDER_LEGAL_VALUES.find((v) => v.code === code)!;
      expect(entry.sourceReference, `${code} does not say where it was read`).toContain(
        "جلسة البنك المركزي الأردني، اليوم الأول، الملف 3",
      );
      expect(entry.sourceReference).toContain("نصّ التعليمات نفسه ليس عندنا");
      expect(entry.sourceReference).toMatch(/الصفحة (4|5|11) /);
      expect(entry.effectiveFrom).toBe("2025-01-01");
      expect(entry.instrument).toContain("لسنة 2024");
    }
    // The figures themselves, by name — a reference row is still a figure somebody reads.
    const figure = (code: string) => PROVIDER_LEGAL_VALUES.find((v) => v.code === code)!;
    expect(figure("MOTOR_CLAIM_INSPECTION_WORKING_DAYS").value).toBe("3");
    expect(figure("MOTOR_CLAIM_MISSING_PAPERS_NOTICE_WORKING_DAYS").value).toBe("3");
    expect(figure("MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS").value).toBe("14");
    expect(figure("MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS").kind).toBe("CALENDAR_DAYS");
    expect(figure("MOTOR_CLAIM_PAYMENT_WORKING_DAYS_UP_TO_THRESHOLD").value).toBe("5");
    expect(figure("MOTOR_CLAIM_PAYMENT_WORKING_DAYS_ABOVE_THRESHOLD").value).toBe("10");
    expect(figure("MOTOR_CLAIM_PAYMENT_THRESHOLD_JOD").value).toBe("3000");
    // MODULE 13 item 6 — art. 22/ي's row: the article is held, the printed page is not, and the
    // row says both in Arabic.
    for (const [code, value] of Object.entries(BREACH)) {
      expect(figure(code).value).toBe(value);
      expect(figure(code).kind).toBe("HOURS");
      expect(figure(code).sourceReference).toContain("اليوم الثاني، الصفحة 29");
      expect(figure(code).sourceReference).toContain("لم تُخمَّنا");
    }
    const windDown = figure("LICENSE_END_CONTRACT_SERVICE_MAX_MONTHS");
    expect(windDown.value).toBe("6");
    expect(windDown.kind).toBe("MONTHS");
    expect(windDown.article).toBe("المادة ٢٢/ي");
    expect(windDown.sourceReference).toContain("docs/legal/cbj-instructions-9-2026-source-text.md");
    expect(windDown.sourceReference).toContain("لم تُخمَّن");
    // MODULE 15 item 9 — the five AML rows: an article each, no page, and each says in Arabic
    // that the page was not guessed and that its date is a PUBLICATION date.
    for (const code of AML) {
      const entry = figure(code);
      expect(entry.article, code).toMatch(/^المادة (٤|١٢\/أ\/٣|١٢\/أ\/٤|١٣\/أ\/٢)$/);
      expect(entry.sourceReference, code).toContain("docs/legal/aml-instructions-2-2016.md");
      expect(entry.sourceReference, code).toContain("لم تُخمَّن");
      expect(entry.sourceReference, code).toContain("تاريخ");
      expect(entry.instrument, code).toContain("رقم 2 لسنة 2016");
    }
    expect(figure("AML_CDD_TRIGGER_CASES_COUNT").value).toBe("4");
    expect(figure("AML_SIMPLIFIED_CDD_LIFE_ANNUAL_PREMIUM_MAX_JOD").value).toBe("1000");
    expect(figure("AML_SIMPLIFIED_CDD_LIFE_SINGLE_PREMIUM_MAX_JOD").value).toBe("2000");
    expect(figure("AML_SIMPLIFIED_CDD_GENERAL_PREMIUM_MAX_JOD").value).toBe("3000");
    expect(figure("AML_RISK_RATING_REVIEW_MAX_YEARS").value).toBe("2");
    expect(figure("AML_RISK_RATING_REVIEW_MAX_YEARS").kind).toBe("YEARS");
    // MODULE 12 — five rows of Instructions 9/2026: the article held in transcription, the
    // printed page not read, and each row says both in Arabic.
    const MODULE_12: Record<string, [string, string]> = {
      ANNUAL_TRAINING_HOURS_MIN: ["المادة ١٥/ل", "15"],
      FINAL_ACCOUNTS_DUE_MONTHS_AFTER_YEAR_END: ["المادة ١٨", "4"],
      INSURER_RENEWAL_NOTICE_MIN_DAYS: ["المادة ١٩/أ/٦", "45"],
      LICENSED_LINE_IDLE_MONTHS: ["المادة ٢١/أ/١٠", "12"],
      MIN_INSURERS_PER_YEAR: ["المادة ١٥/م", "3"],
    };
    for (const [code, [article, value]] of Object.entries({
      ...MODULE_12,
      ...MODULE_16,
      ...MODULE_18,
    })) {
      const entry = figure(code);
      expect(entry.article, code).toContain(article);
      expect(entry.value, code).toBe(value);
      expect(entry.sourceReference, code).toContain(
        "docs/legal/cbj-instructions-9-2026-source-text.md",
      );
      expect(entry.sourceReference, code).toContain("لم تُخمَّن");
    }
    for (const [code, value] of Object.entries(ART_29)) {
      expect(figure(code).article, code).toBe("المادة ٢٩/ج");
      expect(figure(code).value, code).toBe(value);
      expect(figure(code).kind, code).toBe("CALENDAR_DAYS");
      expect(figure(code).effectiveFrom, code).toBe("2026-08-04");
    }
    for (const code of pageless.filter(
      (c) =>
        !MOTOR.includes(c) &&
        !AML.includes(c) &&
        !(c in MODULE_12) &&
        !(c in MODULE_16) &&
        !(c in MODULE_18) &&
        !(c in BREACH) &&
        c !== "LICENSE_END_CONTRACT_SERVICE_MAX_MONTHS",
    )) {
      const entry = PROVIDER_LEGAL_VALUES.find((v) => v.code === code)!;
      expect(entry.sourceReference ?? "", `${code} has neither a page nor a source reference`).toMatch(
        /6048/,
      );
      expect(entry.sourceReference).toContain("1878");
      expect(entry.sourceReference).toContain("لم تُسجَّل");
    }
    /*
     * MODULE 19 PART 1 «WHAT IS LEFT» ITEM 3 — the row starts the day the law APPLIES (article 1:
     * ninety days after publication), not the day the Gazette printed it. The publication date
     * stays in the reference, because it is the Gazette's and it is true; the start is another
     * day, and the reference says which and why.
     */
    const deemed = PROVIDER_LEGAL_VALUES.find(
      (v) => v.code === DEEMED_ACCEPTANCE_START_CORRECTION.code,
    )!;
    expect(deemed.effectiveFrom).toBe("2026-08-04");
    expect(deemed.effectiveFrom).toBe(DEEMED_ACCEPTANCE_START_CORRECTION.rightEffectiveFrom);
    expect(DEEMED_ACCEPTANCE_START_CORRECTION.wrongEffectiveFrom).toBe("2026-05-06");
    expect(deemed.sourceReference).toContain("6/5/2026");
    expect(deemed.sourceReference).toContain("4/8/2026");
    // Ninety days, counted: 6 May + 90 days is 4 August.
    const published = Date.UTC(2026, 4, 6);
    expect(new Date(published + 90 * 86_400_000).toISOString().split("T")[0]).toBe(
      deemed.effectiveFrom,
    );
    // And no entry WITH a page borrows the escape hatch.
    for (const v of PROVIDER_LEGAL_VALUES.filter((e) => e.printedPage !== null)) {
      expect(v.sourceReference, `${v.code} has a page and a source reference`).toBeUndefined();
    }
  });

  it("every OFFICE entry ships with NO value — criterion 6, dormant", () => {
    // The Central Bank has issued none of the three. A seeded figure here would be this system
    // asserting a legal value nobody has stated, which OWNER DECISION 123 forbids outright.
    for (const v of OFFICE_SUPPLIED_LEGAL_VALUES) {
      expect(v.value, `${v.code} ships a value; the office supplies it, not us`).toBeNull();
      expect(v.printedPage, `${v.code} cites a page for a figure we do not have`).toBeNull();
    }
  });

  it("the three codes the Central Bank has not issued are exactly the ones named", () => {
    // Named rather than counted: a fourth deferred code appearing is a decision about whose row it
    // is, and a count would absorb it silently.
    //
    // 🔴 AND IT STAYS THREE AFTER OWNER DECISION 138, which is the distinction this pin exists to
    // keep. `SERVICE_DEADLINE_DURATIONS` is OFFICE-owned too — but it is not DEFERRED by anything:
    // the three above each name the article that hands them to a Central Bank decision, and a
    // service deadline is the office's because NO article states it (decision 137). Raising this
    // to four would make the test claim the Central Bank deferred a service deadline.
    const deferred = OFFICE_SUPPLIED_LEGAL_VALUES.filter(
      (v) => v.article !== null,
    );
    expect(deferred.map((v) => v.code).sort()).toEqual([
      "COMMISSION_BASIS_AND_CEILING",
      "DEFINED_BENEFIT_CONTRACT_LIST",
      "PROFESSIONAL_INDEMNITY_CONDITIONS",
    ]);
    /*
     * ⚠️ AND THE OTHER HALF, so «filter by article» cannot quietly become «filter everything out»:
     * every office-owned code with NO article is one decision 138 put here, and there is exactly
     * one today.
     */
    expect(
      OFFICE_SUPPLIED_LEGAL_VALUES.filter((v) => v.article === null).map(
        (v) => v.code,
      ),
    ).toEqual(["SERVICE_DEADLINE_DURATIONS"]);
  });

  it("art. 4/a's five figures are present and its two boundaries are ordered", () => {
    const by = (code: string) => LEGAL_VALUES.find((v) => v.code === code);
    const first = by("CAPITAL_MAX_BRANCHES_BAND_1");
    const second = by("CAPITAL_MAX_BRANCHES_BAND_2");
    expect(first?.value).toBe("6");
    expect(second?.value).toBe("12");
    expect(by("CAPITAL_MIN_JOD_BAND_1")?.value).toBe("5000");
    expect(by("CAPITAL_MIN_JOD_BAND_2")?.value).toBe("7500");
    expect(by("CAPITAL_MIN_JOD_BAND_3")?.value).toBe("10000");
  });

  it("the api's TEST DOUBLE carries the same figures as the catalogue", () => {
    /*
     * `legal-figures.double.ts` holds art. 4/a's five figures, art. 11's 45 days and art. 14/c's two
     * years as literals, so six specs can assert licence behaviour against the instrument's own law
     * without each restating it. `check:legal-numbers` declares it in `SEEDS_THE_TABLE` — the
     * table's own source rather than a figure awaiting the table — and that declaration is only
     * honest if something keeps the double equal to the rows.
     *
     * This is that something. Without it, a figure that moved in the catalogue (and therefore in a
     * migration, and therefore in the database) would leave six api specs GREEN against the old
     * law — the worst shape a test suite can take, because it reports success about a rule the
     * product no longer follows.
     *
     * Read as TEXT, for the recorded reason: `apps/api` cannot be imported from here and a relative
     * import out of it into `packages/` broke the Docker build once.
     */
    const doubleText = fs.readFileSync(
      path.join(
        __dirname,
        "..",
        "..",
        "..",
        "apps",
        "api",
        "src",
        "modules",
        "compliance-risk",
        "legal-figures.double.ts",
      ),
      "utf8",
    );
    const block = /export const INSTRUMENT_LICENCE_FIGURES[\s\S]*?\n};/.exec(doubleText);
    expect(
      block,
      "INSTRUMENT_LICENCE_FIGURES was not found — this guard is now BLIND. Re-point it; do not delete it.",
    ).not.toBeNull();

    const mustAppear: [string, string][] = [
      ["RENEWAL_APPLICATION_DUE_DAYS_BEFORE_EXPIRY", "renewalApplicationDueDaysBeforeExpiry: "],
      ["ARTICLE_14C_SUSPENSION_LIMIT_YEARS", "article14cSuspensionLimitYears: "],
      ["CAPITAL_MAX_BRANCHES_BAND_1", "upToBranches: "],
      ["CAPITAL_MAX_BRANCHES_BAND_2", "upToBranches: "],
      ["CAPITAL_MIN_JOD_BAND_1", "Decimal('"],
      ["CAPITAL_MIN_JOD_BAND_2", "Decimal('"],
      ["CAPITAL_MIN_JOD_BAND_3", "Decimal('"],
    ];
    for (const [code, prefix] of mustAppear) {
      const value = LEGAL_VALUES.find((v) => v.code === code)?.value;
      expect(value, `${code} has no value in the catalogue`).not.toBeNull();
      expect(
        block![0],
        `the test double does not carry ${code}'s figure (${value}) — it would make six api specs ` +
          `assert licence behaviour against a figure the database no longer holds`,
      ).toContain(`${prefix}${value}`);
    }
  });

  it("art. 4/a's two figures the OCR gets wrong carry the warning in their own note", () => {
    // The extraction publishes 7,000 for the middle amount and 5 branches for the first boundary,
    // both marked «رقمٌ لاتينيٌّ ومن ثمّ موثوق». A reader who meets the figure must meet the
    // warning, because the mechanism — a Latin-digit OUTPUT read as evidence of a Latin-digit
    // INPUT — will produce the next wrong figure too.
    expect(
      LEGAL_VALUES.find((v) => v.code === "CAPITAL_MIN_JOD_BAND_2")?.note,
    ).toContain("7,000");
    expect(
      LEGAL_VALUES.find((v) => v.code === "CAPITAL_MAX_BRANCHES_BAND_1")?.note,
    ).toContain("publishes 5 here");
  });
});
