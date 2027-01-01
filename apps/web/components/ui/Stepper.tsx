'use client';

import type { CSSProperties, ReactNode } from 'react';

import { VISUALLY_HIDDEN } from './a11y.styles';
import type { DataAttributes } from './data-attributes';
import {
  stepCell,
  stepNote,
  stepControl,
  stepCount,
  stepHub,
  stepItem,
  stepJoin,
  stepLabel,
  stepLink,
  stepNode,
  stepperList,
} from './design-system.styles';

/*
 * WHERE A RECORD IS IN ITS LIFE. Owner decision 183 ruling 5; the design system's own `Stepper`.
 *
 * Its README: *«done steps are filled brand-600 and joined by a brand line that grows in; the
 * current step is a ringed node with the amber hub pulsing slowly; later steps are hollow»*, and
 * *«Labels are the status words from the dictionary»*.
 *
 * ## ONE COMPONENT, TWO JOBS, AND OWNER DECISION 166 RULING 7 IS WHY
 *
 * 166/7 says «المسار» is ONE piece every staged screen reuses — ⛔ not a second staged-screen
 * layout. Two things in this product are a fixed path with a position on it:
 *
 *   * A STAGE BAR over a list, where each stage carries a COUNT and is a filter (the leads
 *     pipeline, decision 166). `count` and `onSelect` are for that.
 *   * A JOURNEY on one record, where each stage is done / current / not started and opens the
 *     thing itself (owner decision 182 ruling 4). `state` and `href` are for that.
 *
 * ⟶ They are the same shape — a fixed ordered path and a position on it — so they are one
 *   component. ⛔ Building a second would be exactly what 166/7 forbids.
 *
 * ## ⛔ THE STATE IS NOT DERIVED HERE
 *
 * The caller says which step is done, current or not started. This component cannot know: a
 * journey can SKIP a stage (a customer with an opportunity and no needs assessment is real), so
 * «everything before the current one is done» is false in the product. Deriving it here would
 * paint a stage green that never happened.
 *
 * ## ⚠️ AND A STEP THE READER CANNOT OPEN IS NOT A LINK
 *
 * Owner decision 182 ruling 6: a name renders as PLAIN TEXT when the reader lacks the permission
 * to open it, so nobody presses a control and gets refused. A step with no `href` and no
 * `onSelect` renders as a `<span>` — the same rule, on a path instead of a name.
 */

export type StepState = 'done' | 'current' | 'todo' | 'skipped';

/**
 * The word a screen reader hears for each state.
 *
 * Exported so `Pipeline` and `RecordPage` pass it THROUGH rather than each restating
 * `Record<StepState, string>` — which is what made adding a fourth state a change in three files
 * that must agree and cannot read each other.
 */
export type StepStateLabels = Record<Exclude<StepState, 'skipped'>, string> & {
  skipped?: string;
};

export interface Step {
  /** The stage's own word, from the dictionary. ⛔ Never written in this file. */
  label: string;
  state: StepState;
  /** A count beside the label — the stage-bar-over-a-list use. */
  count?: number;
  /** Where the step goes. Absent = not openable by this reader, so it is not a control. */
  href?: string;
  /** Selecting the stage as a filter, instead of navigating. */
  onSelect?: () => void;
  /**
   * A short word INSIDE the box, under its label — owner decision 204 ruling 4's «ومكتوب فيها
   * «أُضيف مباشرة»».
   *
   * ⚠️ A PROP RATHER THAN A SENTENCE WRITTEN HERE: `Stepper` is the primitive and the words are
   * the caller's, which is the same rule its `label` already follows.
   */
  note?: string;
  /** Hook for a test to find this step. */
  testId?: string;
}

export interface StepperProps extends DataAttributes {
  steps: readonly Step[];
  /**
   * Sentences naming the three states, for the screen reader. Each step announces its own state
   * in words — ⛔ a filled circle and a hollow one are the same circle to a reader who cannot see
   * them, and `aria-current` alone does not distinguish «done» from «not started».
   */
  /*
   * ⚠️ `skipped` IS OPTIONAL AND THE OTHER THREE ARE NOT, which is the honest shape rather than a
   * convenience.
   *
   * `Stepper` is used two ways: as a JOURNEY bar, where owner decision 204 ruling 4 can mark a
   * stage that did not happen and cannot, and as a PIPELINE stage bar over a list, where every
   * stage is reachable by definition — a lead is either in «جديد» or it is not. ⛔ Requiring the
   * fourth key everywhere would make about thirty list screens declare a word for a state their
   * bar can never be in, which is a declaration that teaches the next reader something false.
   *
   * ⟶ Required where it can happen, absent where it cannot. A caller that DOES produce a skipped
   *   step and omits the word falls back to that step's own `note`, which carries «أُضيف مباشرة»
   *   — a real sentence rather than silence for a screen reader.
   */
  stateLabels: StepStateLabels;
  /**
   * What this chain MEANS — walk pattern ن٩, 22 December.
   *
   * ## 🔴 THE SAME COMPONENT WAS ANSWERING TWO DIFFERENT QUESTIONS
   *
   * A **journey** bar reports progress along a path a record really walks: «تمّت» on a stage
   * behind you and «لم تبدأ» on one ahead are facts about that record.
   *
   * A **filter** bar is a row of buckets with counts. Pressing one narrows the list. Nothing is
   * «behind» or «ahead» of anything, and nothing has «started».
   *
   * ⟶ Both were `Stepper`, and the filter use inherited the journey words:
   *
   *   > **L3** — «تحت كل مرحلة في السلسلة «لم تبدأ/الحالية» وهي مرشّحات لا مراحل تقدّم».
   *   > **A20** — «في السلسلة السيناريوهات غير المختارة مكتوب تحتها «تمّت» (كلمة مراحل لا
   *   >   سيناريوهات)».
   *
   * `Pipeline` mapped every unselected stage to `'todo'`, so a leads, claims or policies chain
   * announced «لم تبدأ» under nine buckets that had plenty in them; `/bcp-dr-plans` mapped a
   * scenario WITH a plan to `'done'`, announcing «تمّت» for «there is a plan on file».
   *
   * ⛔ AND THE REPAIR WRITES NO NEW ARABIC, which it could not: decision 180 ruling 1 gives the
   * engineer refusals and errors, not labels. ⟶ Her own row says what to do instead — **«a filter
   * chain shows its count only»** — so in `'filter'` the state word is simply not emitted, and
   * the count, which is already in the accessible name, is the whole of what each bucket claims.
   *
   * ⚠️ AND `aria-current` CHANGES WITH IT. `"step"` means «the current step of a process»; a
   * chosen filter is `"true"`, which means «the current one of these».
   */
  kind?: 'journey' | 'filter';
  /** Names the whole path, e.g. «مسار الفرصة». */
  pathLabel: string;
  style?: CSSProperties;
}

export function Stepper({
  steps,
  stateLabels,
  kind = 'journey',
  pathLabel,
  style,
  ...dataAttributes
}: StepperProps) {
  const isFilter = kind === 'filter';
  const list: CSSProperties = {
    ...stepperList,
    display: 'grid',
    gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
    ...style,
  };
  return (
    <ol aria-label={pathLabel} style={list} data-stepper="" {...dataAttributes}>
      {steps.map((step, i) => {
        const reached = step.state === 'done' || step.state === 'current';
        /*
         * 🔴 THE ORDINAL COUNTS THE PATH, NOT THE ARRAY — FOUND BY READING MESSAGE 75 ROW 4's
         * CAPTURE, and nothing in a test could have said it.
         *
         * It was `i + 1`. With owner decision 204 ruling 4's skipped lead sitting at index 0 and
         * showing no number, the rest read **2, 4, 5, 6, 7**: a chain that appears to start at
         * two and lose a number on the way (the gap is the current step, which shows the amber
         * hub instead of its ordinal). Every string on that screen was correct and the sequence
         * was nonsense.
         *
         * ⟶ A skipped stage is not IN the path, so it does not take a number and does not
         *   advance the count. The first stage a reader can actually walk is 1.
         */
        const ordinal = steps
          .slice(0, i + 1)
          .filter((x) => x.state !== 'skipped').length;
        const inner: ReactNode = (
          <>
            {/* The join to the NEXT step, drawn from this one's node outward. */}
            {/*
              ⛔ AND A FILTER CHAIN DRAWS NO FILLED JOIN. The solid segment means «walked this
              far», which is the same claim as «تمّت» made in a line instead of a word — so a
              repair that removed only the word would leave the picture saying it.

              ⚠️ THE JOIN ITSELF STAYS, unfilled: it is what makes a row of boxes read as one
              chain, which is the shape owner decision 166 ruling 7 asked for.
            */}
            {i === steps.length - 1 ? null : (
              <span
                aria-hidden="true"
                style={stepJoin(!isFilter && step.state === 'done')}
                data-join={
                  !isFilter && step.state === 'done' ? 'done' : 'pending'
                }
              />
            )}
            <span style={stepNode(step.state)} data-node={step.state}>
              {/*
               * ⚠️ A COUNTED STEP SHOWS ITS COUNT IN THE NODE, AND THAT IS «الأرقام» IN DECISION
               * 166's OWN PHRASE «شريط مراحل بالأرقام».
               *
               * The approved mockup (`IBMS-DOC/demo/leads-pipeline-mockup-2026-11-26.html`) draws
               * each stage as its COUNT in large type above the stage word — ⛔ not an ordinal
               * with the count in brackets beside the label, which is what this rendered before.
               * The first version put `({count})` after the word and kept the ordinal, so a
               * stage box said «2 جديد (14)»: two numbers, one of which is the position in a path
               * a reader filtering a list does not care about, and the other the fact they opened
               * the screen for.
               *
               * ⛔ AND THE PARENTHETICAL IS GONE RATHER THAN KEPT BESIDE IT. One fact twice under
               * two labels is what decision 153 ruling 1 removed from the opportunity card.
               *
               * ⚠️ It is NOT `aria-hidden`, unlike the ordinal. The ordinal is decoration a screen
               * reader can do without; the count IS the information, so the stage control's
               * accessible name has to carry it.
               *
               * The journey-bar use is untouched: a journey step carries no `count`, so it still
               * shows the ordinal and the current step still shows the amber hub.
               */}
              {step.count !== undefined ? (
                <b data-step-count={String(step.count)} style={stepCount}>
                  {step.count}
                </b>
              ) : step.state === 'current' ? (
                /* The current step shows the amber hub instead of a number — the ONE looping
                   animation in the system, named as the single exception in the principles. */
                <span aria-hidden="true" style={stepHub} />
              ) : step.state === 'skipped' ? (
                /* ⛔ NO ORDINAL ON A SKIPPED STAGE. The number is its position in a path that was
                   not walked, and printing «1» on a box reading «أُضيف مباشرة» says the reader is
                   at step one of something. */
                <span aria-hidden="true" />
              ) : (
                <b aria-hidden="true">{ordinal}</b>
              )}
            </span>
            <span style={stepLabel(reached)}>{step.label}</span>
            {/* ⛔ VISIBLE, not a title attribute: «ومكتوب فيها» means written in the box. */}
            {step.note ? (
              <span style={stepNote} data-step-note="">
                {step.note}
              </span>
            ) : null}
            {/*
              ⛔ NO STATE WORD ON A FILTER — walk pattern ن٩. «تمّت» and «لم تبدأ» are facts about
              a path, and a bucket is not on one. The count beside the label is deliberately NOT
              `aria-hidden`, so a screen reader still hears «جديد ١٤» — which is the whole of what
              this control offers and all her row asks for.

              ⚠️ `step.note` SURVIVES IN BOTH KINDS: it is the caller's own word for this
              particular box and was never a progress claim.
            */}
            <span style={VISUALLY_HIDDEN}>
              {isFilter
                ? (step.note ?? '')
                : (stateLabels[step.state] ?? step.note ?? '')}
            </span>
          </>
        );

        /*
         * ⚠️ `"step"` MEANS «the current step of a process» AND `"true"` MEANS «the current one
         * of these». A chosen filter is the second, which is a different statement to a screen
         * reader and the one that is true of a bucket.
         */
        const current =
          step.state !== 'current' ? undefined : isFilter ? 'true' : 'step';

        return (
          <li key={`${step.label}-${i}`} style={stepItem}>
            {step.onSelect ? (
              <button
                type="button"
                onClick={step.onSelect}
                style={stepControl}
                data-testid={step.testId}
                aria-current={current}
              >
                {inner}
              </button>
            ) : step.href ? (
              <a
                href={step.href}
                style={stepLink}
                data-testid={step.testId}
                aria-current={current}
              >
                {inner}
              </a>
            ) : (
              /* ⛔ NOT A CONTROL. Owner decision 182 ruling 6, applied to a path: a stage this
                 reader cannot open is plain text, so they never press it and get refused. */
              <span
                style={stepCell}
                data-testid={step.testId}
                aria-current={current}
              >
                {inner}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
