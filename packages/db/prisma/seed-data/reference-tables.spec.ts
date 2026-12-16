import { describe, expect, it } from "vitest";
import {
  BANKS,
  BUSINESS_MODELS,
  CITIES,
  BUSINESS_SIZES,
  CURRENCIES,
  DECLINE_REASONS,
  LOSS_CAUSES,
  LEGAL_FORMS,
  LICENSING_AUTHORITIES,
  RATING_AGENCIES,
  type ReferenceSeed,
} from "./reference-tables";
import { ISO_COUNTRIES } from "./countries.generated";

/**
 * MODULE 0-ب ITEM (c) — the properties the eight reference lists must hold.
 *
 * These are seed lists, not code, so nothing else would notice them going wrong. Every assertion
 * here is about a failure that is SILENT in production: a row with no Arabic prints untranslated
 * on an Arabic-first screen; a duplicate code makes the seed's upsert overwrite a different row on
 * every run; a placeholder row teaches an administrator that the list is decorative.
 */

const LISTS: [string, ReferenceSeed[]][] = [
  // Row 7f: the countries are generated from ISO 3166-1 — see `countries.generated.ts`.
  ["COUNTRIES", ISO_COUNTRIES],
  // Message 74 row 7g — the tenth list, under exactly the same rules as the nine.
  /*
   * 🔴 THE NINTH LIST WAS NEVER UNDER THESE RULES. Message 74 row 7b added `BusinessSize`
   * to the seed and to the schema and did NOT add it here, so for two rows the longest-standing
   * guard over this data — both scripts on every row, the Arabic really Arabic, no placeholder,
   * SCREAMING_SNAKE codes, a description where a value carries a rule — was silent about one of
   * the nine. Added 2026-12-16 with the tenth, and it passes.
   *
   * ⚠️ That is the SECOND list this message has found outside its own spec: row 7f found
   * `COUNTRIES` the other way round, under test and no longer seeded.
   */
  ["BUSINESS_SIZES", BUSINESS_SIZES],
  ["LOSS_CAUSES", LOSS_CAUSES],
  // Message 74 row 7h — the eleventh, under the same rules.
  ["DECLINE_REASONS", DECLINE_REASONS],
  ["CITIES", CITIES],
  ["BANKS", BANKS],
  ["CURRENCIES", CURRENCIES],
  ["LICENSING_AUTHORITIES", LICENSING_AUTHORITIES],
  ["RATING_AGENCIES", RATING_AGENCIES],
  ["LEGAL_FORMS", LEGAL_FORMS],
  ["BUSINESS_MODELS", BUSINESS_MODELS],
];

/** Arabic letters. Used to prove `nameAr` is actually Arabic rather than the English string
 *  copied across, which is the way a bilingual field fails without anybody noticing. */
const ARABIC = /[؀-ۿ]/;

describe("the eleven provider-maintained reference lists", () => {
  it("is ELEVEN lists, and none of them is empty", () => {
    // Non-vacuity first: every per-list assertion below passes trivially on an empty array, and a
    // list that silently became empty would reach an administrator as a picker with no options.
    expect(LISTS).toHaveLength(11);
    for (const [name, rows] of LISTS) {
      expect(rows.length, `${name} is empty`).toBeGreaterThan(0);
    }
  });

  describe.each(LISTS)("%s", (name, rows) => {
    it("gives every row BOTH scripts, and the Arabic is really Arabic", () => {
      for (const row of rows) {
        expect(row.nameEn.trim(), `${name}.${row.code} nameEn`).not.toBe("");
        expect(row.nameAr.trim(), `${name}.${row.code} nameAr`).not.toBe("");
        // The half a parity count cannot catch. `nameAr: "Arab Bank"` is present, non-empty, and
        // wrong — and on an Arabic-first platform it reaches a reader as untranslated text.
        expect(
          ARABIC.test(row.nameAr),
          `${name}.${row.code} nameAr is not Arabic script: ${row.nameAr}`,
        ).toBe(true);
      }
    });

    it("has unique codes — the seed upserts on them", () => {
      /*
       * `seed.ts` upserts `where: { code }`. A duplicated code does NOT fail: the second row
       * overwrites the first, every run, and the catalogue silently loses an entry while the seed
       * reports success. The database's unique index cannot catch it either — both writes target
       * the same key by design.
       */
      const codes = rows.map((r) => r.code);
      expect(new Set(codes).size, `${name} has duplicate codes`).toBe(
        codes.length,
      );
    });

    it("uses SCREAMING_SNAKE codes, so a code never reads as a label", () => {
      for (const row of rows) {
        expect(row.code, `${name}.${row.code}`).toMatch(/^[A-Z0-9_]+$/);
      }
    });

    it("contains NO placeholder row", () => {
      /*
       * The owner's instruction: "a seed row that is a placeholder is worse than a short list".
       *
       * A placeholder is worse because it is always available and always wrong — an administrator
       * who cannot find their bank picks OTHER, and the office's record then says nothing. A short
       * list produces a question instead, and these are TABLES precisely so the answer is a row.
       */
      const FORBIDDEN = [
        "OTHER",
        "UNKNOWN",
        "TBD",
        "NA",
        "N_A",
        "MISC",
        "NONE",
      ];
      /*
       * 🔴 A PLACEHOLDER IS A CODE **AND** A NAME, WHICH `NA` IS WHAT TAUGHT THIS GUARD.
       *
       * The code alone was the test until 2026-12-15, and message 74 row 7f replaced the one-row
       * countries list with ISO 3166-1's 249 — where **`NA` is NAMIBIA**. A guard written to stop
       * an «N/A» row was refusing a real country: the sentinel and the country share two letters
       * and nothing else.
       *
       * ⛔ NARROWED STRUCTURALLY, NOT BY EXEMPTING A LIST. A row is a placeholder when its CODE is
       * one of these AND its English NAME also reads as one — `{ code: 'NA', nameEn: 'Namibia' }`
       * names a place, `{ code: 'NA', nameEn: 'N/A' }` names nothing. An exemption for COUNTRIES
       * would have switched the guard off for the longest list in the product, which is exactly
       * where an administrator is most likely to reach for «other».
       */
      const PLACEHOLDER_NAME =
        /^(other|unknown|tbd|n\/?a|not applicable|misc(ellaneous)?|none)$/i;
      for (const row of rows) {
        if (!FORBIDDEN.includes(row.code)) continue;
        expect(
          PLACEHOLDER_NAME.test(row.nameEn.trim()),
          `${name} carries the placeholder row ${row.code} (${row.nameEn})`,
        ).toBe(false);
      }
    });
  });

  it("keeps the legal form art. 10/a/1/a needs, which the field sheet does not list", () => {
    /*
     * The one row below that the owner's source document does not contain, and it is load-bearing:
     * art. 10/a/1/a requires a NATURAL_PERSON broker to be registered as a sole establishment, and
     * `BrokerKind` has exactly two values. Without this row half the broker kinds this system
     * models would be unregisterable — a precondition nothing can satisfy, which this project has
     * shipped once already.
     */
    expect(LEGAL_FORMS.map((f) => f.code)).toContain("SOLE_ESTABLISHMENT");
  });

  describe("the Arabic description belongs where a value carries a RULE", () => {
    /*
     * THE SPLIT WAS REDRAWN ON 2026-10-15, on the owner's own standing rule, and BOTH of her
     * positions are recorded because they genuinely conflict and she may want the earlier one back.
     *
     * HER EARLIER REASONING, which this guard was built on:
     *
     *   > A city, a bank and a country are satisfied by their Arabic name — the name IS the Arabic,
     *   > and a description there would only restate it, which trains people to stop reading
     *   > descriptions at exactly the point where one matters.
     *
     * HER NEW STANDING RULE, stated as general to every reference table after this one:
     *
     *   > Where a value carries no consequence, the description says so. A person who believes his
     *   > choice changes the system's behaviour, and later finds it does not, stops trusting every
     *   > list after it.
     *
     * Both are arguments about reader trust pointing in opposite directions, and they collide on
     * exactly three lists: COUNTRIES, CITIES, BANKS. The newer rule is adopted because it is hers
     * and she stated it as standing — and the collision is written here rather than resolved
     * silently, so reversing it is one edit with the argument already in front of whoever makes it.
     *
     * AND HER OWN 46 DESCRIPTIONS SHOWED THE OLD BUCKETS WERE DRAWN IN THE WRONG PLACE, which is
     * the part that is not a matter of taste. Three lists this guard called proper nouns carry REAL
     * rules in her text:
     *
     *   LicensingAuthority  «وتعليماتُها هي التي يعمل بها هذا النظام» — WHICH regulator governs.
     *   RatingAgency        «ولا يُقبَل تصنيفٌ بلا جهةٍ وتاريخ» — which IS the
     *                       `Insurer_rating_carries_its_date` constraint, in words.
     *   Currency            which amount may be compared to a legal threshold at all.
     *
     * So RULE_BEARING is five lists now, not two.
     *
     * THE GUARD STILL FAILS IN BOTH DIRECTIONS, which is the property worth keeping: a rule-bearing
     * list missing a description fails, AND a no-consequence list whose description CLAIMS a rule
     * fails, because it must contain the clause that disclaims one. That is a stronger check than
     * the absence it replaces — absence could not tell a restating paragraph from a rule-claiming
     * one, and it is the rule-claiming one that misleads.
     */
    const RULE_BEARING: [string, ReferenceSeed[]][] = [
      ["LEGAL_FORMS", LEGAL_FORMS],
      ["BUSINESS_MODELS", BUSINESS_MODELS],
      ["LICENSING_AUTHORITIES", LICENSING_AUTHORITIES],
      ["RATING_AGENCIES", RATING_AGENCIES],
      ["CURRENCIES", CURRENCIES],
      /*
       * MESSAGE 74 ROW 7b — a size band's description is where it says that its THRESHOLD is
       * Central Bank circular 2513/3/28's and not ours. That is a rule the NAME does not convey,
       * which is exactly this bucket's test.
       */
      ["BUSINESS_SIZES", BUSINESS_SIZES],
    ];
    /** The three whose values carry NOTHING, and whose descriptions must SAY so. */
    const NO_CONSEQUENCE = LISTS.filter(
      ([name]) => !RULE_BEARING.some(([r]) => r === name),
    );
    /** «لا يترتّب» — "nothing follows from it". The clause that makes a no-consequence description a
     *  disclaimer rather than a restatement of the name. */
    const DISCLAIMS = "\u0644\u0627 \u064a\u062a\u0631\u062a\u0651\u0628";

    it("is SIX lists and FIVE — redrawn 2026-10-15 (was two and six) and 2026-12-16", () => {
      /*
       * MEASURED, and it corrects the brief. The owner named four rule-bearing vocabularies —
       * legal form, business model, brokerage kind, integration method — but the last two are
       * ENUMS with no row to hang a description on. Their Arabic lives in
       * `apps/web/lib/i18n/translations/enums.ts`, reached through `ENUM_LABEL`.
       *
       * Pinned so that moving a table across is a deliberate edit here rather than a quiet one.
       */
      /*
       * ⚠️ SIX AND FOUR SINCE 2026-12-16. `BUSINESS_SIZES` (row 7b) carries a rule — whose the
       * threshold is — and `LOSS_CAUSES` (row 7g) carries none and says so: its description is
       * where each category states that nothing follows from it, which on a CLAIM form is the
       * one thing a reader could get wrong about it.
       */
      expect(RULE_BEARING).toHaveLength(6);
      // ⚠️ FIVE since row 7h: a decline reason carries nothing either, and its description says
      // so — which matters more there than anywhere, because a reason recorded against a named
      // company is the kind of value somebody could read as a judgement about that company.
      expect(NO_CONSEQUENCE).toHaveLength(5);
    });

    describe.each(RULE_BEARING)("%s carries one on every row", (name, rows) => {
      it("present, non-empty and in ARABIC script", () => {
        for (const row of rows) {
          expect(
            row.descriptionAr?.trim(),
            `${name}.${row.code} carries no Arabic description, and its value carries a rule the name does not convey`,
          ).toBeTruthy();
          // The half a presence check cannot see: a description written in Latin script is
          // present, non-empty and useless on an Arabic-first screen.
          expect(
            ARABIC.test(row.descriptionAr ?? ""),
            `${name}.${row.code} description is not Arabic script`,
          ).toBe(true);
        }
      });

      it("cites the article or the consequence, rather than restating the name", () => {
        /*
         * The point of requiring it at all. `SOLE_ESTABLISHMENT` described as "a sole
         * establishment" satisfies every assertion above and tells a reader nothing — the owner's
         * example of the failure, in her own words: "a label nobody can act on".
         *
         * Checked by LENGTH relative to the name rather than by matching an article number, because
         * `BusinessModel`'s consequence is a terminology rule with no article behind it.
         */
        for (const row of rows) {
          expect(
            (row.descriptionAr ?? "").length,
            `${name}.${row.code} description is no longer than its own name — it restates rather than explains`,
          ).toBeGreaterThan(row.nameAr.length * 3);
        }
      });
    });

    it("the three no-consequence lists SAY they carry no consequence", () => {
      for (const [name, rows] of NO_CONSEQUENCE) {
        for (const row of rows) {
          expect(
            row.descriptionAr?.trim(),
            `${name}.${row.code} carries no Arabic description. A country, city or bank carries no consequence, and the owner's standing rule is that a value carrying none SAYS so — silence lets a reader believe the choice changes the system's behaviour`,
          ).toBeTruthy();
          /*
           * THE CLAUSE, not merely a description. This is what replaced the old absence check and it
           * is the stronger half: absence could not tell a harmless restatement of the name from a
           * paragraph CLAIMING a rule this value does not carry, and the second is the one that
           * misleads. Requiring the disclaimer catches it by name.
           */
          expect(
            (row.descriptionAr ?? "").includes(DISCLAIMS),
            `${name}.${row.code} has a description that does not disclaim a consequence. If this value genuinely carries a rule, move its list into RULE_BEARING deliberately rather than describing it as if it did`,
          ).toBe(true);
        }
      }
    });
  });

  it("keeps JOD, because every money column in this schema assumes it", () => {
    // `Decimal(18,3)` throughout exists because the dinar divides into 1000 fils. A currency list
    // without JOD would be a list that cannot express the base currency of the system.
    expect(CURRENCIES.map((c) => c.code)).toContain("JOD");
  });
});
