import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CODES_OF_CLOSED_ROUTES,
  CODES_READ_BY_NOTHING,
  opensNothing,
} from './codes-that-open-nothing.config';

const MODULES = join(__dirname, '..');

function controllers(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? controllers(join(dir, entry.name))
      : entry.name.endsWith('.controller.ts')
        ? [join(dir, entry.name)]
        : [],
  );
}

describe('owner decision 236 — the codes the role screen does not offer', () => {
  it('hides a closed route’s code only while EVERY route it guards is still closed', () => {
    const service = readFileSync(
      join(MODULES, 'claim', 'claim.service.ts'),
      'utf8',
    );
    const guarded = new Map<string, number>();
    for (const file of controllers(MODULES)) {
      const source = readFileSync(file, 'utf8');
      for (const code of CODES_OF_CLOSED_ROUTES) {
        const routes = source.split(`'${code}'`).slice(1);
        for (const after of routes) {
          guarded.set(code, (guarded.get(code) ?? 0) + 1);
          const method = /this\.claims\.(\w+)\(/.exec(after)?.[1];
          expect(method, `${code} guards a route outside claims`).toBeTruthy();
          // `: never` is the closure itself: such a method can only throw.
          expect(
            service,
            `${code} guards ${method}, which is open again — offer the code`,
          ).toMatch(new RegExp(`\\n  ${method}\\([^)]*\\): never \\{`));
        }
      }
    }
    // Not vacuous: each code was met on at least one route.
    expect([...guarded.keys()].sort()).toEqual(
      [...CODES_OF_CLOSED_ROUTES].sort(),
    );
  });

  it('hides those six and nothing else', () => {
    expect(
      [...CODES_READ_BY_NOTHING, ...CODES_OF_CLOSED_ROUTES].every(opensNothing),
    ).toBe(true);
    expect(opensNothing('claim.close')).toBe(false);
    expect(opensNothing('endorsement.apply')).toBe(false);
  });
});
