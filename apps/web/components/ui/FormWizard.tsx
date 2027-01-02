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
 *
 * ## 🔴 AND THAT COVERED THE BROWSER'S REFUSAL AND NOT THE SERVER'S — WALK 2 ROW 53
 *
 *   > «تسجيل المكتب يُرفَض ولا يقول شيئاً: رمز المكتب بحروف صغيرة ← الخادم يرفض (٤٠٠)، والمستخدم
 *   >  في الخطوة ٨ والجملة مخفية في الخطوة ١، والخطوة ١ عليها «تمّت».»
 *
 * The listener below hangs on the `invalid` EVENT, which the browser fires during
 * `checkValidity()`. A 400 from the api fires nothing: `Form` has already passed the form as
 * valid, the request has gone, and the refusal arrives as STATE. ⟶ So a server refusal for a
 * field on step 1 left the reader on step 8, with the sentence rendered in a `hidden` subtree and
 * step 1 marked «تمّت» beside it.
 *
 * ⟶ A SECOND PATH, KEYED ON `aria-invalid`, which is the attribute both halves already set:
 *   `Field` sets it from the sentence it is rendering, whatever put it there. The effect runs
 *   after every commit, finds the first marked control, and reveals the step holding it.
 *
 * ⛔ AND A STEP HOLDING ONE IS NOT `done`. `Stepper`'s state was positional — `index < clamped` —
 * so a step the server has just refused announced itself as finished. There is no fifth
 * `StepState` for it: the step the reader is sent to becomes `current` by being revealed, and any
 * OTHER step still holding a marked control falls back to `todo` and carries a `note`.
 */

import {
  Fragment,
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
import { WizardReview } from './WizardReview';
import { PAPER_OFFER_EVENT } from '../../lib/paper/unsaved-papers';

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
  /**
   * 🔴 THE MARK ON A STEP HOLDING A REFUSED FIELD — WALK 2 ROW 53.
   *
   * ⛔ A CALLER'S WORD. `Stepper`'s `note` is «a prop rather than a sentence written here:
   * `Stepper` is the primitive and the words are the caller's», and the same rule binds this one.
   */
  needsCorrecting: string;
}

export interface FormWizardProps extends DataAttributes {
  steps: readonly WizardStep[];
  labels: FormWizardLabels;
  /** The caller's own submit control — rendered on the LAST step only. */
  submit: ReactNode;
  /** With it, the last step lists everything entered, each box by the name its form gives it. */
  review?: { title: string; labels: Readonly<Record<string, string>> };
  testId?: string;
}

export function FormWizard({
  steps,
  labels,
  submit,
  review,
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
    // A paper box that offers a paper left behind (owner decision 241/5) brings its step forward too.
    form.addEventListener(PAPER_OFFER_EVENT, onInvalid);
    return () => {
      form.removeEventListener('invalid', onInvalid, true);
      form.removeEventListener(PAPER_OFFER_EVENT, onInvalid);
    };
  }, [reveal]);

  /**
   * 🔴 WHICH STEPS HOLD A MARKED CONTROL — WALK 2 ROW 53.
   *
   * ⚠️ READ FROM THE DOM AND NOT FROM A CONTEXT, which is deliberate. `Form`'s own errors and a
   * screen's `useFieldErrors` are two different stores — this very screen holds both — and a
   * wizard that subscribed to one would be blind to the other. ⛔ `aria-invalid` is what BOTH
   * end up setting, and `focusFirstInvalidField` already keys on it «because that is the
   * attribute the ruling requires».
   *
   * ⚠️ AND REACT SERIALISES `aria-invalid={false}` AS THE STRING `"false"`, so the selector names
   * `="true"` — the same trap `focusFirstInvalidField`'s own note records.
   */
  const [invalidSteps, setInvalidSteps] = useState<readonly number[]>([]);

  /*
   * ⚠️ A `MutationObserver`, NOT AN EFFECT THAT RUNS EVERY RENDER — AND THE LINTER IS WHAT ASKED.
   *
   * The first draft read the DOM in a dependency-less `useEffect` and guarded the state write
   * with an array comparison. It converged, and `react-hooks/exhaustive-deps` was still right to
   * name it: *«contains a call to `setInvalidSteps`. Without a list of dependencies, this can
   * lead to an infinite chain of updates»* — a correctness argument resting on one `every()`
   * nobody would re-derive before editing it.
   *
   * ⟶ AN OBSERVER FIRES ON THE THING THAT ACTUALLY CHANGED. `aria-invalid` is set by `Field` and
   *   by the screens' own inputs, from either store, and watching the attribute means this runs
   *   when a refusal arrives rather than when anything re-renders. ⛔ Deps `[]`: the root node
   *   outlives every render of this component.
   *
   * ⚠️ AND IT READS ONCE ON MOUNT TOO. An observer sees CHANGES, and a wizard re-mounted with a
   * refusal already on screen would otherwise mark nothing.
   */
  useEffect(() => {
    const node = root.current;
    if (!node) return;

    const sweep = () => {
      const panels = Array.from(
        node.querySelectorAll('[data-wizard-step]'),
      ) as HTMLElement[];
      const marked = panels
        .map((panel, index) =>
          panel.querySelector('[aria-invalid="true"]') ? index : -1,
        )
        .filter((index) => index >= 0);

      setInvalidSteps((current) =>
        current.length === marked.length &&
        current.every((value, i) => value === marked[i])
          ? current
          : marked,
      );

      /*
       * 🔴 AND THE FIRST ONE IS REVEALED. ⚠️ Only when the reader is not already on a marked
       * step: a reader correcting step 1 while step 5 is also marked must not be dragged back
       * and forth. ⛔ A FUNCTIONAL UPDATE, because the observer's closure is from mount and
       * `clamped` has moved since.
       *
       * ⛔ And not away from a step that still holds a box the browser refuses. `onInvalid` has just
       * brought him to it, and a box may say its sentence above the form and carry no mark.
       */
      setAt((current) =>
        marked.length > 0 &&
        !marked.includes(current) &&
        !panels[current]?.querySelector(':invalid')
          ? marked[0]
          : current,
      );
    };

    sweep();
    const observer = new MutationObserver(sweep);
    observer.observe(node, {
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-invalid'],
      /* A refusal can also arrive as a newly MOUNTED control already carrying the attribute. */
      childList: true,
    });
    return () => observer.disconnect();
  }, []);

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
          /*
           * 🔴 A STEP HOLDING A REFUSED FIELD IS NOT «تمّت» — WALK 2 ROW 53.
           *
           * This was positional alone, so a step the server had just refused announced itself as
           * done — which is what the coordinator read on step 1 while standing on step 8.
           *
           * ⛔ NO FIFTH `StepState` IS INVENTED. Adding one would make about thirty list screens
           * declare a word for a state their bar can never be in, which is the argument
           * `Stepper`'s own `skipped` note already makes. ⟶ The step the reader is sent to is
           * `current` by being revealed; any OTHER marked step is `todo`, which is true of it,
           * and `note` is what marks it.
           */
          state:
            invalidSteps.includes(index) && index !== clamped
              ? 'todo'
              : index < clamped
                ? 'done'
                : index === clamped
                  ? 'current'
                  : 'todo',
          /*
           * ⚠️ THE MARK, in `Stepper`'s own slot for «a short word INSIDE the box, under its
           * label». ⛔ A caller's word, never written in the primitive — `labels.needsCorrecting`.
           */
          note: invalidSteps.includes(index)
            ? labels.needsCorrecting
            : undefined,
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

      {review && clamped === last ? (
        <WizardReview
          title={review.title}
          labels={review.labels}
          root={root}
          names={steps.map((step) => step.label)}
        />
      ) : null}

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
          /* ⚠️ A key of its own: without one React turns this very button into the submit that takes its
             place, and the press that asked for the last step also sends the form. */
          <Button
            key="next"
            type="button"
            onClick={() => setAt(clamped + 1)}
            data-wizard-next=""
          >
            {labels.next}
          </Button>
        ) : (
          /* ⚠️ THE CALLER'S OWN SUBMIT, on the last step only — a submit button beside «next»
             invites a reader to send a form they are halfway through. */
          <Fragment key="submit">{submit}</Fragment>
        )}
      </div>
    </div>
  );
}
