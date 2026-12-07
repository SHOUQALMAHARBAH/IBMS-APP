import * as fs from "node:fs";
import * as path from "node:path";
import { RoleName } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { SAMPLE_USERS } from "./sample-users";

/**
 * THE ELEVEN SAMPLE ACCOUNTS CARRY THEIR ROLE'S OWN RATIFIED ARABIC NAME — OWNER DECISION 194/2.
 *
 * Ruling 2 hands the engineer these names, by role. `sample-users.ts` answers it by composing each
 * one out of the role's ALREADY RATIFIED Arabic name plus a single engineer-written phrase,
 * «(حساب تجربة)» — so ten eleventh-hour Arabic nouns were not invented where the product already
 * had them.
 *
 * 🔴 AND THAT MAKES THIS FILE A SECOND HOME FOR ELEVEN RATIFIED STRINGS, which is the whole reason
 * this guard exists. A `packages/db` seed cannot import from `apps/web`, so the names are COPIED —
 * and a copy nobody checks is the drift this repository has paid for repeatedly (the web's refusal
 * codes went unchecked for a whole message because a comment named a test file that did not
 * exist). The dictionary is read as TEXT here, exactly as `audit-action-parity.spec.ts` reads the
 * web's audit actions, and both directions are asserted.
 *
 * ⚠️ The non-vacuity assertions are load-bearing. A renamed dictionary key or a moved block would
 * leave `ratified` EMPTY, and an empty map makes every «does this name match» check trivially
 * skippable — which is how a guard reports success for having read nothing.
 */

/** The web's dictionary, read as text because there is no import path to it from here. */
const ENUMS = path.join(
  __dirname,
  "..",
  "..",
  "..",
  "..",
  "apps",
  "web",
  "lib",
  "i18n",
  "translations",
  "enums.ts",
);

/** The web's `RoleName` -> dictionary-key map, likewise. */
const LABELS = path.join(
  __dirname,
  "..",
  "..",
  "..",
  "..",
  "apps",
  "web",
  "lib",
  "i18n",
  "enum-labels.ts",
);

/** The one phrase in `sample-users.ts` the engineer wrote. Registered in
 *  `docs/arabic-written-by-engineer.md`. */
const ENGINEER_SUFFIX = " (حساب تجربة)";

function read(file: string): string {
  expect(
    fs.existsSync(file),
    `${file} does not exist — this guard would pass by reading nothing.`,
  ).toBe(true);
  return fs.readFileSync(file, "utf8");
}

/** `RoleName` member -> the dictionary key the web renders it through. */
function keyByRole(): Map<string, string> {
  const source = read(LABELS);
  const start = source.indexOf("RoleName: {");
  expect(
    start,
    "`RoleName: {` is gone from enum-labels.ts — the map has been renamed or moved",
  ).toBeGreaterThan(-1);
  const block = source.slice(start, source.indexOf("}", start));
  const out = new Map<string, string>();
  for (const m of block.matchAll(/([A-Z_]+):\s*'([A-Za-z0-9]+)'/g)) {
    out.set(m[1], m[2]);
  }
  return out;
}

/**
 * Dictionary key -> ratified ARABIC value.
 *
 * Sliced from the `ar` half alone. The file carries an `en` half with the SAME keys, so a matcher
 * reading the whole file would resolve every key to whichever copy it hit last — and against the
 * English one every assertion below would fail for the wrong reason.
 */
function ratifiedArabic(): Map<string, string> {
  const source = read(ENUMS);
  const arStart = source.indexOf("roleNameSalesRelationshipOfficer:");
  expect(
    arStart,
    "the role-name block is gone from translations/enums.ts",
  ).toBeGreaterThan(-1);
  // The ARABIC block is the first of the two, so slicing forward from its first key stops before
  // the English copy begins. Bounded by the next key that is not a role name.
  const block = source.slice(arStart, arStart + 2000);
  const out = new Map<string, string>();
  for (const m of block.matchAll(/(roleName[A-Za-z0-9]+):\s*'([^']+)'/g)) {
    if (!out.has(m[1])) out.set(m[1], m[2]);
  }
  return out;
}

describe("the sample accounts' Arabic names (decision 194 ruling 2)", () => {
  const keys = keyByRole();
  const ratified = ratifiedArabic();

  it("read both halves of the dictionary, so the checks below are not vacuous", () => {
    expect(keys.size).toBeGreaterThanOrEqual(11);
    expect(ratified.size).toBeGreaterThanOrEqual(11);
    // The Arabic half, not the English one — an `en` value would make every name check fail for
    // the wrong reason, and this is the assertion that tells the two apart.
    expect(ratified.get("roleNameClaimsOfficer")).not.toMatch(/[A-Za-z]/);
  });

  it("every sample account is its role's ratified Arabic name plus the one engineer phrase", () => {
    expect(SAMPLE_USERS.length).toBe(11);
    for (const user of SAMPLE_USERS) {
      const key = keys.get(user.role);
      expect(key, `no dictionary key for role ${user.role}`).toBeTruthy();
      const ar = ratified.get(key as string);
      expect(ar, `no ratified Arabic for ${key as string}`).toBeTruthy();
      expect(
        user.fullName,
        `${user.email} must read the role's ratified Arabic name plus "${ENGINEER_SUFFIX}"`,
      ).toBe(`${ar as string}${ENGINEER_SUFFIX}`);
    }
  });

  it("carries no Latin letters, which is the defect decision 194/2 closes", () => {
    for (const user of SAMPLE_USERS) {
      expect(
        user.fullName,
        `${user.email} still reads English — these render on an Arabic-first product`,
      ).not.toMatch(/[A-Za-z]/);
    }
  });

  it("covers every RoleName, in the other direction too", () => {
    const seeded = new Set(SAMPLE_USERS.map((u) => u.role));
    for (const role of Object.values(RoleName)) {
      expect(
        seeded.has(role),
        `${role} has no sample account — add one, with its ratified Arabic name`,
      ).toBe(true);
    }
    expect(seeded.size).toBe(Object.values(RoleName).length);
  });

  it("writes exactly one engineer-authored phrase, not eleven", () => {
    // The point of the composition: if a future edit spells a role name by hand instead of
    // reusing the ratified one, the assertion above fails — and this one records WHY the shape is
    // what it is, so nobody "simplifies" it into eleven hand-written names.
    const suffixes = new Set(
      SAMPLE_USERS.map((u) => u.fullName.slice(u.fullName.indexOf(" ("))),
    );
    expect(suffixes.size).toBe(1);
    expect([...suffixes][0]).toBe(ENGINEER_SUFFIX);
  });
});
