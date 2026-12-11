#!/usr/bin/env node
/**
 * OWNER DECISION 171 — GENERATES `apps/web/lib/admin/screen-permission-sets.generated.ts`.
 *
 * Her ruling puts a control on the roles screen that grants ONE SCREEN WHOLE, and another that
 * takes it away, and says the screen → codes map is **derived from the code** rather than written
 * by hand — with a guard that fails if a page's code is missing from it.
 *
 * ## WHY A GENERATOR AND NOT A RUNTIME DERIVATION
 *
 * Half the answer already is a runtime derivation: `destinations.ts` is data, and the sidebar gate
 * for each screen can simply be read. The other half cannot be. A screen's CONTROLS ask
 * `hasPermission(user, '…')` inside React components, and a component's source is not a value the
 * browser can inspect. So the map is generated from source, and `--check` is the guard: a page that
 * starts asking about a code the map does not carry turns the gate red BY FILE AND CODE.
 *
 * ## THE TWO SETS, AND WHY THE UNION IS THE RIGHT ANSWER
 *
 *   * the GATE — `destinations.ts`'s `permissions` array. An ANY-OF: hold one and the link appears.
 *     Deliberately the narrowest honest set; `/commission`'s own comment records it being NARROWED
 *     when a wider list produced a link whose only function was to tell somebody no.
 *
 *   * the CONTROLS — every permission literal the page asks about. A superset of the gate on every
 *     screen that hides a button from a reader it still admits.
 *
 * «Give the whole screen» must mean the UNION, or the control would hand a reader the page and
 * none of its buttons — decision 170's own defect, one level up. Measured before it was built:
 * 23 of the 86 screens ask for codes beyond their gate, 42 (code, screen) pairs in all.
 *
 * ## A DETAIL ROUTE BELONGS TO ITS SCREEN
 *
 * 21 pages have no sidebar entry — `/opportunities/[id]`, `/customers/new`, `/rfqs/[id]`. They are
 * reached BY LINK from a screen that does have one, and they are the same screen to the person
 * granting it. Each folds into the LONGEST destination href that prefixes it, so
 * `/opportunities/[id]`'s thirty codes land on `/opportunities`. A page that folds nowhere is
 * reported rather than dropped.
 *
 * ## ⛔ WHAT THIS IS NOT
 *
 * It is NOT a stored subscription. Ticking «أعطِ الشاشة كاملة» ticks boxes at that moment and
 * nothing is remembered — so a code added to a screen LATER lands with no roles, exactly as
 * decision 131 requires, and does not join a role that took the screen last month. Her ruling says
 * so; this note is here because a map named `SCREEN_PERMISSION_SETS` invites the other reading.
 *
 * ## A GENERATOR'S OUTPUT IS NOT EVIDENCE ABOUT THE GENERATOR
 *
 * `generate-role-permissions-fixture.mjs`'s own hard-won rule, and it applies here: read the first
 * diff line by line. A map that is well-formed, type-checks, and is missing a screen looks exactly
 * like a map that is complete.
 *
 * Usage:  node scripts/generate-screen-permission-sets.mjs [--check]
 *         npm run gen:screen-permissions
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEB = join(REPO, 'apps', 'web');
const APP = join(WEB, 'app', '(app)');
const DESTINATIONS = join(WEB, 'components', 'app', 'destinations.ts');
const OUT = join(WEB, 'lib', 'admin', 'screen-permission-sets.generated.ts');

/** Comment-free source. A comment that QUOTES a `hasPermission` call is not a call. */
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (_m, p) => p);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name === 'page.tsx') out.push(full);
  }
  return out;
}

/** href -> the codes its sidebar entry gates on, plus its label key for the report. */
function destinationSets() {
  const src = stripComments(readFileSync(DESTINATIONS, 'utf8'));
  const out = new Map();
  const hrefs = [...src.matchAll(/href:\s*'([^']+)'/g)];
  for (let i = 0; i < hrefs.length; i += 1) {
    const href = hrefs[i][1];
    const end = i + 1 < hrefs.length ? hrefs[i + 1].index : src.length;
    const entry = src.slice(hrefs[i].index, end);
    const perms = /permissions:\s*\[([^\]]*)\]/.exec(entry);
    const label = /labelKey:\s*'([^']+)'/.exec(entry);
    out.set(href, {
      gate: perms ? [...new Set([...perms[1].matchAll(/'([a-z0-9.\-]+)'/g)].map((m) => m[1]))] : [],
      labelKey: label ? label[1] : null,
    });
  }
  return out;
}

/** `app/(app)/settings/users/page.tsx` -> `/settings/users`. */
function hrefOf(page) {
  const rel = relative(APP, dirname(page)).split('\\').join('/');
  return rel === '' ? '/' : `/${rel}`;
}

/**
 * Every permission literal a page asks about.
 *
 * A page that passes a CONSTANT to `hasAnyPermission` is resolved through that constant's own
 * declaration in the same file; one that cannot be resolved is RETURNED AS A MARKER rather than
 * dropped, so a screen whose codes all hide behind an unresolvable name cannot read as covered.
 */
/*
 * 🔴 A PAGE THAT ONLY MOUNTS A COMPONENT IS MEASURED AS THAT COMPONENT.
 *
 * Added 2026-12-11 (message 70 §5). Her instruction was «merge users + roles + duty segregation on
 * ONE page», so `/settings/roles`, `/settings/users` and `/settings/duty-segregation` became
 * one-line mounts of `AccessAdministration`, which mounts the three panels — and every
 * `hasPermission` call moved with them. Reading the page file alone rewrote the map with FIVE codes
 * fewer: `/settings/roles` claimed `role.read` alone, where the screen also asks about
 * `role.create`, `role.update`, `role.deactivate` and `permission.read`. That map is what
 * `/settings/roles` renders to an administrator deciding what to grant, so a missing code is a
 * control the screen that exists to explain it cannot explain.
 *
 * ## ⛔ AND IT IS NOT A GENERAL TWO-LEVEL WALK, WHICH I BUILT FIRST AND REVERTED
 *
 * Following every page's component imports two levels added **50** slots across many screens —
 * `workflow-history.read` to every screen carrying a record file, `consent.manage` to every one
 * carrying the consent widget, three section codes to `/settings/security`. Each is a code those
 * screens really do ask about, so as a MEASUREMENT it was more accurate.
 *
 * 🔴 BUT `grantScreen` ADDS A SCREEN'S CODES, so widening this map widens what «give the whole
 * screen» HANDS OUT — `workflow-history.read` is COMPLIANCE_OFFICER's and the external auditor's by
 * design, and `encryption-key.read` is not something to grant as a side effect of granting a
 * customer screen. That is an ACCESS SCOPE change, which is one of the three things the standing
 * rule says to stop for, and it is not what a layout merge is allowed to do.
 *
 * ⟶ So the rule is narrow by construction: it fires ONLY where the page itself asks about no
 * permission at all and mounts exactly one local component. Measured, that is these three routes
 * and nothing else, so no other screen's slot set moves.
 */
const LOCAL_IMPORT = /import\s*\{[^}]*\}\s*from\s*'((?:\.\.?\/)[^']+)'/g;
const ASKS = /hasPermission\(|hasAnyPermission\(/;

function resolveLocal(fromFile, spec) {
  const base = join(dirname(fromFile), spec);
  for (const candidate of [`${base}.tsx`, `${base}.ts`, join(base, 'index.tsx')]) {
    try {
      if (!statSync(candidate).isFile()) continue;
    } catch {
      continue;
    }
    // ⛔ `lib/` is not a screen: it holds the api client and the dictionary.
    if (candidate.includes(`${sep}lib${sep}`)) continue;
    return candidate;
  }
  return null;
}

/**
 * The source this screen's codes should be read from.
 *
 * A pure delegation resolves to its component's source PLUS that component's own one-level
 * children — which is the ordinary rule applied from the new root, so a mounted screen is measured
 * exactly as it would have been had it stayed a page.
 */
function screenSource(page) {
  const own = stripComments(readFileSync(page, 'utf8'));
  if (ASKS.test(own)) return own;

  const imports = [...own.matchAll(LOCAL_IMPORT)]
    .map((m) => resolveLocal(page, m[1]))
    .filter((x) => x !== null);
  if (imports.length !== 1) return own;

  const root = imports[0];
  let rootSrc;
  try {
    rootSrc = readFileSync(root, 'utf8');
  } catch {
    return own;
  }
  const parts = [own, rootSrc];
  for (const m of stripComments(rootSrc).matchAll(LOCAL_IMPORT)) {
    const child = resolveLocal(root, m[1]);
    if (!child || child === page) continue;
    try {
      parts.push(readFileSync(child, 'utf8'));
    } catch {
      /* a child that cannot be read contributes nothing */
    }
  }
  return stripComments(parts.join('\n'));
}

function controlCodes(page) {
  const src = screenSource(page);
  const codes = new Set();
  for (const m of src.matchAll(
    /hasPermission\(\s*[A-Za-z0-9_.?]+\s*,\s*'([a-z0-9.\-]+)'/g,
  )) {
    codes.add(m[1]);
  }
  for (const m of src.matchAll(/hasAnyPermission\(\s*[A-Za-z0-9_.?]+\s*,\s*([^)]*)\)/g)) {
    const inline = [...m[1].matchAll(/'([a-z0-9.\-]+)'/g)].map((x) => x[1]);
    if (inline.length > 0) {
      for (const c of inline) codes.add(c);
      continue;
    }
    const name = /\s*([A-Z][A-Z0-9_]*)/.exec(m[1]);
    if (!name) continue;
    const decl = new RegExp(`const ${name[1]}[^=]*=\\s*\\[([^\\]]*)\\]`).exec(src);
    if (decl) {
      for (const c of [...decl[1].matchAll(/'([a-z0-9.\-]+)'/g)].map((x) => x[1])) {
        codes.add(c);
      }
    } else {
      codes.add(`UNRESOLVED:${name[1]}`);
    }
  }
  return [...codes];
}

function build() {
  const dests = destinationSets();
  const hrefs = [...dests.keys()].sort((a, b) => b.length - a.length);
  const sets = new Map([...dests].map(([h, d]) => [h, new Set(d.gate)]));
  const orphans = [];
  const unresolved = [];

  for (const page of walk(APP)) {
    const href = hrefOf(page);
    const owner = hrefs.find((h) => href === h || href.startsWith(`${h}/`));
    const codes = controlCodes(page);
    for (const c of codes) {
      if (c.startsWith('UNRESOLVED:')) {
        unresolved.push(`${href} ${c}`);
      }
    }
    if (!owner) {
      if (codes.length > 0) orphans.push(`${href} (${codes.length} code(s))`);
      continue;
    }
    for (const c of codes) {
      if (!c.startsWith('UNRESOLVED:')) sets.get(owner).add(c);
    }
  }
  return { sets, dests, orphans, unresolved };
}

function emit({ sets, dests }) {
  const rows = [...sets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([href, codes]) => {
      const labelKey = dests.get(href).labelKey;
      const sorted = [...codes].sort();
      /*
       * ⚠️ AN EMPTY SET EMITS `codes: []` ON ONE LINE, and the first version emitted a blank line
       * inside the brackets — valid TypeScript that prettier would reflow, so the `--check` guard
       * would have gone red on FORMATTING rather than on a real change. `/` is the screen with no
       * codes: the home page is reachable by every signed-in reader.
       */
      const list =
        sorted.length === 0
          ? '    codes: [],'
          : `    codes: [\n${sorted.map((c) => `      '${c}',`).join('\n')}\n    ],`;
      return `  '${href}': {\n    labelKey: ${labelKey ? `'${labelKey}'` : 'null'},\n${list}\n  },`;
    })
    .join('\n');

  return `/*
 * GENERATED — DO NOT HAND-EDIT. Regenerate with:
 *
 *     npm run gen:screen-permissions
 *
 * OWNER DECISION 171 — what «أعطِ الشاشة كاملة» ticks, per screen.
 *
 * Each entry is the UNION of a screen's sidebar gate and every permission literal its own page —
 * and any detail or «new» route beneath it — asks about. The generator's header says why that
 * union is the right set and why this cannot be derived in the browser.
 *
 * ⛔ THIS IS NOT A SUBSCRIPTION. The control ticks these boxes at the moment it is pressed and
 * nothing is stored, so a code added to a screen later lands with no roles (decision 131) rather
 * than joining every role that took the screen before it existed.
 *
 * \`npm run check:screen-permissions\` fails if this file is stale, which is the guard her ruling
 * asks for: a page that starts asking about a code missing from here turns the gate red by name.
 */
import type { TranslationKey } from '../i18n/translations';

export interface ScreenPermissionSet {
  /** The screen's own label on the sidebar, so the control can name it in the reader's language. */
  readonly labelKey: TranslationKey | null;
  /** Every code the screen needs to work whole. Sorted, so a diff is readable. */
  readonly codes: readonly string[];
}

export const SCREEN_PERMISSION_SETS: Readonly<
  Record<string, ScreenPermissionSet>
> = {
${rows}
};
`;
}

const built = build();
const next = emit(built);
const check = process.argv.includes('--check');

if (built.unresolved.length > 0) {
  console.error(
    'screen-permission-sets: a page passes a constant this generator cannot resolve:\n  ' +
      built.unresolved.join('\n  '),
  );
  process.exit(1);
}

if (check) {
  let current = '';
  try {
    current = readFileSync(OUT, 'utf8');
  } catch {
    current = '';
  }
  if (current !== next) {
    console.error(
      'screen-permission-sets: apps/web/lib/admin/screen-permission-sets.generated.ts is STALE.\n' +
        'A screen gained or lost a permission code. Run: npm run gen:screen-permissions',
    );
    process.exit(1);
  }
  console.log(
    `screen-permission-sets: up to date (${built.sets.size} screens, ` +
      `${[...built.sets.values()].reduce((n, s) => n + s.size, 0)} code slots).`,
  );
} else {
  writeFileSync(OUT, next, 'utf8');
  console.log(
    `screen-permission-sets: wrote ${relative(REPO, OUT)} (${built.sets.size} screens, ` +
      `${[...built.sets.values()].reduce((n, s) => n + s.size, 0)} code slots).`,
  );
}

if (built.orphans.length > 0) {
  console.log(
    `\n⚠️  ${built.orphans.length} page(s) with permission codes fold into NO screen — reported, not dropped:\n  ` +
      built.orphans.join('\n  '),
  );
}
