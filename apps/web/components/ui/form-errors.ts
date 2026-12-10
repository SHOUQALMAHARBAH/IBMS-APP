'use client';

import { createContext, useContext } from 'react';

/*
 * THE FIELD-ERROR CONTEXT, IN ITS OWN MODULE — read by `Form.tsx` and by `Field.tsx`.
 *
 * ⚠️ IT IS NOT IN EITHER OF THEM, AND THE DIRECTION IS WHY. `Field` has to read what `Form`
 * collected, so the hook has to be importable by `Field` — but putting it in `Form.tsx` makes
 * `Field` depend on `Form`, which is backwards (a field is the smaller piece) and becomes a real
 * import cycle the moment `Form` wants to render a `Field` of its own. A third module both import
 * has neither problem.
 *
 * Owner decision 172 #3; see `Form.tsx` for the whole mechanism and why the ratified sentence was
 * never reaching a reader.
 */

export interface FormErrorState {
  errors: Readonly<Record<string, string>>;
  /**
   * The SERVER's sentence for a field, where the screen has one — normally
   * `useFieldErrors().fieldError`.
   *
   * ⚠️ IT IS A RESOLVER RATHER THAN A MAP, because that is the shape `useFieldErrors` already
   * exposes. Asking screens to hand over a raw map would mean widening that hook's return type
   * for this one caller, and two ways to read the same refusal is what this context exists to
   * avoid.
   */
  serverError?: (field: string) => string | undefined;
  /** Clears one field's sentence as soon as the reader edits it — a stale error is a lie. */
  clear: (name: string) => void;
}

export const FormErrors = createContext<FormErrorState | null>(null);

function noop(): void {
  /* outside a Form there is nothing to clear */
}

/**
 * One field's sentence, or `undefined`.
 *
 * ⚠️ RETURNS `undefined` OUTSIDE A `Form`, rather than throwing. A `Field` is used on screens with
 * no form at all — a filter row, a read-only record — and a hook that threw there would make the
 * primitive unusable in the places it is most common.
 */
export function useFieldError(name: string | undefined): string | undefined {
  const ctx = useContext(FormErrors);
  if (!name || !ctx) return undefined;
  /*
   * ⚠️ THE SERVER'S SENTENCE WINS, and the order is the whole of this function.
   *
   * A server refusal knows things the browser cannot — that this licence number is already taken,
   * that this date is before the policy's inception. The browser only ever knows a field is empty
   * or malformed. ⟶ So a specific refusal must never be replaced by «{الخانة} مطلوبة.»; the same
   * precedence `Field`'s own `error` prop has over both.
   */
  return ctx.serverError?.(name) ?? ctx.errors[name];
}

/** Clears a field's sentence on edit. A no-op outside a `Form`. */
export function useClearFieldError(): (name: string) => void {
  const ctx = useContext(FormErrors);
  return ctx?.clear ?? noop;
}
