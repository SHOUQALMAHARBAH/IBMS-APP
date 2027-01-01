'use client';

import {
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import {
  fieldSummaryLine,
  focusFirstInvalidField,
  nativeFieldErrors,
  type FieldLabels,
} from '../../lib/i18n/field-error';
import { onEditedField, withoutFields } from '../../lib/i18n/edited-field';
import { bringIntoView } from './bring-into-view';
import { Note } from './Panels';
import { orphanListStyle } from './form.styles';
import { formInteractiveFieldsetStyle } from './design-system.styles';
import { FormErrors, type FormErrorState } from './form-errors';
import type { DataAttributes } from './data-attributes';
import { SavesWithPaper } from './save-with-paper';
import {
  subscribeUnsavedPapers,
  unsavedPapersWithin,
} from '../../lib/paper/unsaved-papers';

/*
 * THE FORM, AND IT EXISTS TO KILL ONE ENGLISH SENTENCE — «Please fill out this field».
 *
 * Owner decision 172 #3 ratified the replacement and names the bubble in its own row:
 * *«خانة إجبارية فاضية (ومكان «Please fill out this field»)»* → **«{الخانة} مطلوبة.»** Her walk of
 * 10 December reports it still showing: *«و لسا بتطلع رسالة please fill out this field. لما ما
 * اعبي اي خانة»*.
 *
 * ## 🔴 WHY THE RATIFIED SENTENCE NEVER REACHED A READER, MEASURED
 *
 * `lib/i18n/field-error.ts` has translated field refusals since message 62 — but only ones that
 * came back from the SERVER as a 422. The browser's own constraint validation fires BEFORE the
 * request: a form with a `required` control and no `noValidate` never reaches its `onSubmit`
 * handler at all. Measured across the tree: **111 form elements, 0 with `noValidate`, 312
 * `required` sites, and 0 `.tsx` files reading `errRequired`.** ⟶ The sentence shipped and the
 * browser's English is what every reader actually got.
 *
 * ## WHAT IT DOES, IN HER OWN RULING'S ORDER
 *
 * Decision 172 question أ.1, answer أ (her recommendation): *«تحت الخانة الغلط نفسها، ولو في أكثر
 * من خانة غلط، سطر فوق النموذج «في خانات تحتاج تصحيح»»*.
 *
 *   1. `noValidate`, so the browser raises nothing.
 *   2. On submit it asks the browser whether the form is valid anyway — ⚠️ `checkValidity()` still
 *      WORKS under `noValidate`; that attribute suppresses the UI and the automatic blocking, not
 *      the validity state. So the rules stay declared in the markup where they belong, and only
 *      the words change hands.
 *   3. Each failing control gets her sentence under it, keyed on the control's `name`.
 *   4. TWO OR MORE failing, and a line goes above the form — `fieldSummaryLine`'s own threshold,
 *      which is already decision 176's.
 *   5. Focus moves to the first invalid control, through `focusFirstInvalidField`, which keys on
 *      `aria-invalid` and centres the control so its label and its sentence stay together.
 *
 * ⚠️ AND THE SUMMARY SENTENCE IS NOT «في خانات تحتاج تصحيح». That phrase is from her QUESTION;
 * what she ratified is «بعض الخانات تحتاج تصحيحاً.», which `errSomeFieldsNeedCorrecting` already
 * carries and `decision-176.strings.test.ts` pins. A guess at the question's wording would have
 * shipped a sentence she did not write — that file's own comment records it.
 *
 * ## ⛔ WHAT IT DOES NOT DO
 *
 * It writes no Arabic — every sentence comes from `field-error.ts`, which renders decision 172's
 * ratified rows. And it does not validate anything itself: the rules are `required`, `minlength`,
 * `type="email"` and the rest, declared on the controls, so there is no second set of rules to
 * drift from the markup. ⛔ It is NOT a replacement for the server's validation either — the
 * server refuses independently, and this only stops a reader being told off in English before the
 * request is even sent.
 */

export interface FormProps extends DataAttributes {
  /**
   * Field name → the reader's own label for it, for «{الخانة} مطلوبة.».
   *
   * ⚠️ REQUIRED, and a field missing from it gets the generic refusal rather than its column name
   * — `field-error.ts`'s `render` refuses to humanise `requestedPremium` into "Requested Premium",
   * because that is still our column in English on an Arabic screen.
   */
  labels: FieldLabels;
  /** Called only when the browser considers every control valid. */
  onValidSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /**
   * The SERVER half, where the screen already has it — pass `useFieldErrors().fieldError`.
   *
   * ⛔ This does NOT make `Form` a replacement for `useFieldErrors`: that hook owns the 422, its
   * summary banner and its focus move, and it is used by twelve screens already. What `Form` adds
   * is the half that fires BEFORE the request, and composing them means a `Field` carrying a
   * `name` renders whichever sentence applies without the screen choosing. ⚠️ A server sentence
   * WINS over a browser one — see `useFieldError`.
   */
  serverError?: (field: string) => string | undefined;
  /*
   * The form element's own layout.
   *
   * ⚠️ ADDED FOR THE SIGN-IN SCREEN, AND THE ALTERNATIVE IS WHY. `Form` rendered a `<form>` with
   * no style, so a caller needing one had to wrap its children in a `<div>` — an extra node
   * between the form and its fields, present for a `gap`. ⛔ And `FormGrid` is not the answer
   * here: that is a twelve-column grid for a form with columns, and the sign-in has two fields in
   * one column.
   */
  style?: CSSProperties;
  children: ReactNode;
}

/**
 * The three stable callbacks `useSyncExternalStore` needs for «has this hydrated yet».
 *
 * ⚠️ MODULE CONSTANTS, not inline arrows: an inline `subscribe` is a new reference every render,
 * which makes React tear down and re-subscribe each time — the same reason `DateField` declares
 * its own three at module scope.
 */
function subscribeOnceHydrated(onChange: () => void): () => void {
  /*
   * 🔴 IT MUST SPEAK ONCE, AND THE FIRST VERSION NEVER DID — 30 FILLS TIMED OUT IN CI.
   *
   * `useSyncExternalStore` re-reads the snapshot when the STORE says it changed. A `subscribe`
   * that never calls back therefore leaves the value at the one React took while hydrating —
   * `false` here — so the fieldset below stayed disabled and every control in every converted
   * form was unreachable: `locator.fill: Test timeout` thirty times, `selectOption` six, in
   * specs that have nothing to do with hydration.
   *
   * ⚠️ A MICROTASK, NOT A SYNCHRONOUS CALL: notifying inside `subscribe` itself asks React to
   * schedule an update in the middle of committing one.
   */
  queueMicrotask(onChange);
  return () => undefined;
}

/** On the client the form is interactive the moment this runs: the handler exists. */
function getIsInteractive(): boolean {
  return true;
}

/** ⛔ On the server it is NOT, which is the whole point — see the note inside `Form`. */
function getIsInteractiveOnTheServer(): boolean {
  return false;
}

export function Form({
  labels,
  onValidSubmit,
  serverError,
  style,
  children,
  ...dataAttributes
}: FormProps) {
  const { t } = useLanguage();
  const ref = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  /*
   * 🔴 WHICH FIELDS HAVE SOMEWHERE TO PUT THEIR SENTENCE — see `form-errors.ts`.
   *
   * A `Set` in a ref, written by `useFieldError` on mount. ⛔ Not state: a mounting `Field`
   * must not re-render the form it is mounting into.
   */
  const claimed = useRef<Set<string>>(new Set());
  /** The fields no `Field` will show a sentence for. Computed at submit, when the set is complete. */
  const [orphans, setOrphans] = useState<readonly string[]>([]);

  const clear = useCallback((name: string) => {
    setErrors((prev) => {
      if (!(name in prev)) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }, []);

  /* A corrected box loses its sentence at once — walk 3, part 2, row 5. */
  useEffect(() => {
    const form = ref.current;
    if (!form || Object.keys(errors).length === 0) return;
    return onEditedField(form, errors, (fields) => {
      setErrors(withoutFields(errors, fields));
    });
  }, [errors]);

  const register = useCallback((name: string) => {
    claimed.current.add(name);
    return () => {
      claimed.current.delete(name);
    };
  }, []);

  const value = useMemo<FormErrorState>(
    () => ({ errors, serverError, clear, register }),
    [errors, serverError, clear, register],
  );

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    const form = ref.current;
    /*
     * 🔴 THE DEFAULT IS PREVENTED FIRST, FOR EVERY SUBMIT, AND THAT IS A BUG FIX RATHER THAN A
     * TIDY-UP.
     *
     * It used to be prevented ONLY in the invalid branch below — so a VALID submit fell through to
     * `onValidSubmit` and the browser then submitted the form NATIVELY: a full page navigation to
     * the current URL with every named field in the query string. Measured in a browser on
     * `/settings/insurance-lines`:
     *
     *   NAVIGATED: http://localhost:3000/settings/insurance-lines?nameEn=Motor+comprehensive&nameAr=...
     *
     * ⚠️ THE REQUEST STILL FIRED, WHICH IS WHY NOTHING CAUGHT IT. The handler runs, the POST
     * goes out, and then the page reloads — so the record IS written and the reader watches their
     * screen blank and come back empty, with their own typing in the address bar. A test asserting
     * the request body passes; a test asserting «the panel closed» passes *because* the page
     * navigated.
     *
     * ⚠️ AND IT WAS LIVE ON THREE SHIPPED SCREENS, measured by reading every caller:
     * `/information-assets`, `/knowledge-base` and `/vendors` each write their inline rename as
     * `onValidSubmit={() => void saveEdit(editing.id)}` — a handler that takes no event and
     * therefore CANNOT prevent anything.
     *
     * ⛔ So it is not the caller's job. A `Form` in this product is never a document-submitting
     * form: every one of the twenty-two callers talks to the api itself. Leaving the duty with the
     * caller means the next one forgets, and the symptom (a reload that still saved) reads as a
     * server problem rather than a missing line in a handler.
     */
    event.preventDefault();
    /*
     * `checkValidity()` under `noValidate` reports validity WITHOUT raising the browser's bubble —
     * which is the whole mechanism. If the form has no controls with constraints it is trivially
     * valid and this costs nothing.
     */
    if (form && !form.checkValidity()) {
      const next = nativeFieldErrors(form, t, labels);
      setErrors(next);
      /*
       * ⚠️ READ HERE AND NOT IN A RENDER, because this is the moment the set is complete: every
       * `Field` that is going to mount has mounted, and the reader has just pressed submit.
       */
      setOrphans(
        Object.keys(next).filter((name) => !claimed.current.has(name)),
      );
      /*
       * ⚠️ THE FOCUS MOVE IS DEFERRED BY A FRAME, and it has to be: `focusFirstInvalidField` keys
       * on `aria-invalid="true"`, which React only writes once this state change has rendered.
       * Calling it synchronously would search the PREVIOUS DOM and find nothing — a silent
       * no-op that reads as "focus management does not work".
       */
      requestAnimationFrame(() => {
        // Nothing marked: the sentences are above the form, so they are what is brought to him.
        if (!focusFirstInvalidField(form))
          bringIntoView(form.querySelector('[data-form-orphan-errors]'));
      });
      return;
    }
    setErrors({});
    setOrphans([]);
    onValidSubmit(event);
  };

  /*
   * 🔴 WHETHER THIS FORM IS INTERACTIVE YET — MEASURED, 23 December.
   *
   * `submit` prevents the browser's own submit, and that is a REACT handler: before hydration a
   * `<form>` is plain HTML and a press submits it for real. With no `method` that put every
   * named control in the ADDRESS BAR — the live sign-in was found at `/login?email=…&password=…`
   * — and with `method="post"` it POSTs to a page that has no POST handler, which Next.js
   * answers **500** and the browser renders, losing the form and everything typed into it.
   *
   * ⚠️ BOTH OF THOSE ARE THE SAME DEFECT: a control that looks ready and is not. The honest
   * state before hydration is NOT READY.
   *
   * ## ⛔ AND IT IS NOT A `useEffect` + `setState`, BECAUSE CI REFUSED THAT BY NAME
   *
   * The first version read `useEffect(() => setInteractive(true), [])`, and
   * `react-hooks/set-state-in-effect` called it out — correctly: that is a cascading render on
   * EVERY form in the product, and `npx eslint` over the files I had touched passed while the
   * project's own lint failed. ⚠️ `DateField` records the identical first draft three hundred
   * lines away, and the product already uses this pattern four times
   * (`nav-open-groups`, `nav-rail-collapsed`, `theme-preference`, `DateField`).
   *
   * ⟶ `useSyncExternalStore`, whose `getServerSnapshot` IS the answer to «what must the server
   *   render»: false there and on the first paint, true from the moment the client has it.
   *
   * ⛔ `subscribe` IS A NO-OP ON PURPOSE — hydration happens once and never un-happens — and it
   * is a module constant so React does not re-subscribe on every render.
   */
  const interactive = useSyncExternalStore(
    subscribeOnceHydrated,
    getIsInteractive,
    getIsInteractiveOnTheServer,
  );

  /*
   * OWNER DECISION 241/5 — whether a paper box inside this form holds a paper that is not saved yet.
   * The save button says so (`SavesWithPaper`), and the form's foot stays in sight while it does
   * (`[data-saves-with-paper]` in `globals.css`). Asked of the one list every box writes to, so no
   * screen passes anything.
   */
  const savesWithPaper = useSyncExternalStore(
    subscribeUnsavedPapers,
    () => unsavedPapersWithin(ref.current).length > 0,
    () => false,
  );

  const summary = fieldSummaryLine(errors, t);
  const unshown = orphans.filter((name) => name in errors);

  return (
    <SavesWithPaper.Provider value={savesWithPaper}>
      <FormErrors.Provider value={value}>
        {/*
        🔴 `method="post"` — AND IT IS A CREDENTIAL FIX, NOT A FORMALITY.
        ════════════════════════════════════════════════════════════════

        `submit` above prevents the default for every submit, and that is true only ONCE REACT HAS
        HYDRATED. Before hydration a `<form>` is plain HTML with no handler attached, so a press
        submits it NATIVELY — and a form with no `method` is a GET, which serialises every named
        control into the address bar.

        ⚠️ MEASURED, 23 December, on the live sign-in: the page was found at

            /login?email=…&password=…

        so a reader who types their password and presses Enter before the JavaScript finishes
        loading puts it in their browser history, in the proxy's access log, and in the `Referer`
        of the next request. Four live runs reported «the one-time-code box never appeared»,
        which is what that navigation looks like from a test: the page reloads and the form comes
        back empty.

        ⟶ `method="post"` cannot put a field value in a URL. The pre-hydration press still
          navigates — nothing in HTML can stop that — but it carries the values in a BODY that
          goes nowhere instead of in an address that is written down in three places.

        ⛔ AND THE BUTTON IS NOT DISABLED UNTIL HYDRATION INSTEAD. That hides a working control
        for as long as the bundle takes, on the one screen a reader cannot get past, and it fails
        closed for anybody whose JavaScript never arrives.

        ⚠️ IT REACHES ALL TWENTY-TWO CALLERS, which is the point: every `Form` in this product
        talks to the api itself and none of them wants a document submit. The same argument the
        `preventDefault` note above makes about leaving the duty with the caller.
      */}
        <form
          ref={ref}
          method="post"
          noValidate
          onSubmit={submit}
          style={style}
          data-saves-with-paper={savesWithPaper ? 'true' : undefined}
          {...dataAttributes}
        >
          {/*
          🔴 EVERY CONTROL IS DISABLED UNTIL THE HANDLER EXISTS.
          ══════════════════════════════════════════════

          ⚠️ A `<fieldset disabled>` IS THE ONLY THING THAT CAN DO THIS FROM HERE. The submit
          button belongs to the CALLER — all twenty-two of them pass their own — so `Form`
          cannot disable it directly, and leaving the duty with the caller is what the
          `preventDefault` note above already argues against at length.

          ⚠️ `display: contents`, so the element is in the DOM for the browser's disabled
          semantics and absent from layout: a fieldset that affected the grid would re-lay out
          every form in the product.

          ⛔ AND IT IS NOT A SPINNER OR A SENTENCE. Nothing is said, because nothing has gone
          wrong — the page is still arriving, and a notice about that is a notice on every form
          on every first paint.
        */}
          <fieldset
            disabled={!interactive}
            data-form-interactive={interactive ? 'true' : 'false'}
            style={formInteractiveFieldsetStyle}
          >
            {/*
          Her ruling's «سطر فوق النموذج» — above the form, and only from the second failing field.
          One wrong box already says so under itself; a summary over one error is the same fact
          twice, which is decision 153 ruling 1.
        */}
            {/*
          ⚠️ `warning`, NOT a danger tone — and `Note` has no danger tone to reach for anyway.
          «بعض الخانات تحتاج تصحيحاً.» is a correction PROMPT, not a failure: nothing has gone
          wrong on the office's side and nothing was refused by anybody. ⛔ So no fourth `Note`
          tone was added to paint it red; the sentence is the signal.

          `role="alert"` because it appears in response to the reader pressing submit, and a
          sentence that arrives silently above a form they are looking away from is one they will
          not find — which is the whole complaint this change answers.
        */}
            {summary ? (
              <Note tone="warning" role="alert" data-form-summary="">
                {summary}
              </Note>
            ) : null}
            {/*
          🔴 THE SENTENCES NOTHING ELSE SHOWS. A form whose controls are plain `<label><input>`
          pairs has no `Field` to render them under, and a collected sentence nobody can read is
          a submit button that silently does nothing — the state walk 37's conversion must not
          create. ⛔ Empty when every failing field has its own `Field`, so no screen shows the
          same sentence twice (decision 153 ruling 1).
        */}
            {unshown.length > 0 ? (
              <Note
                tone="warning"
                role="alert"
                tabIndex={-1}
                data-form-orphan-errors=""
              >
                <ul style={orphanListStyle}>
                  {unshown.map((name) => (
                    <li key={name}>{errors[name]}</li>
                  ))}
                </ul>
              </Note>
            ) : null}
            {children}
          </fieldset>
        </form>
      </FormErrors.Provider>
    </SavesWithPaper.Provider>
  );
}
