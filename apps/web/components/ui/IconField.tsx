import type { InputHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { FieldError } from './Field';
import { useFieldError } from './form-errors';

/*
 * A LABELLED FIELD WITH ITS ICON INSIDE THE CONTROL — the pre-sign-in form's field shape, and the
 * one reference page B uses.
 *
 * The border lives on the WRAPPER and the input itself is borderless, which is what lets the whole
 * control light up on focus rather than only the text box inside it: `:focus-within` on the
 * wrapper. That is also why the focus treatment is in `globals.css` as a `:focus-visible` rule and
 * this file sets none of its own — one focus style for the whole app, which the accessibility suite
 * asserts on.
 *
 * THE ICON IS DECORATIVE AND THE LABEL IS THE NAME. `Icon` is `aria-hidden`, the `<label>` is tied
 * to the control by `htmlFor`, and the icon adds nothing to the accessible name — an envelope
 * beside the word *Email* is a cue for a sighted reader and noise for a screen reader.
 *
 * `dir` is passed through rather than guessed: an email address and a password are LATIN whatever
 * language the interface is in, so the login screen sets `dir="ltr"` on them. A six-digit
 * authenticator code is also Latin. Guessing from the interface language would put the cursor at
 * the wrong end of an email field for every Arabic reader.
 */
/*
 * ## 🔴 IT CONSUMES `Form`'s ERROR CONTEXT NOW, AND THE REASON IS THE SIGN-IN SCREEN ITSELF
 *
 * `/login`'s email and password are `IconField`s, and that screen was a BARE `<form>` carrying
 * `required` on both — so the FIRST screen in this product handed its reader «Please fill out this
 * field», in English, which decision 172 #3 exists to replace. Converting it to
 * `components/ui/Form.tsx` supplies `noValidate` and the Arabic sentence, and the sentence then has
 * to be able to RENDER under the control it is about: `Field` reads `useFieldError(name)` and this
 * did not, so the summary line would have appeared above a form with no field marked.
 *
 * ⚠️ THE ERROR IS KEYED ON `name`, NEVER ON `id`. `nativeFieldErrors` walks the form's own
 * elements, so a control with an `id` and no `name` is a field whose refusal cannot reach its
 * reader — the `EntitySearch` finding of message 70 §3, one component over. An `IconField` with no
 * `name` simply shows no sentence, which is the state it was in before this.
 */
export function IconField({
  id,
  label,
  icon,
  hint,
  className,
  style,
  ...input
}: {
  id: string;
  label: ReactNode;
  icon: IconName;
  /** Guidance shown before the reader makes a mistake — cheaper than an error. */
  hint?: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>) {
  const name = typeof input.name === 'string' ? input.name : undefined;
  const error = useFieldError(name);
  const errorId = error && name ? `${id}-error` : undefined;
  return (
    /*
     * ⚠️ `className` AND `style` ARE PULLED OUT AND LAND ON THE WRAPPER, NOT IN THE SPREAD.
     *
     * They used to fall into `...input`, where two things happened and neither was visible: the
     * class went onto the borderless `<input>` INSIDE the bordered wrapper, and the style was
     * silently discarded because the input's own `style={{…}}` is written AFTER the spread. ⟶ The
     * sign-in screen's entrance animation landed on the text box and its delay landed nowhere, and
     * a Playwright assertion reading the computed delay is the only thing that said so.
     *
     * ⟶ A FIELD IS THE LABEL, THE BOX AND ITS ERROR. Anything positioning or animating one is
     * positioning all three, so the wrapper is the only correct home for either.
     */
    <div
      className={className}
      style={{ display: 'grid', gap: 'var(--space-1)', minWidth: 0, ...style }}
    >
      <label
        htmlFor={id}
        style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-secondary)' }}
      >
        {label}
      </label>
      <span
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
          /*
           * 🔴 THE BOARD'S FIELD, AND THE TOKENS ARE ITS OWN VALUES -- owner decision 199 ruling 1.
           *
           * `docs/design-system/templates/Login.dc.html` draws every field as `height: 48px;
           * border: 1px solid #dadee4` on WHITE. This wrapper was `--border-strong` on
           * `--surface-sunken`, which is the grey filled box in
           * `docs/message-72-shots/baseline-login.png` -- a different control from the one that
           * was approved, on the first screen anybody sees.
           *
           * ⚠️ AND NO COLOUR WAS HAND-WRITTEN TO MATCH IT: `--border-default` IS `#dadee4` and
           * `--surface-card` IS `#ffffff`, byte for byte, which is what
           * `docs/design-system/design-system.json` means when it says the system and the code
           * already agree. The board was describing tokens this product had.
           *
           * ⚠️ `minHeight` rather than `height`: the board's 48px is a floor, and a field that
           * cannot grow clips its own error text at larger type sizes.
           */
          border: '1px solid var(--border-default)',
          borderRadius: 'var(--radius-md)',
          background: 'var(--surface-card)',
          minHeight: '3rem',
          padding: '0 var(--space-3)',
          transition:
            'border-color var(--transition-base), background var(--transition-base)',
          minWidth: 0,
        }}
      >
        <Icon name={icon} size={16} style={{ color: 'var(--ink-muted)' }} />
        <input
          {...input}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          style={{
            border: 'none',
            background: 'none',
            outline: 'none',
            padding: 'var(--space-3) 0',
            width: '100%',
            minWidth: 0,
            fontFamily: 'inherit',
            fontSize: 'var(--text-base)',
            color: 'var(--ink-primary)',
          }}
        />
      </span>
      {hint ? (
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
          {hint}
        </span>
      ) : null}
      {/* `FieldError` and not a local paragraph: it carries `role="alert"`, which is the
          difference between a sentence a screen reader announces and one it does not. */}
      {error && errorId ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
