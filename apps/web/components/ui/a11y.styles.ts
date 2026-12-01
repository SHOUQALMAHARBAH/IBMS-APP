import type { CSSProperties } from 'react';

/*
 * TEXT A SCREEN READER ANNOUNCES AND A SIGHTED READER DOES NOT SEE.
 *
 * ## 🔴 WHY THIS IS A FILE AND NOT A CLASS NAME
 *
 * The first version of `KpiTile` wrote `className="sr-only"` — the name every CSS framework
 * uses — and **this project defines no such class.** The compiler is happy with any string in a
 * `className`, so the delta chip's direction sentence («ارتفع» / «انخفض») would have rendered
 * as ORDINARY VISIBLE TEXT in the middle of the figure, in both languages, on every tile.
 *
 * ⟶ That is the same shape as the `data-*` defect `data-attributes.ts` records: a thing that
 *   type-checks, renders, and goes nowhere. A constant cannot be misspelled into silence —
 *   `tsc` refuses an import that does not resolve.
 *
 * ## AND IT IS `*.styles.ts` DELIBERATELY
 *
 * `scripts/measurements/inline-styles.py` counts `style={{ … }}` sites in `.tsx` and
 * deliberately does not read a `*.styles.ts`, because that file IS where a style declaration is
 * supposed to live. Putting this here lowers the count by one rather than raising it by one:
 * `Skeleton.tsx` had the only copy of this block and now reads it from here.
 *
 * ⛔ NOT `display: none` AND NOT `visibility: hidden` — both remove the text from the
 * accessibility tree as well as from the screen, which is the exact opposite of the point.
 * ⛔ And not `width: 0` either: several screen readers skip a zero-width box.
 */
export const VISUALLY_HIDDEN: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
};
