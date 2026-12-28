import type { CSSProperties } from 'react';

/*
 * The policy quality check's form and result — message 60 §1.
 *
 * A `.styles.ts` file rather than objects written at the call site, because `check:inline-styles`
 * holds a SCREEN_BUDGET that MAY ONLY FALL (1050 as of decision 170) and a new table would
 * otherwise push it up. Same move `/complaints` made when its five objects went to
 * `complaints.styles.ts`.
 */

/** The whole block: the form and, where a check has run, its result. */
export const checkBlockStyle: CSSProperties = {
  marginTop: '0.8rem',
  maxWidth: '44rem',
};

/** One of the four coverage dimensions, with its heading and its rows. */
export const checkGroupStyle: CSSProperties = {
  marginTop: '0.7rem',
};

export const checkGroupHeadingStyle: CSSProperties = {
  fontWeight: 600,
  fontSize: 'var(--text-sm)',
  margin: '0 0 0.25rem',
};

/**
 * 🔴 WALK FINDING C7 — the check's OUTCOME, above the line-by-line table.
 *
 * ⚠️ A NAMED CONSTANT RATHER THAN A STYLE AT THE SITE, because `check:inline-styles` counts a
 * style object written in a component and its budget may only FALL. The weight is the sibling
 * heading's; the margin separates the sentence from the first group's table.
 */
export const checkOutcomeStyle: CSSProperties = {
  fontWeight: 600,
  margin: '0 0 0.5rem',
};

/** One editable row: the item's name, its figure, and the remove control. */
export const checkRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.4rem',
  marginBottom: '0.3rem',
};

/**
 * The item's name — the STORED key, which is Arabic in the demo data and an office's own word
 * elsewhere. A fixed inline-size so the figure inputs line up into a column the eye can scan;
 * `overflowWrap` because an office may type a long term and the row must not push the block wide.
 */
export const checkRowKeyStyle: CSSProperties = {
  inlineSize: '12rem',
  flex: '0 1 12rem',
  fontSize: 'var(--text-sm)',
  overflowWrap: 'anywhere',
};

export const checkRowValueStyle: CSSProperties = {
  // An input has a width of its own; without this one the row pushes a phone's panel off the screen.
  // Wide enough to show a seven-digit sum whole: a figure that is cut reads as a smaller one.
  inlineSize: '8.5rem',
  flex: '1 1 8.5rem',
  minInlineSize: '8.5rem',
};

/** Says what the agreed coverage left unsaid, and why the check cannot run yet. */
export const checkBlockedReasonStyle: CSSProperties = {
  margin: '0.4rem 0 0',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

/** A row whose two sides disagree — the line a reader of the result is looking for. */
export const checkResultDiffCellStyle: CSSProperties = {
  color: 'var(--danger-ink)',
  fontWeight: 600,
};

/**
 * A row whose two sides agree — owner decision 174 ruling 1.
 *
 * ⛔ NOT the differing row's weight or colour. The reader of a check result is looking for the
 * disagreement, so that row stays `--danger-ink` and bold and this one is quiet: `--ink-secondary`,
 * the same token the absence marker below uses. ⛔ And no `opacity` — `check:opacity-muting` refuses
 * it, because axe measures the BLENDED colour and an opacity-muted token stops meeting contrast.
 */
export const checkResultMatchCellStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
};

/** The absence marker in a result cell: this side said nothing about this item. */
export const checkResultNoneStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
};

/**
 * 🔴 THE ISSUANCE ROW'S NAME BOX — WALK 2 ROW 34.
 *
 * The checking form's item name is a `<label>` of a fixed inline-size, because the key is DERIVED
 * and may not be typed. At ISSUANCE there is nothing to derive it from — this form is what creates
 * the schedule — so the name is an input, and it takes the same width so the figure boxes line up
 * into the same scannable column on both screens.
 *
 * ⚠️ A NAMED CONSTANT and not a style at the call site: `check:inline-styles` holds a screen budget
 * that may only FALL.
 */
export const issuanceRowNameStyle: CSSProperties = {
  inlineSize: '12rem',
  flex: '0 1 12rem',
  minInlineSize: '6rem',
};
