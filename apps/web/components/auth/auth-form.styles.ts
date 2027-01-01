import type { CSSProperties } from 'react';

/*
 * Auth screens (sign in, forced password change, MFA enrolment, reset).
 *
 * Imported by 87 files — this and lead.styles.ts are the two places the
 * app's look is actually decided, so both read design tokens from
 * globals.css and hard-code nothing. Changing a value here changes every
 * screen that imports it, which is the point.
 *
 * The export names and shapes are unchanged from the pre-token version on
 * purpose: every consumer keeps working without being edited.
 */

export const pageStyle: CSSProperties = {
  minHeight: '100vh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 'var(--space-5)',
  background: 'var(--surface-page)',
};

/*
 * The pre-authentication background.
 *
 * ADDITIVE on purpose. `pageStyle` above is imported by 86 authenticated
 * screens as well as the four `(auth)` ones, so putting the gradient there
 * would paint the navy behind the entire app — the exact hazard this file's
 * header warns about. The `(auth)` pages point at this instead; nothing else
 * changes.
 *
 * The gradient is the approved design's hero panel, which is where
 * `--nav-gradient-*` was measured from in the first place — until now it only
 * reached the sidebar, so the palette's own source screen was the one place
 * it never appeared. Same two tokens, same 180deg the sidebar uses: vertical
 * carries no physical direction, so it needs no RTL mirroring, where a
 * diagonal would have to be flipped for Arabic.
 */
export const authPageStyle: CSSProperties = {
  ...pageStyle,
  background:
    'linear-gradient(180deg, var(--nav-gradient-from) 0%, var(--nav-gradient-to) 100%)',
};

export const cardStyle: CSSProperties = {
  width: '24rem',
  maxWidth: '100%',
  padding: 'var(--space-5)',
  background: 'var(--surface-card)',
  // LONGHAND, DELIBERATELY, and never the `border` shorthand: the variant below
  // overrides `borderColor`, and React refuses to update a longhand on a rerender when the
  // shorthand is also set — *"can lead to styling bugs"*, which is its own warning
  // and not a style preference. Measured across the web tree: FOUR pairs had this
  // shape, and `style-shorthand-conflict.test.ts` refuses a fifth.
  borderWidth: '1px',
  borderStyle: 'solid',
  borderColor: 'var(--border-default)',
  borderRadius: 'var(--radius-xl)',
  boxShadow: 'var(--shadow-md)',
};

/*
 * The card as it sits on `authPageStyle`'s gradient.
 *
 * ADDITIVE, like `authPageStyle`: the shared `cardStyle` is untouched, so the
 * 86 authenticated screens that use it are unaffected.
 *
 * Only the border colour differs, and only because the DARK theme needs it.
 * There, `--surface-card` (#1e2733) sits on a #131a21-#1b2735 gradient and
 * measures 1.00:1 against it — the card has no surface separation at all, and
 * its edge rests entirely on the border. `--border-default` gives that edge
 * 1.35:1, under the 3:1 WCAG 1.4.11 asks of a boundary that carries meaning.
 *
 * `--ink-muted` is the lightest token that clears it (4.93:1). Two approaches
 * were measured and rejected first: darkening the gradient cannot work — even
 * a pure-black ground only reaches 1.31:1, because two dark surfaces cannot
 * separate by luminance — and no existing surface token works as a lighter
 * card (`--surface-hover` reaches 1.14:1). `--ink-secondary` and `--brand-300`
 * also clear 3:1, at 7.11 and 7.31, but read as a bright ring drawn around the
 * card rather than an edge.
 *
 * axe cannot catch any of this: its contrast rule covers text only.
 */
export const authCardStyle: CSSProperties = {
  ...cardStyle,
  borderColor: 'var(--ink-muted)',
};

export const labelStyle: CSSProperties = {
  display: 'block',
  marginTop: 'var(--space-4)',
  marginBottom: 'var(--space-1)',
  fontSize: 'var(--text-sm)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
  color: 'var(--ink-secondary)',
};

export const inputStyle: CSSProperties = {
  width: '100%',
  padding: 'var(--space-2) var(--space-3)',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
  fontSize: 'var(--text-base)',
  color: 'var(--ink-primary)',
  background: 'var(--surface-card)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  minHeight: '2.25rem',
};

export const buttonStyle: CSSProperties = {
  marginTop: 'var(--space-4)',
  width: '100%',
  padding: 'var(--space-2) var(--space-4)',
  fontFamily: 'inherit',
  fontSize: 'var(--text-base)',
  fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
  // `--on-brand`, NOT a literal white, and the arithmetic is the reason: the dark theme flips
  // `--brand-600` to a light blue (#6bb0e6), where white measures 2.34:1 against the 7.70:1
  // the token gives. `Button`'s own `primary` variant already carried this exact note by name
  // and this file kept the literal — on the sign-in button, which is the first thing the
  // product shows anybody. Invisible to `literal-colours.py` until it read `.ts` as well as
  // `.tsx`, and invisible to axe because Playwright runs one theme.
  color: 'var(--on-brand)',
  background: 'var(--brand-600)',
  border: '1px solid var(--brand-600)',
  borderRadius: 'var(--radius-md)',
  minHeight: '2.5rem',
  cursor: 'pointer',
};

/*
 * Inline styles cannot express `:disabled`, and the auth screens have no
 * class hook — so a disabled submit button looked exactly like a live one.
 * That was tolerable while the only disabled window was the half-second of
 * submitting (the label changes to "Saving…", which says it), and is not
 * tolerable on the password screens, where the button stays disabled for as
 * long as the policy is unmet: the user sees a button that appears ready and
 * does nothing when clicked.
 *
 * Matches components/ui/Button.tsx's own inert treatment (opacity 0.55), the
 * one place `opacity` is still correct for muting — axe exempts disabled
 * controls from contrast, precisely because they are not actionable.
 */
export const buttonDisabledStyle: CSSProperties = {
  ...buttonStyle,
  opacity: 0.55,
  cursor: 'not-allowed',
};

export const errorStyle: CSSProperties = {
  color: 'var(--danger-ink)',
  fontSize: 'var(--text-sm)',
};

export const successStyle: CSSProperties = {
  color: 'var(--success-ink)',
  fontSize: 'var(--text-sm)',
};

/*
 * THE SIGN-IN SCREEN'S CLOSING LINE — `docs/design-system/templates/Login.dc.html`, which draws it
 * `font-size: 12px; color: #656d7b; text-align: center` under the button at a 720ms delay.
 *
 * ⚠️ `--ink-muted` AND NOT AN `opacity`, which is this product's standing rule for muted text: an
 * opacity composites toward whatever is behind and axe measures the blend, so a faded sentence is
 * the one thing on a screen whose contrast cannot be checked. `check:opacity-muting` is the gate.
 */
export const authFootnoteStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xs)',
  color: 'var(--ink-muted)',
  textAlign: 'center',
  animationDelay: '720ms',
};

export const helperLinkStyle: CSSProperties = {
  marginTop: 'var(--space-4)',
  fontSize: 'var(--text-sm)',
  textAlign: 'center',
  color: 'var(--ink-brand)',
};

/**
 * The manual-entry MFA key on `/settings/security` — the secret the QR encodes, shown as text for
 * anyone whose authenticator is on this device or who cannot scan. Monospace and selectable,
 * because it exists to be read and copied.
 */
export const manualKeyStyle: CSSProperties = {
  display: 'block',
  margin: '0.35rem 0',
  padding: '0.5rem 0.6rem',
  background: 'var(--surface-sunken)',
  border: '1px solid var(--border-default)',
  borderRadius: '0.35rem',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '0.95rem',
  letterSpacing: '0.06em',
  userSelect: 'all',
  // A long key must wrap rather than widen the card.
  overflowWrap: 'anywhere',
  direction: 'ltr',
};

/*
 * THE PRE-SIGN-IN FORM, inside `AuthFrame`'s form panel.
 *
 * These three live here rather than inline on the screen for the reason the inline-style ratchet
 * exists: five auth screens share this shape, and five copies of `display: grid; gap` are five
 * chances for them to stop agreeing. `--space-4` is the scale's 16px step.
 */
export const authFormStyle: CSSProperties = {
  display: 'grid',
  gap: 'var(--space-4)',
};

/*
 * ⛔ `authHeadingStyle` WENT WITH IT, for the same reason and found the same way. Its ONLY
 * consumer was the slot above, so removing that left a second dead declaration one line up --
 * which is how a dead pair survives a cleanup that removes one of them.
 */

/*
 * THE BOARD'S STAGGER, AS FOUR DECLARED SLOTS — `docs/design-system/templates/Login.dc.html`
 * applies its `.rise` with `animation-delay` 300ms on the heading, 420 and 520 on the two fields,
 * 620 on the button and 720 on the footnote (which carries its own, above).
 *
 * ⛔ NOT WRITTEN INLINE AT THE FIVE SITES, which is what `check:inline-styles` refused and was
 * right to: five bare `{ animationDelay: '…ms' }` literals on one screen is the board's one
 * decision about pacing, spelled five times, with nothing holding them in order.
 *
 * ⚠️ AND THE HEADING'S SLOT IS COMPOSED HERE for the same reason — merging it at the call site
 * would put an object literal back on the screen to carry a value this file already owns.
 */
/*
 * ⛔ `authRiseHeadingStyle` WAS HERE AND IS GONE, which is a measurement rather than a tidy-up.
 * It composed `authHeadingStyle` with the 300ms delay for the sign-in screen's `<h1>`; owner
 * decision 199 ruling 1 replaced that `<h1>` with the board's head BLOCK (a heading and its one
 * line rising together), so after the change `grep` found it referenced nowhere in the app. A
 * declaration nothing can see doing nothing is the `--space-6` class this repository already
 * records, and leaving it would have left the next reader two slots for one decision.
 */

export const authRiseFirstFieldStyle: CSSProperties = {
  animationDelay: '420ms',
};

export const authRiseSecondFieldStyle: CSSProperties = {
  animationDelay: '520ms',
};

export const authRiseSubmitStyle: CSSProperties = { animationDelay: '620ms' };

/** A line of guidance above a field — never `opacity`, which globals.css forbids for text. */
export const authPromptStyle: CSSProperties = {
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

/*
 * ────────────────────────────────────────────────────────────────────────────────────────────
 * THE SIGN-IN BOARD'S OWN LAYOUT — owner decision 199 ruling 1.
 *
 * «شكل كل شاشة», and for this screen that is `docs/design-system/templates/Login.dc.html`, which
 * ruling 1 says to COPY: same layout, same words, same motion, not redesigned.
 *
 * WHAT WAS THERE INSTEAD, measured in a browser rather than read off the source:
 * `docs/message-72-shots/baseline-login.png` is a 58rem CARD floating in the middle of a grey
 * page -- border, radius, shadow -- with the two halves INSIDE it, a 46px mark in the top corner
 * of the brand half, and capability prose where the board puts the product's name. The board is
 * not a card. It is the whole page, split down the middle, with a large mark centred in the dark
 * half and the name and tagline along its bottom edge.
 *
 * ⚠️ AND THE MOTION DID NOT HAVE TO BE BUILT, which is worth recording because it looked like the
 * biggest half. The board's `.logo-draw` (a ring drawing itself over 1600ms) and `.hub` (an amber
 * disc popping in after it) are ALREADY what `BrandMark[data-animate]` does -- `waseet-mark-draw`
 * then `waseet-mark-pop` on the hub -- and `.orbit`/`.orbit2` are already `ws-orbit`/
 * `ws-orbit-outer` at the board's own 38s and 60s. The four `rise` delays below (300/420/520/620)
 * were already the board's. So item 1 was LAYOUT and WORDS; message 70 had built the motion and
 * hung it on the wrong composition.
 * ────────────────────────────────────────────────────────────────────────────────────────────
 */

/**
 * The whole page: two halves that wrap on a narrow screen.
 *
 * ⛔ `flex-wrap` AND NOT a media query, which is the board's own mechanism: each half declares a
 * basis it would like (35rem / 27.5rem) and they stack when both cannot fit. ⛔ And not the
 * `auto-fit` grid this frame used to have -- that gave both halves the SAME width, where the
 * board deliberately gives the brand half more room than the form.
 */
export const authBoardPageStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  minHeight: '100vh',
  background: 'var(--surface-page)',
};

/** The dark half. 560px in the board; `minHeight` is its 420px, so it never collapses to a strip. */
export const authBoardBrandPanelStyle: CSSProperties = {
  flex: '1 1 35rem',
  position: 'relative',
  overflow: 'hidden',
  display: 'grid',
  placeItems: 'center',
  minHeight: '26.25rem',
  /*
   * `--nav-gradient-*`, NOT `--brand-800/900`, and the reason is recorded where it was paid for:
   * the ramp INVERTS in dark mode, so brand steps render this panel almost WHITE in the dark
   * theme with white logo strokes on it. The nav pair is the one surface in the system that is
   * deliberately dark in BOTH themes, which is what this panel is.
   */
  background:
    'linear-gradient(155deg, var(--nav-gradient-from) 0%, var(--nav-gradient-to) 100%)',
  color: 'var(--nav-ink)',
};

/** The white half. */
export const authBoardFormPanelStyle: CSSProperties = {
  flex: '1 1 27.5rem',
  display: 'grid',
  placeItems: 'center',
  // The board's 40px/22px. ⚠️ `--space-6` DOES NOT EXIST -- the scale stops at `--space-5`,
  // and a bare `var()` on an undefined property drops the WHOLE declaration.
  padding: '2.5rem var(--space-5)',
  background: 'var(--surface-card)',
  minWidth: 0,
};

/** The form's own column -- the board's 380px. */
export const authBoardFormColumnStyle: CSSProperties = {
  width: '100%',
  maxWidth: '23.75rem',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4)',
  minWidth: 0,
};

/**
 * The name and tagline along the bottom of the dark half.
 *
 * ⚠️ ABSOLUTE, because the board centres the MARK in the panel and sets this block 48px from the
 * bottom edge independently. In normal flow the two would share the space and the mark would sit
 * above centre, which is a different composition from the one that was approved.
 */
export const authBoardBrandFootStyle: CSSProperties = {
  position: 'absolute',
  /*
   * The board's 48px from the bottom edge.
   *
   * 🔴 THIS READ `var(--space-6)` AND THAT TOKEN DOES NOT EXIST. The scale stops at
   * `--space-5` (1.375rem), so the whole `bottom` declaration was dropped, the block fell back
   * to its static position, and the name and tagline rendered ON TOP OF THE MARK in the middle
   * of the panel -- visible in a screenshot and in nothing else. `check:css-properties` named
   * it by file and line the moment it was run, which is the gate working and me not having run
   * it yet.
   */
  bottom: '3rem',
  insetInline: 0,
  textAlign: 'center',
  color: 'var(--nav-ink)',
  padding: '0 var(--space-5)',
};

/** «وسيط 360» -- the board's 34px/800. */
export const authBoardBrandNameStyle: CSSProperties = {
  fontSize: '2.125rem',
  fontWeight: 800,
  lineHeight: 1.2,
  animationDelay: '900ms',
};

/** The tagline under it -- the board's 15px, and its muted ink is this panel's own token. */
export const authBoardBrandTaglineStyle: CSSProperties = {
  fontSize: '0.9375rem',
  color: 'var(--nav-ink-muted)',
  marginTop: 'var(--space-2)',
  animationDelay: '1100ms',
};

/** The mark, centred and large. The board draws it at r=56 inside a 400px field. */
export const authBoardMarkStyle: CSSProperties = {
  position: 'relative',
};

/** The board's `<h1>`: 28px, the brand navy. */
export const authBoardHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: '1.75rem',
  color: 'var(--brand-800)',
};

/** The board's line under it: 14px, secondary ink. */
export const authBoardSubheadingStyle: CSSProperties = {
  margin: 'var(--space-2) 0 0',
  fontSize: 'var(--text-sm)',
  color: 'var(--ink-secondary)',
};

/**
 * The board's head BLOCK — the heading and its one line, rising together at 300ms.
 *
 * ⚠️ IT CARRIES THE DELAY AND NOTHING ELSE. The slot it replaced composed `authHeadingStyle`, so
 * it carried a `fontSize` — right for a head that is one `<h1>`, and wrong here, where the block
 * wraps a heading AND a paragraph: the size would inherit into the line beneath and render it at
 * heading size.
 */
export const authBoardHeadBlockStyle: CSSProperties = {
  animationDelay: '300ms',
};
