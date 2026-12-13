'use client';

import type { ReactNode } from 'react';
import { BrandMark } from './BrandMark';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  authBoardBrandFootStyle,
  authBoardBrandNameStyle,
  authBoardBrandPanelStyle,
  authBoardBrandTaglineStyle,
  authBoardFormColumnStyle,
  authBoardFormPanelStyle,
  authBoardMarkStyle,
  authBoardPageStyle,
} from '../auth/auth-form.styles';

/*
 * THE PRE-SIGN-IN FRAME — `docs/design-system/templates/Login.dc.html`, copied.
 *
 * ## 🔴 OWNER DECISION 199 RULING 1: COPY THE BOARD
 *
 * «شكل كل شاشة» — same layout, same words, same motion, and the engineer does not rewrite its
 * text or redesign it. What this frame was instead is in `docs/message-72-shots/baseline-login.png`:
 * a 58rem CARD floating in the middle of a grey page, with border, radius and shadow, the two
 * halves inside it, a 46px mark tucked in the brand half's top corner, and capability prose where
 * the board puts the product's name. The board is not a card — it is the whole page, split down
 * the middle, with a large mark centred in the dark half and the name and tagline along its
 * bottom edge.
 *
 * ## ⚠️ THE MOTION DID NOT HAVE TO BE BUILT, WHICH IS THE FINDING
 *
 * It looked like the biggest half of this item and it was already done. The board's `.logo-draw`
 * (a ring drawing itself over 1600ms) and `.hub` (an amber disc popping in behind it) are what
 * `BrandMark[data-animate]` already does — `waseet-mark-draw`, then `waseet-mark-pop` on the hub
 * — and `.orbit`/`.orbit2` are already `ws-orbit`/`ws-orbit-outer` at the board's own 38s and 60s,
 * reversed. The four `rise` delays are already the board's 300/420/520/620.
 *
 * ⟶ So message 70 built this screen's MOTION correctly and hung it on a composition the board
 * does not have. That is the shape of this whole message: the pieces were right and nobody
 * compared the screen with the picture.
 *
 * ## ⛔ AND `pitch` IS GONE, WHICH REVERSES A DECISION RATHER THAN FORGETTING IT
 *
 * Message 70 kept `BrandPitch` over the board, with a stated reason: the board is a draft, the
 * brand pack arrived after it, and a later source beats an earlier draft. Ruling 1 settles it the
 * other way — this board IS the later source, the owner approved it as «شكل كل شاشة», and the
 * slot the pitch occupied is where the board puts «وسيط 360» and its tagline. ⛔ `BrandPitch.tsx`
 * is NOT deleted: its sentences are the owner's own brand pack, and a component going unrendered
 * is a layout decision while deleting her words is not mine to take. It is reported, not removed.
 *
 * ## ⚠️ THE MARK IS THE REAL ONE, NOT THE BOARD'S CIRCLE
 *
 * The board draws the mark as a plain ring of r=56 with an amber hub. That is a placeholder for a
 * logo in a layout sketch, not an instruction to replace the logo with a circle: `BrandMark`'s own
 * header records that it is redrawn from the real file because «redrawing a logo by eye» is how a
 * logo stops being the logo. The real mark already IS a ring with an amber hub at its centre, so
 * copying the board here means giving the real mark the board's size, position and motion.
 */
export function AuthFrame({
  children,
}: {
  /** The form panel's content — the board's 380px column. */
  children: ReactNode;
}) {
  /*
   * ⚠️ THE DARK HALF IS IDENTICAL ON ALL FIVE `(auth)` SCREENS, so it is read HERE rather than
   * passed in. `tsc` named all five the moment this took props — login, change-password,
   * forgot-password, reset-password and signup — and five callers each repeating the same two
   * strings is five places for the board's own words to drift apart.
   *
   * ⛔ «وسيط 360» is NOT read from the dictionary: it is the product's NAME, which is why
   * `BrandLockup` has always carried it as a literal, and a product name is not translated.
   */
  const { t } = useLanguage();

  return (
    <main style={authBoardPageStyle}>
      {/*
       * ⚠️ `aria-hidden` ON THE WHOLE DARK HALF, as the board has it. Everything in it is
       * decorative or a restatement of the product's name, which the form half already carries in
       * its heading — so a screen reader that announced it would read the brand twice before
       * reaching the one control on the page.
       */}
      <section aria-hidden="true" style={authBoardBrandPanelStyle}>
        {/* The two ambient glows — the board's `.drift` pair, blue from the top corner and amber
            from the opposite one. They are the product's ONLY continuous motion and are confined
            to this screen. */}
        <span
          aria-hidden="true"
          className="waseet-glow-a"
          style={{
            position: 'absolute',
            inset: '-30% -20% auto auto',
            width: '32.5rem',
            height: '32.5rem',
            borderRadius: 'var(--radius-full)',
            background:
              'radial-gradient(circle, rgba(32, 114, 184, 0.35), rgba(32, 114, 184, 0) 65%)',
          }}
        />
        <span
          aria-hidden="true"
          className="waseet-glow-b"
          style={{
            position: 'absolute',
            inset: 'auto auto -28% -16%',
            width: '26.25rem',
            height: '26.25rem',
            borderRadius: 'var(--radius-full)',
            background:
              'radial-gradient(circle, rgba(244, 169, 33, 0.18), rgba(244, 169, 33, 0) 65%)',
          }}
        />

        {/*
         * THE TWO ORBIT RINGS — the board's `.orbit` (38s) and `.orbit2` (60s, reversed).
         *
         * ⛔ THEY ARE NOT PART OF THE MARK. The board draws them as `<g>` elements OUTSIDE its
         * logo circle, so they are a decorative layer behind the panel's content and the mark is
         * untouched — nothing else in the product gains rings.
         *
         * ⚠️ `focusable="false"`: an SVG without it is a tab stop in several browsers, and this
         * one sits on the screen whose only job is to get a keyboard to one field.
         */}
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 400 400"
          style={{
            position: 'absolute',
            inset: '50% auto auto 50%',
            width: '30rem',
            height: '30rem',
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
          }}
          data-auth-orbits
        >
          <g className="ws-orbit-outer">
            <circle
              cx="200"
              cy="200"
              r="170"
              fill="none"
              stroke="rgba(255, 255, 255, 0.08)"
              strokeWidth="1"
              strokeDasharray="2 8"
            />
          </g>
          <g className="ws-orbit">
            <circle
              cx="200"
              cy="200"
              r="130"
              fill="none"
              stroke="rgba(255, 255, 255, 0.14)"
              strokeWidth="1"
            />
            {/* The board's two points: amber leading, pale trailing. */}
            <circle cx="330" cy="200" r="5" fill="var(--accent)" />
            {/* ⚠️ `--nav-ink-muted` rather than the board's `#9bc5e7`: this panel's muted ink is
                `#9fbbd6`, and a second near-identical hex hand-written beside it is exactly what
                `check:literal-colours` exists to catch. */}
            <circle cx="70" cy="200" r="3" fill="var(--nav-ink-muted)" />
          </g>
        </svg>

        {/* The mark, centred in the panel as the board centres it, drawing itself in on load. */}
        <BrandMark size={150} animate style={authBoardMarkStyle} />

        <div style={authBoardBrandFootStyle}>
          <div className="ws-rise" style={authBoardBrandNameStyle}>
            وسيط 360
          </div>
          <div className="ws-rise" style={authBoardBrandTaglineStyle}>
            {t('authBrandTagline')}
          </div>
        </div>
      </section>

      <section style={authBoardFormPanelStyle}>
        <div style={authBoardFormColumnStyle}>{children}</div>
      </section>
    </main>
  );
}
