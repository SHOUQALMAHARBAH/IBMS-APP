import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * A PAGING BAR NEVER PRINTS A FIGURE THAT IS NOT A NUMBER — message 72 item 19, decision 199.
 *
 * ## 🔴 WHAT WAS ON SCREEN
 *
 * `/customers` rendered **«عرض ليس رقما-ليس رقما من ٥»** — *showing not-a-number to not-a-number
 * of 5* — and it was found by OPENING A SCREENSHOT, which is the whole of decision 199. Nothing
 * else could have: the test that took the picture asserted an empty-state sentence and passed,
 * the screen rendered, every gate was green, and `NaN` has an accessible name like any other text.
 *
 * ## ⚠️ THE MECHANISM, WHICH IS WORTH MORE THAN THE SYMPTOM
 *
 * `apiGet<T>` is a CAST and not a check — this codebase records that in `information-asset-api.ts`
 * in as many words. So a response missing `page` or `pageSize` arrives as `undefined` typed as
 * `number`, and:
 *
 *   - `total <= pageSize` is `0 <= undefined`, which is **false**, so the «one page needs no
 *     control» early return did not fire;
 *   - `page * pageSize + 1` is then `NaN`;
 *   - and `formatNumber(NaN, 'AR')` renders the Arabic WORDS «ليس رقما», which is why it reads as
 *     a sentence rather than as an obvious bug.
 *
 * ⛔ So a `number` in a props type is not a guarantee that a number arrives, and the guard cannot
 * be «fix the caller»: there are thirty-odd callers and the component is the one place that knows
 * it is about to do arithmetic.
 *
 * ## ⚠️ WHY THIS IS A SOURCE-READING TEST
 *
 * `Pagination` is a client component in a workspace whose unit suite does not render React, so
 * what can be pinned here is the GUARD'S PRESENCE and its position — before the arithmetic. The
 * BEHAVIOUR is proven in the browser by `e2e/message-72-items.spec.ts`, whose fixtures now carry
 * all four fields of `Paginated<T>`. ⟶ The two together: this stops the guard being deleted, and
 * the e2e stops the fixture drifting back.
 */
const SRC = path.join(__dirname, '..', 'components', 'ui', 'Pagination.tsx');

describe('the paging bar refuses to compute a range it cannot compute', () => {
  const src = fs.readFileSync(SRC, 'utf8');

  it('⚠️ non-vacuity: the file is the real component and still does the arithmetic', () => {
    expect(
      src.length,
      'Pagination.tsx read as (almost) empty — this test would then pass against nothing',
    ).toBeGreaterThan(2000);
    expect(
      src.includes('const from = page * pageSize + 1;'),
      'the arithmetic this guard protects has moved or been renamed. Re-point the test at it ' +
        'rather than deleting it: the defect it records is that `undefined` reaches it typed as ' +
        '`number`.',
    ).toBe(true);
  });

  it('🔴 every one of page, pageSize and total is checked for being finite', () => {
    for (const field of ['page', 'pageSize', 'total']) {
      expect(
        src.includes(`!Number.isFinite(${field})`),
        `${field} is not guarded. A response missing it arrives as \`undefined\` typed as ` +
          '`number` (`apiGet<T>` is a cast, not a check), and the bar then prints «ليس رقما» at ' +
          'an Arabic reader.',
      ).toBe(true);
    }
  });

  it('🔴 and the guard sits BEFORE the arithmetic, which is the only position that works', () => {
    const guard = src.indexOf('!Number.isFinite(page)');
    const math = src.indexOf('const from = page * pageSize + 1;');
    expect(guard).toBeGreaterThan(-1);
    expect(math).toBeGreaterThan(-1);
    expect(
      guard < math,
      'the guard is below the arithmetic, so `NaN` is computed before anything checks for it. ' +
        'A check after the fact is a check of the symptom.',
    ).toBe(true);
  });

  it('⛔ and a zero page size is refused too, because it is the other way to divide by nothing', () => {
    expect(
      src.includes('pageSize <= 0'),
      'a `pageSize` of 0 is finite and still makes every range meaningless — `from` would be 1 ' +
        'on every page and `to` would be 0.',
    ).toBe(true);
  });
});
