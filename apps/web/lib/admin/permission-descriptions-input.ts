/**
 * How `docs/permission-catalogue-for-descriptions.txt` is SHAPED — the OWNER'S INPUT FILE for the
 * Arabic one-line permission descriptions. The CLI that reads the database and writes the file is
 * `scripts/generate-permission-descriptions-input.ts`; everything decidable without I/O is here.
 *
 * ## WHY THIS SPLIT, AND WHY CI IS WHAT FOUND IT
 *
 * All of this began in `scripts/`, with its spec importing across the repo root. Every local gate
 * passed — typecheck, lint, both suites — and the DOCKER BUILD failed: `turbo prune web --docker`
 * keeps only the workspaces `web` depends on, and root `scripts/` is not one, so
 * `Cannot find module '../../../scripts/generate-permission-descriptions-input'`. CI is the only
 * environment that starts from nothing, which is exactly the property this repo keeps it for.
 *
 * The fix is not a tsconfig exclusion. The pure half belongs next to `permission-matrix.ts`, which it
 * already depends on for the [5-STATE]/[toggle] grouping, and the I/O half stays a script. Now the
 * logic is typechecked and tested with the rest of web, and the script is a thin shell over it.
 *
 * ## Why this script exists
 *
 * That file's own header said "Generated from the seeded database, so this IS what the Role screen
 * renders — not a separate list that can drift from it." No generator existed. It was hand-written
 * once, at 186 codes, and the catalogue has grown since: every code from four-action Phase 1, the
 * discard, and the duty-segregation mode was invisible to the person being asked to describe them.
 *
 * This is the SECOND time this repo has found a file claiming to be generated with no generator
 * behind it — `apps/web/e2e/fixtures/role-permissions.ts` said "regenerate rather than hand-edit"
 * for months, and the script that closed that one carries the lesson in its own header. An
 * instruction naming a tool nobody built is worse than no instruction, because it reads as a process
 * being observed.
 *
 * ## THE PROPERTY THAT MATTERS MOST: it never destroys a line she has written
 *
 * Every `ar:` line already filled in is harvested BY CODE and carried forward; a blank placeholder is
 * emitted only where the existing file has nothing for that code. Getting this wrong would mean the
 * tool that exists to help her is the tool that deletes her work. So `--check` does not merely say
 * "stale" — it names any written line a regenerate would drop, and `harvestExistingArabic` has its
 * own spec, because the file is currently empty and a round trip that silently dropped everything
 * would look identical to a correct one today and lose real work in three weeks.
 *
 * ## Why it reuses buildMatrix rather than re-deriving the families
 *
 * The [5-STATE] / [toggle] marking is not cosmetic: it tells her that one row on screen carries
 * several separate decisions. That grouping is decided by `apps/web/lib/admin/permission-matrix.ts`,
 * which the screen itself uses. Re-deriving it here would be a second copy of the rule, and the copy
 * is the one that drifts — which is why this script is TypeScript run through `tsx` rather than a
 * `.mjs` that could not import it.
 *
 * ## Both variants read DB-TEST, deliberately
 *
 * The sibling fixture generator writes from DEV and is CHECKED against DB-TEST, and that split made its
 * gate unsatisfiable for a while — dev held roles the owner had created by hand, so the check reported
 * STALE forever. The trap does not bite here, because this file contains only the GLOBAL catalogue
 * (code, module, description) and no per-office grant, so both databases answer identically. But
 * "identical because of a property" is a thing to arrange rather than rely on, so write and check read
 * the same database: the one `verify.sh` and CI can build from nothing.
 *
 * Usage:  npm run db:permission-descriptions
 *         npm run db:permission-descriptions:check
 */
import { buildMatrix, codesOfRow } from './permission-matrix';

/** Where the file lives, relative to the repo root. The script writes it; nothing here touches disk. */
export const OUT = 'docs/permission-catalogue-for-descriptions.txt';
const RULE = '-'.repeat(96);
const BAR = '='.repeat(96);
const BLANK = '.'.repeat(64);

/**
 * The Arabic module headings, taken from the Role screen's own dictionary so the file she reads names
 * each module exactly as the screen does. Keyed by the module slug stored on `Permission`.
 *
 * A module missing here falls back to its slug rather than throwing: a new module should show up in
 * her file in English rather than making the generator refuse to run.
 *
 * ⚠️ AND THAT FALLBACK IS WHY THIS MAP NEEDS A TEST RATHER THAN A GUARD INSIDE THE GENERATOR.
 * Its whole purpose is NOT to fail, so a wrong key is silent: two headings printed Latin for as
 * long as they existed. `permission-descriptions.test.ts` measures this map against the catalogue
 * in BOTH directions — a slug with no heading, and a heading keyed on no slug — which is the only
 * thing that can see either. ⛔ Do not move that check in here: refusing to generate her document
 * over a missing heading is the worse failure, which is what the fallback is for.
 */
export const MODULE_AR: Record<string, string> = {
  admin: 'الإدارة والنظام',
  claims: 'المطالبات',
  'commercial-front-office': 'المكتب الأمامي التجاري',
  'compliance-risk': 'الالتزام والمخاطر',
  customer: 'العملاء',
  'customer-service': 'خدمة العملاء',
  // MODULE 19 — the Role screen's own `roleModuleInsurerPortal`, the same words.
  'insurer-portal': 'بوابة شركة التأمين',
  finance: 'المالية',
  'insurance-operations': 'العمليات التأمينية',
  /*
   * 🔴 THE KEY IS `management-reporting`, AND IT READ `management` UNTIL 2026-12-05.
   *
   * `Permission.module` stores `management-reporting`, so this entry matched NOTHING and the
   * slug fallback printed «MODULE: management-reporting — management-reporting» over THIRTEEN
   * codes in the document she reads — the largest Latin block in it. The Arabic was never
   * missing: it is the Role screen's own `roleModuleReporting`, keyed wrong by one word.
   *
   * Nothing could fail: the fallback is deliberately mild so a new module cannot stop the
   * generator, and a map key that matches no slug is simply never read. `permission-descriptions
   * .test.ts` now measures the map against the catalogue in BOTH directions, which is the only
   * thing that can catch either half.
   */
  'management-reporting': 'التقارير الإدارية',
  pdpl: 'حماية البيانات',
  /*
   * ⚠️ THE THIRTEENTH MODULE, AND THE FALLBACK BELOW IS WHY IT WAS MISSED.
   *
   * `provider` holds the two PLATFORM-scoped codes (`provider.legal-value.declare`,
   * `provider.organization.deactivate`). It is the one module that NEVER renders on the office Role
   * screen — the matrix refuses a PLATFORM code there — so the Role screen's own dictionary has no
   * heading for it and the slug fallback above printed «MODULE: provider — provider» in the document
   * SHE READS, which is decision 160 ruling 2's defect (Latin where Arabic belongs) arriving through
   * a deliberately mild fallback. The fallback is kept: refusing to generate would be worse.
   *
   * Engineer Arabic under decision 191, DERIVED rather than invented — «مشغّل المنصّة» is the
   * shipped term, in `errors.ts` twice and `company.ts` once. Registered in
   * `docs/arabic-written-by-engineer.md`.
   */
  provider: 'مشغّل المنصّة',
  sla: 'مستويات الخدمة',
  'supporting-operations': 'العمليات المساندة',
};

const CODE_LINE = /^[a-z0-9.-]+$/;

/**
 * Every `ar:` line already written, keyed by code.
 *
 * A row of dots is the placeholder this generator emits, and it is NOT an answer — that distinction
 * is the whole job. Exported for its own spec.
 */
export function harvestExistingArabic(existing: string): Record<string, string> {
  const out: Record<string, string> = {};
  let code: string | null = null;
  for (const line of existing.split('\n')) {
    const trimmed = line.trim();
    if (CODE_LINE.test(trimmed) && trimmed.includes('.')) {
      code = trimmed;
      continue;
    }
    if (trimmed.startsWith('ar:') && code !== null) {
      const value = trimmed.slice(3).trim();
      // Strip dots and whitespace: what remains is real text, or the line was a placeholder.
      if (value.replace(/[.\s]/g, '') !== '') out[code] = value;
      code = null;
    }
  }
  return out;
}

/**
 * Every non-placeholder Arabic line in a file, as raw text and attributed to nothing.
 *
 * Independent of {@link harvestExistingArabic} on purpose — it is the check on that function, so it
 * must not share its parsing. It answers the only question the safety warning needs: which sentences
 * a person typed into this file, so the regenerate can be asked whether each one survives.
 */
export function writtenLinesIn(existing: string): string[] {
  const out: string[] = [];
  for (const line of existing.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('ar:')) continue;
    const value = trimmed.slice(3).trim();
    if (value === '' || value.replace(/[.\s]/g, '') === '') continue;
    out.push(value);
  }
  return out;
}

/** A mirror line that does not match the dictionary's line for the same code. */
export type MirrorLine = { readonly code: string; readonly mirror: string; readonly dictionary: string };

/**
 * The two ways a mirror line can disagree with the dictionary, which have OPPOSITE remedies.
 *
 * `orphaned` — the mirror holds a line and the dictionary holds NOTHING for that code. Regenerating
 * would delete the only copy that exists anywhere, so it must be refused in both modes. This is the
 * case the refusal was built for.
 *
 * `superseded` — both homes hold a line for the code and they differ. The dictionary is the single
 * source by the owner's 2026-09-30 ruling, so the mirror is simply BEHIND it, and regenerating
 * replaces a copy rather than destroying an original.
 */
export type MirrorDisagreements = {
  readonly orphaned: readonly MirrorLine[];
  readonly superseded: readonly MirrorLine[];
};

/**
 * Splits a mirror/dictionary disagreement into the two cases above.
 *
 * ## Why this exists — one sentence was printed for both cases, and it deadlocked the gate
 *
 * The check used to be a single `line !== dictionary[code]` test, and the message it printed told the
 * reader to move the line into the dictionary and regenerate. For an orphaned line that is right. For
 * a superseded one it is an instruction that cannot be followed — the line IS in the dictionary, in a
 * corrected form — and because the refusal ran before the write, the regenerate it named was refused
 * by the same check. **Measured 2026-11-10: the gate had been red since 2026-10-28 and the repair it
 * printed could not be run**, so the mirror an owner with no repository access reads went on showing
 * one line the dictionary had corrected to say the opposite (`retention.archive.retrieve`: two bases
 * where there are four) and one the owner's own strike had made false (`customer.update`).
 *
 * The distinction that decides it is not which text is nicer. It is **whether regenerating destroys
 * the only copy**: for an orphan it does, and for a superseded line it cannot, because the dictionary
 * holds one and the mirror is a tracked file whose previous bytes are in git. So the orphan refuses
 * and the superseded line is reported as staleness — named in full, so a replacement is never silent.
 */
export function classifyMirrorDisagreements(
  existing: string,
  fromDictionary: Readonly<Record<string, string>>,
): MirrorDisagreements {
  const orphaned: MirrorLine[] = [];
  const superseded: MirrorLine[] = [];
  for (const [code, raw] of Object.entries(harvestExistingArabic(existing))) {
    const mirror = raw.trim();
    if (mirror === '') continue;
    const dictionary = fromDictionary[code];
    if (dictionary === undefined || dictionary.trim() === '') {
      orphaned.push({ code, mirror, dictionary: '' });
      continue;
    }
    if (dictionary.trim() !== mirror) superseded.push({ code, mirror, dictionary: dictionary.trim() });
  }
  return { orphaned, superseded };
}

/** The three lines one code contributes: its name, the stored English hint, and her Arabic slot. */
function entry(
  code: string,
  descriptions: ReadonlyMap<string, string>,
  written: Readonly<Record<string, string>>,
): string[] {
  return [
    `      ${code}`,
    `          en: ${descriptions.get(code) ?? ''}`,
    `          ar: ${written[code] ?? BLANK}`,
  ];
}

export function render(
  catalogue: readonly { code: string; module: string; description: string }[],
  written: Readonly<Record<string, string>>,
): string {
  const descriptions = new Map(catalogue.map((p) => [p.code, p.description]));
  const modules = buildMatrix(catalogue);

  let families = 0;
  let familyCodes = 0;
  let toggles = 0;
  const blocks: string[] = [];

  for (const mod of modules) {
    const lines: string[] = [
      `MODULE: ${mod.module}   —   ${MODULE_AR[mod.module] ?? mod.module}   (${mod.codes.length} codes)`,
      RULE,
      '',
    ];
    for (const row of mod.rows) {
      if (row.kind === 'crud') {
        families += 1;
        const codes = [...codesOfRow(row)].sort();
        familyCodes += codes.length;
        const states = Object.keys(row.codes).sort().join(' / ');
        lines.push(`  [5-STATE] ${row.family}   (${states})`);
        for (const code of codes) lines.push(...entry(code, descriptions, written));
      } else {
        toggles += 1;
        lines.push(`  [toggle]  ${row.code}`);
        lines.push(...entry(row.code, descriptions, written));
      }
    }
    blocks.push(lines.join('\n'));
  }

  const header = [
    'PERMISSION CATALOGUE — the Arabic one-line descriptions, as the Role screen renders them',
    '',
    `${catalogue.length} permission codes, ${modules.length} modules. Generated by`,
    '`npm run db:permission-descriptions` from the seeded catalogue AND from the Arabic text in',
    '`apps/web/lib/i18n/translations/permissions.ts`, so this IS what the Role screen renders.',
    '',
    'DO NOT WRITE IN THIS FILE. It is a mirror for reading. The Arabic lives in the dictionary with',
    'every other user-facing string in the system, which is what keeps one home and one set of guards',
    'rather than two copies that drift. A line typed in here is REFUSED by',
    '`npm run db:permission-descriptions:check`, which names the code and where the line belongs —',
    'it is never silently overwritten.',
    '',
    'HOW TO READ THIS',
    '  [5-STATE]  A CRUD-shaped family. The screen shows it as ONE row with its states side by side,',
    '             and its member codes are indented beneath it here. A description is still wanted per',
    '             CODE, because each state means something different to a person.',
    '  [toggle]   A single on/off permission. One description.',
    '',
    'WHAT IS WANTED: one short line per code, in Arabic, saying what holding it ALLOWS — what the',
    'person can then do on screen. Not the code restated.',
    '',
    'The "en:" line is the description already stored in the database. It is developer-facing and',
    'often terse: a hint, not something to translate.',
    '',
    'EVERY code has a line, with no exemptions — including the three whose en: line begins NOT YET',
    'ENFORCED. Those three carry a line saying exactly that: holding one does nothing today. An',
    'exemption list is how a gap stops being counted, so there is none, and the guard is fail-on-any.',
    '',
    BAR,
    '',
  ].join('\n');

  // The count of lines SHE has written is deliberately NOT part of the file.
  //
  // It was, for one run, and that was a defect: the content then depended on how much she had filled
  // in, so writing a single Arabic line made `--check` report STALE until a developer regenerated —
  // `verify.sh` going red because the owner did the work the file exists for. Found by writing a real
  // line into the real file and running the gate, not by reasoning about it. The bytes now depend only
  // on the catalogue and on her own lines, which is what makes `render(catalogue, harvest(file))`
  // equal `file` and keeps the gate quiet while she works. The count goes to stdout instead.
  const totals = [
    '',
    BAR,
    `TOTALS: ${families} five-state families covering ${familyCodes} codes, ${toggles} toggles, ${catalogue.length} codes in all.`,
    '',
  ].join('\n');

  return `${header}${blocks.join('\n\n')}${totals}`;
}
