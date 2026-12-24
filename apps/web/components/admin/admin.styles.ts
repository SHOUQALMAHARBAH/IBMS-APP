import type { CSSProperties } from 'react';

/**
 * Styles for the office-administration screens' permission matrix.
 *
 * Tokens only — the matrix is 186 rows of dense text in two scripts, and a hard-coded colour here
 * would be the one place the dark theme fails while every other screen holds.
 */

/** The permanent "N of 186" line above the matrix: the answer to "what can this role do?" without
 *  expanding anything. */
export const matrixSummaryStyle: CSSProperties = {
  margin: '0.25rem 0 0.75rem',
  fontSize: '0.9rem',
  fontWeight: 600,
  color: 'var(--ink-secondary)',
};

export const matrixSearchStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  maxWidth: '22rem',
  margin: '0.25rem 0 1rem',
  padding: '0.4rem 0.55rem',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  border: '1px solid var(--border-default)',
  borderRadius: '0.35rem',
};

/** One collapsible module. `details`/`summary` rather than a custom disclosure: it is keyboard- and
 *  screen-reader-operable without any of our own state, and the accessibility gate covers it. */
export const matrixModuleStyle: CSSProperties = {
  margin: '0 0 0.5rem',
  padding: '0.5rem 0.65rem',
  background: 'var(--surface-sunken)',
  border: '1px solid var(--border-subtle)',
  borderRadius: '0.4rem',
};

/** The count beside a module name — how many of its permissions this role holds. */
export const matrixCountStyle: CSSProperties = {
  marginInlineStart: '0.5rem',
  padding: '0.05rem 0.4rem',
  background: 'var(--surface-card)',
  border: '1px solid var(--border-default)',
  borderRadius: '999px',
  fontSize: '0.8rem',
  fontVariantNumeric: 'tabular-nums',
  color: 'var(--ink-secondary)',
};

export const matrixRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  gap: '0.4rem 0.6rem',
  padding: '0.3rem 0',
  borderTop: '1px solid var(--border-subtle)',
  fontSize: '0.875rem',
};

/**
 * 🔴 THE FINAL WALK, §ب-١ — A RATIFIED ARABIC NAME IS NOT AN IDENTIFIER.
 *
 * «أسماء الصلاحيات بخطّ الرموز: الحروف العربية متفرّقة («يُقرّ بـأن تـرخـيـص»)». The matrix
 * rendered every permission name inside `<code>`, which was correct while the name WAS the code
 * (decision 127 replaced it) — and a monospace family picked for Latin identifiers has no Arabic
 * face, so the browser falls back per glyph and the letters lose their joins. The audience reads
 * disjoined Arabic on the one screen the presenter grants a permission on.
 *
 * ⛔ THE CODE KEEPS ITS `<code>` IN ENGLISH, because in English `permissionDisplayName` still
 * renders the CODE — the empty cell decision 127 left — and a code IS an identifier. So the
 * element follows what is actually in it rather than which column it sits in.
 *
 * `font-weight: 500` and nothing else: the row needs the name to read as the heading of its own
 * description, which is what the monospace was doing by accident.
 */
export const matrixNameStyle: CSSProperties = {
  fontWeight: 500,
};

/** The five states on a CRUD-shaped family, kept on one line so the row reads as one decision. */
export const matrixVerbStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.15rem 0.85rem',
  marginInlineStart: 'auto',
};

/** The generated machine name, shown read-only beside the English name it comes from. Monospace and
 *  LTR because it is an identifier, on a page that is otherwise right-to-left. */
export const generatedNameStyle: CSSProperties = {
  display: 'block',
  margin: '0.2rem 0',
  padding: '0.35rem 0.5rem',
  background: 'var(--surface-sunken)',
  border: '1px dashed var(--border-strong)',
  borderRadius: '0.3rem',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '0.9rem',
  direction: 'ltr',
  textAlign: 'start',
  color: 'var(--ink-primary)',
};

/** The matrix inside the creation form — set apart so the form reads as "identity, then powers". */
export const createMatrixStyle: CSSProperties = {
  margin: '1rem 0',
  padding: '0.75rem',
  border: '1px solid var(--border-default)',
  borderRadius: '0.45rem',
};

/** The one-line explanation beneath a permission's name. Muted and on its own line: the owner's
 *  finding is that a code is not an explanation, and an em-dash continuation reads as part of the
 *  identifier rather than as prose about it. */
export const matrixDescriptionStyle: CSSProperties = {
  display: 'block',
  marginTop: '0.1rem',
  fontSize: '0.8rem',
  lineHeight: 1.5,
  color: 'var(--ink-secondary)',
};

/**
 * 🔴 OWNER DECISION 131's «جديدة» BADGE — «معلم عليها بالاخضر ع انها جديدة».
 *
 * GREEN is hers and it is the only colour she named for it. The `--success-*` trio is the
 * product's declared green and already carries a dark-theme definition, so the badge reads in
 * both themes without a new token — `check:screen-pass` counts undeclared colours and a literal
 * here would be one.
 *
 * ⚠️ COLOUR IS NOT THE ONLY SIGNAL. The badge carries the WORD «جديدة» as its text and as its
 * accessible name, so a reader who cannot distinguish the green is told the same thing. A badge
 * that was only a colour would be a mark half the readers cannot see.
 */
export const matrixNewBadgeStyle: CSSProperties = {
  display: 'inline-block',
  marginInlineStart: '0.4rem',
  padding: '0.05rem 0.35rem',
  borderRadius: 'var(--radius-sm)',
  background: 'var(--success-bg)',
  color: 'var(--success-ink)',
  border: '1px solid var(--success-border)',
  fontSize: '0.7rem',
  lineHeight: 1.6,
  verticalAlign: 'middle',
};

/**
 * OWNER DECISION 134 — the control that clears the «جديدة» mark without granting the code.
 *
 * It sits beside the badge, not under the row: the two are one statement — «this is new» and
 * «I have looked at it» — and separating them would make the button read as an action on the
 * permission itself rather than on the mark. Deliberately quiet (a text button, no fill): the
 * loud thing on this line is the green badge, and a second loud control beside it would compete
 * with the decision the administrator is actually here to make, which is the checkbox.
 */
export const matrixDismissNewStyle: CSSProperties = {
  display: 'inline-block',
  marginInlineStart: '0.3rem',
  padding: '0.05rem 0.35rem',
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-sm)',
  background: 'transparent',
  color: 'var(--ink-muted)',
  fontSize: '0.7rem',
  lineHeight: 1.6,
  verticalAlign: 'middle',
  cursor: 'pointer',
};

/** The section-level select-all, in the module's summary line. */
export const matrixSectionAllStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  marginInlineStart: '0.75rem',
  fontSize: '0.8rem',
  fontWeight: 400,
  color: 'var(--ink-secondary)',
  cursor: 'pointer',
};

/** Departments and branches side by side: two short lists, not a page each. */
export const orgUnitGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(19rem, 1fr))',
  gap: '1.25rem',
  marginTop: '1.25rem',
};

export const orgUnitColumnStyle: CSSProperties = {
  padding: '0.9rem 1rem',
  background: 'var(--surface-card)',
  border: '1px solid var(--border-subtle)',
  borderRadius: '0.5rem',
};

/*
 * The two rename inputs — the Latin name and the Arabic one — STACKED, in one cell of
 * the row, which is a `<Tr>` since message 72 item 14.
 *
 * A COLUMN deliberately, and measured rather than assumed. `inputStyle` is `width: 100%`, so two of
 * them in a flex ROW each demand the full cell and wrap anyway — the stacking would have happened
 * by accident, with a comment claiming otherwise. And side by side is the wrong answer here even
 * where it fits: `orgUnitGridStyle` is `minmax(19rem, 1fr)`, so each field would get roughly 7rem
 * minus padding, which is not enough of an Arabic department name to proof-read.
 *
 * `minWidth: 0` lets the pair shrink instead of pushing the Rename/Save/Retire buttons off the row.
 * A named constant because `check:screen-pass` ratchets inline styles downward only.
 */
export const orgUnitRenameFieldsStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
  flex: '1 1 14rem',
  minWidth: 0,
};

/*
 * OWNER DECISIONS 167/2 AND 179/3 — the DPO combined-duty declaration's five style objects.
 *
 * ⛔ DECLARED HERE RATHER THAN INLINE, because `check:inline-styles` counts an inline object and
 * its budget may only FALL. These five took it 1043 → 1048 and the gate refused, rightly: the one
 * place a new style object may be born is a `*.styles.ts`, which that gate deliberately does not
 * count.
 *
 * ⛔ AND NO `opacity` IN ANY OF THEM — `check:opacity-muting`'s rule, because axe measures the
 * BLENDED colour and a muted warning fails contrast while reading as muted to its author.
 */

/** The reason already on record, under the settled arrangement. */
export const dpoReasonOnRecordStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  fontSize: '0.9rem',
  margin: '0.3rem 0',
  maxWidth: '44rem',
};

/**
 * The yellow warning the owner asked for in 167/2 — «يحذّر ولا يمنع».
 *
 * ⛔ NOT COLOUR ALONE (decision 176 ruling 2): the `borderInlineStart` bar is a SHAPE, so a reader
 * who cannot see the yellow loses nothing. ⛔ And `Inline`, never `Left` — the screen is RTL.
 */
export const dpoCombinedWarningStyle: CSSProperties = {
  padding: '0.7rem 0.9rem',
  background: 'var(--warning-bg)',
  color: 'var(--warning-ink)',
  border: '1px solid var(--warning-border)',
  borderInlineStart: '4px solid var(--warning-ink)',
  borderRadius: '0.4rem',
  maxWidth: '44rem',
  margin: '1rem 0 0',
};

/** The reason field's wrapper. */
export const dpoReasonFieldStyle: CSSProperties = { margin: '0.8rem 0' };

/** The reason textarea. */
export const dpoReasonInputStyle: CSSProperties = { width: '100%' };

/** The «at least N characters» hint under it. */
export const dpoReasonHintStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  fontSize: '0.8rem',
  margin: '0.25rem 0',
};

/* ────────────────────────────────────────────────────────────────────────────────────────────
 * THE USER ROW'S MANAGEMENT PANEL — owner decision 199 ruling 2, item 8.
 *
 * ⚠️ DECLARED HERE RATHER THAN AT THE CALL SITES, and `check:inline-styles` is why: moving the
 * row's acts into its own panel added three style sites and took the SCREEN figure 750 -> 752.
 * That ratchet may only fall, and it is right to refuse -- a layout decision written inline is a
 * decision nobody can find again. ⛔ The budget was not raised to absorb it.
 * ──────────────────────────────────────────────────────────────────────────────────────────── */

/** The panel's body: one column, the design system's own gap between its parts. */
export const managePanelBodyStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4)',
};

/** The account's e-mail, under the name the panel is headed with. */
export const managePanelSubtitleStyle: CSSProperties = {
  margin: 0,
  color: 'var(--ink-secondary)',
};

/**
 * The panel's acts, side by side.
 *
 * ⚠️ `flexWrap` is load-bearing rather than defensive: the pair is «منح» and either «تعطيل» or
 * «تفعيل», and it has to survive a narrower panel without either control being clipped -- which
 * is the defect this whole item is about, one layer down.
 */
export const managePanelActionsStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
};

/**
 * 🔴 THE SECOND-FACTOR RESET BLOCK — WALK FINDING S7.
 *
 * ⚠️ SEPARATED BY A RULE AND NOT MERELY BY SPACE. It is the one act in this panel that repeating
 * does not undo: a granted role is revoked, a disabled account is enabled, and a deleted credential
 * is gone until the person pairs a new one. ⟶ A reader who meant to press «تعطيل» must see that
 * they have crossed into something else.
 *
 * ⛔ AND IT IS NOT RED. The block is not a warning about a dangerous act — it IS the repair
 * somebody asked for, and dressing a help desk's only tool in alarm colours is how it stops being
 * used. The separation says «different kind of thing»; the border tone says nothing more.
 */
export const managePanelResetStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  paddingBlockStart: 'var(--space-4)',
  /*
   * ⚠️ `--border-subtle` AND NOT `--line`, WHICH I INVENTED AND CI CAUGHT. `check:css-properties`
   * failed by name — «Every custom property a screen references is defined in the stylesheet» —
   * and `--line` is defined nowhere: this product's three are `--border-subtle`, `--border-default`
   * and `--border-strong`. ⛔ And that gate is NOT inside `check:screen-pass`, so a local sweep of
   * the bundle says nothing about it.
   */
  borderBlockStart: '1px solid var(--border-subtle)',
};

/**
 * ONE HELD ROLE IN THE ROLES COLUMN — its name, and the control that takes it away.
 *
 * 🔴 §0d OF MESSAGE 73: *«the «إلغاء» button touching the role name on `/settings/users`»*. It was
 * `style={{ display: 'block', fontSize: '0.85rem' }}`, so the `ConfirmButton` sat as the next
 * inline box after the text with NOTHING between them — the name and the control that revokes it,
 * touching, on the screen where getting that wrong costs somebody their access.
 *
 * ⚠️ A `gap` AND NOT A MARGIN ON THE BUTTON. A gap applies BETWEEN children only, so a row whose
 * reader may NOT revoke (the button is conditional on `isAdmin`) does not carry a trailing space
 * nobody can account for — which is the same call `InvoiceCollectionControls` records for its own
 * three-of-which-two-render stack.
 *
 * ⚠️ AND `flexWrap`, because a long role name beside a control must wrap rather than push the
 * column wider: this cell sits in a table that already carries six others.
 */
export const heldRoleRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  fontSize: '0.85rem',
};

/*
 * THE ROLE-CREATE FORM, now shared by the roles pane and the users pane (owner walk 22).
 *
 * ⚠️ MOVED HERE RATHER THAN COPIED. Both were module-level constants inside `RoleAdminScreen`;
 * the form that reads them is a component now, so its styles move with it — a second copy in
 * the new file is the thing `check:inline-styles` and every duplicate-declaration finding in
 * this repository is about.
 */
export const roleCreateFormStyle: CSSProperties = {
  margin: '1rem 0',
  display: 'grid',
  gap: 'var(--space-2)',
  maxWidth: '30rem',
};

export const roleCreateLabelStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
};

/* The provisioning form's own grid — moved out of the call site in walk 37's conversion. */
export const userCreateFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
};

/*
 * THE ROLES FIELDSET IN THE PROVISIONING PANEL — read in walk 22's own capture.
 *
 * ⚠️ A browser-default `<fieldset>` square against a design-system panel: the radius, the
 * surface and the spacing are the system's tokens now. ⛔ Not a `Card`: a card is a surface for
 * a subject, and this is one field of a form that happens to hold several boxes.
 */
export const roleFieldsetStyle: CSSProperties = {
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-md)',
  padding: 'var(--space-3)',
  display: 'grid',
  gap: 'var(--space-2)',
  margin: 0,
};

export const roleLegendStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
  color: 'var(--ink-secondary)',
  padding: '0 var(--space-1)',
};

/* ⚠️ `flex`, so the box and its word sit on one baseline rather than the box riding high. */
export const roleChoiceStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  fontWeight: 400,
  fontSize: 'var(--text-sm)',
};

/* ⚠️ `justifySelf`, because the fieldset is a GRID and a button in a grid cell stretches to the
 * column. Read in walk 22's capture: a full-width «إنشاء دور» reads as another field rather than
 * an action. */
export const roleCreateOpenStyle: CSSProperties = { justifySelf: 'start' };
