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
 * A counted tab that LEAVES this screen -- owner decision 197 ruling 1.
 *
 * Six of the customer file's seven tabs address another route, so they are `<a>` elements rather
 * than buttons (decision 182 ruling 6). ⚠️ THE SHAPE IS `Button variant="secondary"`'s ON
 * PURPOSE: the strip must read as one row of tabs, and a link that looked different would tell a
 * reader the two kinds of tab are two kinds of thing -- which is exactly the private-`Stat` class
 * this product spent a message closing.
 *
 * ⛔ The COLOURS are tokens and not literals, so the strip follows the theme like everything
 * else; `check:literal-colours` would refuse a hex here and would be right to.
 *
 * ⚠️ `.ws-lift` IS NOT ON IT. That class animates `transform` and `box-shadow` for a pressable
 * SURFACE -- a card, a tile, a row. A tab is a 3px rule on one edge, and lifting one out of a row
 * of its siblings would break the line they share.
 */
export const recordTabLinkStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-2) var(--space-3)',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--border-subtle)',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  textDecoration: 'none',
  fontSize: 'var(--text-sm)',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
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
