import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import * as ladder from './fitness-ladder.config';

/**
 * MODULE 16 — every legal sentence the staff screens show is the instrument's own, letter for
 * letter, and none carries the transcriber's note around it.
 */
const SOURCE = readFileSync(
  join(
    __dirname,
    '../../../../../docs/legal/cbj-instructions-9-2026-source-text.md',
  ),
  'utf8',
).replaceAll('**', '');

function sentences(value: unknown, key = ''): string[] {
  if (typeof value === 'string')
    return key === 'text' || key === '' ? [value] : [];
  if (Array.isArray(value)) return value.flatMap((v) => sentences(v, 'list'));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([k, v]) =>
      sentences(
        v,
        ['clause', 'article', 'level', 'kind', 'ground', 'yearsCode'].includes(
          k,
        )
          ? 'code'
          : typeof v === 'string'
            ? 'text'
            : k,
      ),
    );
  }
  return [];
}

describe('the articles as the staff screens show them', () => {
  const all = Object.entries(ladder)
    .filter(([, v]) => typeof v !== 'function')
    .flatMap(([, v]) => sentences(v));

  it('reads a real population', () => {
    expect(all.length).toBeGreaterThan(20);
  });

  it('every sentence stands in the held text of the Instructions', () => {
    expect(all.filter((s) => !SOURCE.includes(s))).toEqual([]);
  });

  it('⛔ and none carries a transcriber’s mark', () => {
    expect(all.filter((s) => /[«»]|السطر|\*\*|\(ورد/.test(s))).toEqual([]);
  });
});
