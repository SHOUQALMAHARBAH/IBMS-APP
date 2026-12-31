import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PREMIUM_COLLECTION_BARRED_KINDS,
  ensurePremiumCollectionBarredKinds,
  type PremiumCollectionBarredKindWriter,
} from "./premium-collection-barred-kinds";

const ROOT = join(__dirname, "..", "..", "..");

/** The list under art. 16/ي/٨ in the source text: «> > **أ)** «…»», letter and words. */
function kindsInTheInstrument(): { letter: string; nameAr: string }[] {
  const text = readFileSync(
    join(ROOT, "docs/legal/cbj-instructions-9-2026-source-text.md"),
    "utf8",
  );
  const start = text.indexOf("> **8-** «**استلام أو تحصيل الأقساط من العملاء**");
  expect(start, "the article is in the source text").toBeGreaterThan(-1);
  const out: { letter: string; nameAr: string }[] = [];
  for (const line of text.slice(start).split("\n").slice(1)) {
    const m = /^> > \*\*(.+?)\)\*\* «(.+)»\s*$/.exec(line);
    if (!m) {
      if (out.length > 0) break;
      continue;
    }
    out.push({ letter: m[1], nameAr: m[2] });
  }
  return out;
}

describe("the eleven kinds of art. 16/ي/٨ — the instrument's own words", () => {
  it("are the source text's, letter by letter and byte for byte", () => {
    const law = kindsInTheInstrument();
    expect(law).toHaveLength(11);
    expect(
      PREMIUM_COLLECTION_BARRED_KINDS.map(({ letter, nameAr }) => ({
        letter,
        nameAr,
      })),
    ).toEqual(law);
  });

  it("and the migration that gave them to the offices of its day wrote the same words", () => {
    const sql = readFileSync(
      join(
        ROOT,
        "packages/db/prisma/migrations/20270205110000_module_8_money/migration.sql",
      ),
      "utf8",
    );
    for (const kind of PREMIUM_COLLECTION_BARRED_KINDS) {
      expect(sql).toContain(`('${kind.letter}', '${kind.nameAr}')`);
      for (const code of kind.lineCodes) {
        expect(sql).toContain(`('${kind.letter}', '${code}')`);
      }
    }
  });
});

/** A client that keeps what it is given, the way the two tables would. */
function officeWith(
  letters: (string | null)[],
  lineCodes: string[],
  row: { lines?: number; changedByUserId?: string | null } = {},
) {
  const kinds: { organizationId: string; letter: string; nameAr: string }[] =
    [];
  const lines: { kindId: string; insuranceLineId: string }[] = [];
  const client: PremiumCollectionBarredKindWriter = {
    premiumCollectionBarredKind: {
      findMany: () =>
        Promise.resolve(
          letters.map((letter) => ({
            id: `held-${letter}`,
            letter,
            changedByUserId: row.changedByUserId ?? null,
            _count: { lines: row.lines ?? 1 },
          })),
        ),
      create: ({ data }) => {
        kinds.push(data);
        return Promise.resolve({ id: `kind-${data.letter}` });
      },
    },
    premiumCollectionBarredLine: {
      createMany: ({ data }) => {
        lines.push(...data);
        return Promise.resolve(undefined);
      },
    },
    insuranceLine: {
      findMany: ({ where }) =>
        Promise.resolve(
          where.code.in
            .filter((code) => lineCodes.includes(code))
            .map((code) => ({ id: `line-${code}`, code })),
        ),
    },
  };
  return { client, kinds, lines };
}

describe("ensurePremiumCollectionBarredKinds — for an office registered today", () => {
  it("writes all eleven for an office that holds none, each tied to the lines the catalogue has", async () => {
    const office = officeWith([], ["AVIATION", "MARINE_HULL"]);
    await expect(
      ensurePremiumCollectionBarredKinds(office.client, "office-1"),
    ).resolves.toEqual({ written: 11, tied: 0 });
    expect(office.kinds.map((k) => k.letter)).toEqual(
      PREMIUM_COLLECTION_BARRED_KINDS.map((k) => k.letter),
    );
    expect(office.kinds.every((k) => k.organizationId === "office-1")).toBe(
      true,
    );
    // A line the catalogue does not hold is left for the office to tie: nothing is invented.
    expect(office.lines).toEqual([
      { organizationId: "office-1", kindId: "kind-ب", insuranceLineId: "line-AVIATION" },
      { organizationId: "office-1", kindId: "kind-ج", insuranceLineId: "line-MARINE_HULL" },
      { organizationId: "office-1", kindId: "kind-د", insuranceLineId: "line-AVIATION" },
      { organizationId: "office-1", kindId: "kind-هـ", insuranceLineId: "line-MARINE_HULL" },
    ]);
  });

  it("touches nothing the office already holds, and a kind of the office's own does not count as a letter", async () => {
    const all = PREMIUM_COLLECTION_BARRED_KINDS.map((k) => k.letter);
    const whole = officeWith([...all, null], ["AVIATION"]);
    await expect(
      ensurePremiumCollectionBarredKinds(whole.client, "office-1"),
    ).resolves.toEqual({ written: 0, tied: 0 });
    expect(whole.kinds).toEqual([]);

    const part = officeWith(all.filter((l) => l !== "ك"), []);
    await expect(
      ensurePremiumCollectionBarredKinds(part.client, "office-1"),
    ).resolves.toEqual({ written: 1, tied: 0 });
    expect(part.kinds.map((k) => k.letter)).toEqual(["ك"]);
  });

  // Owner decision 244, left from module 8 item 1: the office of `barred-kinds-1440.jpg`.
  it("ties the kinds of an office that got them before the catalogue had a line", async () => {
    const all = PREMIUM_COLLECTION_BARRED_KINDS.map((k) => k.letter);
    const office = officeWith(all, ["AVIATION", "MARINE_HULL"], { lines: 0 });
    await expect(
      ensurePremiumCollectionBarredKinds(office.client, "office-1"),
    ).resolves.toEqual({ written: 0, tied: 4 });
    expect(office.kinds).toEqual([]);
    expect(office.lines.map((l) => [l.kindId, l.insuranceLineId])).toEqual([
      ["held-ب", "line-AVIATION"],
      ["held-ج", "line-MARINE_HULL"],
      ["held-د", "line-AVIATION"],
      ["held-هـ", "line-MARINE_HULL"],
    ]);
  });

  it("and leaves a kind that a person of the office saved with no line, as they saved it", async () => {
    const all = PREMIUM_COLLECTION_BARRED_KINDS.map((k) => k.letter);
    const office = officeWith(all, ["AVIATION"], {
      lines: 0,
      changedByUserId: "user-1",
    });
    await expect(
      ensurePremiumCollectionBarredKinds(office.client, "office-1"),
    ).resolves.toEqual({ written: 0, tied: 0 });
    expect(office.lines).toEqual([]);
  });
});
