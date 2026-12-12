import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * A PERMISSION CODE IS WRITTEN IN SINGLE QUOTES, AND THIS IS WHY — MESSAGE 70 §5.
 *
 * ## 🔴 WHAT HAPPENED
 *
 * `scripts/generate-screen-permission-sets.mjs` finds a screen's codes with
 * `/hasPermission\(\s*[A-Za-z0-9_.?]+\s*,\s*'([a-z0-9.\-]+)'/` — SINGLE quotes. Three files had
 * been formatted with `prettier --write` run from the REPO ROOT, which resolves a different
 * config and writes double quotes, so **ten permission codes were invisible to the map**:
 *
 * - `/incidents` — `incident.contain`, `incident.classify`, `incident.classification.co-sign`,
 *   `incident.notify-regulator`, `incident.senior-management.notify`
 * - `/complaints` — `complaint.close`, `complaint.escalate`
 * - `/vendors/[id]` — `vendor.update`, `vendor.deactivate`, `dpa.approve`
 *
 * Every one of the ten gates a control on the screen that was hiding it, so the map was simply
 * SHORT. Nothing failed: `tsc` is happy either way, eslint has no opinion, and
 * `check:screen-permissions` only compares the generated file against the generator's own output —
 * which agreed, because both were blind in the same direction.
 *
 * ## ⛔ WHY THE GENERATOR IS NOT MADE QUOTE-AGNOSTIC INSTEAD
 *
 * `grantScreen` hands out a screen's codes, so widening that matcher widens what ONE CLICK
 * GRANTS. This repository has already built and REVERTED a general widening of that generator for
 * exactly that reason: it added 50 slots across many screens, every one a code those screens
 * really ask about, and it still changed an access scope nobody had decided to change.
 *
 * ⟶ So the generator stays narrow and the SOURCE is held to one quote style. A new double-quoted
 * code then fails HERE, by name, instead of silently shortening the map.
 *
 * ⚠️ AND THE BUDGET IS ZERO, measured: all three files were re-formatted from `apps/web`, which
 * resolves the right config, and the sweep reads 0 sites.
 */
const REPO = path.join(__dirname, '..', '..', '..');
const WEB = path.join(REPO, 'apps', 'web');

/** `hasPermission(user, "x.y")` — the call the generator reads. */
const CALL = /has(?:Any)?Permission\(\s*[A-Za-z0-9_.?]+\s*,\s*"/g;

/**
 * `const CONTAIN_ROLES = ["incident.contain"]` — the module-constant form.
 *
 * ⚠️ IT IS HALF THE DEFECT AND THE HALF THAT IS EASY TO MISS. `/incidents` reads its five codes
 * through `hasAnyPermission(user, CONTAIN_ROLES)`, so the call site carries no literal at all and
 * the code lives in the constant — which is where the double quotes were.
 */
const ROLE_CONST = /const\s+[A-Z0-9_]*ROLES[A-Z0-9_]*\s*(?::[^=]+)?=\s*\[\s*"/g;

/**
 * ⚠️ A HAND WALK, because `node:fs`'s `globSync` is not available in this vitest runtime — it
 * threw «globSync is not a function», which is the loud failure and the lucky one.
 */
function walk(dir: string, out: string[]): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith('.tsx')) out.push(path.relative(WEB, full));
  }
  return out;
}

function sources(): string[] {
  return [
    ...walk(path.join(WEB, 'app'), []),
    ...walk(path.join(WEB, 'components'), []),
  ];
}

describe('🔴 a permission code is single-quoted, or the generated screen map loses it', () => {
  it('no screen or component writes a permission literal in double quotes', () => {
    const offenders: string[] = [];
    for (const rel of sources()) {
      const src = readFileSync(path.join(WEB, rel), 'utf8');
      const n =
        [...src.matchAll(CALL)].length + [...src.matchAll(ROLE_CONST)].length;
      if (n > 0) offenders.push(`${rel} (${String(n)})`);
    }
    expect(
      offenders,
      [
        'A permission code in DOUBLE quotes is invisible to',
        'scripts/generate-screen-permission-sets.mjs, so the screen map silently loses it.',
        'Run `npx prettier --write <file>` FROM apps/web — not from the repo root, which',
        'resolves a different config — then `npm run gen:screen-permissions`.',
        '',
        ...offenders,
      ].join(' '),
    ).toEqual([]);
  });

  it('⚠️ and the sweep really reads the sources, so the result above is not an empty population', () => {
    const files = sources();
    expect(files.length).toBeGreaterThan(200);

    // The pattern must match the shape it bans, or the assertion above passes on a broken matcher.
    const planted = 'hasPermission(user, "customer.read")';
    expect([...planted.matchAll(CALL)].length).toBe(1);
    const plantedConst = 'const CONTAIN_ROLES = ["incident.contain"];';
    expect([...plantedConst.matchAll(ROLE_CONST)].length).toBe(1);

    // And it must NOT match the single-quoted form every file now uses.
    expect(
      [...`hasPermission(user, 'customer.read')`.matchAll(CALL)].length,
    ).toBe(0);
    expect(
      [...`const CONTAIN_ROLES = ['incident.contain'];`.matchAll(ROLE_CONST)]
        .length,
    ).toBe(0);
  });
});
