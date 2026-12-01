import type { CSSProperties } from 'react';

/**
 * OWNER DECISION 167/6 — the screening-match clearance proposal's one style object.
 *
 * ⛔ A `*.styles.ts` RATHER THAN AN INLINE OBJECT: `check:inline-styles` counts the second kind and
 * its budget may only fall. One declaration is still a file's worth, because the alternative is
 * raising a ratchet to let a line land.
 */

/**
 * The «who proposed this clearance, and why» line under a match whose proposal is on record.
 *
 * ⛔ A colour token, never `opacity` — `check:opacity-muting`'s rule: axe measures the BLENDED
 * result, so an opacity-muted line fails contrast while reading as merely quiet to its author.
 */
export const clearanceProposalLineStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
};
