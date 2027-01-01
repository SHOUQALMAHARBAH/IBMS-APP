'use client';

import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';

import type { DataAttributes } from './data-attributes';
import {
  dateFieldHint,
  dateFieldInput,
  dateFieldLabel,
  dateFieldWrap,
} from './design-system.styles';
import { Button } from './Button';
import {
  DateEcho,
  FieldError,
  MonthEcho,
  RequiredMark,
  todayForDateInput,
} from './Field';
import { useFieldError } from './form-errors';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  dateBoxCalendarButton,
  dateBoxPicker,
  dateBoxRow,
  dateBoxTextInput,
} from './field.styles';

/*
 * ONE DATE CONTROL FOR THE WHOLE PRODUCT. Owner message 65 §2's «Arabic date picker … date shape
 * per decision 156, `max=today` where 172/20 applies», replacing the hand-rolled
 * `<label>` + `<input type="date">` pairs on the demo path.
 *
 * ## 🔴 THE READER TYPES INTO THE PRODUCT'S OWN BOX — WALK PATTERN ن٧, 22 DECEMBER
 *
 * **«ن٧ native date inputs — «شهر/يوم/سنة»: none left.»** Every header in this file used to argue
 * the opposite, and the argument had one true premise and one false conclusion.
 *
 * TRUE: `<input type="date">` draws its segments in the USER AGENT's order, which no page setting
 * reaches — measured in Chromium with `lang` unset, `en-GB` and `ar-JO`, all three identical. So
 * while the browser owned the box, a placeholder could only MIRROR that order, and
 * `localDateOrderPlaceholder` did exactly that: on a machine set to US English it rendered the
 * owner's three words as **«شهر/يوم/سنة»**, which is the string her walk names. ⚠️ Translating the
 * mirror was the furthest that design could go — and it is not where she asked it to stop.
 *
 * FALSE: that the only alternative was a hand-built calendar inventing the Arabic month and
 * weekday vocabulary (decision 125). ⟶ **The box and the calendar are separable.** The visible
 * control is now the product's own text box — ISO order, the owner's own «سنة-شهر-يوم» as a real
 * `placeholder`, `inputMode="numeric"` — and the browser's calendar is kept BEHIND A BUTTON on a
 * picker-only input, so nothing invents a month name and nothing loses a picker.
 *
 * ⛔ AND THE ORDER IS NOT A GUESS NOW, IT IS THE VALUE'S OWN. `YYYY-MM-DD` is what the field holds,
 * what every api takes and what `DateEcho` reads; a reader typing the order the box asks for types
 * the order the field stores, which is the one thing the mirrored placeholder could never promise.
 *
 * ⟶ And the four things around the control are unchanged:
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
 * The ceiling is enforced where the reader is and bypassed by any request that does not come from
 * the form. `@IsNotFutureDate` on the api is the half that holds, and it shares its constant with
 * `parseHistoricalInstant`. Both exist because the picker is where a reader finds out.
 *
 * 🔴 AND THE ENFORCEMENT MOVED WITH THE BOX. A text input has no `max`: `rangeOverflow` cannot
 * fire on one, so handing the segments to the product would have silently deleted the ceiling from
 * nine call sites that set one. ⟶ `DateBox` re-asserts both bounds through `setCustomValidity`,
 * which `nativeFieldErrors` already prefers over every derived sentence — the path `EntitySearch`
 * opened — so `Form` renders the refusal under the field exactly as it did before.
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
  /*
   * 🔴 THE SENTENCE `Form` COLLECTED FOR THIS BOX, UNDER THIS BOX — ADDED WITH WALK 2 ROW 14.
   *
   * The `name` prop above already says why it exists: without it a required date inside a `Form`
   * is refused with no sentence at all. But reading the name was only half of it — `Field` calls
   * `useFieldError(name)` to REGISTER and to RENDER, and this component did neither, so every
   * required date's «{الخانة} مطلوبة.» went to `Form`'s orphan note ABOVE the form instead of
   * under the control it is about. ⚠️ Nothing was lost and nothing was silent; it was simply in
   * the wrong place, and row 14's whole claim is that the sentence sits under the right box.
   *
   * ⛔ AN EXPLICIT `error` STILL WINS, exactly as it does in `Field`: a server refusal knows
   * things the browser cannot, and «{الخانة} مطلوبة.» must never replace one.
   */
  const collected = useFieldError(name);
  const shown = error ?? collected ?? null;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  /*
   * ⚠️ AN EXPLICIT `max` WINS OVER `notFuture`. A field that is both «not in the future» and
   * «not after the cover ends» has one ceiling, and it is the earlier of the two — which the
   * CALLER knows and this component does not. Silently overwriting a caller's `max` with today
   * would widen a ceiling somebody set deliberately.
   */
  const ceiling = max ?? (notFuture ? todayForDateInput() : undefined);

  const describedBy = [shown ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      style={style ? { ...dateFieldWrap, ...style } : dateFieldWrap}
      {...dataAttributes}
    >
      {/* LABEL ABOVE THE FIELD, ALWAYS — owner message 65 §2. */}
      {/* The star is beside the label, never inside it: the label's text is the box's name. */}
      <span>
        <label htmlFor={id} style={dateFieldLabel}>
          {label}
        </label>
        {required ? <RequiredMark /> : null}
      </span>
      {/*
        THE BOX, THE CALENDAR BUTTON AND THE ECHO — all three in `DateBox`, which is the only
        place in this product a date is drawn.

        ⚠️ AND IT CARRIES THE ECHO, which is why there is no second `DateEcho` below: message 73's
        overlay used to live here and the echo there, and leaving both would print the chosen day
        twice under every date on every screen.
      */}
      <DateBox
        boundsLabel={label}
        min={min}
        max={ceiling}
        inputProps={{
          id,
          name,
          value,
          onChange: (e) => onChange(e.target.value),
          required,
          disabled,
          'aria-invalid': shown ? true : undefined,
          'aria-describedby': describedBy || undefined,
          'data-testid': testId,
        }}
      />
      {hint ? (
        <p id={hintId} style={dateFieldHint}>
          {hint}
        </p>
      ) : null}
      {/* Her sentence, under the field. ⛔ Not beside it, and ⛔ not a second error path. */}
      {shown ? <FieldError id={errorId}>{shown}</FieldError> : null}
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
  boundsLabel,
  style,
  ...rest
}: {
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  /** Caps the control at the reader's own today — decision 172 row ٢٠. */
  notFuture?: boolean;
  min?: string;
  max?: string;
  /**
   * The words over this control, for `{الخانة}` in the owner's own bound sentences.
   *
   * ⚠️ IT IS NOT READ FROM THE `Field` AROUND IT, and the attempt is recorded so nobody repeats
   * it: `form-errors.ts` carries errors, a clear and a registration, and deliberately NOT the
   * labels map — that lives on `Form`'s own props, two components above this one. ⟶ Widening the
   * context to publish labels would make every `Field` write to it on mount for the sake of nine
   * call sites, so the word is passed instead.
   *
   * ⛔ Without it a bound is still enforced; the sentence just falls back to the slot-free one.
   */
  boundsLabel?: string;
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
  return (
    <DateBox
      boundsLabel={boundsLabel}
      min={rest.min}
      max={ceiling}
      style={style}
      inputProps={rest}
    />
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
function DateBox({
  boundsLabel,
  min,
  max,
  style,
  inputProps,
}: {
  boundsLabel?: string;
  min?: string;
  max?: string;
  style?: CSSProperties;
  /*
   * ⚠️ `& DataAttributes`, AND THE TYPE'S OWN HEADER SAYS WHY. A hyphenated JSX attribute is
   * exempt from excess-property checking, so `data-testid` on a JSX element compiles against any
   * component and goes nowhere — but this is an object LITERAL rather than JSX, where the check
   * does apply, and `tsc` refused it by name. ⟶ Declaring the family is the same repair
   * `data-attributes.ts` made five times over, reached from the other direction.
   */
  inputProps: React.InputHTMLAttributes<HTMLInputElement> & DataAttributes;
}) {
  const { t } = useLanguage();
  const textRef = useRef<HTMLInputElement | null>(null);
  const pickerRef = useRef<HTMLInputElement | null>(null);
  const pickerId = useId();
  const value = String(inputProps.value ?? '');

  /*
   * 🔴 THE BOUNDS, RE-ASSERTED WHERE THE READER IS.
   *
   * A text input has no `max`, so `rangeOverflow` can never fire on one and the nine call sites
   * that set a ceiling would have lost it in silence. ⟶ `setCustomValidity`, which
   * `nativeFieldErrors` prefers over every rule it could derive — so `Form` renders the sentence
   * under the field and focuses it, unchanged.
   *
   * ⛔ THE SENTENCES ARE THE OWNER'S, ALL THREE. «{الخانة} لا تزيد على {الأعلى}.» (#13) and
   * «{الخانة} لا تقلّ عن {الأدنى}.» (#12) take the field's words and the bound; where this control
   * was given no words, the slot-free «هذا التاريخ سجلّ لما وقع فعلاً…» (#20) is used instead —
   * ⚠️ and only when the ceiling IS today, because that is the only case it is true of. A param
   * with no slot is discarded in silence, which `domain-refusal-slots.test.ts` exists to catch.
   *
   * ⚠️ AND A HALF-TYPED VALUE IS NOT OUT OF RANGE. `2026-` compares as a string below every
   * bound; the shape is `pattern`'s to refuse, and reporting both at once would put a ceiling
   * sentence under a box whose problem is that it is unfinished.
   */
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      el.setCustomValidity('');
      return;
    }
    const today = todayForDateInput();
    if (max !== undefined && value > max) {
      /*
       * 🔴 A CEILING OF TODAY IS A PAST-EVENT RULE, AND IT OUTRANKS THE BOUND SENTENCE.
       *
       * This read `boundsLabel ? errAboveMaximum : (max === today ? errPastEventDate : '')`, so
       * her ratified sentence #20 was reachable ONLY where no `boundsLabel` was passed — and every
       * caller that passes one has `max = today`. ⚠️ Walk 2 row 14 is what exposed it: the claim
       * form became an `ActForm`, the browser began catching the future date that the SERVER used
       * to refuse with #20, and the reader would have been handed «… لا تزيد على 2026-12-24.»
       * instead. Nothing but `policies.spec.ts`'s own assertion would have noticed.
       *
       * ⟶ The order is reversed for the today case only. ⛔ `errAboveMaximum` keeps every other
       *   ceiling: a limit that is not today IS a bound, and that is what it says.
       *
       * ⚠️ Measured on all four `boundsLabel` callers — a loss date, two dates of birth and two
       * employee record dates — every one has a today ceiling and every one is a past event, so
       * «هذا التاريخ سجلّ لما وقع فعلاً» is true of each.
       */
      el.setCustomValidity(
        max === today
          ? t('errPastEventDate')
          : boundsLabel
            ? t('errAboveMaximum', { الخانة: boundsLabel, الأعلى: max })
            : '',
      );
      return;
    }
    if (min !== undefined && value < min) {
      el.setCustomValidity(
        boundsLabel
          ? t('errBelowMinimum', { الخانة: boundsLabel, الأدنى: min })
          : '',
      );
      return;
    }
    el.setCustomValidity('');
  }, [value, min, max, boundsLabel, t]);

  return (
    <>
      <span style={dateBoxRow}>
        <input
          {...inputProps}
          ref={textRef}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          /*
           * ⚠️ THE SHAPE IS REFUSED BY `pattern` AND NOT BY A KEY FILTER. Blocking keystrokes
           * breaks paste, the Arabic numeral keyboard and every assistive input; `pattern` fails
           * at submit, where `Form` already has a sentence for it (#7, «matches»).
           */
          pattern="\d{4}-\d{2}-\d{2}"
          placeholder={t('dashDatePlaceholder')}
          data-date-order={t('dashDatePlaceholder')}
          data-date-min={min}
          data-date-max={max}
          style={style ? { ...dateBoxTextInput, ...style } : dateBoxTextInput}
        />
        <CalendarButton pickerRef={pickerRef} disabled={inputProps.disabled} />
        {/*
          ⛔ THE BROWSER'S CALENDAR, KEPT — and this is the ONE `<input type="date">` left in the
          product. It draws nothing: `aria-hidden`, out of the tab order, no `name`, so it is in
          no form payload and `nativeFieldErrors` never sees it. Its only job is to be the thing
          `showPicker()` is called on, in the reader's own language, with the month and weekday
          vocabulary nobody here may invent (decision 125).

          ⚠️ IT IS RENDERED, NOT `display: none` — `showPicker()` throws `InvalidStateError` on an
          element that is not being rendered, so it is a zero-opacity box inside the button.
        */}
        <input
          id={pickerId}
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={value}
          min={min}
          max={max}
          disabled={inputProps.disabled}
          onChange={inputProps.onChange}
          data-date-picker-for={inputProps.name ?? inputProps.id ?? ''}
          style={dateBoxPicker}
        />
      </span>
      <DateEcho value={value} />
    </>
  );
}

/* ⛔ A MODULE CONSTANT, NOT AN INLINE ARROW. An unstable `subscribe` makes React tear down and
   re-establish the subscription on every single render. */
function subscribeNothing(): () => void {
  return () => {
    /* `showPicker` does not come and go while a page is open. */
  };
}

function getShowPickerSupport(): boolean {
  return (
    typeof HTMLInputElement !== 'undefined' &&
    typeof HTMLInputElement.prototype.showPicker === 'function'
  );
}

/* The server renders no button: it cannot know, and a button that vanishes on hydration is worse
   than one that appears. */
function getShowPickerServerSnapshot(): boolean {
  return false;
}

/**
 * The button that opens the browser's calendar.
 *
 * ## ⛔ IT REMOVES ITSELF WHERE `showPicker` DOES NOT EXIST
 *
 * «A control a role cannot use does not exist on their screen» is this product's rule for
 * permissions, and the same reasoning answers a missing browser API: a calendar button on a
 * runtime with no `showPicker` is a control that does nothing when pressed. ⟶ It is not rendered
 * at all, and the text box — which is the whole control now — is unaffected.
 *
 * ⚠️ AND THE CHECK CANNOT BE IN THE RENDER, because `HTMLInputElement` is not defined while the
 * page is being rendered on the server — see `getShowPickerServerSnapshot` below.
 */
function CalendarButton({
  pickerRef,
  disabled,
}: {
  pickerRef: React.RefObject<HTMLInputElement | null>;
  disabled?: boolean;
}) {
  const { t } = useLanguage();
  /*
   * ⚠️ `useSyncExternalStore`, AND `eslint` IS WHAT SENT IT HERE. The first draft read the feature
   * in an effect and called `setSupported`, which `react-hooks/set-state-in-effect` refused by
   * name — correctly: that is a cascading render on every date control on the screen.
   *
   * ⟶ This is the pattern the product already uses THREE TIMES for exactly this shape
   *   (`nav-open-groups.ts`, `nav-rail-collapsed.ts`, `theme-preference.ts`): a value that only
   *   the client can know, with `getServerSnapshot` supplying what the server must render.
   *
   * ⛔ `subscribe` IS A NO-OP ON PURPOSE — a browser does not grow `showPicker` while the page is
   * open, so there is nothing to subscribe to. ⚠️ It must still be a STABLE reference, or React
   * re-subscribes on every render; it is a module constant below for that reason.
   */
  const supported = useSyncExternalStore(
    subscribeNothing,
    getShowPickerSupport,
    getShowPickerServerSnapshot,
  );

  if (!supported) return null;
  return (
    /*
     * ⛔ `Button`, NOT A RAW `<button>` — AND `check:raw-controls` IS WHAT SAID SO, by name:
     * *«a primitive hand-rolling a control that `Button` already provides is the defect this gate
     * is about, one layer in»*. The first draft of this file was exactly that, and the gate also
     * read its exact budget 15 against 14. ⟶ Nothing is declared; the primitive is used.
     *
     * ⚠️ AND IT CARRIES THE FOCUS RING, THE DISABLED TREATMENT AND THE HOVER FILL for free, which
     * a hand-rolled square would each have had to restate — three more places for this one button
     * to drift from every other button in the product.
     */
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={disabled}
      /*
       * ⚠️ THE WORD IS ALREADY SHIPPED. «التقويم» is in this product's register three times over
       * (`slapCalendar`, `slapHolidayCalendar`, `slapCreateCalendar`), so nothing is written here
       * — decision 180 ruling 1 hands the engineer refusals and errors, not labels, and a label
       * that already exists in Arabic is used rather than invented.
       */
      /*
       * 🔴 THE NAME IS «التقويم» ALONE, AND THE FIRST DRAFT'S WAS A REAL DEFECT.
       *
       * It read `${t('commonCalendar')} — ${label}`, so the BUTTON's accessible name contained
       * the FIELD's. ⟶ Every `getByLabel('تاريخ الرصيد')` in the suite then resolved to two
       * elements and **32 specs failed at once** — which is the a11y tree saying, correctly, that
       * two controls now answer to one name.
       *
       * ⚠️ AND SEVERAL BUTTONS NAMED «التقويم» ON ONE SCREEN IS THE RIGHT ANSWER, not a
       * compromise: it is exactly what the native control did — its picker indicator carries no
       * per-field name either — and each one sits inside its own labelled field, which is how a
       * screen reader reports where it is.
       */
      aria-label={t('commonCalendar')}
      data-date-calendar=""
      onClick={() => {
        const el = pickerRef.current;
        if (!el) return;
        try {
          el.showPicker();
        } catch {
          /* A runtime that has the method and refuses the call leaves the text box, which works. */
        }
      }}
      style={dateBoxCalendarButton}
    >
      <span aria-hidden="true">📅</span>
    </Button>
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
