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
import {
  DateEcho,
  FieldError,
  localDateOrderPlaceholder,
  MonthEcho,
  todayForDateInput,
} from './Field';
import { useLanguage } from '../../lib/i18n/language-context';
import { datePlaceholderWrap, datePlaceholderText } from './field.styles';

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
  /**
   * The DTO property this field writes.
   *
   * 🔴 WITHOUT IT A REQUIRED DATE INSIDE A `Form` IS REFUSED WITH NO SENTENCE. `Form` reads the
   * invalid control's `name` to word «{الخانة} مطلوبة.» from its own `labels` map, so a nameless
   * control is one the browser blocks and nothing explains — the «Please fill out this field» in
   * English that decision 172 #3 exists to replace, one step on.
   *
   * ⚠️ OPTIONAL, because the existing caller is `PeriodPicker`, whose two dates are a FILTER and
   * are never submitted: a name there would put an unused field in a form that has none.
   */
  name?: string;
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
  name,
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
      {/*
        🔴 THE BROWSER'S `mm/dd/yyyy` IS HIDDEN WHILE THE FIELD IS EMPTY — row 1 of message 73.
        `globals.css` makes the native segments transparent for `[data-empty='true']:not(:focus)`,
        and this says the same thing in the reader's own words, in the order this browser actually
        draws. ⛔ `pointer-events: none`, so the overlay cannot take a click the control needs.
      */}
      <span style={datePlaceholderWrap}>
        <input
          id={id}
          name={name}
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
          data-empty={value === '' ? 'true' : undefined}
          style={dateFieldInput}
        />
        {value === '' ? <DateOrderPlaceholder /> : null}
      </span>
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

/**
 * A date control for a field whose LABEL is already drawn by `Field`.
 *
 * ## 🔴 WHY THIS EXISTS — OWNER DECISION 199 RULING 2, ITEM 12
 *
 * «Date fields show `mm/dd/yyyy`: use the design-system `DateField` everywhere (sweep all native
 * date inputs).» Measured: 59 `type="date"` sites across 34 files, and most of them are already
 * inside a `Field` — written as `<TextInput type="date">`, which draws the native control and
 * NOTHING ELSE. `DateField` could not be swept onto them, because it draws its own `<label>` and
 * the `Field` around them already has one: two labels for one control.
 *
 * ⟶ So this is `DateField` minus the label: the native input plus the ECHO.
 *
 * ## ⚠️ THE ECHO IS THE WHOLE POINT, AND `DateEcho`'s OWN HEADER SAYS WHY
 *
 * *«`<input type="date">` renders its placeholder in the user agent's own order, which on this
 * machine is MONTH-FIRST: `03/04` meaning 3 April is stored as 4 March, a valid date that is
 * silently wrong. A hint cannot carry the format — the format is not ours and differs per machine
 * — so the echo shows what was read instead of claiming what to type.»*
 *
 * Measured in Chromium while building this: three date inputs on one page with `lang` unset,
 * `lang="en-GB"` and `lang="ar-JO"` rendered IDENTICALLY. The format is the browser's and no page
 * setting reaches it, which is why the answer is to show what was understood rather than to try
 * to change what is asked for.
 *
 * ⛔ AND IT IS STILL `<input type="date">`, for the reason `DateField`'s own header gives: a
 * hand-built calendar would have to invent the Arabic month and weekday vocabulary, which nobody
 * here may do (decision 125, and decision 180's amendment covers refusal sentences, not calendars).
 */
export function DateInput({
  notFuture = false,
  max,
  style,
  ...rest
}: {
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  /** Caps the control at the reader's own today — decision 172 row ٢٠. */
  notFuture?: boolean;
  min?: string;
  max?: string;
  style?: CSSProperties;
} & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange' | 'style'
>) {
  /*
   * ⚠️ AN EXPLICIT `max` WINS OVER `notFuture`, exactly as it does in `DateField` — a field that
   * is both «not in the future» and «not after the cover ends» has ONE ceiling, and it is the
   * earlier of the two, which the caller knows and this component does not.
   */
  const ceiling = max ?? (notFuture ? todayForDateInput() : undefined);
  const empty = String(rest.value ?? '') === '';
  return (
    <>
      <span style={datePlaceholderWrap}>
        <input
          {...rest}
          type="date"
          max={ceiling}
          data-date-max={ceiling}
          data-empty={empty ? 'true' : undefined}
          style={style ? { ...dateFieldInput, ...style } : dateFieldInput}
        />
        {empty ? <DateOrderPlaceholder /> : null}
      </span>
      <DateEcho value={String(rest.value ?? '')} />
    </>
  );
}

/**
 * The reader's own words for a date's three parts, over an empty control.
 *
 * ## 🔴 WHAT IT REPLACES, AND WHY THE OLD HEADERS SAID IT COULD NOT BE DONE
 *
 * §0a of message 73 photographs `mm/dd/yyyy` on an Arabic screen. This file's own header records
 * the measurement that led to leaving it: *«the browser renders the placeholder in ITS OWN order,
 * which no page setting reaches — measured in Chromium with `lang` unset, `en-GB` and `ar-JO`, all
 * three identical»*. That is true, and the conclusion drawn from it was too narrow: a placeholder
 * that cannot be TRANSLATED can be HIDDEN while the field is empty, which is a different thing.
 *
 * ⛔ AND IT IS `aria-hidden`. The control already has its own accessible name from `Field` or from
 * `DateField`'s `<label>`, and a screen reader announces a date input's own format; a second
 * description here would be the same fact twice on every focus — the call `DateEcho` already
 * records one component over.
 */
function DateOrderPlaceholder() {
  const { t } = useLanguage();
  const shape = localDateOrderPlaceholder(t('dashDatePlaceholder'));
  if (shape === null) return null;
  return (
    <span aria-hidden="true" data-date-placeholder={shape} style={datePlaceholderText}>
      {shape}
    </span>
  );
}

/**
 * A MONTH control for a field whose label is already drawn by `Field`.
 *
 * ## 🔴 WHY THIS EXISTS — THE DATE GATE FOUND A FIELD NEITHER PRIMITIVE COULD SERVE
 *
 * `check:native-date-inputs` reads a placeholder's KEY against the dictionary rather than matching
 * the literal, and on its first widened run it named one site: `/planning-export`'s market period,
 * a bare `<input>` carrying `dashMonthPlaceholder` — whose value is `YYYY-MM`. So a reader was
 * typing a month into a text box with no picker, no ceiling and no echo.
 *
 * ⛔ AND `DateInput` IS THE WRONG ANSWER FOR IT. That control asks for a DAY, and the api behind
 * this field takes a month: handing it `2027-03-01` would make the screen ask for a precision the
 * figure does not have, and a reader would then wonder which day of March the export covers.
 *
 * ⟶ `<input type="month">`, which every browser renders with its own month picker in the reader's
 *   own language — the same argument `DateField`'s header makes about not inventing a calendar,
 *   and with the same echo so the reader sees which month was understood.
 *
 * ⚠️ THE ECHO IS A DIFFERENT ONE. `DateEcho` matches `YYYY-MM-DD` and returns `null` for anything
 * else, so a month value renders nothing at all through it. `MonthEcho` is beside it in `Field.tsx`
 * for the same reason the date one is: the value shape and the format belong together.
 */
export function MonthInput({
  max,
  style,
  ...rest
}: {
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  min?: string;
  max?: string;
  style?: CSSProperties;
} & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange' | 'style'
>) {
  return (
    <>
      <input
        {...rest}
        type="month"
        max={max}
        style={style ? { ...dateFieldInput, ...style } : dateFieldInput}
      />
      <MonthEcho value={String(rest.value ?? '')} />
    </>
  );
}
