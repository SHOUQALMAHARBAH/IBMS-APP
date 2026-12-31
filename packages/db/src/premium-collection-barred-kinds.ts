/**
 * MODULE 8, part 3 item 10 — THE ELEVEN KINDS OF ART. 16/ي/٨ (CBJ Instructions 9/2026), FOR ONE OFFICE.
 *
 * The broker does not receive or collect the premium of these kinds: it is paid to the insurer
 * directly. The names are the instrument's own words, letter by letter, and a guard test compares
 * them with `docs/legal/cbj-instructions-9-2026-source-text.md` — nothing here is reworded.
 *
 * The table is the office's to edit afterwards (which of its lines each kind covers, a kind of its
 * own): so this writes a missing letter, ties a kind that was never tied, and touches no row a person
 * of the office saved.
 *
 * 🔴 WHY IT TIES TOO (owner decision 244, left from module 8 item 1). The first office of a database is
 * written by a MIGRATION, and the catalogue of lines by the SEED, which runs after every migration. So
 * module 8's migration gave that office its eleven kinds while the catalogue was still empty, tied them
 * to nothing, and the writer, which looked for missing letters only, never came back to them: a premium
 * of aviation was collected with no declaration. A kind the instrument names, that no person of the
 * office has saved (`changedByUserId` is empty) and that covers no line, is that fault and nothing else.
 *
 * A migration gave the rows to the offices that existed on its day; this is what gives them to an
 * office registered afterwards and to a database seeded from nothing — the rule module 16 wrote
 * down after the retention table («a row a migration gives is also written at registration»).
 */
export interface PremiumCollectionBarredKindSeed {
  /** Its letter in the instrument. */
  letter: string;
  nameAr: string;
  /**
   * The lines of the shared catalogue whose name IS this kind. A default the office changes: the
   * rest (railways, permanent health, group pension funds, oil and gas) name no line of the catalogue
   * and are left for the office to tie. Group medical is neither: the catalogue has ONE medical line
   * for a person and for a company, so it is read from the policy itself (`GROUP_MEDICAL_KIND_LETTER`).
   */
  lineCodes: readonly string[];
}

export const PREMIUM_COLLECTION_BARRED_KINDS: readonly PremiumCollectionBarredKindSeed[] =
  [
    { letter: "أ", nameAr: "تأمين قاطرات وحافلات السكك الحديدية", lineCodes: [] },
    { letter: "ب", nameAr: "تأمين الطائرات", lineCodes: ["AVIATION"] },
    { letter: "ج", nameAr: "تأمين السفن", lineCodes: ["MARINE_HULL"] },
    { letter: "د", nameAr: "تأمين مسؤولية الطائرات", lineCodes: ["AVIATION"] },
    { letter: "هـ", nameAr: "تأمين مسؤولية السفن", lineCodes: ["MARINE_HULL"] },
    {
      letter: "و",
      nameAr: "تأمين دفعات الحياة",
      lineCodes: ["LIFE_PENSION_ANNUITY"],
    },
    {
      letter: "ز",
      nameAr: "التأمينات المرتبطة استثمارياً",
      lineCodes: ["LIFE_SAVINGS_INVESTMENT"],
    },
    { letter: "ح", nameAr: "التأمين الصحي الدائم", lineCodes: [] },
    { letter: "ط", nameAr: "إدارة صناديق التقاعد الجماعية", lineCodes: [] },
    { letter: "ي", nameAr: "التأمين الطبي الجماعي", lineCodes: [] },
    {
      letter: "ك",
      nameAr:
        "التأمين على اعمال البترول والغاز ومشتقاتها والصناعات المتعلقة بها.",
      lineCodes: [],
    },
  ];

/** The kind no line can name: a medical policy whose customer is a company (owner decision 244/5). */
export const GROUP_MEDICAL_KIND_LETTER = "ي";

/** The minimum a client must offer; a `$transaction` client satisfies it, and so does the full one. */
export interface PremiumCollectionBarredKindWriter {
  premiumCollectionBarredKind: {
    findMany(args: {
      where: { organizationId: string };
      select: {
        id: true;
        letter: true;
        changedByUserId: true;
        _count: { select: { lines: true } };
      };
    }): Promise<
      {
        id: string;
        letter: string | null;
        changedByUserId: string | null;
        _count: { lines: number };
      }[]
    >;
    create(args: {
      data: { organizationId: string; letter: string; nameAr: string };
      select: { id: true };
    }): Promise<{ id: string }>;
  };
  premiumCollectionBarredLine: {
    createMany(args: {
      data: {
        organizationId: string;
        kindId: string;
        insuranceLineId: string;
      }[];
    }): Promise<unknown>;
  };
  insuranceLine: {
    findMany(args: {
      where: { code: { in: string[] } };
      select: { id: true; code: true };
    }): Promise<{ id: string; code: string }[]>;
  };
}

/**
 * Writes the letters an office lacks and ties the kinds nobody ever tied. Answers how many of each.
 * `organizationId` is explicit because a registration runs as the PROVIDER.
 */
export async function ensurePremiumCollectionBarredKinds(
  client: PremiumCollectionBarredKindWriter,
  organizationId: string,
): Promise<{ written: number; tied: number }> {
  const held = new Map(
    (
      await client.premiumCollectionBarredKind.findMany({
        where: { organizationId },
        select: {
          id: true,
          letter: true,
          changedByUserId: true,
          _count: { select: { lines: true } },
        },
      })
    ).map((row) => [row.letter, row]),
  );
  const toDo = PREMIUM_COLLECTION_BARRED_KINDS.filter((kind) => {
    const row = held.get(kind.letter);
    if (!row) return true;
    return (
      kind.lineCodes.length > 0 &&
      row._count.lines === 0 &&
      row.changedByUserId === null
    );
  });
  const codes = [...new Set(toDo.flatMap((kind) => kind.lineCodes))];
  const lineIdOf = new Map(
    (codes.length > 0
      ? await client.insuranceLine.findMany({
          where: { code: { in: codes } },
          select: { id: true, code: true },
        })
      : []
    ).map((line) => [line.code, line.id]),
  );
  let written = 0;
  let tied = 0;
  for (const kind of toDo) {
    const row = held.get(kind.letter);
    let kindId = row?.id;
    if (kindId === undefined) {
      const created = await client.premiumCollectionBarredKind.create({
        data: { organizationId, letter: kind.letter, nameAr: kind.nameAr },
        select: { id: true },
      });
      kindId = created.id;
      written += 1;
    }
    const lines = kind.lineCodes
      .map((code) => lineIdOf.get(code))
      .filter((id): id is string => id !== undefined);
    if (lines.length === 0) continue;
    await client.premiumCollectionBarredLine.createMany({
      data: lines.map((insuranceLineId) => ({
        organizationId,
        kindId,
        insuranceLineId,
      })),
    });
    if (row) tied += 1;
  }
  return { written, tied };
}
