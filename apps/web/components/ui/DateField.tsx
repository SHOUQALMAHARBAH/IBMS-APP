'use client';

import { useId } from 'react';
import type { CSSProperties } from 'react';

import type { DataAttributes } from './data-attributes';
import {
  dateFieldHint,
  dateFieldInput,
  dateFieldLabel,
  dateFieldWrap,
} from './design-system.styles';
import { DateEcho, FieldError, todayForDateInput } from './Field';

/*
 * ONE DATE CONTROL FOR THE WHOLE PRODUCT. Owner message 65 §2's «Arabic date picker … date shape
 * per decision 156, `max=today` where 172/20 applies», replacing the hand-rolled
 * `<label>` + `<input type="date">` pairs on the demo path.
 *
 * ## ⛔ IT IS STILL `<input type="date">`, AND THAT IS A DECISION RATHER THAN A SHORTCUT
 *
 * A hand-built calendar grid would have to reimplement: the whole Arabic month and weekday
 * vocabulary (⛔ which nobody here may invent — decision 125, and 180's amendment covers refusal
 * sentences, not calendars), keyboard entry in two scripts, the reader's own locale for the first
 * day of the week, and a date's accessible announcement. The browser already has every one of
 * those, in the reader's own language, tested against their own screen reader.
 *
 * ⟶ What the product was ACTUALLY missing is the four things around the control, which is what
 *   this composes:
 *
 *     1. THE ECHO. `DateEcho` renders the chosen day through `formatDate` (decision 156), so a
 *        reader can see that `02/03` was understood as the day they meant. The native control's
 *        own display follows the BROWSER's locale, which is not necessarily the one the reader
 *        chose in this product — so without the echo an Arabic reader on an English machine gets
 *        a date in a shape nobody ratified.
 *     2. `max` FROM THE LOCAL CALENDAR. `todayForDateInput` already exists and already explains
 *        why: ⛔ never `toISOString().slice(0, 10)`, which is the UTC day and greys out the
 *        reader's own today for three hours every night east of Greenwich.
 *     3. THE ERROR, under the field, through `FieldError` — so decisions 172 and 176 keep
 *        working without this file knowing anything about them.
 *     4. `aria-invalid` + `aria-describedby`, because text merely placed beside a control gives a
 *        sighted reader a sentence a screen-reader user never hears.
 *
 * ## ⚠️ AND `notFuture` IS NOT THE RULE
 *
 * `max` is enforced by the browser and bypassed by any request that does not come from the form.
 * `@IsNotFutureDate` on the api is the half that holds, and it shares its constant with
 * `parseHistoricalInstant`. Both exist because the picker is where a reader finds out.
 */

export interface DateFieldProps extends DataAttributes {
  label: string;
  value: string;
  onChange: (next: string) => void;
  /** Her sentence for this field, from the dictionary. Rendered UNDER the control. */
  error?: string | null;
  /** Caps the control at the reader's own today — decision 172 row ٢٠. */
  notFuture?: boolean;
  /** An explicit floor, e.g. an endorsement's cover start. */
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  hint?: string;
  testId?: string;
  style?: CSSProperties;
}

export function DateField({
  label,
  value,
  onChange,
  error,
  notFuture = false,
  min,
  max,
  required,
  disabled,
  hint,
  testId,
  style,
  ...dataAttributes
}: DateFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  /*
   * ⚠️ AN EXPLICIT `max` WINS OVER `notFuture`. A field that is both «not in the future» and
   * «not after the cover ends» has one ceiling, and it is the earlier of the two — which the
   * CALLER knows and this component does not. Silently overwriting a caller's `max` with today
   * would widen a ceiling somebody set deliberately.
   */
  const ceiling = max ?? (notFuture ? todayForDateInput() : undefined);

  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ');

  return (
    <div style={style ? { ...dateFieldWrap, ...style } : dateFieldWrap} {...dataAttributes}>
      {/* LABEL ABOVE THE FIELD, ALWAYS — owner message 65 §2. */}
      <label htmlFor={id} style={dateFieldLabel}>
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        min={min}
        max={ceiling}
        required={required}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        data-testid={testId}
        data-date-max={ceiling}
        style={dateFieldInput}
      />
      {hint ? (
        <p id={hintId} style={dateFieldHint}>
          {hint}
        </p>
      ) : null}
      {/* The echo of what the control understood, in the shape decision 156 ruled. */}
      <DateEcho value={value} />
      {/* Her sentence, under the field. ⛔ Not beside it, and ⛔ not a second error path. */}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
