import type { CSSProperties } from 'react';

export const stepIndicatorStyle: CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  marginBottom: '1.5rem',
  fontSize: '0.85rem',
  flexWrap: 'wrap',
};

export const stepPillStyle = (
  active: boolean,
  done: boolean,
): CSSProperties => ({
  padding: '0.3rem 0.7rem',
  borderRadius: '999px',
  border: '1px solid var(--border-strong)',
  opacity: active ? 1 : done ? 0.8 : 0.5,
  background: active
    ? 'var(--surface-sunken)'
    : done
      ? 'var(--success-bg)'
      : 'transparent',
  fontWeight: active ? 'bold' : 'normal',
});

export const wizardNavStyle: CSSProperties = {
  display: 'flex',
  gap: '0.75rem',
  marginTop: '1.5rem',
};

/**
 * MESSAGE 74 ROW 1 — the draft's «آخر تحديث» line, directly under the step strip.
 *
 * ⚠️ A DECLARATION HERE RATHER THAN INLINE, which is `check:inline-styles`' own instruction when a
 * screen reaches its budget: the ratchet went 716 → 717 on these two the moment they were written
 * inline, and that gate may only FALL.
 */
export const draftSavedLineStyle: CSSProperties = {
  margin: '0 0 0.75rem',
};

/**
 * «ابدأ جديد» sits at the FAR END of the nav row, away from «السابق» and «التالي».
 *
 * ⛔ Logical, not physical: `marginInlineStart` mirrors with the document, so the discard lands at
 * the end of the row in Arabic AND in English. The opposite mistake — a physical `marginLeft` —
 * would put it beside «التالي» in one of the two languages, which is the one place a destructive
 * control must never be.
 */
export const wizardDiscardStyle: CSSProperties = {
  marginInlineStart: 'auto',
};

export const repeatableRowStyle: CSSProperties = {
  border: '1px solid var(--border-default)',
  borderRadius: '0.4rem',
  padding: '0.75rem',
  marginTop: '0.75rem',
};

export const badgeStyle = (
  tone: 'neutral' | 'warn' | 'good' | 'bad',
): CSSProperties => {
  // The four semantic surfaces, not four hand-mixed washes. Only `neutral`
  // was in the grey sweep's scope, but a tone map with one token and three
  // literals is worse than either extreme, and these map one-to-one.
  const colors: Record<typeof tone, string> = {
    neutral: 'var(--surface-sunken)',
    warn: 'var(--warning-bg)',
    good: 'var(--success-bg)',
    bad: 'var(--danger-bg)',
  };
  return {
    display: 'inline-block',
    padding: '0.15rem 0.5rem',
    borderRadius: '0.3rem',
    fontSize: '0.75rem',
    background: colors[tone],
  };
};

export const queueTableStyle: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  marginTop: '1rem',
  fontSize: '0.9rem',
};

export const queueCellStyle: CSSProperties = {
  padding: '0.5rem',
  borderBottom: '1px solid var(--border-subtle)',
  textAlign: 'start',
  verticalAlign: 'top',
};

/**
 * The secondary paragraph under a card heading on the customer profile.
 *
 * It was written inline sixteen times on that one page. Hoisted when §P2's seventh control was
 * added: `check:screen-pass` caps inline style sites and the cap may only FALL, so a new control
 * that copied the idiom raised it — and the right answer to that is to stop copying it, not to
 * raise the number.
 */
export const cardIntroStyle: CSSProperties = { color: 'var(--ink-secondary)' };

/**
 * 🔴 OWNER DECISION 167/8 — «يحذّر ولا يمنع»: the yellow warning over an ACTIVE customer file that
 * carries no onboarding consent.
 *
 * ⛔ DECLARED HERE RATHER THAN INLINE, because `check:inline-styles` counts an inline object and
 * its budget may only fall.
 *
 * ⛔ NOT COLOUR ALONE (decision 176 ruling 2): the `borderInlineStart` bar is a SHAPE, so the
 * warning survives a reader who cannot see the yellow. ⛔ And `Inline`, never `Left`.
 *
 * ⚠️ IT IS DELIBERATELY THE SAME SHAPE as the DPO combined-duty warning in `admin.styles.ts`
 * rather than a shared constant: the two live in different component trees, and a reader of
 * either file should be able to see what it paints without following an import out of its module.
 * They are a PAIR and each names the other.
 */
export const customerConsentWarningStyle: CSSProperties = {
  margin: 0,
  padding: '0.7rem 0.9rem',
  background: 'var(--warning-bg)',
  color: 'var(--warning-ink)',
  border: '1px solid var(--warning-border)',
  borderInlineStart: '4px solid var(--warning-ink)',
  borderRadius: '0.4rem',
};

/**
 * Closure B item 20 — the «بدها شغل» filter on the KYC queue.
 *
 * In a `.styles.ts` file rather than inline, because `check:inline-styles` is a ratchet and a new
 * object on a screen raises it. The gate deliberately does not read these files.
 */
export const kycNeedsWorkFilterStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  margin: '0 0 var(--space-3)',
};

/**
 * The «→ كل العملاء» control sits at the START of its line.
 *
 * The page is a flex column, so a bare button stretches to the page's width and its words are
 * centred in it — «كل العملاء» floated in the middle of the customer's page, above the card.
 */
export const customerBackButtonStyle: CSSProperties = {
  alignSelf: 'flex-start',
};

/** Module 3 — one country choice: its label, the picker, and the folded «chosen» line. */
export const countryFieldStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-1)',
  minWidth: 0,
  // `Field`'s own bottom space, so a country lines up with the boxes beside it.
  marginBottom: 'var(--space-3)',
};
export const countryFieldLabelStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
  color: 'var(--ink-secondary)',
};
export const countryChosenStyle: CSSProperties = {
  boxSizing: 'border-box',
  height: '2.25rem',
  background: 'var(--surface-card)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 'var(--space-2)',
  minWidth: 0,
  padding: '0 var(--space-3)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
};

/** The one act under a file note. */
export const fileActionRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-2)',
  marginTop: 'var(--space-2)',
};

/** An act between a pane's intro and what it adds to. */
export const paneActionsStyle: CSSProperties = {
  margin: 'var(--space-2) 0 var(--space-4)',
};

/** The completeness note sits above the record's cards. */
export const fileNoteStyle: CSSProperties = {
  marginBottom: 'var(--space-4)',
};
/** The wizard's identity row: labels level, whatever hint one of the boxes carries. */
export const identityRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-4)',
  alignItems: 'flex-start',
  marginTop: 'var(--space-4)',
};
/** Beside `labelStyle` boxes, whose label carries its own space above. */
export const countryBesideLabelsStyle: CSSProperties = {
  flex: '1 1 12rem',
  marginTop: 'var(--space-4)',
};
export const beforeKycStyle: CSSProperties = {
  marginTop: 'var(--space-5)',
};

/** Module 3 item 5 — the facts, the sentence and the acts of the disability pane, one under another. */
export const disabilityStackStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-3)',
  justifyItems: 'start',
  minWidth: 0,
};

/** The wizard's first question: two cards of one size, one above the other on a phone. */
export const kindCardsStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))',
  gap: 'var(--space-4)',
  maxWidth: '40rem',
  marginTop: 'var(--space-4)',
};
export const kindCardStyle: CSSProperties = {
  height: '100%',
  textAlign: 'start',
};
export const kindChosenStyle: CSSProperties = {
  ...kindCardStyle,
  borderColor: 'var(--brand-600)',
};
/** The mark, the choice and what it means, each on its own line. */
export const kindCardContentStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-2)',
  justifyItems: 'start',
};

/** The identity pane: one card under another, never touching. */
export const identityPaneStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 'var(--space-4)',
};

/** What a file still lacks, under its risk level in the queue. */
export const kycMissingStyle: CSSProperties = {
  margin: '0.3rem 0 0',
  color: 'var(--ink-secondary)',
  fontSize: 'var(--text-sm)',
};
