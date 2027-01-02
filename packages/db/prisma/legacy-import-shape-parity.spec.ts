import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/*
 * THE CUSTOMER IMPORT'S WIRE SHAPES ARE DECLARED TWICE — once where the api builds them, once by hand
 * on the web, which has no import path to an api module. The web's copy once went stale for three weeks
 * and the report screen threw on every successful import while every gate stayed green: TypeScript cannot
 * check a hand-written interface over an HTTP answer, and a mocked fixture supplies whatever it likes.
 *
 * So both declarations are read here as TEXT, in the one package that can see both. Module 3 replaced
 * the shapes; the guard is the same one, pointed at the new five.
 */

const REPO = path.join(__dirname, "..", "..", "..");
const read = (...parts: string[]) =>
  fs
    .readFileSync(path.join(REPO, ...parts), "utf8")
    // Both files describe their fields in prose; a comment must not read as a field.
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "");

const IMPORT = ["apps", "api", "src", "modules", "customer", "import"];
const api = read(...IMPORT, "import-report.service.ts");
const template = read(...IMPORT, "import-template.config.ts");
const groups = read(
  "apps",
  "api",
  "src",
  "modules",
  "customer",
  "dto",
  "legacy-import.dto.ts",
);
const web = read("apps", "web", "lib", "customer", "legacy-import-api.ts");

/** The body of `export interface X { … }`, flattened to `name: shape` with object types inlined. */
function fields(source: string, name: string): string[] {
  const at = source.search(new RegExp(`export interface ${name}\\b`));
  if (at === -1) throw new Error(`no \`export interface ${name}\``);
  const open = source.indexOf("{", at);
  let depth = 0;
  let close = open;
  for (; close < source.length; close++) {
    if (source[close] === "{") depth++;
    if (source[close] === "}" && --depth === 0) break;
  }
  return [...source.slice(open + 1, close).matchAll(/(\w+)\??\s*:/g)]
    .map((m) => m[1]!)
    .sort();
}

/** What an interface holds, with the web's two named helper shapes written out as the api writes them. */
function flat(source: string, name: string): string[] {
  const parent = new RegExp(`export interface ${name} extends (\\w+)`).exec(
    source,
  );
  return [...(parent ? flat(source, parent[1]!) : []), ...fields(source, name)];
}

const members = (source: string, anchor: RegExp): string[] => {
  const found = anchor.exec(source);
  if (!found) throw new Error(`nothing matches ${String(anchor)}`);
  return [...found[1]!.matchAll(/["'](\w+)["']/g)].map((m) => m[1]!);
};

/** `ar`/`en` pairs are `TwoWords` on the web and written out in the api. */
const withoutWords = (names: string[]) =>
  [...new Set(names.filter((n) => n !== "ar" && n !== "en"))].sort();

describe("the customer import's shapes agree on both sides of the wire", () => {
  it("reads real declarations", () => {
    // Two parsers that matched nothing would agree with each other.
    expect(flat(api, "ImportBatchReport").length).toBeGreaterThan(12);
    expect(flat(web, "ImportBatchReport").length).toBeGreaterThan(12);
    expect(flat(web, "ImportRowView").length).toBeGreaterThan(8);
  });

  it.each(["ImportBatchView", "ImportBatchReport", "ImportRowView"])(
    "%s",
    (name) => {
      expect(withoutWords(flat(web, name))).toEqual(
        withoutWords(flat(api, name)),
      );
    },
  );

  it("the policies of the file, read from the service that lands them", () => {
    const policies = read(...IMPORT, "import-policies.service.ts");
    for (const [there, here] of [
      ["BroughtInPolicyView", "BroughtInPolicy"],
      ["BroughtInPoliciesView", "BroughtInPolicies"],
    ] as const) {
      expect(fields(web, here).length).toBeGreaterThan(5);
      expect(withoutWords(fields(web, here))).toEqual(
        withoutWords(fields(policies, there)),
      );
    }
  });

  it("ImportRowForm, whose columns the web names on their own", () => {
    expect(
      withoutWords([
        ...flat(web, "ImportRowForm"),
        ...flat(web, "ImportRowColumn"),
      ]),
    ).toEqual(withoutWords(flat(api, "ImportRowForm")));
  });

  it("the groups of the report and the kinds of a column", () => {
    const group = /IMPORT_ROW_GROUPS = \[([^\]]*)\]/;
    const kind = /export type ImportColumnKind =([^;]*);/;
    expect(members(web, group)).toHaveLength(5);
    expect(members(web, group)).toEqual(members(groups, group));
    expect(members(web, kind)).toEqual(members(template, kind));
  });
});
