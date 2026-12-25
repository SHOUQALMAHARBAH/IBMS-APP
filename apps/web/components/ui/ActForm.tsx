'use client';

import type { CSSProperties, ReactNode } from 'react';

import { Button, type ButtonSize, type ButtonVariant } from './Button';
import { actFormSubmits } from './design-system.styles';
import type { DataAttributes } from './data-attributes';
import { Form } from './Form';
import type { FieldLabels } from '../../lib/i18n/field-error';

/*
 * 🔴 THE ONE WAY AN ACT WITH FIELDS IS BUILT — WALK 2 ROW 14, 24 DECEMBER 2026.
 *
 * What the coordinator read, on four buttons in a row, and the sentence that makes it a gate:
 *
 *   > «**زرّ معطَّل بشكل زرّ شغّال، وبلا سبب:** «الإبلاغ عن مطالبة» · «تسجيل وتعيين المُقيِّم» ·
 *   >  «إرسال المستند» · «إرسال للتقييم» كلها زرقاء كاملة، تُضغَط ولا يحدث شيء ولا جملة. **والنمط
 *   >  عام**»
 *
 * MEASURED across `apps/web`: **55 controls** gated on a field being empty — 34 of them a raw
 * `<button disabled={…}>`, which paints no inert shape at all, so it looks exactly like a button
 * that works.
 *
 * ## ⟶ AND THE OWNER NAMED THE ANSWER RATHER THAN LEAVING IT OPEN
 *
 * Message 78 row 11: *«Follow the staff registration form, which already does it right: the
 * button works, each missing field shows its own sentence, and focus goes to the first one.»*
 *
 * That form is `Form` + `Field`, and the three things it does are already built:
 *
 *   1. `noValidate`, so the browser raises no English bubble;
 *   2. `checkValidity()` on submit, and her «{الخانة} مطلوبة.» under each failing control
 *      (decision 172 #3), with the summary line from the second (decision 176);
 *   3. focus on the first invalid control, scrolled so its label and its sentence stay together.
 *
 * ⟶ So an EMPTINESS CHECK HAS NO BUSINESS IN `disabled`. The field's own `required` is the
 *   statement of it, and the form is what turns that into a sentence under the right box.
 *
 * ## WHAT THIS COMPONENT ADDS OVER `Form` + `Button`
 *
 * Nothing behavioural — it is the two of them, assembled once. What it adds is that the assembly
 * cannot be got wrong fifty-five times: the submit is `type="submit"` (not an `onClick` that
 * bypasses validation), the busy word and the act word are one prop, and `blockedReason` is the
 * only way left to disable it — so a reason is structurally required wherever one is given.
 *
 * ## ⛔ `blockedReason` IS FOR THE OTHER KIND OF REASON, AND ONLY THAT
 *
 * Owner message 78 row 11's last sentence: *«Where a button is disabled for another reason, such
 * as a missing permission or a finished state, it says that reason instead.»*
 *
 * ⟶ A missing permission, a record already closed, a pair of rows the payload would collapse —
 *   facts the BROWSER cannot express as a field constraint. ⛔ NEVER «a box is empty», which is
 *   what `required` says and `check:silent-disabled-buttons` refuses here.
 *
 * ⚠️ AND IT RENDERS AS `aria-disabled` RATHER THAN `disabled`, which is `Button`'s own contract
 * for a reason: a `disabled` control is removed from the tab order, so its reason is unreachable
 * by the one reader most likely to need it.
 */

export interface ActFormProps extends DataAttributes {
  /**
   * Every field this form draws, by `name`.
   *
   * ⚠️ ONE MAP, and walk 2 row 53 is why it is said out loud here: the provider registration
   * screen held two — twenty-six labels for the browser's refusals and two for the server's — and
   * twenty-four fields the api refused were told «أكمل هذه الخانة» on a field they had filled.
   */
  labels: FieldLabels;
  /** Runs only when every control in the form passes `checkValidity()`. */
  onValidSubmit?: () => void | Promise<void>;
  /** The fields. ⛔ Each one a `Field` carrying the `name` its label is keyed by. */
  children: ReactNode;
  /** The act's own word, e.g. «سجِّل القبض». ⛔ Never «حفظ» where the act has a name. */
  submitLabel?: string;
  /** What the button says while the act is in flight. Absent leaves the label unchanged. */
  busyLabel?: string;
  /**
   * 🔴 TWO OR MORE ACTS OVER ONE SET OF FIELDS — and `ClaimCard`'s adjuster stamps are why.
   *
   * «سجِّل المعاينة» and «سجِّل التحرّي» share ONE completion-date box and are two different
   * writes. ⛔ Two forms would mean two copies of that box, and two `onClick` handlers outside a
   * form would mean neither is validated — which is the defect this component exists to remove.
   *
   * ⟶ One form, several submits, told apart by the browser's own `submitter`. ⚠️ `name`/`value`
   *   on a submit button is HTML's mechanism for exactly this and needs no state.
   *
   * ⛔ `submits` AND `submitLabel` ARE MUTUALLY EXCLUSIVE — `tsc` cannot express that, so the
   * component asserts it: giving both would draw a nameless extra button.
   */
  submits?: readonly {
    /** What the browser reports as the submitter. ⛔ Must be unique within the form. */
    value: string;
    label: string;
    busyLabel?: string;
    /** See `blockedReason`: a reason the browser cannot express, e.g. «already recorded». */
    blockedReason?: string | null;
    variant?: ButtonVariant;
    testId?: string;
  }[];
  /** Which act was pressed, for the multi-submit form. */
  onValidSubmitValue?: (value: string) => void | Promise<void>;
  busy?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** See the header: a reason the BROWSER cannot express. ⛔ Never «a box is empty». */
  blockedReason?: string | null;
  /**
   * The server's sentence per field, where the screen holds one — `useFieldErrors().fieldError`.
   *
   * ⚠️ It WINS over anything the browser could know, which is `useFieldError`'s stated precedence
   * and had nothing to order on the two wizards until walk 2 row 53.
   */
  serverError?: (field: string) => string | undefined;
  /** Anything that belongs after the fields and before the button — a note, a sub-total. */
  footer?: ReactNode;
  style?: CSSProperties;
  submitTestId?: string;
  /**
   * Data attributes for the SUBMIT button itself — `{ 'data-record-receipt': invoice.id }`.
   *
   * 🔴 ADDED BECAUSE A SHIPPED HOOK MOVED WITH THE BUTTON AND FOUR SPECS NAME IT. The invoice
   * collection row carried `data-record-receipt={invoice.id}` on the raw `<button>` walk 2 row 14
   * removed, and `success-messages.live.spec.ts` waits twenty seconds for it — a live failure that
   * reads as «the control is gone» rather than «its attribute moved».
   *
   * ⛔ The four specs are NOT rewritten to follow it. Their claim is unchanged and only the
   * element's spelling changed; editing a test to follow a refactor is how a hook several screens
   * share drifts one caller at a time. ⚠️ `submitTestId` stays separate because a `data-testid` is
   * what a NEW act is found by, and these are what the OLD ones already name.
   */
  submitAttributes?: Record<string, string>;
}

export function ActForm({
  labels,
  onValidSubmit,
  children,
  submitLabel,
  busyLabel,
  submits,
  onValidSubmitValue,
  busy = false,
  variant,
  size,
  blockedReason = null,
  serverError,
  footer,
  style,
  submitTestId,
  submitAttributes,
  ...dataAttributes
}: ActFormProps) {
  /*
   * ⛔ ONE SHAPE OR THE OTHER, ASSERTED. `tsc` cannot express «exactly one of these two», and a
   * caller giving both would draw a nameless extra button beside the named ones — which is the
   * class of defect a primitive must not let a caller reach.
   */
  if ((submits === undefined) === (submitLabel === undefined)) {
    throw new Error(
      'ActForm takes either `submitLabel` or `submits`, never both and never neither.',
    );
  }

  return (
    <Form
      labels={labels}
      serverError={serverError}
      onValidSubmit={(event) => {
        /*
         * ⚠️ THE BROWSER NAMES THE BUTTON THAT SUBMITTED. `SubmitEvent.submitter` is how one form
         * carries several acts without any state of its own — and it is read from the NATIVE
         * event, because React's synthetic event does not carry it.
         */
        if (submits && onValidSubmitValue) {
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          const value =
            submitter instanceof HTMLButtonElement ? submitter.value : '';
          void onValidSubmitValue(value);
          return;
        }
        void onValidSubmit?.();
      }}
      style={style}
      {...dataAttributes}
    >
      {children}
      {footer}
      {/*
        ⛔ `type="submit"` AND NOT AN `onClick`. An `onClick` reaches the handler whatever the
        fields hold — which is how a form comes to post an empty box — and it also means the
        Enter key does nothing. The whole mechanism hangs on the form's own submit event.

        ⚠️ AND `disabled` IS DRIVEN BY `busy` OR A STATED REASON, never by a field. The field's
        `required` is what refuses an empty one, and `Form` is what words it.
      */}
      {submits ? (
        <div style={actFormSubmits}>
          {submits.map((act) => (
            <Button
              key={act.value}
              type="submit"
              name="act"
              value={act.value}
              variant={act.variant ?? variant}
              size={size}
              disabled={busy || (act.blockedReason ?? null) !== null}
              disabledReason={act.blockedReason ?? undefined}
              data-testid={act.testId}
              data-act-submit={act.value}
            >
              {busy && act.busyLabel ? act.busyLabel : act.label}
            </Button>
          ))}
        </div>
      ) : (
        <Button
          type="submit"
          variant={variant}
          size={size}
          disabled={busy || blockedReason !== null}
          disabledReason={blockedReason ?? undefined}
          data-testid={submitTestId}
          data-act-submit=""
          {...submitAttributes}
        >
          {busy && busyLabel ? busyLabel : submitLabel}
        </Button>
      )}
    </Form>
  );
}
