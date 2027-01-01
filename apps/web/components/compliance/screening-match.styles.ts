import type { CSSProperties } from 'react';
import { errorStyle } from '../auth/auth-form.styles';

/**
 * OWNER DECISION 167/6 — the screening-match clearance proposal's one style object, and since
 * message 70 §5 every other shape this screen needs.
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

/**
 * 🔴 FOUR LINES ON THIS SCREEN WERE FADED WITH `opacity`, AND EVERY ONE OF THEM CARRIED A FACT A
 * COMPLIANCE OFFICER DECIDES ON.
 *
 * Measured in message 70 §5: the enhanced-due-diligence mark on the customer (`opacity: 0.7`), the
 * «no longer on the source list» note (`0.7`), the reason a past match was confirmed or cleared
 * (`0.75`) and the screen's own intro (`0.75`). On a SANCTIONS QUEUE, those are the sentences that
 * say why a name is here and what was decided about it.
 *
 * ⛔ All four are `--ink-secondary` now. `opacity` on an ancestor is invisible to a computed-colour
 * contrast check, which is why this class is a gate of its own rather than something axe catches.
 */
export const matchQuietLineStyle: CSSProperties = {
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-secondary)',
};

/** The «see this customer's RFQs» link under the matched name — door four's way in. */
export const customerRfqsLineStyle: CSSProperties = {
  fontSize: 'var(--text-xs)',
  marginTop: 'var(--space-1)',
};

/** A decided match: its verdict, with the reason under it. */
export const decidedBlockStyle: CSSProperties = { fontSize: 'var(--text-sm)' };

/**
 * The reviewer's own controls, stacked.
 *
 * ⚠️ A `gap` and not per-child margins: the clearance-proposal block and the withdraw control each
 * appear only sometimes, and a gap applies BETWEEN children only — which per-child margins cannot
 * do when what is on screen changes.
 */
export const decisionStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
};

/** The three decision buttons, side by side. */
export const decisionRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
};

/**
 * The reason box. ⚠️ A floor rather than a width: the reason must be long enough to be a reason
 * (`MIN_REASON`), and a box too narrow to show one invites the shortest string that passes.
 */
export const reasonBoxStyle: CSSProperties = { minWidth: '18rem' };

/** Said to a reader who may read this queue and not decide on it. */
export const complianceOnlyStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
};

/**
 * «The local sanctions list is not synced» — the alert that retracts the screen's own intro.
 *
 * ⚠️ IT SPREADS `errorStyle` AND THEN BOXES IT. That is what shipped, and the box is the point:
 * this sentence says the matcher it describes is not currently running, so it has to read as a
 * standing condition rather than as a passing message.
 */
export const watchlistNotReadyStyle: CSSProperties = {
  ...errorStyle,
  padding: 'var(--space-3)',
  border: '1px solid currentColor',
  borderRadius: 'var(--radius-sm)',
};
