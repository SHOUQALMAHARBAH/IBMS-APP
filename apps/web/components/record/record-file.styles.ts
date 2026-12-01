import type { CSSProperties } from 'react';

/*
 * The record-file frame's styles — owner decision 182 ruling 4.
 *
 * In a `*.styles.ts` because `inline-styles.py` ratchets `style={{ … }}` in a `.tsx` and
 * deliberately does not read this shape; the same reason `design-system.styles.ts` exists.
 * ⛔ Not one literal colour, size, radius or shadow.
 */

/** «الموظف المسؤول: رامي ناصر» — a line under the record's heading. */
export const recordOwnerStyle: CSSProperties = {
  margin: 0,
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  alignItems: 'baseline',
  fontSize: 'var(--text-base)',
  color: 'var(--ink-primary)',
};

export const recordOwnerLabelStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

export const recordJourneyStyle: CSSProperties = {
  marginBlock: 'var(--space-4)',
  // The bar can be wider than a phone; it scrolls inside its own box rather than the page.
  overflowX: 'auto',
};

export const recordTabStripStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  marginBlockEnd: 'var(--space-4)',
};

export const recordTabStyle: CSSProperties = {
  // The count sits after the heading; `gap` is Button's own.
  fontVariantNumeric: 'tabular-nums',
};

export const recordTabActiveStyle: CSSProperties = {
  ...recordTabStyle,
  fontWeight: 'var(--weight-semibold)' as CSSProperties['fontWeight'],
};

/**
 * The count on a tab.
 *
 * ⚠️ NOT `--ink-muted`. A count is the FACT the tab exists to carry, and muting it is the
 * opacity-as-information defect in another shape — `check:opacity-muting`'s own subject. It takes
 * `inherit`, so it reads at whatever contrast its button variant already passes at.
 */
export const recordTabCountStyle: CSSProperties = {
  fontVariantNumeric: 'tabular-nums',
  color: 'inherit',
};

/**
 * An opportunity's status line, under its heading.
 *
 * ⚠️ IT REPLACED `style={{ opacity: 0.8 }}`, which is the defect `check:opacity-muting` ratchets:
 * multiplying `--ink-primary` by 0.8 produces a colour this product never declared and axe
 * measures the blend, not the token. The status is one of the «two most important facts» owner
 * decision 182 ruling 4 asks a record's head to carry, so muting it is also wrong on its own
 * terms — `--ink-secondary` is the token for a secondary line and it passes contrast.
 */
export const oppStatusLineStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-base)',
  color: 'var(--ink-secondary)',
};
