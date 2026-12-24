'use client';

/**
 * 🔴 WALK FINDINGS O9 · O12 — A LONG REGISTRATION FORM IS WALKED, NOT SCROLLED.
 *
 * Her sentences ask for the two provider registration forms to become wizards. They are 935 and
 * 587 lines of one `<form>` — six and four `<fieldset>` sections of an office's identity, its
 * licence, its address, its people and its guarantees — presented as a single wall a reader
 * scrolls, with one submit at the bottom that can refuse for a field a screen and a half above.
 *
 * ## ⛔ THIS IS PRESENTATION. NOTHING ABOUT WHAT IS POSTED CHANGES
 *
 * `CustomerOnboardingWizard` saves at each step because its steps commit real records; these two
 * forms are ONE request, and splitting a single POST into saved stages would invent a half-
 * registered office that nothing in the api knows how to finish. ⟶ Every section stays inside the
 * same `<form>`, every control keeps its name, and the submit still sends the whole body.
 *
 * ## 🔴 AND THAT IS WHY THE INACTIVE STEPS ARE HIDDEN RATHER THAN UNMOUNTED
 *
 * `Form` validates with `checkValidity()` over the whole form. A step that is not in the DOM has
 * no controls in it, so an unmounted step's required field would pass validation and arrive
 * EMPTY — the refusal moving from the screen to the server, which is where this repository keeps
 * finding it.
 *
 * ⚠️ AND A HIDDEN INVALID FIELD IS WORSE THAN A VISIBLE ONE. `Form` focuses the first invalid
 * control; on a wizard that control can be two steps back, so the reader is told a box is wrong
 * and cannot see it. ⟶ `onInvalidStep` reveals the step that holds it, before the focus moves.
 */

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { DataAttributes } from './data-attributes';
import { Button } from './Button';
import { wizardControlsStyle } from './design-system.styles';
import { Stepper } from './Stepper';

export interface WizardStep {
  /** The step's own name — ⛔ the caller's existing `<legend>` word, never a new one. */
  label: string;
  content: ReactNode;
}

export interface FormWizardLabels {
  /** Names the whole path, as `Stepper` requires. */
  pathLabel: string;
  back: string;
  next: string;
  /** The three journey words, passed through to `Stepper`. */
  stateLabels: { done: string; current: string; todo: string };
}

export interface FormWizardProps extends DataAttributes {
  steps: readonly WizardStep[];
  labels: FormWizardLabels;
  /** The caller's own submit control — rendered on the LAST step only. */
  submit: ReactNode;
  testId?: string;
}

export function FormWizard({
  steps,
  labels,
  submit,
  testId = 'form-wizard',
  ...dataAttributes
}: FormWizardProps) {
  const [at, setAt] = useState(0);
  const root = useRef<HTMLDivElement | null>(null);
  const id = useId();

  const last = steps.length - 1;
  const clamped = Math.min(Math.max(at, 0), Math.max(last, 0));

  /*
   * 🔴 THE STEP HOLDING THE FIRST INVALID CONTROL IS REVEALED ON A FAILED SUBMIT.
   *
   * ⚠️ IT LISTENS ON THE FORM RATHER THAN BEING CALLED BY IT. `Form` is a sibling primitive and
   * does not know a wizard is inside it; the browser fires `invalid` at every failing control
   * when `checkValidity()` runs, which is exactly the moment this needs to act. ⛔ Capturing,
   * because `invalid` does not bubble.
   */
  /*
   * 🔴 AND «FIRST» IS A GUARD, NOT A DESCRIPTION — FOUND BY THE LIVE ACT, NOT BY A TEST.
   *
   * The browser fires `invalid` at EVERY failing control, so a listener that moves the wizard on
   * each one lands on the LAST — and `Form` focuses the FIRST. Measured on the real screen: an
   * empty office form submitted from step 7 stayed on step 7, with focus on a box seven steps
   * back that the reader could not see. ⚠️ The paragraph above said «first» and the code said
   * «last» for as long as nothing submitted a form with two empty boxes on two different steps.
   *
   * ⟶ The first one of a pass wins. ⚠️ The flag clears in a MICROTASK, because every `invalid`
   *   of one `checkValidity()` fires synchronously before any microtask runs — so the next press
   *   starts fresh without a timer, a count, or a guess about how many controls there are.
   */
  const revealed = useRef(false);
  const reveal = useCallback((target: EventTarget | null) => {
    if (revealed.current) return;
    const node = root.current;
    if (!node || !(target instanceof Element)) return;
    const panels = Array.from(
      node.querySelectorAll('[data-wizard-step]'),
    ) as HTMLElement[];
    const index = panels.findIndex((panel) => panel.contains(target));
    if (index >= 0) {
      revealed.current = true;
      queueMicrotask(() => {
        revealed.current = false;
      });
      setAt(index);
    }
  }, []);

  useEffect(() => {
    const node = root.current;
    const form = node?.closest('form');
    if (!form) return;
    const onInvalid = (event: Event) => reveal(event.target);
    form.addEventListener('invalid', onInvalid, true);
    return () => form.removeEventListener('invalid', onInvalid, true);
  }, [reveal]);

  return (
    <div
      ref={root}
      data-testid={testId}
      data-wizard-at={clamped}
      {...dataAttributes}
    >
      <Stepper
        pathLabel={labels.pathLabel}
        stateLabels={labels.stateLabels}
        steps={steps.map((step, index) => ({
          label: step.label,
          state:
            index < clamped ? 'done' : index === clamped ? 'current' : 'todo',
          /*
           * ⚠️ EVERY STEP IS PRESSABLE, INCLUDING ONES AHEAD. Decision 195 ruling 2: «every
           * stage and every card is pressable». ⛔ And it is safe here precisely because
           * nothing commits per step — this is one form, so jumping forward cannot skip a
           * write, and the submit still refuses for any empty required box wherever it sits.
           *
           * ⚠️ `onSelect`, NOT a `href`: `Stepper`'s own contract says an absent `href` means
           * «not openable by this reader», and a wizard step is not a destination — it is a
           * selection among these, which is what `onSelect` already means there.
           */
          onSelect: () => setAt(index),
          testId: `wizard-step-${index}`,
        }))}
      />

      {steps.map((step, index) => (
        <div
          key={`${id}-${index}`}
          data-wizard-step={index}
          /*
           * ⛔ `hidden`, NOT UNMOUNTED — see this file's header. An unmounted step's required
           * field passes `checkValidity()` and arrives empty.
           */
          hidden={index !== clamped}
        >
          {step.content}
        </div>
      ))}

      <div
        style={wizardControlsStyle}
        data-wizard-controls=""
      >
        {clamped > 0 ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setAt(clamped - 1)}
            data-wizard-back=""
          >
            {labels.back}
          </Button>
        ) : null}
        {clamped < last ? (
          <Button
            type="button"
            onClick={() => setAt(clamped + 1)}
            data-wizard-next=""
          >
            {labels.next}
          </Button>
        ) : (
          /* ⚠️ THE CALLER'S OWN SUBMIT, on the last step only — a submit button beside «next»
             invites a reader to send a form they are halfway through. */
          submit
        )}
      </div>
    </div>
  );
}
