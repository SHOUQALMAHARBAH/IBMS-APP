import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/*
 * 🔴 OWNER DECISION 192/6 (closure B item 10) — WHICH RECORDS CARRY TWO NAMES, AND WHICH CARRY ONE.
 *
 * «العميل له اسم واحد في النظام، اسم علم لا يُترجَم. الاختيار بحسب اللغة للمكاتب وشركات التأمين
 * وحدها (لهما الاسمان).»
 *
 * ## WHY THIS FILE EXISTS, AND IT IS NOT A TIDINESS TEST
 *
 * Message 67-C's census asserted «`Customer.legalNameAr` is `String` NOT NULL, so every customer
 * HAS one». That reading came from lines 232/241 of this schema, which belong to **`model
 * Organization`** — the docblock above them merely MENTIONS `Customer.legalNameAr` in prose. The
 * measurement read a comment as a column.
 *
 * On that reading, seven api selects, eight web types and ELEVEN render sites were converted to
 * pick a customer's name by language. `tsc` on the api refused two selects and that is the ONLY
 * thing that caught it. 🔴 **The web half would have passed every test**: `BilingualLegalName
 * .legalNameAr` is OPTIONAL, so `legalDisplayName(customer, language)` type-checks against a
 * customer with no such field and returns `legalName` every time — eleven screens looking
 * converted and changing nothing. The whole conversion was reverted, because a silent no-op reads
 * as done and is worse than an untouched screen.
 *
 * ⟶ So the thing to pin is not a render site. It is the MEASUREMENT the render sites were derived
 * from, read from the schema as TEXT, per model, so that:
 *
 *   - re-deriving «a customer has two names» fails here instead of compiling into a no-op; and
 *   - an office or an insurer LOSING its second name fails here too, because decision 192/6's
 *     other half is that those two DO choose by language.
 *
 * ⛔ It reads the schema rather than the Prisma client's types, for the reason the census got
 * wrong: a per-MODEL block is the only thing that cannot be confused with a docblock mentioning
 * another model's column.
 */

const SCHEMA = fs.readFileSync(
  path.join(__dirname, "schema.prisma"),
  "utf8",
);

/**
 * One model's block, with every `///` docblock and `//` comment STRIPPED.
 *
 * The stripping is the load-bearing half: this schema's comments quote other models' column names
 * in prose constantly — `model Organization`'s own docblock names `Customer.legalNameAr`, which is
 * exactly how message 67-C's measurement went wrong. A matcher that reads comments reproduces that
 * mistake.
 */
function fieldsOf(model: string): string[] {
  const start = SCHEMA.indexOf(`\nmodel ${model} {`);
  expect(start, `model ${model} is not in schema.prisma`).toBeGreaterThan(-1);
  const end = SCHEMA.indexOf("\n}", start);
  expect(end, `model ${model} has no closing brace`).toBeGreaterThan(start);
  return SCHEMA.slice(start, end)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("//"))
    .filter((line) => !line.startsWith("@@") && !line.startsWith("model "));
}

/** The declared field names of one model — never a word out of a comment. */
function fieldNames(model: string): string[] {
  return fieldsOf(model)
    .map((line) => /^([A-Za-z_][A-Za-z0-9_]*)\s/.exec(line)?.[1])
    .filter((name): name is string => name !== undefined);
}

/**
 * One field's declaration line, or undefined.
 *
 * ⚠️ NO `new RegExp` HERE, AND THAT IS A SCAR. This was
 * ``new RegExp(`^${field}\\s`)`` and a heredoc ate one backslash on the way to disk, leaving
 * ``^${field}\s`` — which inside a TEMPLATE LITERAL is the letter `s`, so the pattern compiled,
 * matched nothing, and three assertions failed with «expected undefined to be defined» rather than
 * with anything about a regex. It is the recorded heredoc fault, and the recorded lesson is to
 * build no pattern through one.
 *
 * `startsWith` needs no pattern at all, which is the stronger fix: there is nothing to escape and
 * nothing a shell can eat. The space is what stops `name` matching `nameAr`.
 */
function declarationOf(model: string, field: string): string | undefined {
  return fieldsOf(model).find((line) => line.startsWith(`${field} `));
}

describe("OWNER DECISION 192/6 — a customer has ONE name; an office and an insurer have two", () => {
  it("is not vacuous — the schema is really being read and the comment stripping really strips", () => {
    // Without this every assertion below passes against an empty string, which is the failure mode
    // this repository has paid for repeatedly.
    expect(SCHEMA.length, "schema.prisma is empty or unreadable").toBeGreaterThan(10_000);
    expect(fieldNames("Customer").length).toBeGreaterThan(10);
    expect(fieldNames("Organization").length).toBeGreaterThan(10);
    // The exact trap: `model Organization`'s docblock MENTIONS `Customer.legalNameAr`. If the
    // stripping ever stops working, this fails and names the reason rather than letting the
    // assertion below quietly read a comment.
    expect(
      SCHEMA.includes("Customer.legalNameAr"),
      "this test's whole point is that the schema mentions this name in PROSE; if that prose is " +
        "gone the comment-stripping guard below is no longer measuring anything",
    ).toBe(true);
    expect(fieldsOf("Organization").join("\n")).not.toContain("Customer.legalNameAr");
  });

  it("🔴 `model Customer` HAS NO ARABIC NAME COLUMN — not an unselected one, NONE", () => {
    const arabicNameColumns = fieldNames("Customer").filter((name) =>
      /^(legalName|name|fullName|tradeName).*Ar$/.test(name),
    );
    expect(
      arabicNameColumns,
      "A customer's name is shown AS ENTERED (decision 192/6) — it is a proper noun. If an Arabic " +
        "name column is being added, that is a decision and this test is where it is recorded; " +
        "⛔ do not 'wire up' legalDisplayName for a customer on the strength of a comment, which " +
        "compiles and silently returns legalName (message 67-C).",
    ).toEqual([]);
  });

  it("and its one name column is NOT NULL, so there is never nothing to show", () => {
    const legalName = declarationOf("Customer", "legalName");
    expect(legalName).toBeDefined();
    expect(
      legalName,
      "Customer.legalName is the only name a customer has; nullable, it would leave a record with " +
        "no name at all and every list needing a fallback sentence.",
    ).not.toMatch(/String\?/);
  });

  it("⛔ AND AN OFFICE CARRIES BOTH NAMES, both NOT NULL — the other half of her ruling", () => {
    for (const field of ["legalName", "legalNameAr"] as const) {
      const declaration = declarationOf("Organization", field);
      expect(
        declaration,
        `Organization.${field} is gone. Decision 192/6 says an office chooses by LANGUAGE because ` +
          `it HAS both names; losing one makes that choice undefined.`,
      ).toBeDefined();
      expect(declaration).not.toMatch(/String\?/);
    }
  });

  it("and an insurer carries both, where the ARABIC half may legitimately be absent", () => {
    // Deliberately a weaker assertion than the office's, and the difference is the point: a
    // provider registering a company may not have its Arabic name, which is why
    // `legalDisplayName`'s fallback runs one way only.
    for (const model of ["Insurer", "InsurerMaster"] as const) {
      expect(fieldNames(model)).toContain("legalName");
      expect(fieldNames(model)).toContain("legalNameAr");
    }
  });

  it("⛔ AND `Branch`/`Department` CARRY BOTH, with the ENGLISH half optional (decision 151/3)", () => {
    // Closure B item 12, and the inverse of the insurer case above: here the ARABIC is the one a
    // person must supply (`CreateOrgUnitDto.nameAr`) and the English may be absent.
    for (const model of ["Branch", "Department"] as const) {
      expect(declarationOf(model, "name")).toMatch(/String\?/);
      expect(declarationOf(model, "nameAr")).toMatch(/String\?/);
    }
  });
});
