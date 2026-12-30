import type { CSSProperties } from 'react';

/**
 * The two legal-value screens' styles — OWNER DECISIONS 135 and 138.
 *
 * ⚠️ A `*.styles.ts` FILE AND NOT INLINE OBJECTS, which is `check:inline-styles`' own rule and the
 * reason message 65 §2's eleven new primitives took `UI_BUDGET` DOWN instead of up: that gate
 * deliberately does not read these files, because a declaration with a name is reviewable and a
 * literal inside JSX is not.
 */

/** The paragraph under a page heading. Secondary ink, bounded measure. */
export const legalValuesIntroStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  maxWidth: '44rem',
  margin: 0,
};

/**
 * The FIGURE itself, which is the first thing a reader of this table is looking for.
 *
 * Tabular numerals so a column of figures lines up by digit — the same call `countStyle` in the
 * bell and every money column in this product makes.
 */
export const legalValuesFigureStyle: CSSProperties = {
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 600,
};

/**
 * A row that was CORRECTED — a figure that never applied.
 *
 * ⛔ IT IS NOT THE ONLY SIGNAL, deliberately. The row also carries her row 4 sentence («صُحِّح في
 * {التاريخ}، صحّحه {الاسم}») and a «صُحِّح» badge, because a reader must be able to tell a row
 * that never was the law from one that stopped being it — and `check:a11y`'s own rule is that a
 * state is never carried by colour alone. This is the quiet half of a three-part mark.
 *
 * ⚠️ `--surface-sunken` AND NOT `opacity`. Message 65 §2 recorded the reversal: the design system's
 * one stated change to an existing part was `Button`'s disabled state moving off `opacity`, and
 * `check:opacity-muting` is the ratchet that keeps it off.
 */
export const legalValuesCorrectedRowStyle: CSSProperties = {
  background: 'var(--surface-sunken)',
};

/** The reminder card on the office screen — decision 173 row 10's «على مكتبك أن يقرّر هذه بنفسه». */
export const officeValuesReminderStyle: CSSProperties = {
  border: '1px solid var(--warning-border, var(--border-default))',
  background: 'var(--warning-bg, var(--surface-sunken))',
  borderRadius: 'var(--radius-lg)',
  padding: 'var(--space-3)',
  display: 'grid',
  gap: 'var(--space-2)',
};

/** One unfilled value's row inside the reminder: the name, the mark, and the way in. */
export const officeValuesReminderRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-3)',
  flexWrap: 'wrap',
};

/** The small line under the reminder — her row 12. */
export const officeValuesReminderNoteStyle: CSSProperties = {
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
  margin: 0,
};

/** One figure's declarations, one under the other, in the office screen's side panel. */
export const officeValuesHistoryStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  minWidth: 0,
};

/** The save/cancel pair at the foot of a side panel. */
export const legalValuesFooterStyle: CSSProperties = {
  display: 'flex',
  gap: 'var(--space-2)',
  justifyContent: 'flex-end',
};

/**
 * A register cell holding a whole written sentence — «السبب المكتوب» and «الإقرار».
 *
 * ⛔ IT WRAPS AND IS NEVER TRUNCATED. The legal adviser asked for «النصُّ الحرفيُّ للإقرارِ
 * والسببِ لا كلمةُ «نعم»», so a cell that cut a reason at forty characters would show an
 * inspector a sentence nobody wrote. `maxWidth` bounds the COLUMN rather than the TEXT: the row
 * grows taller instead of the sentence getting shorter.
 */
export const declaredActsReasonStyle: CSSProperties = {
  maxWidth: '22rem',
  whiteSpace: 'normal',
  wordBreak: 'break-word',
};

/**
 * 🔴 OWNER DECISION 173 ROWS 18 AND 22 — the two section headings closure A §2.4 adds.
 *
 * ⚠️ DECLARED HERE RATHER THAN WRITTEN INLINE, because `check:inline-styles` REFUSED THEM BY NAME:
 * SCREEN 1027 → 1029, and that budget may only FALL. ⛔ The budget was not raised — message 65 §2
 * records why («eleven primitives, and the count went DOWN by one»): that gate deliberately does
 * not read a `*.styles.ts`, so a declaration is the repair and an exemption is not.
 */
export const suspensionStateHeadingStyle: CSSProperties = {
  /* Separated from the standing warnings above it, tight to its own first sentence. */
  margin: '1rem 0 0.25rem',
};

export const providerAggregateHeadingStyle: CSSProperties = {
  marginBottom: '0.25rem',
};

/**
 * 🔴 OWNER DECISION 173 ROW 23 — the «فرع المكتب عند الإصدار» line.
 *
 * ⚠️ DECLARED, NOT INLINE: `check:inline-styles`' SCREEN budget may only FALL, and §2.4 already
 * paid that lesson once in this same batch.
 *
 * ⛔ NO `opacity`. This is one of the facts an inspector reads off the record, and
 * `check:opacity-muting` exists because muting a load-bearing fact is how it stops being read —
 * message 65 §14 removed exactly that from a status line for the same reason.
 */
export const issuedFromBranchStyle: CSSProperties = {
  margin: '0.25rem 0',
  /*
   * `--ink-secondary`, MEASURED from the screen rather than chosen: this line sits immediately
   * before `profileGridStyle` on the record head, and that head's own text colour is
   * `--ink-secondary` (`prospect.styles.ts:19`) — as are the two other declarations in this file.
   * ⛔ Not `--ink-body`: `globals.css` declares no such property, so the bare `var()` dropped the
   * whole declaration and the branch line rendered with no colour in either theme.
   */
  color: 'var(--ink-secondary)',
};

/**
 * A sub-section heading inside the licence region of `/regulatory-compliance`.
 *
 * Closure B item 8 gave the renewal-filing form its own heading, and `check:inline-styles` refused
 * the batch at 1024 against 1023 — correctly: one more `style={{ margin: … }}` literal is one more
 * improvisation site. ⛔ The budget was not raised. The regulator-decisions heading beside it
 * carried the SAME literal, so both read this declaration now and the figure FELL to 1022.
 */
export const licenceSubHeadingStyle: CSSProperties = { margin: '0 0 0.25rem' };
