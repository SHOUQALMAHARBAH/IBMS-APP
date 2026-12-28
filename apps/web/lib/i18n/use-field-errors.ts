'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  fieldErrors,
  fieldSummaryLine,
  focusFirstInvalidField,
  nativeFieldErrors,
  refusalSentence,
  type FieldLabels,
} from './field-error';
import { onEditedField, withoutFields } from './edited-field';
import { useLanguage } from './language-context';
import type { TranslationKey } from './translations';

/**
 * ONE FORM'S REFUSAL, WORDED AS THE OWNER'S SENTENCES — OWNER DECISIONS 172 AND 176.
 *
 * ## WHY A HOOK AND NOT A FUNCTION PER SCREEN
 *
 * Decision 177 puts every remaining screen in one batch: **281 sites across 122 screens** render
 * the api's own `message` today (`scripts/measurements/raw-server-text.py`, re-run rather than
 * recalled). Each form needs four things that must agree with each other — the per-field map, the
 * summary line above the form, the `aria-invalid` marking, and the focus move to the first wrong
 * field — and decision 176's clarification is that the summary line **may not ship without the
 * marked fields**: «بس بكون مُعلَم على الخانات الغلط مش بس يخلي المستخدم يحتار وين الغلط صح؟».
 *
 * ⟶ Four facts restated on 122 screens is 122 chances to ship three of them. Here they are one
 * fact: `capture()` cannot set the summary line without having set the map it counted, and it
 * cannot set the map without asking for the focus move.
 *
 * ## ⛔ IT DOES NOT RENDER ANYTHING
 *
 * No markup, because a form's layout is its own — the demo-path forms are hand-rolled `<label>` +
 * `<input>` pairs and the settings screens use `Field`, and rewriting either around a shared
 * component is a refactor this decision does not ask for. What is shared is the WORDING and the
 * WIRING; `FieldError` is the shared appearance.
 *
 * ## THE LABELS ARE HELD IN A REF, AND THE REASON IS A REAL DEFECT
 *
 * `labels` is built with `t(...)` at the call site, so it is a fresh object on every render unless
 * the screen memoises it. A `useCallback` depending on it directly would therefore hand back a new
 * `capture` every render — and any screen passing `capture` into a `useEffect` dependency list
 * would loop. ⟶ The ref is read at CALL time, so the newest labels are always used and `capture`'s
 * identity is stable. ⚠️ This also means a screen need not memoise its label map, which removes the
 * one piece of ceremony most likely to be got wrong on 123 screens.
 *
 * ⚠️ AND THE REF IS WRITTEN IN AN EFFECT. `labelsRef.current = labels` during render is what the
 * first version did, and `react-hooks/refs` refused it by name — the same shape as the
 * `react-hooks/set-state-in-effect` refusal message 57 hit on a bare `void load()`.
 */
export interface FormErrors {
  /** That field's own sentence, or `undefined`. Pass the DTO property name the server reports. */
  fieldError: (field: string) => string | undefined;
  /** `aria-invalid` and `aria-describedby` for one control, in the shape JSX spreads. */
  fieldProps: (field: string, errorId: string) => {
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  };
  /**
   * What goes ABOVE the form: decision 176's line when two or more fields are wrong, the business
   * refusal when the server named no field at all, and `null` when exactly one field is wrong —
   * because that field's own sentence is already under it.
   */
  banner: string | null;
  /** True when at least one field is marked, for a screen that needs to branch its layout. */
  hasFieldErrors: boolean;
  /** Word a caught refusal. `fallbackKey` is reached only when the error is not an `ApiError`. */
  capture: (err: unknown, fallbackKey: TranslationKey) => void;
  /** Clear before a retry. Call it at the TOP of a submit, not in `finally`. */
  /**
   * Reads what the form's own boxes refuse and says it under each. True when nothing is refused. For
   * a form that is not the `Form` primitive; a control needs a `name` that has a label.
   */
  check: (form: HTMLFormElement) => boolean;
  clear: () => void;
}

/**
 * MOVE FOCUS TO THE FIRST WRONG FIELD WHENEVER A NEW SET OF THEM ARRIVES — DECISION 176 RULING 2.
 *
 * Exported for the three screens message 61 wired before this hook existed: they hold their own
 * `Record<string, string>` and adopting `useFieldErrors` wholesale would be a refactor of working,
 * shipped code. ⟶ One import and one line gives them the identical behaviour, and `useFieldErrors`
 * calls this internally, so there is ONE answer to "where does focus go" rather than two.
 *
 * ## IT KEYS ON THE MAP'S IDENTITY, WHICH IS SOUND BECAUSE `fieldErrors` ALWAYS RETURNS A NEW ONE
 *
 * The reader fixes one of two bad fields, submits, and the server refuses the remaining one — an
 * EQUAL-BY-VALUE map. Focus must still move, and it does: `fieldErrors` builds a fresh object every
 * call, so `Object.is` is false, React re-renders and the effect runs. ⛔ A `useMemo` or a reused
 * object at the call site would break that, which is why this takes the map rather than a boolean.
 *
 * ⛔ AND IT CANNOT BE DONE INSIDE THE CATCH BLOCK. At that moment React has not yet rendered the new
 * `aria-invalid` attributes, so `querySelector` reads the PREVIOUS submit's marking — nothing at all
 * on the first failure, and the wrong control on the second. An effect runs after the commit, which
 * is the only point at which the DOM agrees with the state.
 */
export function useFocusFirstFieldError(
  perField: Record<string, string>,
  /** Takes the map without the fields the reader has just edited (walk 3, part 2, row 5). */
  onEdited: (left: Record<string, string>) => void,
): void {
  // A map that only LOST a sentence moves no focus: the reader is typing in the box that lost it.
  const edited = useRef(false);
  const onEditedRef = useRef(onEdited);
  useEffect(() => {
    onEditedRef.current = onEdited;
  });
  useEffect(() => {
    if (Object.keys(perField).length === 0) return;
    if (edited.current) edited.current = false;
    else focusFirstInvalidField();
    return onEditedField(document, perField, (fields) => {
      edited.current = true;
      onEditedRef.current(withoutFields(perField, fields));
    });
  }, [perField]);
}

export function useFieldErrors(labels: FieldLabels): FormErrors {
  const { t } = useLanguage();

  const [perField, setPerField] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const labelsRef = useRef(labels);
  /*
   * ⚠️ UPDATED IN AN EFFECT, NOT DURING RENDER — `react-hooks/refs` refuses the latter and is right
   * to: a ref written during render is invisible to React's own bookkeeping. `useRef(labels)` seeds
   * it with the first render's map, and every commit refreshes it, so by the time a reader can press
   * a button the newest labels are in place. ⛔ No dependency array: the map is a fresh object every
   * render, so one would compare unequal every time anyway and only add a line to misread.
   */
  useEffect(() => {
    labelsRef.current = labels;
  });

  // One mechanism, shared with the screens that keep their own field-error state.
  useFocusFirstFieldError(perField, (left) => {
    setPerField(left);
    setBanner(fieldSummaryLine(left, t));
  });

  const clear = useCallback(() => {
    setPerField({});
    setBanner(null);
  }, []);

  const capture = useCallback(
    (err: unknown, fallbackKey: TranslationKey) => {
      const fields = fieldErrors(err, t, labelsRef.current);
      setPerField(fields);

      const count = Object.keys(fields).length;
      if (count === 0) {
        // No field was named, so this is a business refusal — her section ج, or #32.
        setBanner(refusalSentence(err, t) ?? t(fallbackKey));
      } else {
        // Decision 176: the line for two or more, and nothing above a single marked field.
        setBanner(fieldSummaryLine(fields, t));
      }
    },
    [t],
  );

  const check = useCallback(
    (form: HTMLFormElement) => {
      if (form.checkValidity()) {
        clear();
        return true;
      }
      const fields = nativeFieldErrors(form, t, labelsRef.current);
      setPerField(fields);
      setBanner(fieldSummaryLine(fields, t));
      return false;
    },
    [t, clear],
  );

  const fieldError = useCallback((field: string) => perField[field], [perField]);

  const fieldProps = useCallback(
    (field: string, errorId: string) => ({
      'aria-invalid': Boolean(perField[field]),
      'aria-describedby': perField[field] ? errorId : undefined,
    }),
    [perField],
  );

  return {
    fieldError,
    fieldProps,
    banner,
    hasFieldErrors: Object.keys(perField).length > 0,
    capture,
    check,
    clear,
  };
}
