/**
 * `check:iso-3166-countries` — THE COMMITTED COUNTRY REGISTER STILL IS WHAT THE GENERATOR PRODUCES.
 *
 * Message 74 row 7f replaced a ONE-ROW countries list with ISO 3166-1's 249, named in Arabic from
 * CLDR through Node's own ICU. That file is generated and committed, and this gate is what makes
 * the commit meaningful:
 *
 *   1. **It re-derives the register and compares it ROW BY ROW.** A hand edit — a name somebody
 *      preferred, a row somebody added, a code quietly dropped — is refused by name.
 *      ⚠️ BY ROW AND NOT BY BYTES, which the first version got wrong: prettier formats this file
 *      like any other (double quotes on the import, a long Arabic description wrapped onto its
 *      own line), so a byte comparison reported 1,249 differing lines over a register that was
 *      correct in every value. A gate that fails on FORMATTING teaches everybody to re-run it and
 *      then ignore it, which is worse than not having it.
 *   2. **It asserts the COUNT is 249**, which is ISO 3166-1's own published size for officially
 *      assigned alpha-2. The generator reaches that number without being told it (280 ICU regions
 *      minus 16 deprecated aliases, 14 CLDR-only codes and Sark), so the count is a CHECK on the
 *      derivation rather than a figure copied in beside it.
 *
 * ## ⚠️ AND A CLDR RELEASE IS SUPPOSED TO FAIL THIS GATE
 *
 * Upgrading Node upgrades ICU, and ICU renames regions (`Türkiye`, `Czechia`, `Eswatini` are all
 * recent). When that happens this gate goes red, and that is the point: every customer record in
 * the product points at one of these codes, and a name changing underneath them is a decision
 * somebody takes — by re-running the generator and reading the diff — rather than a rename that
 * arrives with a dependency bump. ⛔ The repair is `node packages/db/prisma/seed-data/
 * generate-countries.mjs` and a commit, never an edit to the generated file.
 *
 * Run: `node scripts/measurements/iso-3166-countries.mjs [--self-test]`
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const GENERATOR = join(
  REPO,
  "packages",
  "db",
  "prisma",
  "seed-data",
  "generate-countries.mjs",
);
const COMMITTED = join(
  REPO,
  "packages",
  "db",
  "prisma",
  "seed-data",
  "countries.generated.ts",
);

/** ISO 3166-1's own published size for officially assigned alpha-2 codes. */
const ISO_3166_1_OFFICIALLY_ASSIGNED = 249;

/** Re-run the generator into a scratch directory and read what it produced. */
function regenerate() {
  const dir = mkdtempSync(join(tmpdir(), "iso3166-"));
  try {
    const src = readFileSync(GENERATOR, "utf8").replace(
      "const here = dirname(fileURLToPath(import.meta.url));",
      `const here = ${JSON.stringify(dir)};`,
    );
    const probe = join(dir, "generate.mjs");
    writeFileSync(probe, src, "utf8");
    execFileSync(process.execPath, [probe], { stdio: "pipe" });
    return readFileSync(join(dir, "countries.generated.ts"), "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function countRows(text) {
  return (text.match(/^ {4}code: "/gm) ?? []).length;
}

/**
 * Parse the register into rows. Every value is a JSON string literal, so the only thing that
 * varies with formatting is the whitespace between the key and the value.
 */
function parseRows(text) {
  const re =
    /\{\s*code:\s*("(?:[^"\\]|\\.)*"),\s*nameEn:\s*("(?:[^"\\]|\\.)*"),\s*nameAr:\s*("(?:[^"\\]|\\.)*"),\s*descriptionAr:\s*("(?:[^"\\]|\\.)*"),?\s*\}/g;
  const rows = [];
  let m;
  while ((m = re.exec(text))) {
    rows.push({
      code: JSON.parse(m[1]),
      nameEn: JSON.parse(m[2]),
      nameAr: JSON.parse(m[3]),
      descriptionAr: JSON.parse(m[4]),
    });
  }
  return rows;
}

function check() {
  const problems = [];
  const committed = readFileSync(COMMITTED, "utf8");
  const fresh = regenerate();

  const rows = countRows(committed);
  if (rows !== ISO_3166_1_OFFICIALLY_ASSIGNED) {
    problems.push(
      `countries.generated.ts holds ${rows} rows, not ${ISO_3166_1_OFFICIALLY_ASSIGNED}. ` +
        "ISO 3166-1 assigns 249 alpha-2 codes, and the generator derives that number from ICU " +
        "without being told it — so a different count means the derivation changed, which is a " +
        "decision rather than a re-run.",
    );
  }

  const a = parseRows(committed);
  const b = parseRows(fresh);
  if (a.length !== countRows(committed)) {
    problems.push(
      `the row parser found ${a.length} rows where the file carries ${countRows(committed)} ` +
        "`code:` lines, so this gate is not reading what it is reporting on. That is a defect in " +
        "the gate, not in the register.",
    );
  }
  const byCode = new Map(b.map((r) => [r.code, r]));
  for (const row of a) {
    const want = byCode.get(row.code);
    if (!want) {
      problems.push(
        `countries.generated.ts carries \`${row.code}\` (${row.nameEn}), which the generator does ` +
          "not produce. Repair: re-run the generator; ⛔ never add a row by hand.",
      );
      continue;
    }
    byCode.delete(row.code);
    for (const field of ["nameEn", "nameAr", "descriptionAr"]) {
      if (row[field] !== want[field]) {
        problems.push(
          `\`${row.code}\`.${field} is ${JSON.stringify(row[field])} in the committed register ` +
            `and ${JSON.stringify(want[field])} freshly generated. Repair: ` +
            "`node packages/db/prisma/seed-data/generate-countries.mjs`, then read the diff and " +
            "commit it. A CLDR rename is a decision; a hand edit to a generated register is not " +
            "a repair.",
        );
      }
    }
  }
  for (const row of byCode.values()) {
    problems.push(
      `the generator produces \`${row.code}\` (${row.nameEn}) and the committed register does ` +
        "not carry it. Repair: re-run the generator and commit.",
    );
  }

  return problems;
}

/**
 * ⚠️ THE SELF-TEST DRIVES THE SHIPPED FUNCTIONS, which is this repository's own recorded lesson:
 * a self-test that re-states its gate's rule goes stale silently and reports green about an
 * implementation that no longer exists.
 */
function selfTest() {
  const cases = [];
  const committed = readFileSync(COMMITTED, "utf8");

  cases.push([
    "the committed file counts 249 rows",
    countRows(committed) === 249,
  ]);
  cases.push([
    "a file with one row removed counts 248",
    countRows(
      committed.replace(/ {2}\{\n {4}code: "AF",[\s\S]*?\n {2}\},\n/, ""),
    ) === 248,
  ]);
  cases.push(["the real check passes on the real tree", check().length === 0]);
  cases.push([
    "the row matcher ignores a `code:` that is not a row (indentation)",
    countRows('code: "XX",\n') === 0,
  ]);
  cases.push([
    "the parser reads every row the file declares",
    parseRows(committed).length === countRows(committed),
  ]);
  cases.push([
    "a renamed country is caught",
    (() => {
      const fresh = parseRows(regenerate());
      const tampered = parseRows(
        committed.replace(
          'nameAr: "\u0627\u0644\u0623\u0631\u062f\u0646"',
          'nameAr: "x"',
        ),
      );
      const jo = tampered.find((r) => r.code === "JO");
      const want = fresh.find((r) => r.code === "JO");
      return (
        jo !== undefined && want !== undefined && jo.nameAr !== want.nameAr
      );
    })(),
  ]);
  cases.push([
    "formatting alone is NOT a finding (the prettier case the first version failed on)",
    (() => {
      const wrapped = committed.replace(
        /descriptionAr: (".*?")/,
        "descriptionAr:\n      $1",
      );
      return (
        parseRows(wrapped).length === parseRows(committed).length &&
        JSON.stringify(parseRows(wrapped)) ===
          JSON.stringify(parseRows(committed))
      );
    })(),
  ]);

  let failed = 0;
  for (const [name, ok] of cases) {
    if (!ok) failed += 1;
    console.log(`  ${ok ? "ok  " : "FAIL"}  ${name}`);
  }
  console.log(`  self-test: ${cases.length - failed} passed, ${failed} failed`);
  return failed;
}

if (process.argv.includes("--self-test")) {
  process.exit(selfTest() === 0 ? 0 : 1);
}

const problems = check();
if (problems.length > 0) {
  console.log(`REFUSED -- ${problems.length} finding(s):`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log(
  `OK -- countries.generated.ts is ${ISO_3166_1_OFFICIALLY_ASSIGNED} rows and is exactly what the generator produces.`,
);
