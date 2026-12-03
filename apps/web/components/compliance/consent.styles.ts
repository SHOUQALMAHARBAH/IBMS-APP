import type { CSSProperties } from 'react';

/**
 * 🔴 OWNER DECISIONS 189 AND 173 §و — the consent capture surface and the office's text screen.
 *
 * ⚠️ DECLARED HERE RATHER THAN INLINE, because `check:inline-styles`' SCREEN budget may only FALL
 * and this batch has already paid that lesson twice (§2.4's two headings, §2.5's one). That gate
 * deliberately does not read a `*.styles.ts`, so a declaration is the repair and an exemption is
 * not.
 *
 * ⛔ AND NO `opacity` ANYWHERE IN THIS FILE. Every string these styles carry is either a
 * customer-facing legal text or a fact about what was shown — `check:opacity-muting` exists because
 * muting a load-bearing fact is how it stops being read, and a consent notice is the last place to
 * do it.
 */

/** The panel the shown text sits in — bordered, so a reader can see where it begins and ends. */
export const consentTextPanelStyle: CSSProperties = {
  border: '1px solid var(--border-default)',
  padding: 'var(--space-3)',
  margin: 'var(--space-2) 0',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
};

export const consentSectionHeadingStyle: CSSProperties = {
  margin: 0,
  fontWeight: 600,
  /*
   * 🔴 `--ink-primary`, AND THE TOKEN THIS SAID FIRST DOES NOT EXIST. `--ink-body` is not one
   * of the 93 `globals.css` declares, and a BARE `var()` on an undeclared property drops the WHOLE
   * declaration — so these sections rendered with NO COLOUR AT ALL, in both themes, and nothing on
   * the screen could say why. `check:css-properties` named all four sites; the recorded class is
   * message 66 §65's `--space-6`.
   *
   * ⛔ Pointed at an existing token rather than declaring a new one: a token is a design decision
   * and `docs/design-system/` defines no body ink. A HEADING is strong text, so `--ink-primary`.
   */
  color: 'var(--ink-primary)',
};

export const consentSectionBodyStyle: CSSProperties = {
  margin: 0,
  /* Prose an office wrote, so line breaks it typed are kept. */
  whiteSpace: 'pre-wrap',
  /*
   * `--ink-primary`, and ON PURPOSE rather than the `--ink-secondary` most body text takes: this is
   * the text a customer is consenting TO. Muting the one thing on the screen the customer has to
   * read is wrong on its own terms, which is the argument decision 182 ruling 4 made one screen
   * over when `/opportunities/[id]`'s status line lost its `opacity`.
   */
  color: 'var(--ink-primary)',
};

/** A box and its own words on one line, with the words able to wrap beside the control. */
export const consentBoxLabelStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 'var(--space-2)',
  margin: 'var(--space-2) 0',
};

/**
 * Her rows 24 and 26, and the English-missing notice.
 *
 * ⛔ `--ink-muted` and NOT `opacity`: these are notes rather than headings, and the design system's
 * own reversal (message 65 §9) is that a muted thing takes the muted INK and never a transparency.
 */
export const consentBoxNoteStyle: CSSProperties = {
  margin: 'var(--space-1) 0 var(--space-2)',
  color: 'var(--ink-muted)',
};

export const consentChannelRowStyle: CSSProperties = {
  border: '1px solid var(--border-subtle)',
  padding: 'var(--space-2)',
  margin: 'var(--space-2) 0',
};

/** The office's own text screen — one section's editor. */
export const consentEditorSectionStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-1)',
  margin: 'var(--space-3) 0',
};

export const consentEditorTextareaStyle: CSSProperties = {
  minHeight: '5rem',
  width: '100%',
  padding: 'var(--space-2)',
};

/**
 * 🔴 OWNER DECISION 146 RULING 7 — the «from when is the age counted» line under an ageing table.
 *
 * ⚠️ DECLARED HERE rather than inline, because `check:inline-styles`' SCREEN budget may only fall —
 * and this batch has already paid that lesson three times.
 *
 * ⛔ AND NO `opacity`. The sentence is what makes the numbers above it mean anything: an ageing
 * bucket labelled «30 days» says nothing until the reader knows from which day, so muting it is
 * muting the thing that makes the table readable — which is `check:opacity-muting`'s whole subject.
 */
export const ageingFromWhenStyle: CSSProperties = {
  margin: '0 0 var(--space-2)',
  /*
   * `--ink-secondary`, MEASURED: an explanatory line above a table is what 219 of this product's
   * colour declarations are, against 29 for `--ink-primary`. ⛔ Not `--ink-body`, which nobody
   * declares — see `consentSectionHeadingStyle` above for what that did.
   */
  color: 'var(--ink-secondary)',
};
