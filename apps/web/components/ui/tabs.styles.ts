import type { CSSProperties } from 'react';

/*
 * THE TAB STRIP'S STYLES — read by `Tabs.tsx` and by nothing else.
 *
 * A `.styles.ts` rather than inline objects because `scripts/measurements/inline-styles.py` holds
 * an EXACT budget for `components/ui/`, and a primitive's styling belongs in the file the gate
 * deliberately does not count. `design-system.styles.ts`'s own header records the lesson.
 *
 * ⚠️ IT IS ITS OWN FILE RATHER THAN THREE MORE EXPORTS IN `design-system.styles.ts` — that file is
 * already 800+ lines and these three are read by one component. ⛔ And it is NOT in
 * `components/templates/`, where it started: `Tabs` lives in `components/ui/`, the templates
 * import FROM `ui`, and a primitive importing back out of the templates layer would be a cycle
 * between the two directories.
 */

/* ---------------------------------------------------------------------------------------
 * RecordPage / SettingsPage — the tab strip
 *
 * 🔴 AN UNDERLINE, NOT A ROW OF PILLS — and that is the board's shape rather than a preference.
 * `CountedTabs` renders `Button variant="primary"` for the active tab, which paints a filled
 * brand-coloured block; with seven tabs that is seven buttons competing with the ONE primary act
 * in the header card above them, and decision 182 ruling 5 says a record has one primary act.
 * An underlined tab reads as navigation, which is what it is.
 * ------------------------------------------------------------------------------------- */

export const tabStrip: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-1)',
  borderBottom: '1px solid var(--border-default)',
  overflowX: 'auto',
  minWidth: 0,
};

export function tabButton(active: boolean): CSSProperties {
  return {
    background: 'none',
    border: 0,
    // 3px is a stroke, not spacing — the declared exception in `design-system.styles.ts`.
    borderBottom: `3px solid ${active ? 'var(--brand-600)' : 'transparent'}`,
    padding: 'var(--space-3) var(--space-3)',
    font: 'inherit',
    fontSize: 'var(--text-base)',
    color: active ? 'var(--ink-brand)' : 'var(--ink-secondary)',
    fontWeight: (active
      ? 'var(--weight-bold)'
      : 'var(--weight-regular)') as CSSProperties['fontWeight'],
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    // The design system's touch floor. Every control in these templates clears it.
    minHeight: '2.75rem',
    transition:
      'color var(--transition-open), border-color var(--transition-open)',
  };
}

export const tabCount: CSSProperties = {
  display: 'inline-block',
  minInlineSize: '1.375rem',
  padding: '0 var(--space-1)',
  marginInlineStart: 'var(--space-1)',
  borderRadius: 'var(--radius-full)',
  background: 'var(--surface-sunken)',
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-xs)',
  fontVariantNumeric: 'tabular-nums',
};

/* ---------------------------------------------------------------------------------------
 * A strip in groups — the customer's file, whose nineteen tabs ran off one scrolling line.
 *
 * Wide: every group beside the next, its name over its tabs, wrapping; nothing scrolls. On a phone
 * `globals.css` shows the row of groups and the tabs of one group, so any tab is two presses away.
 * ------------------------------------------------------------------------------------- */
export const tabGroups: CSSProperties = {
  borderBottom: '1px solid var(--border-default)',
  minWidth: 0,
};

export const tabGroup: CSSProperties = { minWidth: 0 };

export const tabGroupTabs: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  columnGap: 'var(--space-1)',
};

export const tabGroupName: CSSProperties = {
  display: 'block',
  paddingInline: 'var(--space-3)',
  fontSize: 'var(--text-xs)',
  fontWeight: 700,
  color: 'var(--ink-secondary)',
};

export function tabGroupButton(shown: boolean): CSSProperties {
  return {
    border: `1px solid ${shown ? 'var(--brand-600)' : 'var(--border-default)'}`,
    borderRadius: 'var(--radius-full)',
    background: shown ? 'var(--surface-sunken)' : 'var(--surface-card)',
    color: shown ? 'var(--ink-brand)' : 'var(--ink-secondary)',
    padding: 'var(--space-2) var(--space-3)',
    font: 'inherit',
    fontSize: 'var(--text-sm)',
    minHeight: '2.75rem',
    cursor: 'pointer',
  };
}
