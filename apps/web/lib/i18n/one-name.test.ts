import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Owner decision 250/5 and 250/6 — one name for one thing, in every sentence of the dictionary. */
const OLD_NAMES: [string, RegExp][] = [
  ['«رقم الترخيص» alone names the licence number', /رقم (ال)?قيد/],
  ['a commission is settled: «تسوية»', /تصفية (ال)?عمول/],
  ['the commission worked out is «المحسوبة»', /العمولة المكتسبة/],
  ['it is worked out on the premium as issued', /عمولة .*القسط المُحصَّل/],
];
const DICTIONARY = path.join(__dirname, 'translations');
/** Every line of the dictionary that is not a comment, with the file it stands in. */
const LINES = fs.readdirSync(DICTIONARY).flatMap((file) =>
  fs
    .readFileSync(path.join(DICTIONARY, file), 'utf8')
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .map((line) => `${file}: ${line.trim()}`),
);

describe('one name for one thing', () => {
  it('reads the whole dictionary', () => {
    expect(LINES.length).toBeGreaterThan(5000);
  });
  it.each(OLD_NAMES)('%s', (_why, old) => {
    expect(LINES.filter((line) => old.test(line))).toEqual([]);
  });
});
