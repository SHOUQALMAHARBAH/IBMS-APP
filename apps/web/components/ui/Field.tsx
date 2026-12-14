'use client';

import { useId } from 'react';
import type { CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

import { formatDate, formatPeriodLabel } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { echoStyle, fieldErrorStyle } from './field.styles';
import { useFieldError } from './form-errors';

/*
 * Form field primitives.
 *
 * The error text is wired to the control with `aria-describedby` and
 * `aria-invalid` rather than merely rendered next to it, so the message a
 * sighted user reads is the same one a screen-reader user hears — the
 * directive's "name the exact field and the exact problem" (§2) only holds
 * if the association is real.
 */
/**
 * THE ONE CONTROL APPEARANCE, exported so the picker can wear it too.
 *
 * `EntitySearch` rendered a bare `<input>` with no style at all and therefore the browser's own
 * control chrome — beside one of these, two controls from two different applications, and on a
 * dark screen a light UA-painted box. Exporting it is what makes "an input looks like an input"
 * one fact rather than two.
 */
export const CONTROL: CSSProperties = {
  width: '100%',
  padding: 'var(--space-2) var(--space-3)',
  fontFamily: 'inherit',
  fontSize: 'var(--text-base)',
  color: 'var(--ink-primary)',
  background: 'var(--surface-card)',
  border: '1px solid var(--border-default)',
  borderRadius: 'var(--radius-md)',
  minHeight: '2.25rem',
  transition: 'border-color var(--transition-fast), box-shadow var(--transition-fast)',
};

function controlStyle(invalid: boolean, extra?: CSSProperties): CSSProperties {
  return { ...CONTROL, ...(invalid ? { borderColor: 'var(--danger-border)' } : null), ...extra };
}

/**
 * A hint's appearance and its id, in ONE place.
 *
 * Exported because NOT ONE of the nine sites the owner wrote hints for goes through `Field` --
 * every one is a raw `<label>` wrapper -- so without this each would hand-roll a `<p>` and the
 * product would have nine answers to what guidance looks like. The caller supplies the `id` and
 * points its control's `aria-describedby` at it: the association has to be real, which is the same
 * reason `Field` wires its error text rather than merely rendering it beside the control.
 */
export function Hint({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
      {children}
    </p>
  );
}

/**
 * The date the system UNDERSTOOD, echoed back under the field.
 *
 * `<input type="date">` renders its placeholder in the user agent's own order, which on this
 * machine is MONTH-FIRST: `03/04` meaning 3 April is stored as 4 March, a valid date that is
 * silently wrong. A hint cannot carry the format -- the format is not ours and differs per
 * machine -- so the echo shows what was read instead of claiming what to type.
 *
 * `aria-hidden` and deliberately NOT in `aria-describedby`: the input already announces its own
 * value, so an echo in the accessibility tree is the same fact twice on every focus.
 */
export function DateEcho({ value }: { value: string }) {
  const { language } = useLanguage();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) {
    return null;
  }
  // LOCAL midnight, never `new Date(value)`: that is UTC midnight, and `toLocaleDateString`
  // renders in local time, so west of UTC the echo would show the day before -- an off-by-one in
  // the one control whose whole job is confirming which day was understood.
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) {
    return null;
  }
  return (
    <p
      aria-hidden="true"
      data-date-echo={value}
      style={echoStyle}
    >
      {formatDate(d, language)}
    </p>
  );
}

/**
 * «يوم/شهر/سنة» in the order THIS BROWSER draws a date in — row 1 of message 73.
 *
 * ## 🔴 WHY A COMPUTED ORDER AND NOT THE SHIPPED STRING AS IT STANDS
 *
 * `dashDatePlaceholder` is «سنة-شهر-يوم», which describes the VALUE a date input carries
 * (`YYYY-MM-DD`) and not necessarily the order its segments are DRAWN in — on this machine the
 * native control draws month first. A placeholder claiming an order the browser does not use
 * would replace an English wrong answer with an Arabic one.
 *
 * ⟶ `Intl.DateTimeFormat()` with NO locale resolves the browser's own, which is exactly what the
 *   native control follows; `formatToParts` gives the order AND the separator. The three words are
 *   SLICED from the shipped string rather than written (decision 180 ruling 1).
 *
 * ⛔ Returns `null` if the slice does not yield three parts, so a dictionary edit that changed that
 *   string's shape loses the placeholder rather than rendering «undefined/undefined/undefined».
 */
export function localDateOrderPlaceholder(shipped: string): string | null {
  const words = shipped.split('-').map((w) => w.trim());
  if (words.length !== 3 || words.some((w) => w.length === 0)) return null;
  const [year, month, day] = words;
  const byType: Record<string, string> = { year, month, day };
  try {
    const parts = new Intl.DateTimeFormat().formatToParts(new Date(2026, 2, 4));
    const out = parts
      .map((p) =>
        p.type === 'literal' ? p.value : (byType[p.type] ?? ''),
      )
      .join('');
    return out.trim().length > 0 ? out : null;
  } catch {
    // A runtime with no `Intl` still gets the shipped string, which is better than nothing.
    return shipped;
  }
}

/**
 * The echo for a MONTH control — the same contract as `DateEcho`, for a value with no day in it.
 *
 * ⚠️ IT IS A SEPARATE FUNCTION BECAUSE `DateEcho` RETURNS `null` FOR A MONTH. Its matcher is
 * `YYYY-MM-DD`, so handing it `2027-03` renders nothing — the echo silently absent on exactly the
 * control that needs it most, since a month picker's own display is the browser's and so is its
 * order.
 *
 * ## 🔴 AND IT CALLS `formatPeriodLabel`, WHICH `check:date-formatting` IS WHAT FOUND
 *
 * The first version formatted the month itself — `toLocaleDateString(language === 'AR' ? 'ar-JO' :
 * 'en-GB', { month: 'long' })` — and the gate refused the branch by name: **a full region tag
 * switches every numeral to EASTERN Arabic-Indic**, which owner decision 146 ruling 1 rules against
 * («كل رقم مكتوب في نصوص النظام غربي»). So the echo would have printed «آذار ٢٠٢٧» beside reference
 * numbers written in Western digits on the same screen.
 *
 * ⟶ And the helper it pointed at ALREADY EXISTED and already solves exactly this: `formatPeriodLabel`
 *   takes `'2026-10'`, renders «تشرين الأول 2026», and carries `ar-JO-u-nu-latn` with the whole
 *   argument written beside it. ⛔ A second month formatter here would be a second answer to one
 *   question, free to drift on the digits.
 */
export function MonthEcho({ value }: { value: string }) {
  const { language } = useLanguage();
  const trimmed = value.trim();
  /*
   * ⚠️ THE GUARD IS STILL HERE even though `formatPeriodLabel` returns a malformed label
   * UNCHANGED. That behaviour is right for a label read off the wire — it should be visible as
   * itself — and wrong for an ECHO, whose whole job is to say what the control understood: echoing
   * a half-typed `2026-` back as `2026-` tells the reader nothing and looks like a rendering fault.
   */
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(trimmed)) {
    return null;
  }
  return (
    <p aria-hidden="true" data-month-echo={trimmed} style={echoStyle}>
      {formatPeriodLabel(trimmed, language)}
    </p>
  );
}

/**
 * One field's error, under that field — OWNER DECISION 172, her answer «أ» to question 1.
 *
 * `Field` below already renders an error for the call sites that use it. ⚠️ MEASURED: only 3 of its
 * 26 call sites pass one, and the forms on the demo path are hand-rolled `<label>` + `<input>`
 * pairs rather than `Field` children. Converting those forms to `Field` is a refactor of their
 * markup; carrying her sentence to the reader is not. ⟶ This is the same `<p>` `Field` renders,
 * extractable so a raw form gets the identical appearance and the identical wiring.
 *
 * ## THE WIRING IS THE POINT, NOT THE `<p>`
 *
 * `id` is what the input's `aria-describedby` points at, and the caller must set `aria-invalid` on
 * the input too. Rendering the text NEXT TO a control without that association gives a sighted
 * reader a sentence a screen-reader user never hears — `Field`'s own header says so, and the
 * directive's «name the exact field and the exact problem» only holds if the association is real.
 *
 * `role="alert"` so a sentence appearing after a submit is ANNOUNCED. ⛔ Not `aria-live="polite"`:
 * a refusal is the reason the reader's action did not happen, and waiting for a pause to mention it
 * is how somebody presses the button a second time.
 */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p
      id={id}
      role="alert"
      data-field-error={id}
      style={fieldErrorStyle}
    >
      {children}
    </p>
  );
}

/**
 * Today, in the `YYYY-MM-DD` form `<input type="date" max>` takes — OWNER DECISION 172 §2 item 4.
 *
 * Her ruling: past-event dates (the loss, the survey, and every date that records something that
 * happened) get `max=today` on the client and the same rule on the server. This is the client half.
 *
 * ⚠️ BUILT FROM THE LOCAL CALENDAR, NEVER `toISOString().slice(0, 10)`. That slice is the UTC day,
 * and for the three hours after midnight in Amman it is still YESTERDAY — so a `max` built that way
 * would grey out the reader's own today in the picker, on exactly the night shift most likely to be
 * notifying a loss. The same off-by-one `DateEcho` above exists to prevent, one direction over.
 *
 * ⛔ AND IT IS NOT THE RULE. `max` is enforced by the BROWSER: it greys out the days and refuses the
 * picker, and it is bypassed by any request that does not come from the form. `@IsNotFutureDate` on
 * the api is the half that holds. Both, because the picker is where a reader finds out.
 */
export function todayForDateInput(now: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/*
 * 🔴 AN EXPLICIT `id` AFTER THE `{...fieldProps}` SPREAD ORPHANS THE LABEL — recorded 2026-12-11
 * (message 70 §5), after it cost a debugging round on `/policies`.
 *
 * `Field` generates the id, puts it on its own `<label htmlFor>` and hands it to the control
 * through `fieldProps`. A caller writing `<TextInput {...fieldProps} id="policy-search" />` wins
 * — later props override — so the label points at an id nothing carries and
 * `getByLabel('Search')` finds NOTHING on a screen whose label is plainly on the page.
 *
 * ⚠️ IT IS THE SAME SHAPE AS `IconField`'s RECORDED FAULT: a prop written after the spread is a
 * prop that silently replaces what the primitive put there. ⛔ So a caller never sets `id` — and
 * `aria-describedby`, which must POINT at a caller's own element, is the one attribute that is
 * safe to add, because it adds rather than replaces.
 */
export function Field({
  label,
  hint,
  error,
  name,
  required,
  children,
  style,
}: {
  label: ReactNode;
  /** Guidance shown before the user makes a mistake — cheaper than an error. */
  hint?: ReactNode;
  error?: ReactNode;
  /**
   * The control's `name`, which makes this field self-wiring inside a `Form`.
   *
   * Given it, the field renders the browser-side sentence `Form` collected for that control —
   * decision 172 #3's «{الخانة} مطلوبة.» and its siblings — with no error state threaded through
   * the screen. ⚠️ It must match the `name` on the control this field wraps, because that is what
   * `nativeFieldErrors` keys on; a mismatch shows no sentence rather than the wrong one.
   *
   * ⛔ An explicit `error` prop still WINS. A server refusal is more specific than anything the
   * browser could know (a duplicate licence number, a date the api refuses), so a screen that has
   * one must not have it replaced by a generic required-field line.
   */
  name?: string;
  required?: boolean;
  /** Receives `id`, `aria-invalid` and `aria-describedby`. */
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode;
  style?: CSSProperties;
}) {
  const id = useId();
  const fromForm = useFieldError(name);
  const shown = error ?? fromForm;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = shown ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div style={{ display: 'grid', gap: 'var(--space-1)', ...style }}>
      <label
        htmlFor={id}
        style={{
          fontSize: 'var(--text-sm)',
          fontWeight: 'var(--weight-medium)' as CSSProperties['fontWeight'],
          color: 'var(--ink-secondary)',
        }}
      >
        {label}
        {required ? (
          <span aria-hidden="true" style={{ color: 'var(--danger-ink)', marginInlineStart: '0.15rem' }}>
            *
          </span>
        ) : null}
      </label>
      {children({ id, 'aria-invalid': Boolean(shown), 'aria-describedby': describedBy })}
      {hint && hintId ? <Hint id={hintId}>{hint}</Hint> : null}
      {/*
       * ⚠️ `FieldError`, NOT A LOCAL `<p>` — AND THE DIFFERENCE IS `role="alert"`.
       *
       * This rendered its own paragraph with the same style and no role, while `FieldError` three
       * functions up — extracted from this very component so raw forms could match it — carries
       * the role and says in its own header why: *«a refusal is the reason the reader's action did
       * not happen, and waiting for a pause to mention it is how somebody presses the button a
       * second time»*. ⟶ So the hand-rolled forms announced their errors and the ones using the
       * primitive did not, which is the opposite of the intended direction.
       *
       * Found while wiring decision 172 #3's browser half; fixed here under decision 195 ruling 6.
       */}
      {shown && errorId ? <FieldError id={errorId}>{shown}</FieldError> : null}
    </div>
  );
}

export function TextInput({
  invalid = false,
  style,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input {...rest} style={controlStyle(invalid, style)} />;
}

export function Select({
  invalid = false,
  style,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select {...rest} style={controlStyle(invalid, style)}>
      {children}
    </select>
  );
}

export function TextArea({
  invalid = false,
  style,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea {...rest} style={controlStyle(invalid, { minHeight: '5rem', resize: 'vertical', ...style })} />;
}
