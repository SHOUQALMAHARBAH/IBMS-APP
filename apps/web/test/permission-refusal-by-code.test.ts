import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ApiError, isPermissionRefused } from '../lib/auth/api-client';

/** WALK 3 ROW 1 — a missing permission is read from the api's code, never from the number 403. */
const withoutComments = (text: string) =>
  text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

describe('a refusal is told apart by its code', () => {
  it.each([
    ['PERMISSION_IS_NOT_HELD', true],
    ['PROVIDER_ONLY_ACT', true],
    ['STEP_UP_REQUIRED', false],
    ['MFA_ENROLLMENT_REQUIRED', false],
    ['SECOND_PERSON_REQUIRED', false],
    [undefined, false],
  ])('%s', (code, missing) => {
    expect(isPermissionRefused(new ApiError('x', 403, code))).toBe(missing);
  });

  it('no screen compares a status with 403', () => {
    const found = ['app', 'components', 'lib']
      .flatMap(sources)
      .filter((path) => !path.endsWith('auth/api-client.ts'))
      .filter((path) => /[!=]==?\s*403\b/.test(withoutComments(readFileSync(path, 'utf8'))));
    expect(found).toEqual([]);
  });

  it('every code it names is one the api sends', () => {
    const codes = /PERMISSION_REFUSAL_CODES[^[]*\[([^\]]*)\]/.exec(
      readFileSync('lib/auth/api-client.ts', 'utf8'),
    )?.[1].match(/[A-Z0-9_]{6,}/g);
    const api = readFileSync('../api/src/common/domain-refusal-codes.ts', 'utf8');
    expect(codes?.length).toBeGreaterThan(10);
    expect(codes?.filter((code) => !api.includes(`'${code}'`))).toEqual([]);
  });
});
