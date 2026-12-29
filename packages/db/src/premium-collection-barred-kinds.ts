/**
 * MODULE 8, part 3 item 10 — THE ELEVEN KINDS OF ART. 16/ي/٨ (CBJ Instructions 9/2026), FOR ONE OFFICE.
 *
 * The broker does not receive or collect the premium of these kinds: it is paid to the insurer
 * directly. The names are the instrument's own words, letter by letter, and a guard test compares
 * them with `docs/legal/cbj-instructions-9-2026-source-text.md` — nothing here is reworded.
 *
 * The table is the office's to edit afterwards (which of its lines each kind covers, a kind of its
 * own): so this writes MISSING LETTERS ONLY and never touches a row the office holds.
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
   * rest (railways, permanent health, group pension funds, group medical, oil and gas) name no line
   * of the catalogue and are left for the office to tie.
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

/** The minimum a client must offer; a `$transaction` client satisfies it, and so does the full one. */
export interface PremiumCollectionBarredKindWriter {
  premiumCollectionBarredKind: {
    findMany(args: {
      where: { organizationId: string };
      select: { letter: true };
    }): Promise<{ letter: string | null }[]>;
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
 * Missing letters only. Answers how many kinds it wrote. `organizationId` is explicit because a
 * registration runs as the PROVIDER.
 */
export async function ensurePremiumCollectionBarredKinds(
  client: PremiumCollectionBarredKindWriter,
  organizationId: string,
): Promise<number> {
  const held = new Set(
    (
      await client.premiumCollectionBarredKind.findMany({
        where: { organizationId },
        select: { letter: true },
      })
    ).map((row) => row.letter),
  );
  const missing = PREMIUM_COLLECTION_BARRED_KINDS.filter(
    (kind) => !held.has(kind.letter),
  );
  if (missing.length === 0) return 0;
  const codes = [...new Set(missing.flatMap((kind) => kind.lineCodes))];
  const lineIdOf = new Map(
    (codes.length > 0
      ? await client.insuranceLine.findMany({
          where: { code: { in: codes } },
          select: { id: true, code: true },
        })
      : []
    ).map((line) => [line.code, line.id]),
  );
  for (const kind of missing) {
    const written = await client.premiumCollectionBarredKind.create({
      data: { organizationId, letter: kind.letter, nameAr: kind.nameAr },
      select: { id: true },
    });
    const lines = kind.lineCodes
      .map((code) => lineIdOf.get(code))
      .filter((id): id is string => id !== undefined);
    if (lines.length > 0) {
      await client.premiumCollectionBarredLine.createMany({
        data: lines.map((insuranceLineId) => ({
          organizationId,
          kindId: written.id,
          insuranceLineId,
        })),
      });
    }
  }
  return missing.length;
}
