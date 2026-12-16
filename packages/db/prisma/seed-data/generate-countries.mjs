/**
 * MESSAGE 74 ROW 7f — GENERATE `countries.generated.ts` FROM ISO 3166-1, WITH ARABIC NAMES.
 *
 * Row 7f, verbatim: *«nationalities — the provider's countries table, complete from ISO 3166-1
 * with Arabic names; Jordan alone is not it»*. It held ONE row.
 *
 * ## 🔴 WHERE THE ARABIC COMES FROM, WHICH IS THE WHOLE QUESTION
 *
 * **CLDR, through Node's own ICU**, and not from the engineer. `Intl.DisplayNames(['ar'], {type:
 * 'region'})` is the Unicode Consortium's ratified Arabic name for a region — the same data every
 * browser and phone in the country renders. ⛔ Writing 248 Arabic country names by hand would be
 * exactly the invention this repository refuses for a legal citation, and there is no reason to
 * do it when a ratified source is already linked into the runtime.
 *
 * ## HOW THE 249 ARE DERIVED, AND WHY THE NUMBER IS A CHECK RATHER THAN AN ASSERTION
 *
 * ICU names **280** two-letter regions, which is not ISO 3166-1. Three subtractions, each
 * mechanical:
 *
 *   1. **16 DEPRECATED ALIASES** — `UK`, `SU`, `YU`, `ZR` and the rest. Detected by asking ICU
 *      itself: `new Intl.Locale('und-UK').region` answers `GB`, so a code that canonicalises to a
 *      DIFFERENT code is a withdrawn one ICU still resolves. ⛔ Never detected by comparing
 *      display names, which would also merge two real countries that happen to share a rendering.
 *   2. **14 CLDR-ONLY CODES** — listed below, each with what it is. These are not countries:
 *      unions, pseudo-locales, an «unknown region» sentinel and the exceptionally-reserved
 *      territories CLDR carries for formatting.
 *   3. **`CQ` (Sark)** — exceptionally reserved in ISO 3166-1, not officially assigned. CLDR
 *      added it; ISO has not.
 *
 * 280 − 16 − 14 − 1 = **249**, which is the published size of ISO 3166-1's officially assigned
 * alpha-2 set. ⚠️ The derivation lands on that number WITHOUT being told it, which is what makes
 * it evidence: `check:iso-3166-countries` asserts the count, so a CLDR release that adds or
 * retires a code fails the gate and becomes a decision instead of a silent rename in a register
 * every customer record points at.
 *
 * ## ⛔ AND THE DESCRIPTION IS NOT 248 NEW SENTENCES
 *
 * `Country_description_required` is a database CHECK, so every row must carry one. Jordan's row
 * ships two sentences — its formal name, then the disclaiming line the owner's 2026-10-15 rule
 * asks for where a value carries no consequence. The other 248 get **that second sentence
 * verbatim and nothing else**: a formal name for each country is 248 inventions, and the
 * disclaimer is the part the rule is actually about. Jordan's own row is left exactly as it was.
 *
 * Run: `node packages/db/prisma/seed-data/generate-countries.mjs`
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

/**
 * Codes CLDR carries that ISO 3166-1 does not officially assign. Each is named rather than
 * counted, because «fourteen exclusions» is a number somebody has to re-derive to review.
 */
const NOT_A_COUNTRY = {
  AC: "Ascension Island — exceptionally reserved, not officially assigned",
  CP: "Clipperton Island — exceptionally reserved",
  DG: "Diego Garcia — exceptionally reserved",
  EA: "Ceuta & Melilla — a CLDR formatting region, not an ISO country",
  IC: "Canary Islands — a CLDR formatting region",
  TA: "Tristan da Cunha — exceptionally reserved",
  EU: "European Union — a union of countries",
  EZ: "Eurozone — a currency area",
  UN: "United Nations — an organisation",
  QO: "Outlying Oceania — a CLDR grouping",
  XA: "Pseudo-Accents — a CLDR test locale",
  XB: "Pseudo-Bidi — a CLDR test locale",
  XK: "Kosovo — user-assigned; ISO 3166-1 has not assigned a code",
  ZZ: "Unknown Region — a sentinel",
  CQ: "Sark — exceptionally reserved in ISO 3166-1, not officially assigned",
};

/** The disclaiming sentence, copied byte for byte from `COUNTRIES`'s own Jordan row. */
export const COUNTRY_DISCLAIMER =
  "بيانُ عنوانٍ يُسجَّل كما يُدخَل، ولا يترتّب عليه حكمٌ ولا يُقابَل بالمدينة المختارة.";

/** Jordan's row is the one that already shipped, and it is not regenerated. */
export const JORDAN = {
  code: "JO",
  nameEn: "Jordan",
  nameAr: "الأردن",
  descriptionAr:
    "المملكةُ الأردنية الهاشمية. بيانُ عنوانٍ يُسجَّل كما يُدخَل، ولا يترتّب عليه حكمٌ ولا يُقابَل بالمدينة المختارة.",
};

/** Derive the officially assigned alpha-2 set, in the three documented steps. */
export function isoAlpha2Codes() {
  const en = new Intl.DisplayNames(["en"], { type: "region" });
  const named = [];
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a) + String.fromCharCode(b);
      if (en.of(code) !== code) named.push(code);
    }
  }
  const canonical = named.filter((code) => {
    // A withdrawn code resolves to its replacement. ICU is asked rather than a hand list.
    try {
      return new Intl.Locale(`und-${code}`).region === code;
    } catch {
      return false;
    }
  });
  return canonical.filter((code) => !(code in NOT_A_COUNTRY));
}

export function buildRows() {
  const en = new Intl.DisplayNames(["en"], { type: "region" });
  const ar = new Intl.DisplayNames(["ar"], { type: "region" });
  const codes = isoAlpha2Codes();

  const rest = codes
    .filter((code) => code !== "JO")
    .map((code) => ({
      code,
      nameEn: en.of(code),
      nameAr: ar.of(code),
      descriptionAr: COUNTRY_DISCLAIMER,
    }))
    // ⚠️ ENGLISH-ALPHABETICAL, WITH JORDAN FIRST. `displayOrder` is ONE column serving both
    // languages, so it cannot carry two collations; the picker's search box is what makes a
    // 249-row list usable in either. An Arabic-collated order would be a decision about which
    // reader the stored order belongs to, and nobody has taken it.
    .sort((x, y) => x.nameEn.localeCompare(y.nameEn, "en"));

  return [JORDAN, ...rest];
}

/**
 * ⚠️ THE OUTPUT IS PRETTIER-CLEAN BY CONSTRUCTION, because the alternative is a two-step repair.
 * A generated file still goes through `prettier --check` like any other, and a generator whose
 * output needs a `--write` afterwards leaves a dirty tree for anybody who runs it and forgets the
 * second step. Prettier wraps a property past 80 columns onto its own continuation line, and
 * every Arabic description here is past it.
 */
function descriptionLine(value) {
  const json = JSON.stringify(value);
  const oneLine = `    descriptionAr: ${json},`;
  return oneLine.length <= 80
    ? `${oneLine}\n`
    : `    descriptionAr:\n      ${json},\n`;
}

function render(rows) {
  const body = rows
    .map(
      (r) =>
        `  {\n` +
        `    code: ${JSON.stringify(r.code)},\n` +
        `    nameEn: ${JSON.stringify(r.nameEn)},\n` +
        `    nameAr: ${JSON.stringify(r.nameAr)},\n` +
        descriptionLine(r.descriptionAr) +
        `  },`,
    )
    .join("\n");
  return (
    `/**\n` +
    ` * GENERATED by \`generate-countries.mjs\` — DO NOT EDIT BY HAND.\n` +
    ` *\n` +
    ` * ISO 3166-1 officially assigned alpha-2, with CLDR's Arabic names, derived from Node's own\n` +
    ` * ICU. ${rows.length} rows. Read the generator's header for how the set is derived and why\n` +
    ` * the Arabic is not the engineer's; \`check:iso-3166-countries\` re-derives it and refuses a\n` +
    ` * file that has drifted, so a CLDR release becomes a decision rather than a silent rename.\n` +
    ` *\n` +
    ` * ⛔ NO \`displayOrder\` FIELD: the seed takes it from the ARRAY INDEX, so a column here\n` +
    ` * would be a second answer to «which country is first» and the two would drift.\n` +
    ` *\n` +
    ` * ⚠️ Jordan is FIRST and is not generated: its row shipped before this file and carries\n` +
    ` * its own two-sentence description. Every other row carries the disclaiming sentence alone.\n` +
    ` */\n` +
    // ⚠️ DOUBLE QUOTES: `packages/db` is a double-quote tree, and this file is checked by
    //    prettier like any other. Single quotes here made it dirty the moment it was generated.
    `import type { ReferenceSeed } from "./reference-tables";\n\n` +
    `export const ISO_COUNTRIES: ReferenceSeed[] = [\n${body}\n];\n`
  );
}

const here = dirname(fileURLToPath(import.meta.url));
const rows = buildRows();
writeFileSync(join(here, "countries.generated.ts"), render(rows), "utf8");
console.log(`wrote countries.generated.ts — ${rows.length} rows`);
