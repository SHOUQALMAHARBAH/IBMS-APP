import type { CSSProperties } from 'react';

/*
 * 🔴 §2 DARK THEME — «و نفس الشي طلبات عروض الأسعار شكلها مثل برامج التأمين» — the SAME defect, on the three
 * screens that share this style: `/opportunities`, `/opportunities/[id]` and `/rfqs`.
 *
 * MEASURED, AND HER SENTENCE IS A DESCRIPTION OF THE CAUSE: this style is on a `<button>` and it
 * declared NEITHER `background` NOR `color`. A button with no background gets the USER AGENT'S
 * OWN grey — which the dark theme does not touch — while the text inherits the page's near-white
 * ink. ⟶ A grey box with white text, exactly what she read back.
 *
 * ⚠️ AND IT IS NOT A DARK-THEME BUG AT ALL, which is why the theme blocks were the wrong place to
 * look: the grey is the browser's default, so no token redefinition can reach it. The fix is for
 * the element to STATE its ground, which is what `Card` does and what `Tile` was given earlier
 * today for the same reason.
 *
 * ⚠️ `font: inherit` and `textAlign: start` with it: a button also carries the UA's own font and
 * centre alignment, so a card-sized one renders as a different card from the `Card` beside it
 * unless it says otherwise — «كل وحدة تصميم» arriving from inside the element.
 *
 * ⛔ A SWEEP AND NOT A SCREEN. `scripts/measurements/ua-default-surfaces.py` finds every style
 * object that makes a pressable surface and leaves the UA's ground showing; her own walk grouped
 * the two that matter — «و نفس الشي طلبات عروض الأسعار شكلها مثل برامج التأمين» — and the
 * measurement agrees with her, because they carry the identical defect.
 */
export const rfqCardStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'start',
  padding: '1rem',
  border: '1px solid var(--border-default)',
  borderRadius: '0.5rem',
  cursor: 'pointer',
  marginBottom: '0.75rem',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  font: 'inherit',
};

export const rfqPanelStyle: CSSProperties = {
  marginTop: '1rem',
  padding: '1rem',
  border: '1px solid var(--border-default)',
  borderRadius: '0.5rem',
  background: 'var(--surface-sunken)',
};

export const rfqTableStyle: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  marginTop: '1rem',
};

/** The parts of a request, one under the other. A track of `minmax(0, 1fr)` holds a wide table in the window. */
export const rfqSectionsStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 'var(--space-5)',
};

/** The shared table's own box: it scrolls inside a phone's window instead of widening the page. */
export const rfqTableBoxStyle: CSSProperties = { marginTop: '1rem' };

export const rfqCellStyle: CSSProperties = {
  textAlign: 'start',
  padding: '0.5rem 0.6rem',
  borderBottom: '1px solid var(--border-subtle)',
  verticalAlign: 'top',
};

export const rfqBadgeStyle: CSSProperties = {
  display: 'inline-block',
  padding: '0.1rem 0.5rem',
  borderRadius: '0.75rem',
  fontSize: '0.8rem',
  border: '1px solid var(--border-strong)',
};

export const rfqActionsStyle: CSSProperties = {
  display: 'flex',
  gap: '0.75rem',
  flexWrap: 'wrap',
  marginTop: '1.5rem',
  alignItems: 'flex-start',
};

export const insurerPickerStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.4rem',
  marginTop: '0.5rem',
  maxHeight: '16rem',
  overflowY: 'auto',
  border: '1px solid var(--border-default)',
  borderRadius: '0.5rem',
  padding: '0.75rem',
};

export const rfqFieldStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.25rem',
  marginBottom: '0.75rem',
  maxWidth: '32rem',
};

export const commBodyStyle: CSSProperties = {
  whiteSpace: 'pre-wrap',
  margin: '0.25rem 0 0',
};

/* ───────────────────────────────────────────────────────────────────────────────────────────
 * ART. 15/d's WINDOW — OWNER DECISIONS 126, 129, 130 and 133.
 *
 * Here rather than in the component because `check:screen-pass` counts inline style sites and
 * refused the first version at 1089 against a budget of 1083, with its own message: compose from
 * `components/ui/` or move the declaration into a `*.styles.ts`. It was right — these are six
 * reusable surfaces, not one-offs.
 * ─────────────────────────────────────────────────────────────────────────────────────────── */

export const a15dSectionStyle: CSSProperties = {
  marginTop: '1.5rem',
  padding: 'var(--space-3)',
  border: '1px solid var(--warning-border)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--warning-bg)',
};

export const a15dQuestionStyle: CSSProperties = {
  margin: 0,
  fontWeight: 600,
};

export const a15dOptionStyle: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  alignItems: 'flex-start',
  marginTop: '0.6rem',
  lineHeight: 1.6,
};

export const a15dWindowStyle: CSSProperties = {
  marginTop: '1rem',
  padding: 'var(--space-3)',
  border: '1px solid var(--danger-border)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--danger-bg)',
};

export const a15dWindowTitleStyle: CSSProperties = {
  margin: 0,
  fontWeight: 700,
  color: 'var(--danger-ink)',
};

export const a15dProseStyle: CSSProperties = {
  margin: '0.6rem 0 0',
  lineHeight: 1.7,
};

export const a15dFieldStyle: CSSProperties = {
  display: 'block',
  marginTop: '0.75rem',
};

/** The bold label above an art. 15/d field. */
export const a15dFieldLabelStyle: CSSProperties = {
  display: 'block',
  fontWeight: 600,
};

/** The expected-annual-premium input. Narrow: it holds a figure, not a sentence. */
export const a15dPremiumInputStyle: CSSProperties = {
  marginTop: '0.35rem',
  minWidth: '12rem',
};

/** The evidence radio list. */
export const a15dEvidenceListStyle: CSSProperties = {
  marginTop: '0.35rem',
};

/**
 * OWNER DECISION 143's «إرفاق المراسلة», beneath the candidate list it acts on.
 *
 * `display: block` + `marginTop` rather than inline beside the mark: the attach is WRITE-ONCE —
 * the database permits exactly one transition and no permission takes it back — so the control
 * sits apart from the list as a deliberate step rather than reading as one more row in it.
 */
export const a15dAttachButtonStyle: CSSProperties = {
  display: 'block',
  marginTop: '0.75rem',
  padding: '0.3rem 0.8rem',
  border: '1px solid var(--border-subtle)',
  borderRadius: 'var(--radius-sm)',
  background: 'var(--surface-card)',
  color: 'var(--ink-primary)',
  fontSize: '0.85rem',
  lineHeight: 1.6,
  cursor: 'pointer',
};

/** The written-reason box. Full width: it holds prose, and the floor is ten characters. */
export const a15dReasonInputStyle: CSSProperties = {
  marginTop: '0.35rem',
  width: '100%',
};

/**
 * 🔴 OWNER DECISION 150 RULING 1 — the search row shared by the three book-wide lists.
 *
 * NAMED rather than inline, and that is not a style preference: `check:inline-styles`'s budget
 * may only FALL, so three new screens writing `policies/page.tsx`'s form styles by hand would
 * have pushed it up by six sites. Declaring it once moves the count the other way and means the
 * three lists cannot drift into three different search rows.
 */
export const listSearchFormStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-3)',
  alignItems: 'flex-end',
  margin: 'var(--space-4) 0',
};

/** One labelled field inside it. */
export const listSearchFieldStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
};

/**
 * 🔴 OWNER DECISION 150 RULING 1 — the three book-wide lists' shared surfaces.
 *
 * ⛔ NAMED, NOT INLINE, and the gate is what insisted: `check:inline-styles`'s budget may only
 * FALL, and three screens writing the same four declarations by hand put it UP by seven. These
 * are the four, declared once — which also means the three lists cannot drift into three
 * slightly different cards.
 */
export const listRowsStyle: CSSProperties = { marginTop: '1rem' };

/** The empty-state line under a list that has no rows. */
export const listEmptyNoteStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  marginTop: '1rem',
};

/** A submit control in the search row. */
export const listSearchButtonStyle: CSSProperties = { cursor: 'pointer' };

/** A card's top line: a heading on one side, a badge on the other, wrapping on a narrow screen. */
export const listCardHeaderRowStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 'var(--space-4)',
  flexWrap: 'wrap',
};

/**
 * A PANE'S OWN INTRO LINE — the sentence under a tab that says what the pane holds.
 *
 * ⚠️ IT WAS `opacity: 0.7`, which `check:opacity-muting` ratchets. `--ink-secondary` is the
 * declared token for a secondary line and it passes contrast in both themes; 0.7 of
 * `--ink-primary` is a colour this product never declared.
 */
export const paneIntroStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  margin: '0.25rem 0 0',
};

/**
 * MESSAGE 74 ROW 7h — the decline reason read back under the status badge.
 *
 * ⚠️ ONE SHARED DECLARATION, not two inline copies. The reason and the note render under the
 * same badge and must look like one block; two private objects is the `Stat` class this product
 * closed over six screens in one message.
 */
export const rfqDeclineReadbackStyle: CSSProperties = {
  marginBlockStart: 'var(--space-1)',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

/** MESSAGE 74 ROW 7h — the reason block inside the decline panel. ⚠️ Here rather than inline on
 *  the page: `check:inline-styles` read 713 against a SCREEN budget of 712, and that ratchet may
 *  only FALL. */
export const rfqDeclineFieldStyle: CSSProperties = {
  marginBlockEnd: 'var(--space-4)',
};

/** A two-digit number of days: the product's own box, no wider than what is typed in it. */
export const thresholdStyle: CSSProperties = {
  width: '6rem',
  marginTop: 'var(--space-1)',
};
