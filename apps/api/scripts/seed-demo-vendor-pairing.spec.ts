import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * 🔴 EVERY DEMO VENDOR CARRIES THE TYPE ITS NAME SAYS — MESSAGE 68 §4 ROW 3.
 *
 * ## The defect, in the owner's words and in the arithmetic
 *
 * *«أنواع المورّدين مزاحة بخطوة»* — the vendor types are shifted by one. And they were: the
 * seeder held two parallel arrays, `names` beginning with the loss adjuster and `types` beginning
 * with the reinsurer, indexed independently by `i % length`. FIVE of the six vendors carried the
 * wrong type; only «القمّة للوازم المكتبية» / `other` happened to line up.
 *
 * ## ⚠️ AND NOTHING COULD HAVE CAUGHT IT, WHICH IS WHY THIS FILE EXISTS
 *
 * Both arrays were the right length. Both held the right VALUES. `tsc` is happy with two
 * `string[]`. Every vendor was created successfully with a valid type, and the tally reported six
 * of six. The only reader who could see it is a person looking at `/vendors` and knowing what a
 * reinsurance pool is.
 *
 * ⟶ The structural fix is one list of COUPLES, so a name and its type cannot be indexed apart.
 * This asserts that the couples are still right, by READING THE SEEDER'S SOURCE — it is a script
 * nothing imports, so there is no object to inspect, which is the same arrangement
 * `decision-158-seed-arabic.spec.ts` already uses on this file.
 *
 * ## ⛔ AND IT PINS THE PAIRING, NOT THE ORDER
 *
 * The list may be reordered freely; what may not change is which type sits with which name. So
 * every assertion names a couple, and the ORDER of the list is deliberately not asserted.
 */

// Message 69 — the couples moved to the core when the seeder was split into a library and a
// vitest harness. ⛔ The assertions are untouched: same list, new path.
const SEEDER = join(__dirname, 'seed-demo-core.ts');

/** The `vendors` couples, read out of the seeder's own source. */
function vendorCouples(): { name: string; type: string }[] {
  const src = readFileSync(SEEDER, 'utf8')
    // Comments FIRST: the note above the list quotes five of these couples while explaining the
    // shift, so an unstripped read would find each one twice and in its OLD pairing.
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
  const start = src.indexOf('const vendors = [');
  expect(
    start,
    'the seeder no longer declares a `vendors` list of couples. If it went back to two parallel ' +
      'arrays, the shift this file exists for can come back silently — that is the whole point.',
  ).toBeGreaterThanOrEqual(0);
  const body = src.slice(start, src.indexOf('] as const;', start));
  return [
    ...body.matchAll(/\{\s*name:\s*'([^']+)',\s*type:\s*'([^']+)'\s*\}/g),
  ].map((m) => ({ name: m[1], type: m[2] }));
}

/*
 * The pairing, by the one thing in each Arabic name that identifies the trade.
 *
 * ⛔ A FRAGMENT RATHER THAN THE WHOLE NAME, deliberately: the names are the owner's and may be
 * reworded, and a test pinning them byte for byte would be a second home for her Arabic
 * (`decision-158-seed-arabic.spec.ts` is where her text itself is pinned, against her paper).
 * What this file is about is the PAIRING, so it matches on the trade word and nothing else.
 *
 * ⚠️ AND TWO FRAGMENTS CARRY THE «لـ» THAT PRECEDES THEM, which the first version did not and
 * which cost it two failures: «النخبة للطباعة والأرشفة» does not contain «الطباعة والأرشفة»,
 * because the preposition joins the word — «للطباعة». An Arabic substring is not the dictionary
 * form of the word it contains, and this file's own failure message («her name was reworded»)
 * would have sent the next reader looking in the wrong place.
 */
const PAIRING: readonly (readonly [string, string])[] = [
  ['تسوية الخسائر', 'loss_adjuster'],
  ['الاستضافة', 'it_cloud'],
  ['للطباعة والأرشفة', 'printing_archiving'],
  ['مركز الاتصال', 'marketing_call_centre'],
  ['إعادة التأمين', 'reinsurer'],
  ['للوازم المكتبية', 'other'],
];

describe('message 68 §4 row 3 — the demo vendors and their types', () => {
  it('reads six couples out of the seeder, or every assertion below is vacuous', () => {
    // THE FLOOR FIRST. A matcher that stopped matching would report «no mispairing», which is the
    // most reassuring possible way to measure nothing — and this file was written because a
    // mispairing is invisible to everything else.
    const couples = vendorCouples();
    expect(couples).toHaveLength(6);
    expect(new Set(couples.map((c) => c.type)).size).toBe(6);
    expect(new Set(couples.map((c) => c.name)).size).toBe(6);
  });

  it.each(PAIRING)('a vendor named for «%s» is typed %s', (fragment, type) => {
    const couples = vendorCouples();
    const matching = couples.filter((c) => c.name.includes(fragment));
    expect(
      matching,
      `exactly one demo vendor's name must contain «${fragment}» — if none does, her name was ` +
        'reworded and this pairing needs re-reading rather than deleting',
    ).toHaveLength(1);
    expect(
      matching[0].type,
      `«${matching[0].name}» is typed ${matching[0].type}. That is the shift message 68 §4 ` +
        'row 3 was about: five of six vendors carried a type belonging to a different trade.',
    ).toBe(type);
  });

  it('⛔ and the seeder does not index a name and a type apart any more', () => {
    /*
     * THE STRUCTURAL HALF. The assertions above would all pass against two parallel arrays that
     * happened to be aligned today — and the defect was never a wrong value, it was two indexes
     * that could drift. So this refuses the SHAPE.
     */
    const src = readFileSync(SEEDER, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
    expect(
      src.includes('i % names.length'),
      'the seeder indexes a vendor NAME array independently again',
    ).toBe(false);
    expect(
      src.includes('i % types.length'),
      'the seeder indexes a vendor TYPE array independently again',
    ).toBe(false);
  });
});
