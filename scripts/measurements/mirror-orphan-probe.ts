/*
 * WHY `db:permission-descriptions:check` REPORTS HUNDREDS OF "no other home" LINES, AND WHY ITS
 * PRINTED ADVICE MUST NOT BE FOLLOWED — answered 5 December 2026 (message 67-C §3.3).
 *
 * ANSWER: **db-test's `Permission` table held 29 of the catalogue's 240 codes.** The generator
 * reads the catalogue FROM THE DATABASE, so `arabicFromDictionary` was handed 29 codes, found
 * Arabic for all 29, and the mirror's other 205 lines were therefore classified as having no home
 * in the dictionary. They all do — measured the same day: every one of the mirror's 234 codes is
 * in `translations/permissions.ts`, and 0 are mirror-only.
 *
 * ⟶ SO THE REFUSAL IS CORRECT AND THE MESSAGE IS MISLEADING. Regenerating against a 29-code
 *   catalogue really would delete 205 lines, so the gate is right to stop. But its instruction —
 *   «Move each one into permissions.ts under its `perm:<code>` key» — is the one
 *   `docs/deferred-register.md` entry 30 warns about: it cannot tell a stale generated copy from a
 *   line the owner typed, and following it mechanically would overwrite her newer text with the
 *   mirror's older copies. Entry 30 recorded that hazard at FOUR lines; unseeded it is 205.
 *
 * ⟶ THE FIX IS TO SEED db-test, NOT TO MOVE ANY LINE. Re-run this probe first: if the catalogue
 *   count is not the dictionary count, the orphan figure is an artefact and nothing should move.
 *
 * Read-only. Prints COUNTS and code NAMES only — never a credential, never a connection string.
 */
import { PrismaClient } from '@prisma/client';
import { PERMISSIONS } from '../../apps/web/lib/i18n/translations/permissions';
import { permissionDescriptionKey } from '../../apps/web/lib/i18n/permission-key';

async function main() {
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.permission.findMany({ select: { code: true } });
    const catalogue = rows.map((r) => r.code);
    const ar = PERMISSIONS.AR as Record<string, string | undefined>;

    const dictKeys = Object.keys(ar).filter((k) => k.startsWith('perm:'));
    const dictCodes = new Set(dictKeys.map((k) => k.slice('perm:'.length)));

    const withArabic = catalogue.filter((c) => {
      const line = ar[permissionDescriptionKey(c)];
      return line !== undefined && line.trim().length > 0;
    });

    console.log('db-test catalogue codes          :', catalogue.length);
    console.log('dictionary perm: keys (AR)       :', dictCodes.size);
    console.log('catalogue codes WITH Arabic      :', withArabic.length);
    console.log('catalogue codes WITHOUT Arabic   :', catalogue.length - withArabic.length);

    const missing = catalogue.filter((c) => !dictCodes.has(c));
    console.log('catalogue codes NOT in dictionary:', missing.length);
    console.log('  first 10:', missing.slice(0, 10).join(', '));

    const extra = [...dictCodes].filter((c) => !catalogue.includes(c));
    console.log('dictionary codes NOT in catalogue:', extra.length);
    console.log('  first 10:', extra.slice(0, 10).join(', '));
  } finally {
    await prisma.$disconnect();
  }
}

void main();
