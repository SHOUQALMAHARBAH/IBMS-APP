import type { InputHTMLAttributes } from 'react';
import { TextInput } from './Field';
import { codeInput } from './design-system.styles';

/*
 * THE AUTHENTICATOR CODE, ONE CONTROL — `docs/design-system/templates/Login.dc.html`.
 *
 * `design-system.styles.ts`'s `codeInput` carries the shape and the measurement behind it: the
 * same six digits were asked for in three places in three different boxes, on the one control a
 * reader meets while they cannot get in.
 *
 * ⚠️ IT FIXES THE ATTRIBUTES AS WELL AS THE LOOK, and that is the half worth more than the
 * styling. `autoComplete="one-time-code"` was on NONE of the three — measured — and it is what
 * lets a phone offer the code from the notification instead of making somebody retype six digits
 * against a thirty-second clock. `dir="ltr"` because the digits are Western in both languages
 * (decision 146 ruling 1-أ) and a six-digit run inside an Arabic paragraph reorders without it.
 *
 * ⚠️ `pattern` AND `maxLength` TOGETHER, not either alone: `maxLength` stops a seventh character
 * and `pattern` is what `nativeFieldErrors` reads to say «{الخانة} مطلوبة.»-style sentences in
 * Arabic rather than letting the browser's English bubble answer.
 *
 * ⛔ IT CARRIES NO LABEL. The three sites hold two different ratified label keys between them, and
 * a shared label would replace a decided word with a convenient one.
 */
export function CodeInput({
  style,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <TextInput
      inputMode="numeric"
      pattern="[0-9]{6}"
      maxLength={6}
      autoComplete="one-time-code"
      dir="ltr"
      {...rest}
      style={{ ...codeInput, ...style }}
    />
  );
}
