import type { CSSProperties } from 'react';

/**
 * The insurer screens' own styles, in one place.
 *
 * Every value here is a design token, never a literal colour: the palette has TWO chokepoints in
 * this app, and a hard-coded hex in a screen file is how a theme change silently stops applying to
 * one page. The dark theme is a token swap, so a literal would survive it and read wrong.
 */

export const listGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(18rem, 1fr))',
  gap: '1rem',
  marginTop: '1rem',
};

/** A field group on the detail page. Used for BOTH the company block and the relationship block —
 *  the difference between them is stated in words and by heading, not by styling them
 *  differently, because a visual cue is not a boundary. */
export const detailGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(15rem, 1fr))',
  gap: '1rem',
  marginTop: '0.75rem',
};

export const fieldLabelStyle: CSSProperties = {
  fontSize: '0.75rem',
  color: 'var(--ink-secondary)',
  textTransform: 'uppercase',
  letterSpacing: '0.02em',
};

export const fieldValueStyle: CSSProperties = {
  fontSize: '1rem',
  marginTop: '0.2rem',
};

/**
 * The impact panel shown before a deactivation is confirmed.
 *
 * Deliberately not styled as a warning banner. Deactivating is a legitimate act that the system
 * ALLOWS AND RECORDS — it never refuses because an obligation exists, since refusing would not
 * settle one. Dressing the counts as an error would tell an administrator they are doing something
 * wrong when they are doing something consequential, which are different things.
 */
export const impactPanelStyle: CSSProperties = {
  border: '1px solid var(--border-default)',
  borderRadius: '0.5rem',
  padding: '0.75rem 1rem',
  marginTop: '0.75rem',
  /* was `--surface-raised`, which is defined nowhere — see the surfaces note in globals.css */
  background: 'var(--surface-sunken)',
};

export const impactRowStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: '1rem',
  padding: '0.2rem 0',
};

/** The number in an impact row. `tabular-nums` so five stacked counts line up and can be compared
 *  down the column rather than read one at a time. */
export const impactCountStyle: CSSProperties = {
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 600,
};

/** The count that should give an administrator pause — policies where the INSURER still owes an
 *  action. Emphasised because it is the one the API reports separately for exactly that reason. */
export const impactCountAttentionStyle: CSSProperties = {
  ...impactCountStyle,
  /*
   * `--warning-ink`, the token that already means this. `--status-warning-ink` is defined NOWHERE
   * — `check:css-properties` has reported it as fallback-only since that gate was written — so
   * this count rendered in `--ink-primary`, IDENTICAL to the ordinary counts stacked beside it.
   * The style's own comment says it is "emphasised because it is the one the API reports
   * separately for exactly that reason", and it was not emphasised at all. The `--surface-raised`
   * class: a property anticipated, never defined, and the fallback quietly doing the opposite of
   * what the name promised.
   */
  color: 'var(--warning-ink)',
};

export const lineChipStyle: CSSProperties = {
  display: 'inline-block',
  // LONGHAND, DELIBERATELY, and never the `border` shorthand: the variant below
  // overrides `borderStyle`, and React refuses to update a longhand on a rerender when the
  // shorthand is also set — *"can lead to styling bugs"*, which is its own warning
  // and not a style preference. Measured across the web tree: FOUR pairs had this
  // shape, and `style-shorthand-conflict.test.ts` refuses a fifth.
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'var(--border-subtle)',
  borderRadius: '999px',
  padding: '0.1rem 0.6rem',
  marginInlineEnd: '0.3rem',
  marginBottom: '0.3rem',
  fontSize: '0.8rem',
};

/** An office's OWN added line, marked so it reads as local vocabulary rather than a platform
 *  line. The distinction is real: only a catalogue line has a code, and only a catalogue line can
 *  be referenced by anything outside this office. */
export const lineChipOfficeStyle: CSSProperties = {
  ...lineChipStyle,
  borderStyle: 'dashed',
};

/**
 * The correction panel's section intro, and its action row.
 *
 * Declared here rather than inline for the reason `check:inline-styles` exists: that ratchet MAY
 * ONLY FALL, and `InsurerEditPanel` landed three sites over it (1086 against 1083). Raising the
 * budget to make a screen land is exactly what the gate refuses, so the declarations moved instead
 * — which is also where the rest of this screen's styling already lives.
 */
export const editIntroStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
};

/** Save beside Cancel. `gap` rather than a margin on one of them, so the order can mirror under
 *  `dir="rtl"` without either button carrying a side-specific rule. */
export const editActionsStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
};

/*
 * MESSAGE 74 ROW 5 — the directory panel's labelled value list.
 *
 * ⚠️ A TWO-COLUMN `<dl>` GRID, declared here rather than inline: `check:inline-styles` may only
 * fall, and a definition list is the right element for «every value labelled» — the label and its
 * value are associated for a screen reader by the markup rather than by their position.
 */
export const directoryPanelGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(7rem, auto) 1fr',
  gap: 'var(--space-2) var(--space-4)',
  margin: 0,
  alignItems: 'baseline',
};

export const directoryPanelLabelStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
};

export const directoryPanelValueStyle: CSSProperties = {
  margin: 0,
  overflowWrap: 'anywhere',
};

/** MESSAGE 74 ROW 7i — the label above a picker on the edit panel. ⚠️ A shared declaration
 *  rather than two inline copies, and here rather than inline because `check:inline-styles` is a
 *  ratchet that may only FALL. */
export const insurerFieldLabelStyle: CSSProperties = {
  display: 'block',
  marginBlockStart: 'var(--space-3)',
  marginBlockEnd: 'var(--space-1)',
};

/* ─────────────────────── MESSAGE 75 ROW 2 — the form-templates pane ───────────────────────
 * OWNER DECISION 204 RULING 2. Declared here rather than inline for the reason the note above
 * gives: `check:inline-styles` is a ratchet that may only FALL, so a new screen that declared
 * its styles inline would raise it and have to be undone.
 */

/** One mapped version, as a row a reader can open. */
export const formRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
};

/** The line's name, which is what a reader is looking for in this list. */
export const formLineNameStyle: CSSProperties = {
  fontSize: 'var(--text-lg)',
  fontWeight: 600,
};

/** «نسخة ٣» — the version, quiet beside the line it belongs to. */
export const formVersionStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
};

/** The field list inside an opened version. */
export const formFieldsGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns:
    'minmax(10rem, 1.4fr) minmax(6rem, 0.6fr) minmax(5rem, 0.5fr)',
  gap: 'var(--space-2) var(--space-3)',
  marginBlockStart: 'var(--space-3)',
};

/** A heading cell of that grid. */
export const formFieldsHeadStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
  fontWeight: 600,
};

/** One row of the builder in the side panel. */
export const formBuilderRowStyle: CSSProperties = {
  display: 'grid',
  // As many as the panel holds: five in one line pushed the two buttons past its edge.
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))',
  gap: 'var(--space-2)',
  alignItems: 'end',
  marginBlockEnd: 'var(--space-3)',
};

/** The two «إلى أعلى / إلى أسفل» buttons of a builder row, side by side. */
export const formBuilderMoveStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-1)',
};

/** The Word-file block at the top of the form panel: set apart from the fields it fills. */
export const formWordBlockStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  justifyItems: 'start',
  paddingBlockEnd: 'var(--space-3)',
  marginBlockEnd: 'var(--space-3)',
  borderBlockEnd: '1px solid var(--border-subtle)',
};

/** The suspension mark and its buttons on the agreement tab, on one line. */
export const agreementSuspensionRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'var(--space-2)',
};

/* ── Module 5 — the agreement tab ─────────────────────────────────────────────────────────── */

/** The tab's sections, one under the other with room between them. */
export const agreementStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-5)',
};

/** The registered company it is linked to: a section of its own below the facts of the record. */
export const companyLinkSectionStyle: CSSProperties = {
  ...agreementStackStyle,
  marginTop: 'var(--space-5)',
};

/** A section's own heading on the agreement tab. */
export const agreementHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-lg)',
};

/** The heading with its act beside it, at the top edge (decision 195 ruling 2). */
export const agreementHeadRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
};

/** The record-change form: one column, the same rhythm as the edit panel. */
export const agreementFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
};

/** One earlier version in the change history. */
export const agreementHistoryRowStyle: CSSProperties = {
  borderTop: '1px solid var(--border-subtle)',
  padding: 'var(--space-3) 0',
  display: 'grid',
  gap: 'var(--space-2)',
};

/** A tick box with its word beside it — the shape `/settings/working-calendar` settled. */
export const insurerCheckboxRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  padding: 'var(--space-1) 0',
};
